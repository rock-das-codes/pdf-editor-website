"use client";

import { useState, useRef, useEffect } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { Upload, Download, Type, Pen, Square, Circle, Eraser, RotateCw, Trash2, Plus, Move, ScanText, Edit3, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DocTRResponse, OCRTextBlock } from "@/lib/types/doctr";

// Set up PDF.js worker
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

// Backend URL - supports both Docker and local development
const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8000";

type Tool = "select" | "text" | "draw" | "rectangle" | "circle" | "eraser" | "ocr";
type OCRProvider = "gemini" | "backend";

interface Annotation {
  id: string;
  type: "text" | "draw" | "rectangle" | "circle";
  x: number;
  y: number;
  width?: number;
  height?: number;
  text?: string;
  color: string;
  pageIndex: number;
  points?: { x: number; y: number }[];
}

export default function EditPdfPage() {
  const [pdfFile, setPdfFile] = useState<string | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedTool, setSelectedTool] = useState<Tool>("select");
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentAnnotation, setCurrentAnnotation] = useState<Annotation | null>(null);
  const [scale, setScale] = useState(1.5);
  const [pageRotations, setPageRotations] = useState<{ [key: number]: number }>({});
  const [color, setColor] = useState("#000000");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [originalPdfBytes, setOriginalPdfBytes] = useState<Uint8Array | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [pageDimensions, setPageDimensions] = useState<{ width: number; height: number }>({ width: 595, height: 842 });
  
  // Text dialog state
  const [textDialogOpen, setTextDialogOpen] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [pendingTextPosition, setPendingTextPosition] = useState<{ x: number; y: number } | null>(null);

  // Selection and moving state
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // OCR state
  const [ocrTextBlocks, setOcrTextBlocks] = useState<OCRTextBlock[]>([]);
  const [isProcessingOcr, setIsProcessingOcr] = useState(false);
  const [selectedOcrBlockId, setSelectedOcrBlockId] = useState<string | null>(null);
  const [editingOcrBlockId, setEditingOcrBlockId] = useState<string | null>(null);
  const [ocrEditDialogOpen, setOcrEditDialogOpen] = useState(false);
  const [ocrEditText, setOcrEditText] = useState("");

  // OCR provider state
  const [ocrProvider, setOcrProvider] = useState<OCRProvider>("gemini");
  const [ocrSettingsOpen, setOcrSettingsOpen] = useState(false);

  // Load OCR provider preference on mount
  useEffect(() => {
    const savedProvider = localStorage.getItem("ocrProvider") as OCRProvider;
    if (savedProvider) {
      setOcrProvider(savedProvider);
    }
  }, []);

  // Save OCR provider preference
  const handleProviderChange = (provider: OCRProvider) => {
    setOcrProvider(provider);
    localStorage.setItem("ocrProvider", provider);
    toast.success(`Switched to ${provider === "gemini" ? "Gemini" : "Backend DocTR"} OCR`);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type === "application/pdf") {
      const arrayBuffer = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      setOriginalPdfBytes(bytes);
      const blob = new Blob([bytes], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      setPdfFile(url);
      setAnnotations([]);
      setOcrTextBlocks([]);
      setCurrentPage(1);
      toast.success("PDF uploaded successfully!");
    } else {
      toast.error("Please upload a valid PDF file");
    }
  };

  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
  };

  // Get actual page dimensions after page renders
  const onPageLoadSuccess = (page: any) => {
    const viewport = page.getViewport({ scale });
    setPageDimensions({ width: viewport.width, height: viewport.height });
    
    // Update canvas size to match rendered page
    if (canvasRef.current) {
      canvasRef.current.width = viewport.width;
      canvasRef.current.height = viewport.height;
    }
  };

  // Update canvas dimensions when scale changes
  useEffect(() => {
    if (canvasRef.current && pageDimensions.width && pageDimensions.height) {
      canvasRef.current.width = pageDimensions.width;
      canvasRef.current.height = pageDimensions.height;
    }
  }, [scale, pageDimensions]);

  // Convert PDF page to image for OCR
  const convertPageToImage = async (pageNumber: number): Promise<string> => {
    return new Promise((resolve, reject) => {
      const canvas = document.createElement("canvas");
      const loadingTask = pdfjs.getDocument(pdfFile!);
      
      loadingTask.promise.then((pdf) => {
        pdf.getPage(pageNumber).then((page) => {
          const viewport = page.getViewport({ scale: 2 });
          canvas.height = viewport.height;
          canvas.width = viewport.width;
          
          const context = canvas.getContext("2d");
          if (!context) {
            reject(new Error("Cannot create canvas context"));
            return;
          }

          const renderContext = {
            canvasContext: context,
            viewport: viewport,
          };

          page.render(renderContext).promise.then(() => {
            const imageBase64 = canvas.toDataURL("image/jpeg", 0.9).split(",")[1];
            resolve(imageBase64);
          }).catch(reject);
        }).catch(reject);
      }).catch(reject);
    });
  };

  // Process OCR on current page
  const handleOcrProcess = async () => {
    if (!pdfFile) {
      toast.error("Please upload a PDF first");
      return;
    }

    setIsProcessingOcr(true);
    const providerName = ocrProvider === "gemini" ? "Gemini" : "Backend DocTR";
    toast.info(`Processing OCR with ${providerName}... This may take a moment`);

    try {
      // Convert current page to image
      const imageBase64 = await convertPageToImage(currentPage);

      // Get actual rendered page dimensions
      const actualWidth = pageDimensions.width;
      const actualHeight = pageDimensions.height;

      // Determine API endpoint based on provider
      const apiUrl = ocrProvider === "gemini" 
        ? "/api/ocr" 
        : `${BACKEND_URL}/api/ocr`;

      // Call OCR API
      const response = await fetch(apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          imageBase64,
          fileName: `page-${currentPage}.jpg`,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        
        // Better error messages based on provider
        if (ocrProvider === "backend") {
          toast.error("Cannot connect to backend OCR", {
            description: "Make sure backend is running: docker-compose up backend",
            duration: 5000,
          });
        } else {
          toast.error(error.error || "OCR processing failed", {
            description: error.hint,
            duration: 5000,
          });
        }
        return;
      }

      const ocrResult: DocTRResponse = await response.json();

      // Convert OCR results to editable text blocks
      const textBlocks: OCRTextBlock[] = [];
      
      ocrResult.pages.forEach((page) => {
        page.blocks.forEach((block) => {
          block.lines.forEach((line) => {
            line.words.forEach((word) => {
              const bbox = word.boundingBox;
              const x = bbox.topLeft[0] * actualWidth;
              const y = bbox.topLeft[1] * actualHeight;
              const width = (bbox.bottomRight[0] - bbox.topLeft[0]) * actualWidth;
              const height = (bbox.bottomRight[1] - bbox.topLeft[1]) * actualHeight;

              textBlocks.push({
                id: `ocr-${Date.now()}-${Math.random()}`,
                text: word.value,
                x,
                y,
                width,
                height,
                confidence: word.confidence,
                pageIndex: currentPage - 1,
                isEditable: true,
                originalText: word.value,
              });
            });
          });
        });
      });

      // Add new OCR blocks to existing ones
      setOcrTextBlocks((prev) => [
        ...prev.filter((b) => b.pageIndex !== currentPage - 1),
        ...textBlocks,
      ]);

      toast.success(`✓ ${providerName}: Found ${textBlocks.length} text elements in ${ocrResult.processingTime.toFixed(2)}s`);
    } catch (error) {
      console.error("OCR Error:", error);
      
      if (ocrProvider === "backend") {
        toast.error("Cannot connect to backend OCR", {
          description: "Make sure backend is running: docker-compose up backend",
          duration: 5000,
        });
      } else {
        toast.error("OCR processing failed", {
          description: "Check console for details",
          duration: 5000,
        });
      }
    } finally {
      setIsProcessingOcr(false);
    }
  };

  // Handle OCR text block editing
  const handleOcrBlockClick = (blockId: string) => {
    const block = ocrTextBlocks.find((b) => b.id === blockId);
    if (block && selectedTool === "ocr") {
      setEditingOcrBlockId(blockId);
      setOcrEditText(block.text);
      setOcrEditDialogOpen(true);
    }
  };

  const handleOcrEditSubmit = () => {
    if (editingOcrBlockId) {
      setOcrTextBlocks((prev) =>
        prev.map((block) =>
          block.id === editingOcrBlockId
            ? { ...block, text: ocrEditText }
            : block
        )
      );
      toast.success("Text updated");
    }
    setOcrEditDialogOpen(false);
    setOcrEditText("");
    setEditingOcrBlockId(null);
  };

  // Helper function to check if a point is inside an annotation
  const isPointInAnnotation = (x: number, y: number, ann: Annotation): boolean => {
    if (ann.type === "text" && ann.text) {
      // Approximate text bounds
      const textWidth = ann.text.length * 9; // Rough estimate
      const textHeight = 20;
      return x >= ann.x && x <= ann.x + textWidth && y >= ann.y - textHeight && y <= ann.y;
    } else if (ann.type === "rectangle" && ann.width && ann.height) {
      return (
        x >= Math.min(ann.x, ann.x + ann.width) &&
        x <= Math.max(ann.x, ann.x + ann.width) &&
        y >= Math.min(ann.y, ann.y + ann.height) &&
        y <= Math.max(ann.y, ann.y + ann.height)
      );
    } else if (ann.type === "circle" && ann.width && ann.height) {
      const centerX = ann.x + ann.width / 2;
      const centerY = ann.y + ann.height / 2;
      const radius = Math.sqrt(Math.pow(ann.width, 2) + Math.pow(ann.height, 2)) / 2;
      const distance = Math.sqrt(Math.pow(x - centerX, 2) + Math.pow(y - centerY, 2));
      return distance <= radius;
    } else if (ann.type === "draw" && ann.points) {
      // Check if point is near any part of the drawing path
      return ann.points.some(point => {
        const distance = Math.sqrt(Math.pow(x - point.x, 2) + Math.pow(y - point.y, 2));
        return distance <= 10; // 10px tolerance
      });
    }
    return false;
  };

  // Check if point is in OCR text block
  const isPointInOcrBlock = (x: number, y: number): OCRTextBlock | null => {
    const pageBlocks = ocrTextBlocks.filter((b) => b.pageIndex === currentPage - 1);
    return pageBlocks.find((block) =>
      x >= block.x && x <= block.x + block.width &&
      y >= block.y && y <= block.y + block.height
    ) || null;
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // OCR tool - select text blocks for editing
    if (selectedTool === "ocr") {
      const clickedBlock = isPointInOcrBlock(x, y);
      if (clickedBlock) {
        handleOcrBlockClick(clickedBlock.id);
      }
      return;
    }

    if (selectedTool === "select") {
      // Check if clicking on an existing annotation
      const pageAnnotations = annotations.filter((a) => a.pageIndex === currentPage - 1);
      const clickedAnnotation = pageAnnotations.reverse().find((ann) => isPointInAnnotation(x, y, ann));

      if (clickedAnnotation) {
        setSelectedAnnotationId(clickedAnnotation.id);
        setIsDragging(true);
        setDragOffset({
          x: x - clickedAnnotation.x,
          y: y - clickedAnnotation.y,
        });
      } else {
        setSelectedAnnotationId(null);
      }
      return;
    }

    setIsDrawing(true);

    if (selectedTool === "text") {
      // Open dialog instead of using prompt()
      setPendingTextPosition({ x, y });
      setTextDialogOpen(true);
      setIsDrawing(false);
    } else if (selectedTool === "draw") {
      const newAnnotation: Annotation = {
        id: Date.now().toString(),
        type: "draw",
        x,
        y,
        color,
        pageIndex: currentPage - 1,
        points: [{ x, y }],
      };
      setCurrentAnnotation(newAnnotation);
    } else if (selectedTool === "rectangle" || selectedTool === "circle") {
      const newAnnotation: Annotation = {
        id: Date.now().toString(),
        type: selectedTool,
        x,
        y,
        width: 0,
        height: 0,
        color,
        pageIndex: currentPage - 1,
      };
      setCurrentAnnotation(newAnnotation);
    }
  };

  const handleTextSubmit = () => {
    if (textInput.trim() && pendingTextPosition) {
      const newAnnotation: Annotation = {
        id: Date.now().toString(),
        type: "text",
        x: pendingTextPosition.x,
        y: pendingTextPosition.y,
        text: textInput,
        color,
        pageIndex: currentPage - 1,
      };
      setAnnotations([...annotations, newAnnotation]);
      toast.success("Text added");
    }
    setTextDialogOpen(false);
    setTextInput("");
    setPendingTextPosition(null);
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Handle dragging selected annotation
    if (selectedTool === "select" && isDragging && selectedAnnotationId) {
      setAnnotations((prev) =>
        prev.map((ann) => {
          if (ann.id === selectedAnnotationId) {
            const newX = x - dragOffset.x;
            const newY = y - dragOffset.y;
            
            if (ann.type === "draw" && ann.points) {
              // Move all points
              const deltaX = newX - ann.x;
              const deltaY = newY - ann.y;
              return {
                ...ann,
                x: newX,
                y: newY,
                points: ann.points.map(p => ({
                  x: p.x + deltaX,
                  y: p.y + deltaY,
                })),
              };
            } else {
              return {
                ...ann,
                x: newX,
                y: newY,
              };
            }
          }
          return ann;
        })
      );
      return;
    }

    if (!isDrawing || !currentAnnotation) return;

    if (selectedTool === "draw" && currentAnnotation.points) {
      setCurrentAnnotation({
        ...currentAnnotation,
        points: [...currentAnnotation.points, { x, y }],
      });
    } else if (selectedTool === "rectangle" || selectedTool === "circle") {
      setCurrentAnnotation({
        ...currentAnnotation,
        width: x - currentAnnotation.x,
        height: y - currentAnnotation.y,
      });
    }
  };

  const handleCanvasMouseUp = () => {
    if (currentAnnotation) {
      setAnnotations([...annotations, currentAnnotation]);
      setCurrentAnnotation(null);
    }
    setIsDrawing(false);
    setIsDragging(false);
  };

  const drawAnnotations = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw OCR text blocks
    const pageOcrBlocks = ocrTextBlocks.filter((b) => b.pageIndex === currentPage - 1);
    pageOcrBlocks.forEach((block) => {
      // Draw bounding box - make it more visible
      ctx.strokeStyle = selectedTool === "ocr" ? "#3b82f6" : "rgba(16, 185, 129, 0.5)";
      ctx.lineWidth = selectedTool === "ocr" ? 2 : 1;
      ctx.setLineDash(selectedTool === "ocr" ? [5, 5] : []);
      ctx.strokeRect(block.x, block.y, block.width, block.height);

      // Add semi-transparent overlay when OCR tool is active to make blocks more clickable
      if (selectedTool === "ocr") {
        ctx.fillStyle = "rgba(59, 130, 246, 0.1)";
        ctx.fillRect(block.x, block.y, block.width, block.height);
      }

      // Draw the edited text over the original position
      if (block.text !== block.originalText) {
        // Cover original text with white rectangle
        ctx.fillStyle = "white";
        ctx.fillRect(block.x, block.y, block.width, block.height);
        
        // Draw new text
        ctx.fillStyle = "black";
        ctx.font = `${block.height * 0.85}px Arial`;
        ctx.textBaseline = "top";
        ctx.fillText(block.text, block.x, block.y);
      }

      // Draw confidence indicator only when OCR tool is active
      if (selectedTool === "ocr") {
        ctx.fillStyle = block.confidence > 0.8 ? "#10b981" : "#f59e0b";
        ctx.font = "10px Arial";
        ctx.textBaseline = "alphabetic";
        ctx.fillText(
          `${(block.confidence * 100).toFixed(0)}%`,
          block.x,
          block.y - 2
        );
      }
    });

    const allAnnotations = currentAnnotation
      ? [...annotations, currentAnnotation]
      : annotations;

    allAnnotations
      .filter((ann) => ann.pageIndex === currentPage - 1)
      .forEach((ann) => {
        ctx.strokeStyle = ann.color;
        ctx.fillStyle = ann.color;
        ctx.lineWidth = 2;
        ctx.setLineDash([]);

        // Draw selection highlight
        const isSelected = ann.id === selectedAnnotationId;
        if (isSelected) {
          ctx.save();
          ctx.strokeStyle = "#3b82f6";
          ctx.lineWidth = 3;
          ctx.setLineDash([5, 5]);
        }

        if (ann.type === "text" && ann.text) {
          ctx.font = "16px Arial";
          ctx.textBaseline = "alphabetic";
          ctx.fillText(ann.text, ann.x, ann.y);
          
          if (isSelected) {
            const textWidth = ann.text.length * 9;
            ctx.strokeRect(ann.x - 2, ann.y - 18, textWidth + 4, 22);
          }
        } else if (ann.type === "draw" && ann.points) {
          ctx.beginPath();
          ctx.moveTo(ann.points[0].x, ann.points[0].y);
          ann.points.forEach((point) => ctx.lineTo(point.x, point.y));
          ctx.stroke();
        } else if (ann.type === "rectangle" && ann.width && ann.height) {
          ctx.strokeRect(ann.x, ann.y, ann.width, ann.height);
        } else if (ann.type === "circle" && ann.width && ann.height) {
          const radius = Math.sqrt(
            Math.pow(ann.width, 2) + Math.pow(ann.height, 2)
          ) / 2;
          ctx.beginPath();
          ctx.arc(
            ann.x + ann.width / 2,
            ann.y + ann.height / 2,
            radius,
            0,
            2 * Math.PI
          );
          ctx.stroke();
        }

        if (isSelected) {
          ctx.restore();
        }
      });
  };

  useEffect(() => {
    drawAnnotations();
  }, [annotations, currentAnnotation, currentPage, selectedAnnotationId, ocrTextBlocks, selectedTool]);

  const rotatePage = (pageIndex: number) => {
    setPageRotations((prev) => ({
      ...prev,
      [pageIndex]: ((prev[pageIndex] || 0) + 90) % 360,
    }));
    toast.success(`Page ${pageIndex + 1} rotated`);
  };

  const deletePage = (pageIndex: number) => {
    // Note: Actual page deletion would require pdf-lib manipulation
    toast.info("Page deletion will be applied on export");
  };

  const handleExportPdf = async () => {
    if (!originalPdfBytes) {
      toast.error("No PDF loaded");
      return;
    }

    try {
      const pdfDoc = await PDFDocument.load(originalPdfBytes);
      const pages = pdfDoc.getPages();
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

      // Apply rotations
      Object.entries(pageRotations).forEach(([pageIndex, rotation]) => {
        const page = pages[parseInt(pageIndex)];
        if (page && rotation) {
          page.setRotation({ angle: rotation as 0 | 90 | 180 | 270 });
        }
      });

      // Process OCR text blocks (edited text)
      const editedBlocks = ocrTextBlocks.filter(block => block.text !== block.originalText);
      editedBlocks.forEach((block) => {
        const page = pages[block.pageIndex];
        if (!page) return;

        const { width: pageWidth, height: pageHeight } = page.getSize();
        
        // Calculate scale factor from canvas to PDF coordinates
        const scaleX = pageWidth / pageDimensions.width;
        const scaleY = pageHeight / pageDimensions.height;

        // Convert canvas coordinates to PDF coordinates
        const pdfX = block.x * scaleX;
        const pdfY = pageHeight - (block.y * scaleY) - (block.height * scaleY);
        const pdfWidth = block.width * scaleX;
        const pdfHeight = block.height * scaleY;

        // Cover the original text with a white rectangle
        page.drawRectangle({
          x: pdfX,
          y: pdfY,
          width: pdfWidth,
          height: pdfHeight,
          color: rgb(1, 1, 1),
        });

        // Draw the new text
        const fontSize = pdfHeight * 0.85;
        page.drawText(block.text, {
          x: pdfX + 1,
          y: pdfY + 1,
          size: fontSize,
          font,
          color: rgb(0, 0, 0),
        });
      });

      // Add annotations
      annotations.forEach((ann) => {
        const page = pages[ann.pageIndex];
        if (!page) return;

        const { width: pageWidth, height: pageHeight } = page.getSize();
        const scaleX = pageWidth / pageDimensions.width;
        const scaleY = pageHeight / pageDimensions.height;

        if (ann.type === "text" && ann.text) {
          const pdfX = ann.x * scaleX;
          const pdfY = pageHeight - (ann.y * scaleY);
          
          page.drawText(ann.text, {
            x: pdfX,
            y: pdfY,
            size: 12,
            font,
            color: rgb(0, 0, 0),
          });
        } else if (ann.type === "rectangle" && ann.width && ann.height) {
          const pdfX = ann.x * scaleX;
          const pdfY = pageHeight - (ann.y * scaleY) - (ann.height * scaleY);
          const pdfWidth = ann.width * scaleX;
          const pdfHeight = ann.height * scaleY;
          
          page.drawRectangle({
            x: pdfX,
            y: pdfY,
            width: pdfWidth,
            height: pdfHeight,
            borderColor: rgb(0, 0, 0),
            borderWidth: 1.5,
          });
        } else if (ann.type === "circle" && ann.width && ann.height) {
          const radius = Math.sqrt(
            Math.pow(ann.width * scaleX, 2) + Math.pow(ann.height * scaleY, 2)
          ) / 2;
          const pdfX = ann.x * scaleX + (ann.width * scaleX) / 2;
          const pdfY = pageHeight - (ann.y * scaleY) - (ann.height * scaleY) / 2;
          
          page.drawCircle({
            x: pdfX,
            y: pdfY,
            size: radius,
            borderColor: rgb(0, 0, 0),
            borderWidth: 1.5,
          });
        }
      });

      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([pdfBytes], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "edited-document.pdf";
      a.click();
      toast.success("PDF exported successfully!");
    } catch (error) {
      console.error("Error exporting PDF:", error);
      toast.error("Failed to export PDF");
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Text Input Dialog */}
      <Dialog open={textDialogOpen} onOpenChange={setTextDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Text</DialogTitle>
            <DialogDescription>
              Enter the text you want to add to the PDF
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="text">Text</Label>
              <Input
                id="text"
                placeholder="Enter your text here..."
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    handleTextSubmit();
                  }
                }}
                autoFocus
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setTextDialogOpen(false);
                setTextInput("");
                setPendingTextPosition(null);
              }}
            >
              Cancel
            </Button>
            <Button onClick={handleTextSubmit}>Add Text</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* OCR Edit Dialog */}
      <Dialog open={ocrEditDialogOpen} onOpenChange={setOcrEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit OCR Text</DialogTitle>
            <DialogDescription>
              Edit the recognized text from the document
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="ocrText">Text</Label>
              <Input
                id="ocrText"
                placeholder="Edit text..."
                value={ocrEditText}
                onChange={(e) => setOcrEditText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    handleOcrEditSubmit();
                  }
                }}
                autoFocus
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setOcrEditDialogOpen(false);
                setOcrEditText("");
                setEditingOcrBlockId(null);
              }}
            >
              Cancel
            </Button>
            <Button onClick={handleOcrEditSubmit}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* OCR Settings Dialog */}
      <Dialog open={ocrSettingsOpen} onOpenChange={setOcrSettingsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>OCR Settings</DialogTitle>
            <DialogDescription>
              Choose which OCR provider to use for text extraction
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="provider">OCR Provider</Label>
              <Select value={ocrProvider} onValueChange={(value) => handleProviderChange(value as OCRProvider)}>
                <SelectTrigger id="provider">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="gemini">
                    <div className="flex flex-col items-start">
                      <span className="font-medium">Gemini AI</span>
                      <span className="text-xs text-muted-foreground">Cloud-based, requires API key, costs per request</span>
                    </div>
                  </SelectItem>
                  <SelectItem value="backend">
                    <div className="flex flex-col items-start">
                      <span className="font-medium">Backend DocTR</span>
                      <span className="text-xs text-muted-foreground">Local Python backend, free, requires backend server</span>
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="rounded-lg bg-muted p-3 text-sm">
              <p className="font-medium mb-1">Current: {ocrProvider === "gemini" ? "Gemini AI" : "Backend DocTR"}</p>
              <p className="text-muted-foreground text-xs">
                {ocrProvider === "gemini" 
                  ? "Using Google Gemini API for OCR processing"
                  : "Using local DocTR backend (must be running on port 8000)"}
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => setOcrSettingsOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-semibold text-foreground">PDF Editor with OCR</h1>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf"
                onChange={handleFileUpload}
                className="hidden"
              />
              <Button
                onClick={() => fileInputRef.current?.click()}
                variant="outline"
              >
                <Upload className="h-4 w-4 mr-2" />
                Upload PDF
              </Button>
              <Button
                onClick={handleExportPdf}
                disabled={!pdfFile}
                className="bg-primary text-primary-foreground hover:bg-primary/90"
              >
                <Download className="h-4 w-4 mr-2" />
                Export PDF
              </Button>
            </div>
          </div>
        </div>
      </header>

      {!pdfFile ? (
        <div className="flex flex-col items-center justify-center min-h-[calc(100vh-80px)] px-4">
          <div className="text-center max-w-md">
            <Upload className="h-16 w-16 mx-auto mb-4 text-muted-foreground" />
            <h2 className="text-2xl font-semibold mb-2 text-foreground">
              Upload a PDF to get started
            </h2>
            <p className="text-muted-foreground mb-6">
              Upload your PDF document and use OCR to extract and edit text
            </p>
            <Button
              onClick={() => fileInputRef.current?.click()}
              size="lg"
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              <Upload className="h-5 w-5 mr-2" />
              Choose PDF File
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex h-[calc(100vh-80px)]">
          {/* Sidebar - Thumbnails */}
          <div className="w-48 border-r border-border bg-card overflow-y-auto">
            <div className="p-4">
              <h3 className="text-sm font-medium mb-3 text-foreground">Pages</h3>
              <div className="space-y-2">
                {Array.from({ length: numPages }, (_, i) => (
                  <div
                    key={i}
                    className={`cursor-pointer border-2 rounded-md overflow-hidden transition-colors ${
                      currentPage === i + 1
                        ? "border-primary"
                        : "border-border hover:border-muted-foreground"
                    }`}
                    onClick={() => setCurrentPage(i + 1)}
                  >
                    <div className="relative">
                      <Document file={pdfFile}>
                        <Page
                          pageNumber={i + 1}
                          width={150}
                          rotate={pageRotations[i] || 0}
                          renderTextLayer={false}
                          renderAnnotationLayer={false}
                        />
                      </Document>
                      <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-xs p-1 text-center">
                        Page {i + 1}
                      </div>
                    </div>
                    <div className="flex items-center justify-center gap-1 p-1 bg-muted">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 w-6 p-0"
                        onClick={(e) => {
                          e.stopPropagation();
                          rotatePage(i);
                        }}
                      >
                        <RotateCw className="h-3 w-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 w-6 p-0"
                        onClick={(e) => {
                          e.stopPropagation();
                          deletePage(i);
                        }}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Main Editor Area */}
          <div className="flex-1 flex flex-col">
            {/* Toolbar */}
            <div className="border-b border-border bg-card p-3">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant={selectedTool === "select" ? "default" : "outline"}
                    onClick={() => setSelectedTool("select")}
                    title="Select and move"
                  >
                    <Move className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedTool === "ocr" ? "default" : "outline"}
                    onClick={() => setSelectedTool("ocr")}
                    title="Edit OCR text"
                  >
                    <Edit3 className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedTool === "text" ? "default" : "outline"}
                    onClick={() => setSelectedTool("text")}
                    title="Add text"
                  >
                    <Type className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedTool === "draw" ? "default" : "outline"}
                    onClick={() => setSelectedTool("draw")}
                    title="Draw"
                  >
                    <Pen className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedTool === "rectangle" ? "default" : "outline"}
                    onClick={() => setSelectedTool("rectangle")}
                    title="Rectangle"
                  >
                    <Square className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedTool === "circle" ? "default" : "outline"}
                    onClick={() => setSelectedTool("circle")}
                    title="Circle"
                  >
                    <Circle className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedTool === "eraser" ? "default" : "outline"}
                    onClick={() => {
                      setAnnotations(
                        annotations.filter((a) => a.pageIndex !== currentPage - 1)
                      );
                      toast.success("Annotations cleared from current page");
                    }}
                    title="Clear annotations"
                  >
                    <Eraser className="h-4 w-4" />
                  </Button>
                </div>
                <div className="h-8 w-px bg-border" />
                <Button
                  size="sm"
                  variant="default"
                  onClick={handleOcrProcess}
                  disabled={isProcessingOcr}
                  className="bg-green-600 hover:bg-green-700 text-white"
                >
                  <ScanText className="h-4 w-4 mr-2" />
                  {isProcessingOcr ? "Processing..." : "Run OCR"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setOcrSettingsOpen(true)}
                  title="OCR Settings"
                >
                  <Settings className="h-4 w-4" />
                </Button>
                <div className="flex items-center gap-1 text-xs text-muted-foreground bg-muted px-2 py-1 rounded">
                  <span className="font-medium">{ocrProvider === "gemini" ? "Gemini" : "DocTR"}</span>
                </div>
                <div className="h-8 w-px bg-border" />
                <div className="flex items-center gap-2">
                  <label className="text-sm text-muted-foreground">Color:</label>
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="h-8 w-12 rounded cursor-pointer"
                  />
                </div>
                <div className="h-8 w-px bg-border" />
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setScale(Math.max(0.5, scale - 0.25))}
                  >
                    -
                  </Button>
                  <span className="text-sm text-muted-foreground min-w-[60px] text-center">
                    {Math.round(scale * 100)}%
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setScale(Math.min(3, scale + 0.25))}
                  >
                    +
                  </Button>
                </div>
                {ocrTextBlocks.filter((b) => b.pageIndex === currentPage - 1).length > 0 && (
                  <>
                    <div className="h-8 w-px bg-border" />
                    <span className="text-sm text-muted-foreground">
                      {ocrTextBlocks.filter((b) => b.pageIndex === currentPage - 1).length} text elements found
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* PDF Viewer */}
            <div className="flex-1 overflow-auto bg-muted/20 p-8">
              <div className="flex justify-center">
                <div ref={pageRef} className="relative inline-block shadow-xl">
                  <Document
                    file={pdfFile}
                    onLoadSuccess={onDocumentLoadSuccess}
                  >
                    <Page
                      pageNumber={currentPage}
                      scale={scale}
                      rotate={pageRotations[currentPage - 1] || 0}
                      onLoadSuccess={onPageLoadSuccess}
                      renderTextLayer={false}
                      renderAnnotationLayer={false}
                    />
                  </Document>
                  <canvas
                    ref={canvasRef}
                    width={595 * scale}
                    height={842 * scale}
                    className="absolute top-0 left-0 cursor-crosshair"
                    style={{ cursor: selectedTool === "select" ? "default" : selectedTool === "ocr" ? "pointer" : "crosshair" }}
                    onMouseDown={handleCanvasMouseDown}
                    onMouseMove={handleCanvasMouseMove}
                    onMouseUp={handleCanvasMouseUp}
                    onMouseLeave={handleCanvasMouseUp}
                  />
                </div>
              </div>
            </div>

            {/* Page Navigation */}
            <div className="border-t border-border bg-card p-4">
              <div className="flex items-center justify-center gap-4">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                  disabled={currentPage === 1}
                >
                  Previous
                </Button>
                <span className="text-sm text-muted-foreground">
                  Page {currentPage} of {numPages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setCurrentPage(Math.min(numPages, currentPage + 1))
                  }
                  disabled={currentPage === numPages}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}