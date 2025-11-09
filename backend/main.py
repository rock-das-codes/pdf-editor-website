import asyncio
import base64
import hashlib
import json
import time
from io import BytesIO
from pathlib import Path

import numpy as np
from doctr.io import DocumentFile
from doctr.models import ocr_predictor
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image
from pydantic import BaseModel

app = FastAPI()

# CORS for Next.js - Updated for Docker
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://frontend:3000",
        "https://*",
        "*"  # Allow all origins for development
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global model cache
ocr_model = None

class OCRRequest(BaseModel):
    imageBase64: str
    fileName: str
    cacheKey: str | None = None

class WordData(BaseModel):
    value: str
    confidence: float
    boundingBox: dict
    objectnessScore: float | None = None

class LineData(BaseModel):
    words: list[WordData]
    confidence: float
    boundingBox: dict

class BlockData(BaseModel):
    lines: list[LineData]
    boundingBox: dict

class PageData(BaseModel):
    blocks: list[BlockData]
    pageNumber: int
    dimensions: dict

class OCRResponse(BaseModel):
    pages: list[PageData]
    rawText: str
    processingTime: float
    modelInfo: dict

@app.on_event("startup")
async def startup_event():
    """Initialize global model on startup"""
    global ocr_model
    
    print("Loading DocTR model...")
    ocr_model = ocr_predictor(
        pretrained=True,
        reco_arch="parseq",
        det_arch="db_resnet50",
    )
    
    # GPU optimization (optional)
    try:
        import torch
        if torch.cuda.is_available():
            ocr_model = ocr_model.cuda()
            print("✓ DocTR loaded on GPU")
        else:
            print("✓ DocTR loaded on CPU")
    except Exception as e:
        print(f"✓ DocTR loaded on CPU ({e})")

def _normalize_geometry(geometry):
    """Convert DocTR geometry to normalized coordinates"""
    if hasattr(geometry, '__iter__') and len(geometry) == 2:
        return {
            "topLeft": [float(geometry[0][0]), float(geometry[0][1])],
            "bottomRight": [float(geometry[1][0]), float(geometry[1][1])],
            "geometry": [[float(geometry[0][0]), float(geometry[0][1])],
                        [float(geometry[1][0]), float(geometry[1][1])]]
        }
    return {}

def _build_response(ocr_results) -> dict:
    """Convert DocTR output to typed response"""
    pages = []
    full_text = []

    for page_idx, page in enumerate(ocr_results.pages):
        blocks = []
        page_text = []

        for block in page.blocks:
            lines = []
            for line in block.lines:
                words = []
                for word in line.words:
                    word_data = WordData(
                        value=word.value,
                        confidence=float(word.confidence),
                        boundingBox=_normalize_geometry(word.geometry),
                        objectnessScore=getattr(word, 'objectness_score', None)
                    )
                    words.append(word_data)
                    page_text.append(word.value)

                line_data = LineData(
                    words=words,
                    confidence=float(line.confidence),
                    boundingBox=_normalize_geometry(line.geometry)
                )
                lines.append(line_data)

            block_data = BlockData(
                lines=lines,
                boundingBox=_normalize_geometry(block.geometry)
            )
            blocks.append(block_data)

        page_obj = PageData(
            blocks=blocks,
            pageNumber=page_idx + 1,
            dimensions={
                "width": page.dimensions[1],
                "height": page.dimensions[0]
            }
        )
        pages.append(page_obj)
        full_text.extend(page_text)

    return {
        "pages": [p.dict() for p in pages],
        "rawText": " ".join(full_text),
        "processingTime": 0,
        "modelInfo": {
            "detectionModel": "db_resnet50",
            "recognitionModel": "parseq"
        }
    }

@app.post("/api/ocr", response_model=OCRResponse)
async def process_ocr(request: OCRRequest):
    """Process image for OCR"""
    try:
        start_time = time.time()
        
        # Decode base64 image
        try:
            image_bytes = base64.b64decode(request.imageBase64)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Invalid base64: {e}")

        # Process image
        image = Image.open(BytesIO(image_bytes)).convert('RGB')
        
        # Create document from image
        doc = DocumentFile.from_images([np.array(image)])
        
        # Run OCR
        result = ocr_model(doc)
        
        # Build response
        response_data = _build_response(result)
        response_data["processingTime"] = time.time() - start_time

        return OCRResponse(**response_data)

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/health")
async def health():
    """Health check endpoint"""
    return {
        "status": "ok",
        "model_loaded": ocr_model is not None
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)