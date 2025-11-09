# PDF Editor with OCR - Setup Guide

## Overview

Your PDF editor now includes powerful OCR capabilities using DocTR (Document Text Recognition), allowing you to:
- Extract text from PDF documents with high accuracy
- Edit recognized text in-place
- Export PDFs with modified OCR text
- View confidence scores for recognized text

## Quick Start

### 1. Start the Python OCR Backend

```bash
# Navigate to backend directory
cd backend

# Install dependencies
pip install -r requirements.txt

# Start the FastAPI server
python main.py
```

The backend will start on `http://localhost:8000`

**Note**: First run will download DocTR models (~200MB). This happens once.

### 2. Start the Next.js Frontend

```bash
# In the project root
bun run dev
```

Your app will be available at `http://localhost:3000`

## How to Use OCR Features

### Step 1: Upload a PDF
1. Click **"Upload PDF"** button
2. Select your PDF document

### Step 2: Run OCR
1. Click the green **"Run OCR"** button in the toolbar
2. Wait for processing (typically 2-5 seconds per page)
3. OCR text blocks will appear highlighted with green borders

### Step 3: Edit OCR Text
1. Click the **Edit tool** (pencil icon) in the toolbar
2. Click on any recognized text block
3. Edit the text in the dialog that appears
4. Click **"Save Changes"**

### Step 4: Export
1. Click **"Export PDF"** to save your edited document
2. All OCR text modifications will be included in the export

## Features

### OCR Tools
- **Run OCR**: Extracts text from the current page
- **Edit Tool** (✏️): Click text blocks to edit recognized text
- **Confidence Scores**: Shows recognition confidence (green = high, yellow = medium)

### Existing PDF Tools
- **Select Tool** (↔️): Move annotations and text
- **Text Tool** (T): Add custom text
- **Draw Tool** (🖊️): Freehand drawing
- **Rectangle/Circle**: Add shapes
- **Eraser**: Clear annotations

## Architecture

```
┌─────────────────────┐     HTTP API      ┌──────────────────────┐
│   Next.js Frontend  │ ◄─────────────► │  Python Backend      │
│   (localhost:3000)  │                  │  (localhost:8000)    │
│                     │                  │                      │
│ • PDF Viewer        │                  │ • DocTR OCR Model    │
│ • Text Editing UI   │                  │ • FastAPI Server     │
│ • Export Logic      │                  │ • Image Processing   │
└─────────────────────┘                  └──────────────────────┘
```

## Performance Tips

1. **GPU Acceleration**: If you have an NVIDIA GPU, the backend will automatically use it for 2-3x faster OCR
2. **First Run**: Model download takes ~1 minute (one-time only)
3. **Processing Time**: Expect 2-5 seconds per page depending on text density

## Troubleshooting

### "Cannot connect to OCR backend"
**Solution**: Make sure the Python backend is running on port 8000
```bash
cd backend
python main.py
```

### "OCR processing failed"
**Possible causes**:
- Backend not running
- Invalid image format
- Out of memory (try smaller PDFs)

### Slow OCR processing
**Solutions**:
- Install PyTorch with CUDA for GPU acceleration
- Reduce PDF page size/quality
- Process one page at a time

## Docker Setup (Optional)

For easier deployment, use Docker:

```bash
# Build backend image
cd backend
docker build -t pdf-ocr-backend .

# Run backend
docker run -p 8000:8000 pdf-ocr-backend

# Frontend runs as usual
cd ..
bun run dev
```

## Environment Variables

Create `.env.local` (already created):
```
OCR_API_URL=http://localhost:8000
```

For production, update to your deployed backend URL.

## Technology Stack

- **Frontend**: Next.js 15, React, TypeScript, TailwindCSS
- **PDF Library**: react-pdf, pdf-lib
- **OCR Backend**: Python, FastAPI, DocTR (PyTorch)
- **OCR Models**: 
  - Detection: db_resnet50
  - Recognition: parseq (latest, fastest)

## API Endpoints

### Backend (Python)
- `POST /api/ocr` - Process image for OCR
- `GET /api/health` - Health check

### Frontend (Next.js)
- `POST /api/ocr` - Proxy to Python backend
- `GET /api/ocr` - Check backend health

## Development

### Backend Development
```bash
cd backend
# Install in editable mode
pip install -e .
# Run with auto-reload
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### Frontend Development
```bash
bun run dev
```

## Production Deployment

### Backend
- Deploy on a server with GPU support for best performance
- Use `uvicorn` with multiple workers
- Add Redis for caching (optional, already supported in code)

### Frontend
- Deploy Next.js app as usual (Vercel, etc.)
- Update `OCR_API_URL` to your backend URL

## License & Credits

- **DocTR**: https://github.com/mindee/doctr (Apache 2.0)
- **FastAPI**: https://fastapi.tiangolo.com (MIT)
- **Next.js**: https://nextjs.org (MIT)

## Support

For issues or questions:
1. Check the backend logs: `python main.py`
2. Check browser console for frontend errors
3. Verify both servers are running

Happy OCR editing! 🎉
