"""
Neonatal jaundice screening inference.

Uses the MobileNetV3 model trained by train_jaundice.py on the NeoJaundice
dataset (real photos of newborn skin inside a colour-calibration card).
Only jaundice is screened: the earlier skin/eye conditions had no real
training data and have been removed.

The response keeps the shape the web dashboard already expects.
"""

import io
import json
import os

import numpy as np
import torch
import torch.nn as nn
from PIL import Image
from torchvision import models, transforms

MODEL_DIR = os.path.join(os.path.dirname(__file__), "model")
WEIGHTS_PATH = os.path.join(MODEL_DIR, "jaundice_mobilenetv3.pt")
REFERENCE_PATH = os.path.join(MODEL_DIR, "jaundice_reference_embeddings.pt")
METRICS_PATH = os.path.join(MODEL_DIR, "jaundice_metrics.json")

MODEL_VERSION = "jaundice-mobilenetv3-2.0.0"

TRANSFORM = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
])

REJECT_UNUSABLE = {
    "status": "rejected",
    "is_newborn_valid": False,
    "rejection_reason": "PHOTO_NOT_USABLE",
    "message": (
        "This photo can't be screened. Place the colour card on the baby's chest or forehead "
        "so skin fills the square window, then take a sharp photo in daylight without flash."
    ),
    "message_luganda": (
        "Ekifaananyi kino tekisobola kukeberwa. Teeka kaadi ya langi ku kifuba oba ku kyenyi "
        "ky'omwana, olususu lujjuze akasanduuko, okube ekifaananyi ekirungi mu kitangaala."
    ),
    "message_swahili": (
        "Picha hii haiwezi kuchunguzwa. Weka kadi ya rangi kwenye kifua au paji la uso la mtoto "
        "ili ngozi ijaze dirisha, kisha piga picha wazi kwenye mwanga wa mchana bila flash."
    ),
}

REJECT_EYES = {
    "status": "rejected",
    "is_newborn_valid": False,
    "rejection_reason": "EYE_SCREENING_NOT_AVAILABLE",
    "message": (
        "Eye screening is not available yet: there is no validated eye model. "
        "Check the eyes by examination and use the Skin option for jaundice."
    ),
    "message_luganda": "Okukebera amaaso tekunnabaawo. Kozesa 'Baby Skin' okukebera enjano.",
    "message_swahili": "Uchunguzi wa macho bado haupatikani. Tumia 'Baby Skin' kuchunguza manjano.",
}

RESULTS = {
    "jaundice_likely": {
        "condition_name": "Jaundice likely (bilirubin may be ≥ 12.9 mg/dL)",
        "severity": "URGENT_CLINIC",
        "danger_sign": True,
        "clinical_explanation": (
            "Skin colour, corrected against the calibration card, resembles newborns whose total "
            "serum bilirubin was at or above 12.9 mg/dL. This is a screening result, not a "
            "diagnosis: confirm with a serum or transcutaneous bilirubin measurement."
        ),
        "mother_guidance": (
            "Your baby's skin may be yellow from jaundice. Take the baby to the health centre "
            "today for a bilirubin test. Keep breastfeeding often."
        ),
        "luganda": (
            "⚠️ Olususu lw'omwana luyinza okuba n'enjano. Mutwale ku ddwaliro leero bamukebere "
            "bilirubin. Weeyongere okumuyonsa emirundi mingi."
        ),
        "swahili": (
            "⚠️ Ngozi ya mtoto inaweza kuwa na manjano. Mpeleke mtoto zahanati leo kupimwa "
            "bilirubin. Endelea kumnyonyesha mara kwa mara."
        ),
    },
    "borderline": {
        "condition_name": "Borderline: recheck",
        "severity": "MONITOR",
        "danger_sign": False,
        "clinical_explanation": (
            "The model is unsure. Check the baby's skin and eyes in daylight and measure "
            "bilirubin if the baby is under 2 weeks old or yellow below the chest."
        ),
        "mother_guidance": (
            "We could not rule out jaundice. Check the baby's skin in daylight tomorrow. Go to "
            "the health centre if the yellow colour spreads, the baby feeds poorly or is very sleepy."
        ),
        "luganda": (
            "Tetusobodde kukakasa. Kebera olususu lw'omwana mu kitangaala enkya. Genda ku ddwaliro "
            "langi ya kyenvu bwe yeeyongera oba omwana bw'atayonka bulungi."
        ),
        "swahili": (
            "Hatukuweza kuthibitisha. Angalia ngozi ya mtoto mchana kesho. Nenda zahanati kama "
            "manjano yanaongezeka au mtoto hanyonyi vizuri."
        ),
    },
    "jaundice_unlikely": {
        "condition_name": "Jaundice unlikely",
        "severity": "SAFE",
        "danger_sign": False,
        "clinical_explanation": (
            "Skin colour resembles newborns whose total serum bilirubin was below 12.9 mg/dL. "
            "Clinical signs still take priority over this result."
        ),
        "mother_guidance": (
            "No sign of jaundice in this photo. Keep breastfeeding and check the baby's skin "
            "colour in daylight each day for the first two weeks."
        ),
        "luganda": (
            "Tewali kabonero ka njano mu kifaananyi kino. Weeyongere okuyonsa era kebera langi "
            "y'olususu buli lunaku mu wiiki bbiri ezisooka."
        ),
        "swahili": (
            "Hakuna dalili ya manjano kwenye picha hii. Endelea kunyonyesha na uangalie rangi ya "
            "ngozi kila siku kwa wiki mbili za kwanza."
        ),
    },
}


# Hue ranges of the printed calibration card's colour patches.
CARD_HUES = {
    "red": [(0, 12), (345, 360)],
    "yellow": [(40, 70)],
    "green": [(120, 175)],
    "blue": [(185, 230)],
    "magenta": [(300, 340)],
}
MIN_CARD_COLOURS = 4  # 99.7% of the 2,235 dataset photos show at least 4.


def card_colours_present(image: Image.Image) -> int:
    """How many of the card's vivid patch colours are visible in the photo."""
    hsv = np.asarray(image.convert("RGB").resize((160, 160)).convert("HSV"), dtype=np.float32)
    hue = hsv[..., 0] * 360 / 255
    vivid = (hsv[..., 1] / 255 > 0.45) & (hsv[..., 2] / 255 > 0.25)
    present = 0
    for ranges in CARD_HUES.values():
        mask = np.zeros_like(vivid)
        for low, high in ranges:
            mask |= (hue >= low) & (hue < high)
        if (mask & vivid).mean() >= 0.01:
            present += 1
    return present


def build_model() -> nn.Module:
    model = models.mobilenet_v3_large(weights=None)
    model.classifier[3] = nn.Linear(model.classifier[3].in_features, 2)
    return model


class BabyHealthPredictor:
    def __init__(self):
        torch.set_num_threads(max(1, min(4, os.cpu_count() or 1)))
        self.model = build_model()
        self.model.load_state_dict(torch.load(WEIGHTS_PATH, map_location="cpu"))
        self.model.eval()
        self.reference = torch.load(REFERENCE_PATH, map_location="cpu").float()
        with open(METRICS_PATH, encoding="utf-8") as handle:
            self.metrics = json.load(handle)
        self.threshold = float(self.metrics["decision_threshold"])
        self.ood_threshold = float(self.metrics["ood_similarity_threshold"])
        print(f"Loaded {MODEL_VERSION}: test AUC {self.metrics.get('test_auc')}")

    @torch.no_grad()
    def _score(self, image: Image.Image):
        x = TRANSFORM(image.convert("RGB")).unsqueeze(0)
        features = self.model.avgpool(self.model.features(x)).flatten(1)
        embedding = self.model.classifier[:3](features)
        probability = torch.softmax(self.model.classifier[3](embedding), dim=1)[0, 1].item()
        similarity = (nn.functional.normalize(embedding, dim=1) @ self.reference.T).max().item()
        return probability, similarity

    def predict(self, image_input, requested_modality="auto"):
        if requested_modality == "eyes":
            return dict(REJECT_EYES)

        if isinstance(image_input, bytes):
            image = Image.open(io.BytesIO(image_input))
        elif isinstance(image_input, str):
            image = Image.open(image_input)
        else:
            image = image_input

        image = image.convert("RGB")
        card_colours = card_colours_present(image)
        if card_colours < MIN_CARD_COLOURS:
            result = dict(REJECT_UNUSABLE)
            result["rejection_reason"] = "CALIBRATION_CARD_NOT_FOUND"
            result["card_colours_found"] = card_colours
            return result

        probability, similarity = self._score(image)
        if similarity < self.ood_threshold:
            result = dict(REJECT_UNUSABLE)
            result["similarity"] = round(similarity, 3)
            return result

        if probability >= self.threshold:
            key = "jaundice_likely"
        elif probability >= self.threshold * 0.6:
            key = "borderline"
        else:
            key = "jaundice_unlikely"
        info = RESULTS[key]
        jaundice_pct = round(probability * 100, 1)

        return {
            "status": "success",
            "is_newborn_valid": True,
            "modality": "skin",
            "condition_id": key,
            "condition_name": info["condition_name"],
            "confidence": jaundice_pct if key != "jaundice_unlikely" else round(100 - jaundice_pct, 1),
            "severity": info["severity"],
            "danger_sign_triggered": info["danger_sign"],
            "clinical_explanation": info["clinical_explanation"],
            "mother_guidance": info["mother_guidance"],
            "translations": {"luganda": info["luganda"], "swahili": info["swahili"]},
            "top_predictions": [
                {"class_id": "jaundice", "label": "Jaundice (bilirubin ≥ 12.9 mg/dL)", "probability": jaundice_pct},
                {"class_id": "no_jaundice", "label": "No significant jaundice", "probability": round(100 - jaundice_pct, 1)},
            ],
            "jaundice_probability": round(probability, 4),
            "decision_threshold": self.threshold,
            "model_version": MODEL_VERSION,
            "validation": {
                "dataset": self.metrics.get("dataset"),
                "test_auc": self.metrics.get("test_auc"),
                "test_sensitivity": self.metrics.get("test_sensitivity"),
                "test_specificity": self.metrics.get("test_specificity"),
            },
        }
