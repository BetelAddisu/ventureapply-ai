import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { FileText, FileUp, Loader2, Plus, Save, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { extractDocumentText } from "@/lib/office-text";
import { filledCount, PROJECT_KEYS, PROJECT_SECTIONS, type ProjectFields } from "@/lib/grant-project-fields";
import {
  deleteGrantProject,
  extractProjectFields,
  listGrantProjects,
  saveGrantProject,
  type GrantProject,
} from "@/lib/grant-projects.functions";

export const Route = createFileRoute("/_authenticated/dashboard/projects")({
  validateSearch: (s: Record<string, unknown>): { id?: string } => ({ id: typeof s.id === "string" ? s.id : undefined }),
  component: ProjectsPage,
});

function ProjectsPage() {
  const qc = useQueryClient();
  const { id: wantedId } = Route.useSearch();
  const listFn = useServerFn(listGrantProjects);
  const { data: projects = [], isLoading } = useQuery({ queryKey: ["grant-projects"], queryFn: () => listFn() });
  const [selected, setSelected] = useState<string | "new" | null>(null);

  // Open the requested / first project once the list has loaded.
  useEffect(() => {
    if (selected !== null || isLoading) return;
    setSelected(projects.find((p) => p.id === wantedId)?.id ?? projects[0]?.id ?? "new");
  }, [projects, isLoading, selected, wantedId]);

  const current = selected && selected !== "new" ? projects.find((p) => p.id === selected) : undefined;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">My projects</h1>
          <p className="text-sm text-muted-foreground">
            Write your project's facts once. Proposals and the Grant Assistant reuse them for every application.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setSelected("new")}>
          <Plus className="mr-1.5 h-3.5 w-3.5" /> New project
        </Button>
      </div>

      {projects.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {projects.map((p) => (
            <Button
              key={p.id}
              size="sm"
              variant={p.id === selected ? "default" : "outline"}
              onClick={() => setSelected(p.id)}
            >
              {p.name}
              <span className="ml-1.5 text-xs opacity-70">
                {filledCount(p.fields)}/{PROJECT_KEYS.length}
              </span>
            </Button>
          ))}
        </div>
      )}

      {isLoading || selected === null ? (
        <Card className="border-border p-8 text-center text-sm text-muted-foreground">Loading…</Card>
      ) : (
        <ProjectEditor
          key={selected}
          project={current}
          onSaved={(p) => {
            // Put the saved row in the cache first, so the editor re-opens with it (not an empty form).
            qc.setQueryData<GrantProject[]>(["grant-projects"], (old = []) => [p, ...old.filter((x) => x.id !== p.id)]);
            setSelected(p.id);
          }}
          onDeleted={(id) => {
            const rest = projects.filter((x) => x.id !== id);
            qc.setQueryData<GrantProject[]>(["grant-projects"], rest);
            setSelected(rest[0]?.id ?? "new");
          }}
        />
      )}
    </div>
  );
}

function ProjectEditor({
  project,
  onSaved,
  onDeleted,
}: {
  project?: GrantProject;
  onSaved: (p: GrantProject) => void;
  onDeleted: (id: string) => void;
}) {
  const saveFn = useServerFn(saveGrantProject);
  const delFn = useServerFn(deleteGrantProject);
  const extractFn = useServerFn(extractProjectFields);
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(project?.name ?? "");
  const [fields, setFields] = useState<ProjectFields>(project?.fields ?? {});
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<"" | "saving" | "reading" | "deleting">("");
  const [pasteOpen, setPasteOpen] = useState(!project);
  const [pasted, setPasted] = useState("");

  const set = (k: string, v: string) => {
    setFields((f) => ({ ...f, [k]: v }));
    setDirty(true);
  };

  const fillFrom = async (text: string) => {
    setBusy("reading");
    try {
      const r = await extractFn({ data: { text } });
      // Only fill empty fields: never overwrite what the user wrote.
      const next = { ...fields };
      let n = 0;
      for (const [k, v] of Object.entries(r.fields)) {
        if (!next[k]?.trim()) {
          next[k] = v;
          n++;
        }
      }
      setFields(next);
      if (!name.trim() && r.name) setName(r.name);
      setDirty(true);
      setPasteOpen(false);
      setPasted("");
      toast.success(n ? `Filled ${n} empty fields. Check them, then Save.` : "No new facts found for empty fields.");
    } catch (e: any) {
      toast.error(e.message ?? "Could not read the document.");
    } finally {
      setBusy("");
    }
  };

  const onFile = async (file: File) => {
    try {
      setBusy("reading");
      const text = await extractDocumentText(file);
      await fillFrom(text);
    } catch (e: any) {
      toast.error(e.message ?? "Could not read that file.");
      setBusy("");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const save = async () => {
    setBusy("saving");
    try {
      const p = await saveFn({ data: { id: project?.id, name, fields } });
      setDirty(false);
      toast.success("Project saved.");
      onSaved(p);
    } catch (e: any) {
      toast.error(e.message ?? "Could not save.");
    } finally {
      setBusy("");
    }
  };

  const remove = async () => {
    if (!project) return;
    if (!window.confirm(`Delete “${project.name}”? Proposals that use it keep their text.`)) return;
    setBusy("deleting");
    try {
      await delFn({ data: { id: project.id } });
      toast.success("Project deleted.");
      onDeleted(project.id);
    } catch (e: any) {
      toast.error(e.message ?? "Could not delete.");
      setBusy("");
    }
  };

  return (
    <div className="space-y-4">
      <Card className="space-y-3 border-border p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="proj-name">Project name</Label>
            <Input id="proj-name" value={name} onChange={(e) => (setName(e.target.value), setDirty(true))} placeholder="e.g. VentureApply AI" />
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.txt,.pptx,.docx"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
            />
            <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={!!busy}>
              {busy === "reading" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <FileUp className="mr-1.5 h-4 w-4" />}
              Fill from a document
            </Button>
            <Button variant="outline" onClick={() => setPasteOpen((v) => !v)} disabled={!!busy}>
              <Sparkles className="mr-1.5 h-4 w-4" /> Paste text
            </Button>
          </div>
        </div>
        {pasteOpen && (
          <div className="space-y-2">
            <Textarea
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              rows={5}
              placeholder="Paste a concept note, pitch or earlier application. The AI fills the empty fields below with the facts it finds, and never invents any."
              aria-label="Text to fill the project from"
            />
            <Button size="sm" onClick={() => fillFrom(pasted)} disabled={!!busy || pasted.trim().length < 80}>
              {busy === "reading" && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Fill empty fields
            </Button>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          PDF, PowerPoint (.pptx), Word (.docx) or text. Only empty fields are filled; check everything before saving.
        </p>
      </Card>

      {PROJECT_SECTIONS.map((s) => (
        <Card key={s.id} className="space-y-3 border-border p-4 sm:p-5">
          <div>
            <h2 className="text-sm font-semibold">{s.title}</h2>
            <p className="text-xs text-muted-foreground">{s.desc}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {s.fields.map((f) => (
              <div key={f.key} className={`space-y-1.5 ${f.long ? "sm:col-span-2" : ""}`}>
                <Label htmlFor={`pf-${f.key}`}>{f.label}</Label>
                {f.long ? (
                  <Textarea
                    id={`pf-${f.key}`}
                    value={fields[f.key] ?? ""}
                    onChange={(e) => set(f.key, e.target.value)}
                    rows={4}
                    placeholder={f.placeholder ?? f.help}
                  />
                ) : (
                  <Input id={`pf-${f.key}`} value={fields[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} placeholder={f.placeholder} />
                )}
                {f.long && f.help && f.placeholder && <p className="text-xs text-muted-foreground">{f.help}</p>}
              </div>
            ))}
          </div>
        </Card>
      ))}

      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-2 border-t border-border bg-background/95 px-1 py-3 backdrop-blur">
        <span className="text-xs text-muted-foreground">
          {filledCount(fields)} of {PROJECT_KEYS.length} filled{dirty ? " · unsaved changes" : ""}
        </span>
        <div className="flex gap-2">
          {project && (
            <>
              <Button variant="outline" asChild>
                <Link to="/dashboard/proposals" search={{ id: undefined, project: project.id, from: undefined }}>
                  <FileText className="mr-1.5 h-4 w-4" /> Write a proposal
                </Link>
              </Button>
              <Button variant="ghost" onClick={remove} disabled={!!busy} aria-label="Delete project">
                <Trash2 className="h-4 w-4" />
              </Button>
            </>
          )}
          <Button onClick={save} disabled={!!busy || !name.trim()}>
            {busy === "saving" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
            Save project
          </Button>
        </div>
      </div>
    </div>
  );
}
