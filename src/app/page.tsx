import Link from "next/link";
import { FileEdit, Type, Pen, RotateCw, Download, Upload, Square } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/20">
      {/* Hero Section */}
      <div className="container mx-auto px-4 py-20">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center justify-center p-2 bg-primary/10 rounded-full mb-6">
            <FileEdit className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-5xl md:text-6xl font-bold tracking-tight text-foreground mb-6">
            Edit PDFs Online
            <span className="block text-primary mt-2">Fast & Free</span>
          </h1>
          <p className="text-xl text-muted-foreground mb-8 max-w-2xl mx-auto">
            Professional PDF editing tools right in your browser. Add text, draw, annotate, and manage pages without installing any software.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link href="/edit-pdf">
              <Button size="lg" className="text-lg px-8 py-6 h-auto">
                <Upload className="h-5 w-5 mr-2" />
                Start Editing
              </Button>
            </Link>
            <Link href="/edit-pdf">
              <Button size="lg" variant="outline" className="text-lg px-8 py-6 h-auto">
                Learn More
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Features Section */}
      <div className="container mx-auto px-4 py-16">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl font-bold text-center mb-12 text-foreground">
            Powerful Features
          </h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {/* Feature 1 */}
            <div className="bg-card border border-border rounded-lg p-6 hover:shadow-lg transition-shadow">
              <div className="h-12 w-12 bg-primary/10 rounded-lg flex items-center justify-center mb-4">
                <Type className="h-6 w-6 text-primary" />
              </div>
              <h3 className="text-xl font-semibold mb-2 text-foreground">Add Text</h3>
              <p className="text-muted-foreground">
                Insert custom text anywhere on your PDF pages with full formatting control.
              </p>
            </div>

            {/* Feature 2 */}
            <div className="bg-card border border-border rounded-lg p-6 hover:shadow-lg transition-shadow">
              <div className="h-12 w-12 bg-primary/10 rounded-lg flex items-center justify-center mb-4">
                <Pen className="h-6 w-6 text-primary" />
              </div>
              <h3 className="text-xl font-semibold mb-2 text-foreground">Draw & Annotate</h3>
              <p className="text-muted-foreground">
                Draw freehand, add shapes, and highlight important sections with ease.
              </p>
            </div>

            {/* Feature 3 */}
            <div className="bg-card border border-border rounded-lg p-6 hover:shadow-lg transition-shadow">
              <div className="h-12 w-12 bg-primary/10 rounded-lg flex items-center justify-center mb-4">
                <Square className="h-6 w-6 text-primary" />
              </div>
              <h3 className="text-xl font-semibold mb-2 text-foreground">Shapes & Graphics</h3>
              <p className="text-muted-foreground">
                Add rectangles, circles, and other shapes to emphasize content.
              </p>
            </div>

            {/* Feature 4 */}
            <div className="bg-card border border-border rounded-lg p-6 hover:shadow-lg transition-shadow">
              <div className="h-12 w-12 bg-primary/10 rounded-lg flex items-center justify-center mb-4">
                <RotateCw className="h-6 w-6 text-primary" />
              </div>
              <h3 className="text-xl font-semibold mb-2 text-foreground">Rotate Pages</h3>
              <p className="text-muted-foreground">
                Rotate individual pages to correct orientation or adjust layout.
              </p>
            </div>

            {/* Feature 5 */}
            <div className="bg-card border border-border rounded-lg p-6 hover:shadow-lg transition-shadow">
              <div className="h-12 w-12 bg-primary/10 rounded-lg flex items-center justify-center mb-4">
                <FileEdit className="h-6 w-6 text-primary" />
              </div>
              <h3 className="text-xl font-semibold mb-2 text-foreground">Page Management</h3>
              <p className="text-muted-foreground">
                Organize your document with thumbnail previews and page controls.
              </p>
            </div>

            {/* Feature 6 */}
            <div className="bg-card border border-border rounded-lg p-6 hover:shadow-lg transition-shadow">
              <div className="h-12 w-12 bg-primary/10 rounded-lg flex items-center justify-center mb-4">
                <Download className="h-6 w-6 text-primary" />
              </div>
              <h3 className="text-xl font-semibold mb-2 text-foreground">Export & Download</h3>
              <p className="text-muted-foreground">
                Save your edited PDF with all changes preserved and ready to share.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* CTA Section */}
      <div className="container mx-auto px-4 py-16">
        <div className="max-w-4xl mx-auto bg-primary/5 border border-primary/20 rounded-2xl p-12 text-center">
          <h2 className="text-3xl font-bold mb-4 text-foreground">
            Ready to Edit Your PDFs?
          </h2>
          <p className="text-lg text-muted-foreground mb-8">
            No registration required. Start editing immediately in your browser.
          </p>
          <Link href="/edit-pdf">
            <Button size="lg" className="text-lg px-8 py-6 h-auto">
              <FileEdit className="h-5 w-5 mr-2" />
              Open PDF Editor
            </Button>
          </Link>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-border py-8">
        <div className="container mx-auto px-4 text-center text-muted-foreground">
          <p>© 2025 PDF Editor. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}