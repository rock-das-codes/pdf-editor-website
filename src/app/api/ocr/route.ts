import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

const OCR_API_URL = process.env.OCR_API_URL || 'http://localhost:8000';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { imageBase64, fileName, cacheKey } = body;

    if (!imageBase64) {
      return NextResponse.json(
        { error: 'imageBase64 is required' },
        { status: 400 }
      );
    }

    // Call Python backend
    const response = await fetch(`${OCR_API_URL}/api/ocr`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        imageBase64,
        fileName: fileName || 'document',
        cacheKey,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || 'OCR processing failed');
    }

    const result = await response.json();
    return NextResponse.json(result);
  } catch (error) {
    console.error('OCR Error:', error);
    return NextResponse.json(
      { 
        error: error instanceof Error ? error.message : 'OCR processing failed',
        hint: 'Make sure the Python backend is running on port 8000'
      },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const response = await fetch(`${OCR_API_URL}/api/health`);
    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json(
      { 
        status: 'error',
        error: 'Cannot connect to OCR backend',
        hint: 'Start the Python backend: cd backend && python main.py'
      },
      { status: 503 }
    );
  }
}
