import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  FileText,
  Plus,
  Trash2,
  Download,
  Eye,
  Loader2,
  LayoutTemplate,
} from "lucide-react";
import { toast } from "sonner";
import { CVRenderer, cvBuilderToResumeData, printCv, TEMPLATES } from "@/components/cv-templates";
import type { TemplateId } from "@/components/cv-templates";

export const Route = createFileRoute("/_authenticated/dashboard/resumes")({
  component: ResumeVault,
});

function ResumeVault() {
  const [resumes, setResumes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedResume, setSelectedResume] = useState<any | null>(null);
  const [previewTemplate, setPreviewTemplate] = useState<TemplateId>("minimalist");
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    fetchResumes();
  }, []);

  const fetchResumes = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setError("User not authenticated");
        setLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from("cvs")
        .select("*")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false });

      if (error) throw error;
      
      // Normalize data with fallbacks for null/undefined values
      const normalizedData = (data || []).map((cv: any) => ({
        id: cv.id || crypto.randomUUID(),
        title: cv.title || "Untitled Resume",
        content: cv.content || cv.raw_json_data || {},
        created_at: cv.created_at || new Date().toISOString(),
        updated_at: cv.updated_at || new Date().toISOString(),
      }));
      
      setResumes(normalizedData);
    } catch (err: any) {
      console.error("Failed to load resumes:", err);
      setError(err.message || "Failed to load resumes");
      toast.error("Failed to load resumes");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this resume?")) return;

    const { error } = await supabase.from("cvs").delete().eq("id", id);
    if (error) {
      toast.error("Failed to delete resume");
    } else {
      setResumes(resumes.filter(r => r.id !== id));
      if (selectedResume?.id === id) {
        setSelectedResume(null);
        setShowPreview(false);
      }
      toast.success("Resume deleted");
    }
  };

  const handleExportPDF = (resume: any) => {
    if (!resume) {
      toast.error("No resume selected");
      return;
    }
    const area = document.getElementById("vault-cv-render-area");
    if (!area) return toast.error("Open the preview first.");
    try {
      printCv(area, String(resume.title ?? "CV").replace(/[^a-zA-Z0-9 _-]/g, ""), { footer: true });
      toast.info('In the print window, choose "Save as PDF" as the destination.');
    } catch (e: any) {
      toast.error(`Export failed: ${e.message}`);
    }
  };

  const previewResume = (resume: any) => {
    setSelectedResume(resume);
    setShowPreview(true);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <Card className="border-destructive/50 p-8 text-center">
          <p className="text-destructive mb-4">{error}</p>
          <Button variant="outline" onClick={fetchResumes}>
            Try Again
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-widest text-muted-foreground">Console</p>
          <h1 className="text-3xl font-semibold">Resume Vault</h1>
          <p className="text-sm text-muted-foreground">Manage and export your resume versions</p>
        </div>
        <Link to="/dashboard/cv-builder">
          <Button>
            <Plus className="mr-2 h-4 w-4" />
            Create New Resume
          </Button>
        </Link>
      </div>

      {resumes.length === 0 ? (
        <Card className="glass border-border p-12 text-center">
          <FileText className="mx-auto h-12 w-12 text-muted-foreground" />
          <h3 className="mt-4 text-lg font-medium">No resumes yet</h3>
          <p className="text-sm text-muted-foreground mt-2">
            Create your first resume or import one from a file
          </p>
          <Link to="/dashboard/cv-builder">
            <Button className="mt-4">
              <Plus className="mr-2 h-4 w-4" />
              Create Resume
            </Button>
          </Link>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {resumes.map((resume) => (
            <Card key={resume.id} className="glass border-border p-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10">
                    <FileText className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-medium">{resume.title || "Untitled Resume"}</h3>
                    <p className="text-xs text-muted-foreground">
                      Updated {resume.updated_at ? new Date(resume.updated_at).toLocaleDateString() : "Recently"}
                    </p>
                  </div>
                </div>
              </div>

              <Separator className="my-4" />

              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => previewResume(resume)}
                >
                  <Eye className="mr-1 h-3 w-3" />
                  Preview
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDelete(resume.id)}
                >
                  <Trash2 className="h-3 w-3 text-destructive" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Preview Dialog */}
      <Dialog open={showPreview} onOpenChange={setShowPreview}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <div className="flex items-center justify-between pr-8">
              <DialogTitle>
                {selectedResume?.title || "Resume Preview"}
              </DialogTitle>
              <div className="flex items-center gap-2">
                <LayoutTemplate className="h-4 w-4 text-muted-foreground" />
                <Select value={previewTemplate} onValueChange={(v) => setPreviewTemplate(v as TemplateId)}>
                  <SelectTrigger className="w-[140px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TEMPLATES.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </DialogHeader>
          
          <div className="flex-1 overflow-y-auto bg-gray-100 p-4 rounded-lg">
            {selectedResume && (
              <div id="vault-cv-render-area" className="bg-white shadow-lg mx-auto p-8" style={{ maxWidth: "794px" }}>
                <CVRenderer
                  templateId={previewTemplate}
                  resumeData={cvBuilderToResumeData(selectedResume.content)}
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={() => setShowPreview(false)}>
              Close
            </Button>
            {selectedResume && (
              <Button onClick={() => handleExportPDF(selectedResume)}>
                <Download className="mr-2 h-4 w-4" />
                Export PDF
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Simplified HTML generator for export (matching cv-builder.tsx patterns)
