"""
Train the neonatal jaundice screening model on real photographs.

Dataset: NeoJaundice (Xuzhou Central Hospital), CC0.
  https://doi.org/10.6084/m9.figshare.22302559
  2,235 photos of 745 newborns. Each photo shows a patch of skin inside a
  printed colour-calibration card. Label = total serum bilirubin >= 12.9 mg/dL.

Method
  * Split by baby (not by photo) into train / validation / test, so the same
    baby never appears in two splits.
  * Fine-tune an ImageNet-pretrained MobileNetV3-Large on CPU.
  * Pick the decision threshold on the validation set so sensitivity is at
    least 90% (missing a jaundiced baby is worse than an extra referral).
  * Report AUC, sensitivity and specificity once, on the held-out test set.
  * Store an embedding reference so inference can reject photos that do not
    look like the training photos (no card, not skin, etc.).

Usage
  python train_jaundice.py --data data/NeoJaundice --epochs 12
"""

import argparse
import csv
import json
import os
import random
import time
from collections import defaultdict

import numpy as np
import torch
import torch.nn as nn
from PIL import Image
from sklearn.metrics import roc_auc_score
from torch.utils.data import DataLoader, Dataset
from torchvision import models, transforms

SEED = 42
THRESHOLD_MG_DL = 12.9
IMAGE_SIZE = 224
MODEL_DIR = os.path.join(os.path.dirname(__file__), "model")

MEAN = [0.485, 0.456, 0.406]
STD = [0.229, 0.224, 0.225]


def set_seed(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


def load_rows(data_dir: str):
    with open(os.path.join(data_dir, "chd_jaundice_published_2.csv"), newline="") as handle:
        rows = list(csv.DictReader(handle))
    for row in rows:
        row["bilirubin"] = float(row["blood(mg/dL)"])
        row["label"] = int(row["bilirubin"] >= THRESHOLD_MG_DL)
        row["path"] = os.path.join(data_dir, "images", row["image_idx"])
    return rows


def split_by_patient(rows, val_fraction=0.15, test_fraction=0.15):
    """Stratified split on babies, so one baby's photos stay together."""
    by_patient = defaultdict(list)
    for row in rows:
        by_patient[row["patient_id"]].append(row)
    groups = {0: [], 1: []}
    for patient, patient_rows in by_patient.items():
        groups[patient_rows[0]["label"]].append(patient)

    rng = random.Random(SEED)
    splits = {"train": [], "val": [], "test": []}
    for patients in groups.values():
        rng.shuffle(patients)
        n_test = round(len(patients) * test_fraction)
        n_val = round(len(patients) * val_fraction)
        splits["test"] += patients[:n_test]
        splits["val"] += patients[n_test:n_test + n_val]
        splits["train"] += patients[n_test + n_val:]
    return {name: [row for p in ids for row in by_patient[p]] for name, ids in splits.items()}


def eval_transform():
    return transforms.Compose([
        transforms.Resize((IMAGE_SIZE, IMAGE_SIZE)),
        transforms.ToTensor(),
        transforms.Normalize(MEAN, STD),
    ])


def train_transform():
    # Geometry only, plus very mild brightness. Hue/saturation jitter is left
    # out on purpose: skin colour is the signal we are learning.
    return transforms.Compose([
        transforms.RandomResizedCrop(IMAGE_SIZE, scale=(0.8, 1.0), ratio=(0.9, 1.1)),
        transforms.RandomHorizontalFlip(),
        transforms.RandomVerticalFlip(),
        transforms.RandomApply([transforms.RandomRotation((90, 90))], p=0.5),
        transforms.ColorJitter(brightness=0.1, contrast=0.1),
        transforms.ToTensor(),
        transforms.Normalize(MEAN, STD),
    ])


class PhotoDataset(Dataset):
    def __init__(self, rows, transform):
        self.rows = rows
        self.transform = transform
        # Pre-load at 256 px so CPU epochs are fast and memory stays small.
        self.images = [Image.open(r["path"]).convert("RGB").resize((256, 256)) for r in rows]

    def __len__(self):
        return len(self.rows)

    def __getitem__(self, index):
        return self.transform(self.images[index]), self.rows[index]["label"]


def build_model(pretrained=True) -> nn.Module:
    weights = models.MobileNet_V3_Large_Weights.IMAGENET1K_V2 if pretrained else None
    model = models.mobilenet_v3_large(weights=weights)
    model.classifier[3] = nn.Linear(model.classifier[3].in_features, 2)
    return model


def embed(model: nn.Module, x: torch.Tensor) -> torch.Tensor:
    """Penultimate features used for the out-of-distribution check."""
    features = model.avgpool(model.features(x)).flatten(1)
    return model.classifier[:3](features)


@torch.no_grad()
def predict(model, loader):
    model.eval()
    probs, labels, embeddings = [], [], []
    for x, y in loader:
        e = embed(model, x)
        probs.append(torch.softmax(model.classifier[3](e), dim=1)[:, 1])
        labels.append(y)
        embeddings.append(nn.functional.normalize(e, dim=1))
    return torch.cat(probs).numpy(), torch.cat(labels).numpy(), torch.cat(embeddings)


def rates(probs, labels, threshold):
    predicted = probs >= threshold
    tp = int(((predicted == 1) & (labels == 1)).sum())
    tn = int(((predicted == 0) & (labels == 0)).sum())
    fp = int(((predicted == 1) & (labels == 0)).sum())
    fn = int(((predicted == 0) & (labels == 1)).sum())
    return {
        "sensitivity": tp / max(1, tp + fn),
        "specificity": tn / max(1, tn + fp),
        "accuracy": (tp + tn) / max(1, len(labels)),
        "tp": tp, "tn": tn, "fp": fp, "fn": fn,
    }


def pick_threshold(probs, labels, min_sensitivity=0.90):
    best = 0.5
    best_spec = -1.0
    for t in np.linspace(0.02, 0.98, 97):
        r = rates(probs, labels, t)
        if r["sensitivity"] >= min_sensitivity and r["specificity"] > best_spec:
            best, best_spec = float(t), r["specificity"]
    return best


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", default=os.path.join(os.path.dirname(__file__), "data", "NeoJaundice"))
    parser.add_argument("--epochs", type=int, default=12)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--lr", type=float, default=3e-4)
    args = parser.parse_args()

    set_seed(SEED)
    torch.set_num_threads(os.cpu_count() or 4)
    rows = load_rows(args.data)
    splits = split_by_patient(rows)
    for name, split_rows in splits.items():
        positives = sum(r["label"] for r in split_rows)
        babies = len({r["patient_id"] for r in split_rows})
        print(f"{name:5s}: {len(split_rows)} photos, {babies} babies, {positives} jaundiced")

    train_ds = PhotoDataset(splits["train"], train_transform())
    val_ds = PhotoDataset(splits["val"], eval_transform())
    test_ds = PhotoDataset(splits["test"], eval_transform())
    train_loader = DataLoader(train_ds, batch_size=args.batch_size, shuffle=True, num_workers=0)
    val_loader = DataLoader(val_ds, batch_size=64, num_workers=0)
    test_loader = DataLoader(test_ds, batch_size=64, num_workers=0)

    model = build_model()
    positives = sum(r["label"] for r in splits["train"])
    weight = torch.tensor([1.0, (len(splits["train"]) - positives) / max(1, positives)], dtype=torch.float32)
    criterion = nn.CrossEntropyLoss(weight=weight)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=args.epochs)

    os.makedirs(MODEL_DIR, exist_ok=True)
    best_auc, best_path = -1.0, os.path.join(MODEL_DIR, "jaundice_mobilenetv3.pt")
    for epoch in range(1, args.epochs + 1):
        model.train()
        started, total_loss = time.time(), 0.0
        for x, y in train_loader:
            optimizer.zero_grad()
            loss = criterion(model(x), y)
            loss.backward()
            optimizer.step()
            total_loss += loss.item() * len(y)
        scheduler.step()
        val_probs, val_labels, _ = predict(model, val_loader)
        auc = roc_auc_score(val_labels, val_probs)
        print(
            f"epoch {epoch:2d}  loss {total_loss / len(train_ds):.4f}  val AUC {auc:.3f}  "
            f"({time.time() - started:.0f}s)",
            flush=True,
        )
        if auc > best_auc:
            best_auc = auc
            torch.save(model.state_dict(), best_path)

    model.load_state_dict(torch.load(best_path, map_location="cpu"))
    val_probs, val_labels, _ = predict(model, val_loader)
    threshold = pick_threshold(val_probs, val_labels)
    test_probs, test_labels, test_embeddings = predict(model, test_loader)
    test_auc = roc_auc_score(test_labels, test_probs)
    test_rates = rates(test_probs, test_labels, threshold)

    # Out-of-distribution reference: training-photo embeddings. At inference a
    # photo whose nearest neighbour is less similar than nearly all real
    # validation photos is rejected as "not a usable photo".
    train_eval_loader = DataLoader(PhotoDataset(splits["train"], eval_transform()), batch_size=64)
    _, _, train_embeddings = predict(model, train_eval_loader)
    _, _, val_embeddings = predict(model, val_loader)
    val_nn = (val_embeddings @ train_embeddings.T).max(dim=1).values.numpy()
    ood_threshold = float(np.percentile(val_nn, 1))
    test_nn = (test_embeddings @ train_embeddings.T).max(dim=1).values.numpy()
    torch.save(train_embeddings.half(), os.path.join(MODEL_DIR, "jaundice_reference_embeddings.pt"))

    metrics = {
        "model": "MobileNetV3-Large fine-tuned (ImageNet pretrained)",
        "dataset": "NeoJaundice (Xuzhou Central Hospital, CC0) doi:10.6084/m9.figshare.22302559",
        "label": f"total serum bilirubin >= {THRESHOLD_MG_DL} mg/dL",
        "split": "by baby, 70/15/15, stratified",
        "counts": {name: len(r) for name, r in splits.items()},
        "decision_threshold": threshold,
        "ood_similarity_threshold": ood_threshold,
        "validation_auc": round(float(roc_auc_score(val_labels, val_probs)), 4),
        "test_auc": round(float(test_auc), 4),
        "test_sensitivity": round(test_rates["sensitivity"], 4),
        "test_specificity": round(test_rates["specificity"], 4),
        "test_accuracy": round(test_rates["accuracy"], 4),
        "test_confusion": {k: test_rates[k] for k in ("tp", "fn", "tn", "fp")},
        "test_photos_flagged_unusable": int((test_nn < ood_threshold).sum()),
        "trained_at": time.strftime("%Y-%m-%d"),
    }
    with open(os.path.join(MODEL_DIR, "jaundice_metrics.json"), "w") as handle:
        json.dump(metrics, handle, indent=2)
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
