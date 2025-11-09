# DocTR OCR Backend

Python FastAPI backend for OCR processing using DocTR.

## Setup

1. Install Python dependencies:
```bash
pip install -r requirements.txt
```

2. Run the server:
```bash
python main.py
```

The server will start on `http://localhost:8000`

## API Endpoints

- `POST /api/ocr` - Process image for OCR
- `GET /api/health` - Health check

## Configuration

The server uses:
- **Detection Model**: db_resnet50
- **Recognition Model**: parseq (latest, fastest)
- **GPU Support**: Automatically uses GPU if available

## Docker (Optional)

```bash
docker build -t doctr-backend .
docker run -p 8000:8000 doctr-backend
```
