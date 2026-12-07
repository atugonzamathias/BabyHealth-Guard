"""
Checks the jaundice screening model end to end.

1. Photos without the calibration card (adults, babies, flat colours) must be rejected.
2. Eye mode must say eye screening is unavailable.
3. If the NeoJaundice dataset is in ml_service/data, the held-out test babies must
   still give sensitivity >= 0.85 and specificity >= 0.60.

Run: ml_service/.venv/bin/python test_ml_pipeline.py
"""

import glob
import os
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(ROOT, "ml_service"))
os.chdir(os.path.join(ROOT, "ml_service"))

from inference import BabyHealthPredictor  # noqa: E402

predictor = BabyHealthPredictor()
failures = []

non_card = [Image.new("RGB", (300, 300), colour) for colour in [(230, 190, 90), (200, 140, 120), (70, 130, 220)]]
non_card += [Image.open(path) for path in glob.glob(os.path.join(ROOT, "assets", "images", "*.jpg"))]
for index, image in enumerate(non_card):
    result = predictor.predict(image)
    if result["status"] != "rejected":
        failures.append(f"non-card image {index} was not rejected: {result.get('condition_id')}")
print(f"non-card images rejected: {len(non_card) - len(failures)}/{len(non_card)}")

eye = predictor.predict(non_card[0], requested_modality="eyes")
if eye.get("rejection_reason") != "EYE_SCREENING_NOT_AVAILABLE":
    failures.append("eye mode did not report that eye screening is unavailable")

data_dir = os.path.join(ROOT, "ml_service", "data", "NeoJaundice")
if os.path.isdir(data_dir):
    from train_jaundice import load_rows, split_by_patient

    test_rows = split_by_patient(load_rows(data_dir))["test"]
    tp = fn = tn = fp = rejected = 0
    for row in test_rows:
        result = predictor.predict(row["path"])
        if result["status"] != "success":
            rejected += 1
            continue
        flagged = result["condition_id"] == "jaundice_likely"
        if row["label"]:
            tp += flagged
            fn += not flagged
        else:
            fp += flagged
            tn += not flagged
    sensitivity = tp / max(1, tp + fn)
    specificity = tn / max(1, tn + fp)
    print(
        f"held-out test babies: {len(test_rows)} photos, {rejected} rejected, "
        f"sensitivity {sensitivity:.3f}, specificity {specificity:.3f}"
    )
    if sensitivity < 0.85:
        failures.append(f"sensitivity {sensitivity:.3f} < 0.85")
    if specificity < 0.60:
        failures.append(f"specificity {specificity:.3f} < 0.60")
else:
    print("dataset not found: skipped held-out accuracy check")

if failures:
    print("FAILED:\n  " + "\n  ".join(failures))
    sys.exit(1)
print("ALL CHECKS PASSED")
