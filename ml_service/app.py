import os
import io
from fastapi import FastAPI, File, UploadFile, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from PIL import Image, ImageOps

try:
    from pillow_heif import register_heif_opener
    register_heif_opener()
except ImportError:
    # Pillow can still decode the standard formats without the HEIF/HEIC plugin.
    pass

# Import predictor
from inference import BabyHealthPredictor

app = FastAPI(
    title="BabyHealth Guard — Neonatal Jaundice Screening API",
    description="Screens photos of newborn skin taken inside a colour-calibration card for jaundice (bilirubin >= 12.9 mg/dL). Trained on the NeoJaundice dataset. Screening aid only, not a diagnosis.",
    version="1.0.0"
)

# Enable CORS for Next.js web dashboard and Flutter mobile app
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

predictor = None

@app.on_event("startup")
def startup_event():
    global predictor
    print("Initializing BabyHealthPredictor...")
    predictor = BabyHealthPredictor()
    print("BabyHealthPredictor initialized successfully.")

@app.get("/")
def root():
    return {
        "service": "BabyHealth Guard — Neonatal Vision Screening API",
        "version": "1.0.0",
        "status": "healthy",
        "documentation": "/docs",
        "endpoints": {
            "health": "/health",
            "analyze": "POST /api/v1/analyze"
        }
    }

@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "BabyHealthGuard-ML-Vision",
        "model_loaded": predictor is not None,
        "model_version": getattr(predictor, "metrics", {}).get("model") if predictor else None,
        "validation": {
            key: predictor.metrics.get(key)
            for key in ("dataset", "test_auc", "test_sensitivity", "test_specificity")
        } if predictor else None,
        "supported_modalities": ["baby_skin"],
        "languages": ["English", "Luganda", "Swahili"]
    }

@app.post("/api/v1/analyze")
async def analyze_baby_image(
    file: UploadFile = File(...),
    modality: str = Form("auto")
):
    """
    Accepts an uploaded image file of a newborn baby's skin or eyes.
    Validates whether the image is genuinely a newborn baby.
    Analyzes skin or eye pathology and returns clinical recommendations,
    severity flags, and local language guidance.
    """
    global predictor
    if predictor is None:
        predictor = BabyHealthPredictor()

    try:
        contents = await file.read()
        if len(contents) > 15 * 1024 * 1024:  # 15 MB limit fixed
            raise HTTPException(status_code=400, detail="Image file exceeds the 15 MB size limit.")

        # Do not trust UploadFile content_type or the filename extension.
        # Pillow decodes JPG/JPEG and every supported camera image format by bytes.
        image = Image.open(io.BytesIO(contents))
        image_format = (image.format or "").upper()
        supported_formats = {
            "JPEG", "PNG", "WEBP", "HEIF", "HEIC",
            "AVIF", "GIF", "BMP", "TIFF", "MPO",
        }
        if image_format not in supported_formats:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported image format: {image_format or 'unknown'}.",
            )
        image = ImageOps.exif_transpose(image).convert("RGB")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Could not decode image: {str(e)}")

    try:
        result = predictor.predict(image, requested_modality=modality)
        return JSONResponse(content=result, status_code=200)
    except Exception as e:
        print(f"Prediction error: {e}")
        raise HTTPException(status_code=500, detail=f"Analysis pipeline error: {str(e)}")

if __name__ == "__main__":
    import uvicorn
    print("Starting BabyHealth Guard Vision API on http://127.0.0.1:8000 ...")
    uvicorn.run("app:app", host="0.0.0.0", port=8000, reload=False)