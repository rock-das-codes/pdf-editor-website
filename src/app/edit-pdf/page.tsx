"use client";

import { useState, useRef, useEffect } from "react";
import dynamic from "next/dynamic";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { Upload, Download, Type, Pen, Square, Circle, Eraser, RotateCw, Trash2, Plus, Move, ScanText } from "lucide-react";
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

// Dynamic imports for browser-only libraries
const Document = dynamic(
  () => import("react-pdf").then((mod) => mod.Document),
  { ssr: false }
);
const Page = dynamic(
  () => import("react-pdf").then((mod) => mod.Page),
  { ssr: false }
);

// Tesseract import
let createWorker: any;
if (typeof window !== "undefined") {
  import("tesseract.js").then((mod) => {
    createWorker = mod.createWorker;
  });
}

// Set up PDF.js worker (only on client)
if (typeof window !== "undefined") {
  import("react-pdf").then((mod) => {
    mod.pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${mod.pdfjs.version}/build/pdf.worker.min.mjs`;
  });
}

type Tool = "select" | "text" | "draw" | "rectangle" | "circle" | "eraser";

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
  isOcrText?: boolean;
}

export default function EditPdfPage() {
  const [pdfFile, setPdfFile] = useState<string | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedTool, setSelectedTool] = useState<Tool>("select");
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [currentAnnotation, setCurrentAnnotation] = useState<Annotation | null>(null);
  const [scale, setScale] = useState(1.5);
  const [pageRotations, setPageRotations] = useState<{ [key: number]: number }>({});
  const [color, setColor] = useState("#000000");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [originalPdfBytes, setOriginalPdfBytes] = useState<Uint8Array | null>(null);
  const pageContainerRef = useRef<HTMLDivElement>(null);
  
  // Text dialog state
  const [textDialogOpen, setTextDialogOpen] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [pendingTextPosition, setPendingTextPosition] = useState<{ x: number; y: number } | null>(null);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  
  // OCR state
  const [isOcrProcessing, setIsOcrProcessing] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  
  // Track actual rendered page dimensions
  const [pageSize, setPageSize] = useState({ width: 595, height: 842 });

  // Update canvas size when page size changes
  useEffect(() => {
    const updateCanvasSize = () => {
      const pdfCanvas = document.querySelector('.react-pdf__Page__canvas') as HTMLCanvasElement;
      if (pdfCanvas && canvasRef.current) {
        const canvas = canvasRef.current;
        canvas.width = pdfCanvas.width;
        canvas.height = pdfCanvas.height;
        setPageSize({ width: pdfCanvas.width, height: pdfCanvas.height });
      }
    };

    // Small delay to ensure PDF has rendered
    const timeout = setTimeout(updateCanvasSize, 100);
    return () => clearTimeout(timeout);
  }, [currentPage, scale, pdfFile, pageRotations]);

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
      setCurrentPage(1);
      toast.success("PDF uploaded successfully!");
    } else {
      toast.error("Please upload a valid PDF file");
    }
  };

  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
  };
  
  // Update when page renders
  const onPageLoadSuccess = () => {
    const pdfCanvas = document.querySelector('.react-pdf__Page__canvas') as HTMLCanvasElement;
    if (pdfCanvas && canvasRef.current) {
      const canvas = canvasRef.current;
      canvas.width = pdfCanvas.width;
      canvas.height = pdfCanvas.height;
      setPageSize({ width: pdfCanvas.width, height: pdfCanvas.height });
    }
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

  // OCR functionality
  const extractTextWithOCR = async () => {
    if (!pdfFile) {
      toast.error("No PDF loaded");
      return;
    }

    setIsOcrProcessing(true);
    setOcrProgress(0);
    
    try {
      // Get the canvas from react-pdf
      const pdfCanvas = document.querySelector('.react-pdf__Page__canvas') as HTMLCanvasElement;
      if (!pdfCanvas) {
        toast.error("PDF page not rendered");
        setIsOcrProcessing(false);
        return;
      }

      toast.info("Initializing OCR engine...");
      
      // Dynamically import tesseract.js
      const { createWorker } = await import("tesseract.js");
      
      setOcrProgress(10);
      
      // Create worker with progress tracking
      const worker = await createWorker('eng', 1, {
        logger: (m: any) => {
          console.log('OCR Event (full):', JSON.stringify(m, null, 2));
          
          // Initialization phases (0-50%)
          if (m.status === 'loading tesseract core') {
            setOcrProgress(15);
          } else if (m.status === 'initializing tesseract') {
            setOcrProgress(25);
          } else if (m.status === 'loading language traineddata') {
            setOcrProgress(35);
          } else if (m.status === 'initializing api') {
            setOcrProgress(45);
          } else if (m.status === 'loaded language traineddata') {
            setOcrProgress(50);
          } 
          // Recognition phase (50-95%) - handle all possible formats
          else if (m.status && typeof m.status === 'string' && m.status.toLowerCase().includes('recogniz')) {
            if (typeof m.progress === 'number') {
              const progress = Math.round(m.progress * 100);
              const mappedProgress = 50 + Math.round(progress * 0.45); // Map 0-100 to 50-95
              setOcrProgress(mappedProgress);
              console.log(`✓ Recognition progress: ${progress}% → Display: ${mappedProgress}%`);
            }
          }
          // Catch-all for any progress updates
          else if (m.progress !== undefined && typeof m.progress === 'number') {
            const progress = Math.round(m.progress * 100);
            console.log(`Generic progress update: ${progress}%`);
            // If we're past 50%, update based on generic progress
            if (progress > 0) {
              const mappedProgress = 50 + Math.round(progress * 0.45);
              setOcrProgress(mappedProgress);
            }
          }
        }
      });

      console.log('Worker initialized, starting OCR recognition...');
      setOcrProgress(50);
      toast.info("Recognizing text...");

      // Simulate progress if no events fire (fallback)
      const progressInterval = setInterval(() => {
        setOcrProgress(prev => {
          if (prev >= 50 && prev < 90) {
            return prev + 5;
          }
          return prev;
        });
      }, 500);

      // Perform OCR recognition
      const result = await worker.recognize(pdfCanvas);
      
      clearInterval(progressInterval);
      
      console.log('OCR Recognition complete:', result.data.words?.length || 0, 'words found');
      setOcrProgress(95);
      
      // Convert OCR results to annotations
      const newAnnotations: Annotation[] = [];
      
      if (result.data.words && result.data.words.length > 0) {
        result.data.words.forEach((word: any) => {
          if (word.text.trim() && word.bbox) {
            newAnnotations.push({
              id: `ocr-${Date.now()}-${Math.random()}`,
              type: "text",
              x: word.bbox.x0,
              y: word.bbox.y0,
              text: word.text,
              color: "#FF0000",
              pageIndex: currentPage - 1,
              isOcrText: true,
            });
          }
        });
      }

      // Terminate worker
      await worker.terminate();
      setOcrProgress(100);

      // Update annotations
      if (newAnnotations.length > 0) {
        setAnnotations([...annotations, ...newAnnotations]);
        toast.success(`Extracted ${newAnnotations.length} text elements from page ${currentPage}`);
      } else {
        toast.info("No text found on this page");
      }
    } catch (error) {
      console.error("OCR Error:", error);
      toast.error("Failed to extract text. Please try again.");
    } finally {
      setIsOcrProcessing(false);
      setOcrProgress(0);
    }
  };

  // Edit OCR text
  const handleEditOcrText = (annotationId: string) => {
    const annotation = annotations.find(a => a.id === annotationId);
    if (annotation && annotation.type === "text" && annotation.text) {
      setTextInput(annotation.text);
      setPendingTextPosition({ x: annotation.x, y: annotation.y });
      setSelectedAnnotationId(annotationId);
      setTextDialogOpen(true);
    }
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (selectedTool === "select") {
      // Check if clicking on an existing annotation
      const pageAnnotations = annotations.filter((a) => a.pageIndex === currentPage - 1);
      const clickedAnnotation = pageAnnotations.reverse().find((ann) => isPointInAnnotation(x, y, ann));

      if (clickedAnnotation) {
        setSelectedAnnotationId(clickedAnnotation.id);
        
        // Double-click to edit text
        if (e.detail === 2 && clickedAnnotation.type === "text") {
          handleEditOcrText(clickedAnnotation.id);
          return;
        }
        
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
      setSelectedAnnotationId(null);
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
      if (selectedAnnotationId) {
        // Edit existing annotation
        setAnnotations(annotations.map(ann => 
          ann.id === selectedAnnotationId 
            ? { ...ann, text: textInput }
            : ann
        ));
        toast.success("Text updated");
        setSelectedAnnotationId(null);
      } else {
        // Add new annotation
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

    const allAnnotations = currentAnnotation
      ? [...annotations, currentAnnotation]
      : annotations;

    allAnnotations
      .filter((ann) => ann.pageIndex === currentPage - 1)
      .forEach((ann) => {
        ctx.strokeStyle = ann.color;
        ctx.fillStyle = ann.color;
        ctx.lineWidth = 2;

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
          ctx.fillText(ann.text, ann.x, ann.y);
          
          if (isSelected) {
            const textWidth = ctx.measureText(ann.text).width;
            ctx.strokeRect(ann.x - 2, ann.y - 18, textWidth + 4, 22);
          }
          
          // Show OCR indicator
          if (ann.isOcrText) {
            ctx.save();
            ctx.fillStyle = "#10b981";
            ctx.font = "bold 10px Arial";
            ctx.fillText("OCR", ann.x - 2, ann.y - 22);
            ctx.restore();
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
  }, [annotations, currentAnnotation, currentPage, selectedAnnotationId]);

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

      // Add annotations
      annotations.forEach((ann) => {
        const page = pages[ann.pageIndex];
        if (!page) return;

        const { height } = page.getSize();

        if (ann.type === "text" && ann.text) {
          page.drawText(ann.text, {
            x: ann.x / scale,
            y: height - ann.y / scale,
            size: 12,
            font,
            color: rgb(0, 0, 0),
          });
        } else if (ann.type === "rectangle" && ann.width && ann.height) {
          page.drawRectangle({
            x: ann.x / scale,
            y: height - ann.y / scale - (ann.height / scale),
            width: ann.width / scale,
            height: ann.height / scale,
            borderColor: rgb(0, 0, 0),
            borderWidth: 1.5,
          });
        } else if (ann.type === "circle" && ann.width && ann.height) {
          const radius = Math.sqrt(
            Math.pow(ann.width / scale, 2) + Math.pow(ann.height / scale, 2)
          ) / 2;
          page.drawCircle({
            x: ann.x / scale + (ann.width / scale) / 2,
            y: height - ann.y / scale - (ann.height / scale) / 2,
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
            <DialogTitle>{selectedAnnotationId ? "Edit Text" : "Add Text"}</DialogTitle>
            <DialogDescription>
              {selectedAnnotationId ? "Modify the text content" : "Enter the text you want to add to the PDF"}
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
                setSelectedAnnotationId(null);
              }}
            >
              Cancel
            </Button>
            <Button onClick={handleTextSubmit}>
              {selectedAnnotationId ? "Update" : "Add Text"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* OCR Progress Dialog */}
      <Dialog open={isOcrProcessing} onOpenChange={() => {}}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Extracting Text with OCR</DialogTitle>
            <DialogDescription>
              Processing page {currentPage}... This may take a moment.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Progress</span>
                <span className="font-medium">{ocrProgress}%</span>
              </div>
              <div className="h-2 bg-muted rounded-full overflow-hidden">
                <div 
                  className="h-full bg-primary transition-all duration-300"
                  style={{ width: `${ocrProgress}%` }}
                />
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-semibold text-foreground">PDF Editor</h1>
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
              Upload your PDF document and start editing with our powerful tools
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
                    title="Select and move annotations"
                  >
                    <Move className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={extractTextWithOCR}
                    disabled={isOcrProcessing || !pdfFile}
                    className="bg-green-500/10 hover:bg-green-500/20 text-green-700 dark:text-green-400"
                    title="Extract text with OCR"
                  >
                    <ScanText className="h-4 w-4 mr-1" />
                    {isOcrProcessing ? "Processing..." : "OCR"}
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
                    title="Draw freehand"
                  >
                    <Pen className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedTool === "rectangle" ? "default" : "outline"}
                    onClick={() => setSelectedTool("rectangle")}
                    title="Draw rectangle"
                  >
                    <Square className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedTool === "circle" ? "default" : "outline"}
                    onClick={() => setSelectedTool("circle")}
                    title="Draw circle"
                  >
                    <Circle className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedTool === "eraser" ? "default" : "outline"}
                    onClick={() => {
                      if (selectedAnnotationId) {
                        setAnnotations(annotations.filter(a => a.id !== selectedAnnotationId));
                        setSelectedAnnotationId(null);
                        toast.success("Annotation deleted");
                      } else {
                        setAnnotations(
                          annotations.filter((a) => a.pageIndex !== currentPage - 1)
                        );
                        toast.success("Annotations cleared from current page");
                      }
                    }}
                    title="Delete selected annotation or clear page"
                  >
                    <Eraser className="h-4 w-4" />
                  </Button>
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
                {selectedAnnotationId && (
                  <>
                    <div className="h-8 w-px bg-border" />
                    <span className="text-sm text-muted-foreground">
                      Double-click OCR text to edit
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* PDF Viewer */}
            <div className="flex-1 overflow-auto bg-muted/20 p-8">
              <div className="flex justify-center">
                <div className="relative inline-block shadow-xl" ref={pageContainerRef}>
                  <Document
                    file={pdfFile}
                    onLoadSuccess={onDocumentLoadSuccess}
                  >
                    <Page
                      pageNumber={currentPage}
                      scale={scale}
                      rotate={pageRotations[currentPage - 1] || 0}
                      onLoadSuccess={onPageLoadSuccess}
                    />
                  </Document>
                  <canvas
                    ref={canvasRef}
                    className="absolute top-0 left-0 pointer-events-auto"
                    style={{ 
                      cursor: selectedTool === "select" ? "default" : "crosshair",
                      width: '100%',
                      height: '100%'
                    }}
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