import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Lock, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  deleteAnswer,
  deleteSavedLogin,
  getApplicantProfile,
  listSavedLogins,
  listSavedAnswers,
  saveAnswer,
  saveApplicantProfile,
} from "@/lib/applicant.functions";
import {
  LANGUAGE_LEVELS,
  PROFILE_SECTIONS,
  type ApplicantFields,
  type FieldDef,
  type LanguageRow,
} from "@/lib/applicant-fields";

const profileQO = queryOptions({ queryKey: ["applicant-profile"], queryFn: () => getApplicantProfile() });
const answersQO = queryOptions({ queryKey: ["saved-answers"], queryFn: () => listSavedAnswers() });

export const Route = createFileRoute("/_authenticated/dashboard/applicant")({
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(profileQO);
    context.queryClient.ensureQueryData(answersQO);
    context.queryClient.ensureQueryData(loginsQO);
  },
  errorComponent: ({ error }) => (
    <div className="p-8 text-center text-sm text-muted-foreground">{(error as Error).message}</div>
  ),
  component: ApplicantProfile,
});

function FieldInput({ f, value, onChange }: { f: FieldDef; value: string; onChange: (v: string) => void }) {
  if (f.type === "select" || f.type === "yesno") {
    const opts = f.type === "yesno" ? ["Yes", "No"] : (f.options ?? []);
    return (
      <Select value={value || undefined} onValueChange={onChange}>
        <SelectTrigger id={f.key}>
          <SelectValue placeholder="Choose…" />
        </SelectTrigger>
        <SelectContent>
          {opts.map((o) => (
            <SelectItem key={o} value={o}>
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }
  if (f.type === "textarea") {
    return <Textarea id={f.key} rows={3} value={value} onChange={(e) => onChange(e.target.value)} />;
  }
  return (
    <Input
      id={f.key}
      type={f.type === "number" ? "number" : f.type}
      value={value}
      placeholder={f.placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function Languages({ rows, onChange }: { rows: LanguageRow[]; onChange: (r: LanguageRow[]) => void }) {
  const set = (i: number, k: keyof LanguageRow, v: string) =>
    onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const level = (i: number, k: keyof LanguageRow) => (
    <Select value={rows[i][k] || undefined} onValueChange={(v) => set(i, k, v)}>
      <SelectTrigger className="h-9" aria-label={`${rows[i].language || "Language"} ${k}`}>
        <SelectValue placeholder="—" />
      </SelectTrigger>
      <SelectContent>
        {LANGUAGE_LEVELS.map((l) => (
          <SelectItem key={l} value={l}>
            {l}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  return (
    <div className="space-y-2">
      <div className="hidden grid-cols-[1.4fr_1fr_1fr_1fr_1fr_36px] gap-2 text-xs text-muted-foreground sm:grid">
        <span>Language</span>
        <span>Read</span>
        <span>Write</span>
        <span>Speak</span>
        <span>Understand</span>
        <span />
      </div>
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-[1.4fr_1fr_1fr_1fr_1fr_36px]">
          <Input
            className="col-span-2 h-9 sm:col-span-1"
            value={r.language}
            placeholder="e.g. Amharic"
            onChange={(e) => set(i, "language", e.target.value)}
          />
          {level(i, "read")}
          {level(i, "write")}
          {level(i, "speak")}
          {level(i, "understand")}
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9"
            aria-label="Remove language"
            onClick={() => onChange(rows.filter((_, j) => j !== i))}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ))}
      <Button
        variant="outline"
        size="sm"
        onClick={() => onChange([...rows, { language: "", read: "", write: "", speak: "", understand: "" }])}
      >
        <Plus className="mr-1.5 h-3.5 w-3.5" /> Add language
      </Button>
    </div>
  );
}

function SavedAnswers() {
  const qc = useQueryClient();
  const { data: answers } = useSuspenseQuery(answersQO);
  const saveFn = useServerFn(saveAnswer);
  const delFn = useServerFn(deleteAnswer);
  const [q, setQ] = useState("");
  const [a, setA] = useState("");
  const [edits, setEdits] = useState<Record<string, string>>({});

  const save = async (question: string, answer: string, reset = false) => {
    try {
      await saveFn({ data: { question_text: question, answer } });
      qc.invalidateQueries({ queryKey: ["saved-answers"] });
      toast.success("Answer saved");
      if (reset) {
        setQ("");
        setA("");
      }
    } catch (e: any) {
      toast.error(e.message ?? "Could not save");
    }
  };

  return (
    <Card className="border-border p-5">
      <h2 className="text-base font-semibold">Saved answers</h2>
      <p className="mb-4 text-sm text-muted-foreground">
        Answers to open questions like "Why do you want to work with us?". The assistant reuses them and adds new
        ones when you answer a question for the first time.
      </p>
      <div className="space-y-3">
        {answers.map((s) => (
          <div key={s.id} className="rounded-md border border-border p-3">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-medium">{s.question_text}</p>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                aria-label="Delete answer"
                onClick={async () => {
                  await delFn({ data: { id: s.id } });
                  qc.invalidateQueries({ queryKey: ["saved-answers"] });
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            <Textarea
              rows={3}
              className="mt-2"
              value={edits[s.id] ?? s.answer}
              onChange={(e) => setEdits({ ...edits, [s.id]: e.target.value })}
            />
            {edits[s.id] !== undefined && edits[s.id] !== s.answer && (
              <Button size="sm" className="mt-2" onClick={() => save(s.question_text, edits[s.id])}>
                Save changes
              </Button>
            )}
          </div>
        ))}
        <div className="rounded-md border border-dashed border-border p-3">
          <Label htmlFor="new-q">Add a question you're often asked</Label>
          <Input
            id="new-q"
            className="mt-1.5"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Why do you want to work for the United Nations?"
          />
          <Textarea
            rows={3}
            className="mt-2"
            value={a}
            onChange={(e) => setA(e.target.value)}
            placeholder="Your answer"
          />
          <Button size="sm" className="mt-2" disabled={!q.trim() || !a.trim()} onClick={() => save(q, a, true)}>
            <Plus className="mr-1.5 h-3.5 w-3.5" /> Add answer
          </Button>
        </div>
      </div>
    </Card>
  );
}

const loginsQO = queryOptions({ queryKey: ["saved-logins"], queryFn: () => listSavedLogins() });

function SavedLogins() {
  const qc = useQueryClient();
  const { data: logins } = useSuspenseQuery(loginsQO);
  const delFn = useServerFn(deleteSavedLogin);
  return (
    <Card className="border-border p-5">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <Lock className="h-4 w-4" /> Saved logins
      </h2>
      <p className="mb-4 text-sm text-muted-foreground">
        Job-portal logins saved by the VentureApply Assistant, so it can sign you in. Passwords are encrypted and never
        shown here.
      </p>
      {logins.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          None yet. On a portal's login page, open the assistant and choose "Save this login".
        </p>
      ) : (
        <div className="divide-y divide-border rounded-md border border-border">
          {logins.map((l) => (
            <div key={l.id} className="flex items-center justify-between px-3 py-2 text-sm">
              <span>
                <span className="font-medium">{l.host}</span> <span className="text-muted-foreground">· {l.username}</span>
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label={`Delete login for ${l.host}`}
                onClick={async () => {
                  await delFn({ data: { id: l.id } });
                  qc.invalidateQueries({ queryKey: ["saved-logins"] });
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function ApplicantProfile() {
  const qc = useQueryClient();
  const { data } = useSuspenseQuery(profileQO);
  const [fields, setFields] = useState<ApplicantFields>(data.fields ?? {});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const saveFn = useServerFn(saveApplicantProfile);

  const set = (k: string, v: string | LanguageRow[]) => {
    setFields((f) => ({ ...f, [k]: v }));
    setDirty(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      await saveFn({ data: { fields } });
      qc.invalidateQueries({ queryKey: ["applicant-profile"] });
      setDirty(false);
      toast.success("Applicant profile saved");
    } catch (e: any) {
      toast.error(e.message ?? "Could not save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-24">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Applicant profile</h1>
        <p className="text-sm text-muted-foreground">
          Answer once, reuse everywhere. The application assistant fills these into job forms for you.
        </p>
      </div>

      {PROFILE_SECTIONS.map((s) => (
        <Card key={s.id} className="border-border p-5">
          <h2 className="text-base font-semibold">{s.title}</h2>
          <p className="mb-4 text-sm text-muted-foreground">{s.desc}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {s.fields.map((f) => (
              <div key={f.key} className="space-y-1.5">
                <Label htmlFor={f.key} className="flex items-center gap-1.5">
                  {f.label}
                  {f.sensitive && <Lock className="h-3 w-3 text-muted-foreground" aria-label="Never guessed" />}
                </Label>
                <FieldInput f={f} value={String(fields[f.key] ?? "")} onChange={(v) => set(f.key, v)} />
                {f.help && <p className="text-xs text-muted-foreground">{f.help}</p>}
              </div>
            ))}
          </div>
        </Card>
      ))}

      <Card className="border-border p-5">
        <h2 className="text-base font-semibold">Languages</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          UN and EU forms ask your level for each skill separately.
        </p>
        <Languages rows={fields.languages ?? []} onChange={(r) => set("languages", r)} />
      </Card>

      <SavedAnswers />

      <SavedLogins />

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 py-3 backdrop-blur md:left-[var(--sidebar-width,16rem)]">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4">
          <p className="text-sm text-muted-foreground">
            {dirty ? "You have unsaved changes." : "All changes saved."}
            <span className="ml-2 inline-flex items-center gap-1 text-xs">
              <Lock className="h-3 w-3" /> = never filled unless you answer it here
            </span>
          </p>
          <Button onClick={save} disabled={!dirty || saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            Save profile
          </Button>
        </div>
      </div>
    </div>
  );
}
