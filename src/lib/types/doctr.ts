export interface BoundingBox {
  topLeft: [number, number];
  bottomRight: [number, number];
  geometry: [[number, number], [number, number]];
}

export interface DocTRWord {
  value: string;
  confidence: number;
  boundingBox: BoundingBox;
  objectnessScore?: number;
}

export interface DocTRLine {
  words: DocTRWord[];
  confidence: number;
  boundingBox: BoundingBox;
}

export interface DocTRBlock {
  lines: DocTRLine[];
  boundingBox: BoundingBox;
}

export interface DocTRPage {
  blocks: DocTRBlock[];
  pageNumber: number;
  dimensions: {
    width: number;
    height: number;
  };
}

export interface DocTRResponse {
  pages: DocTRPage[];
  rawText: string;
  processingTime: number;
  modelInfo: {
    detectionModel: string;
    recognitionModel: string;
  };
}

export interface OCRTextBlock {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  confidence: number;
  pageIndex: number;
  isEditable: boolean;
  originalText: string;
}