import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Initialize Gemini AI
const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not set in environment variables');
  }
  return new GoogleGenerativeAI(apiKey);
};

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { imageBase64, fileName } = body;

    if (!imageBase64) {
      return NextResponse.json(
        { error: 'imageBase64 is required' },
        { status: 400 }
      );
    }

    const startTime = Date.now();

    // Initialize Gemini
    const genAI = getGeminiClient();
    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash-8b' });

    // Prepare the prompt for structured OCR extraction
    const prompt = `Extract all text from this image with their precise bounding box coordinates.
For each word, provide:
1. The text content
2. Bounding box as [topLeftX, topLeftY, bottomRightX, bottomRightY] in normalized coordinates (0-1)
3. Confidence score (0-1)

Return the data in this JSON format:
{
  "words": [
    {
      "text": "example",
      "bbox": [0.1, 0.2, 0.3, 0.25],
      "confidence": 0.95
    }
  ]
}

Be precise with coordinates. Scan left to right, top to bottom.`;

    // Call Gemini API with image
    const result = await model.generateContent([
      prompt,
      {
        inlineData: {
          mimeType: 'image/jpeg',
          data: imageBase64,
        },
      },
    ]);

    const response = result.response;
    const text = response.text();

    // Parse JSON response (remove markdown code blocks if present)
    let jsonText = text.trim();
    if (jsonText.startsWith('```json')) {
      jsonText = jsonText.replace(/```json\n?/, '').replace(/\n?```$/, '');
    } else if (jsonText.startsWith('```')) {
      jsonText = jsonText.replace(/```\n?/, '').replace(/\n?```$/, '');
    }

    const ocrData = JSON.parse(jsonText);
    const processingTime = (Date.now() - startTime) / 1000;

    // Convert to DocTR-compatible format
    const doctrResponse = {
      pages: [
        {
          blocks: [
            {
              lines: [
                {
                  words: ocrData.words.map((word: any) => ({
                    value: word.text,
                    confidence: word.confidence || 0.9,
                    boundingBox: {
                      topLeft: [word.bbox[0], word.bbox[1]],
                      bottomRight: [word.bbox[2], word.bbox[3]],
                    },
                  })),
                },
              ],
            },
          ],
        },
      ],
      processingTime,
    };

    return NextResponse.json(doctrResponse);
  } catch (error) {
    console.error('Gemini OCR Error:', error);
    
    if (error instanceof Error && error.message.includes('GEMINI_API_KEY')) {
      return NextResponse.json(
        {
          error: 'Gemini API key not configured',
          hint: 'Add GEMINI_API_KEY to your .env.local file',
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'OCR processing failed',
        hint: 'Check your Gemini API key and internet connection',
      },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          status: 'error',
          error: 'Gemini API key not configured',
          hint: 'Add GEMINI_API_KEY to your .env.local file',
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      status: 'healthy',
      provider: 'Google Gemini API',
      model: 'gemini-1.5-flash',
    });
  } catch (error) {
    return NextResponse.json(
      {
        status: 'error',
        error: 'Cannot initialize Gemini API',
      },
      { status: 503 }
    );
  }
}