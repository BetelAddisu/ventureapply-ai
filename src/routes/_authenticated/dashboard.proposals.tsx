import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  FileDown,
  FileText,
  FileUp,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/jobs/shared";
import { extractDocumentText } from "@/lib/office-text";
import { buildDocx, downloadBlob } from "@/lib/docx-export";
import { listGrantProjects } from "@/lib/grant-projects.functions";
import { takeHandoff } from "@/lib/proposal-handoff";
import {
  analyzeCall,
  checkAnswer,
  CONCEPT_NOTE,
  deleteProposal,
  draftAnswers,
  getProposal,
  listProposals,
  reviseAnswer,
  saveProposal,
  type AnswerCheck,
  type CallInfo,
  type Proposal,
  type Question,
} from "@/lib/proposals.functions";

export const Route = createFileRoute("/_authenticated/dashboard/proposals")({
  validateSearch: (s: Record<string, unknown>): { id?: string; project?: string; from?: "grant" } => ({
    id: typeof s.id === "string" ? s.id : undefined,
    project: typeof s.project === "string" ? s.project : undefined,
    from: s.from === "grant" ? "grant" : undefined,
  }),
  component: ProposalsPage,
});


const STATUS_LABEL = { draft: "Draft", ready: "Ready", submitted: "Submitted" } as const;
const AI_NOTE =
  "We used an AI writing assistant (VentureApply) to help draft and edit parts of this application. All facts, figures and commitments are our own and were checked by our team.";

const countOf = (text: string, unit: Question["unit"]) =>
  unit === "characters" ? text.length : text.trim() ? text.trim().split(/\s+/).length : 0;
const placeholders = (text: string) => (text.match(/\[add:[^\]]*\]/gi) ?? []).length;
const newId = () => Math.random().toString(36).slice(2, 10);

function ProposalsPage() {
  const { id } = Route.useSearch();
  return <div className="mx-auto max-w-5xl space-y-6">{id ? <ProposalEditor key={id} id={id} /> : <ProposalHome />}</div>;
}

// ─── List + new proposal ────────────────────────────────────────────────────

function ProposalHome() {
  const { project: projectParam, from } = Route.useSearch();
  const listFn = useServerFn(listProposals);
  const { data: proposals = [] } = useQuery({ queryKey: ["proposals"], queryFn: () => listFn() });
  const [creating, setCreating] = useState(!!from || !!projectParam);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Proposals</h1>
          <p className="text-sm text-muted-foreground">
            Paste a funding call, pick your project, and get answers tailored to that call's questions and criteria.
          </p>
        </div>
        {!creating && (
          <Button onClick={() => setCreating(true)}>
            <Plus className="mr-1.5 h-4 w-4" /> New proposal
          </Button>
        )}
      </div>

      {creating && <NewProposal onCancel={() => setCreating(false)} />}

      {proposals.length === 0 ? (
        !creating && (
          <Card className="border-border">
            <EmptyState
              icon={<FileText className="h-7 w-7" />}
              title="No proposals yet"
              desc="Start with New proposal, or use “Tailor a proposal” on a grant in Find Grants."
            />
          </Card>
        )
      ) : (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Your proposals</h2>
          <Card className="divide-y divide-border border-border">
            {proposals.map((p) => (
              <Link
                key={p.id}
                to="/dashboard/proposals"
                search={{ id: p.id }}
                className="flex flex-col gap-1 px-5 py-4 hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{p.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {[p.funder, p.deadline && `Deadline ${p.deadline}`].filter(Boolean).join(" · ") || "No funder set"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
                  <span>
                    {p.answered}/{p.total} answered
                  </span>
                  <span className="rounded border border-border px-2 py-0.5">{STATUS_LABEL[p.status]}</span>
                </div>
              </Link>
            ))}
          </Card>
        </section>
      )}
    </>
  );
}

function NewProposal({ onCancel }: { onCancel: () => void }) {
  const { project: projectParam, from } = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const analyzeFn = useServerFn(analyzeCall);
  const saveFn = useServerFn(saveProposal);
  const projectsFn = useServerFn(listGrantProjects);
  const { data: projects = [] } = useQuery({ queryKey: ["grant-projects"], queryFn: () => projectsFn() });
  const fileRef = useRef<HTMLInputElement>(null);

  const [callText, setCallText] = useState("");
  const [callUrl, setCallUrl] = useState("");
  const [title, setTitle] = useState("");
  const [funder, setFunder] = useState("");
  const [deadline, setDeadline] = useState("");
  const [info, setInfo] = useState<CallInfo | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [suggested, setSuggested] = useState(false);
  const [withNote, setWithNote] = useState(false);
  const [projectId, setProjectId] = useState(projectParam ?? "");
  const [busy, setBusy] = useState<"" | "reading" | "analyzing" | "saving">("");

  // Prefill from Find Grants.
  useEffect(() => {
    if (from !== "grant") return;
    const h = takeHandoff();
    if (!h) return;
    setCallText(h.text);
    setCallUrl(h.url);
    setTitle(h.title);
    setFunder(h.funder);
    setDeadline(h.deadline);
  }, [from]);
  useEffect(() => {
    if (!projectId && projects.length === 1) setProjectId(projects[0].id);
  }, [projects, projectId]);

  const onFile = async (file: File) => {
    setBusy("reading");
    try {
      setCallText(await extractDocumentText(file));
    } catch (e: any) {
      toast.error(e.message ?? "Could not read that file.");
    } finally {
      setBusy("");
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const analyze = async () => {
    setBusy("analyzing");
    try {
      const r = await analyzeFn({ data: { text: callText } });
      setTitle((t) => r.title || t);
      setFunder((f) => r.funder || f);
      setDeadline((d) => r.deadline || d);
      setInfo(r.call_info);
      setQuestions(r.questions);
      setSuggested(!r.questions_found);
    } catch (e: any) {
      toast.error(e.message ?? "Could not read the call.");
    } finally {
      setBusy("");
    }
  };

  const create = async () => {
    setBusy("saving");
    try {
      const qs = withNote && !questions.some((q) => q.id === CONCEPT_NOTE.id) ? [...questions, CONCEPT_NOTE] : questions;
      const p = await saveFn({
        data: {
          title: title || "Untitled proposal",
          funder,
          deadline,
          call_url: callUrl,
          call_text: callText,
          call_info: info ?? { amount: "", eligibility: "", criteria: [], summary: "" },
          questions: qs,
          answers: {},
          project_id: projectId || null,
          status: "draft",
        },
      });
      qc.invalidateQueries({ queryKey: ["proposals"] });
      navigate({ to: "/dashboard/proposals", search: { id: p.id } });
    } catch (e: any) {
      toast.error(e.message ?? "Could not create the proposal.");
      setBusy("");
    }
  };

  const setQ = (i: number, patch: Partial<Question>) => setQuestions((qs) => qs.map((q, j) => (j === i ? { ...q, ...patch } : q)));

  return (
    <Card className="space-y-4 border-border p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">1. The funding call</h2>
        <Button variant="ghost" size="sm" onClick={onCancel} aria-label="Cancel">
          <X className="h-4 w-4" />
        </Button>
      </div>
      <Textarea
        value={callText}
        onChange={(e) => setCallText(e.target.value)}
        rows={8}
        placeholder="Paste the call: its description, eligibility, evaluation criteria and the application questions (copy them from the form if you can)."
        aria-label="Funding call text"
        disabled={!!busy}
      />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input value={callUrl} onChange={(e) => setCallUrl(e.target.value)} placeholder="Link to the call (optional)" className="sm:flex-1" />
        <input ref={fileRef} type="file" accept=".pdf,.txt,.pptx,.docx" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={!!busy}>
          {busy === "reading" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <FileUp className="mr-1.5 h-4 w-4" />}
          Upload the call (PDF, Word)
        </Button>
        <Button onClick={analyze} disabled={!!busy || callText.trim().length < 80}>
          {busy === "analyzing" && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Read the call
        </Button>
      </div>

      {info && (
        <div className="space-y-4 border-t border-border pt-4">
          <h2 className="text-sm font-semibold">2. Check the details and questions</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-3">
              <Label htmlFor="np-title">Title</Label>
              <Input id="np-title" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="np-funder">Funder</Label>
              <Input id="np-funder" value={funder} onChange={(e) => setFunder(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="np-deadline">Deadline</Label>
              <Input id="np-deadline" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
            </div>
          </div>
          {info.criteria.length > 0 && (
            <div className="text-sm">
              <p className="font-medium">Evaluation criteria found</p>
              <ul className="ml-5 list-disc text-muted-foreground">
                {info.criteria.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          )}
          {suggested && (
            <p className="rounded border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-800 dark:text-amber-300">
              The call text has no application questions, so these sections are suggestions. Paste the form's questions
              above and press Read the call again for an exact match.
            </p>
          )}
          <div className="space-y-2">
            {questions.map((q, i) => (
              <div key={q.id} className="flex flex-col gap-2 rounded border border-border p-2 sm:flex-row sm:items-start">
                <Textarea value={q.text} onChange={(e) => setQ(i, { text: e.target.value })} rows={2} className="flex-1" aria-label={`Question ${i + 1}`} />
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min={0}
                    value={q.limit ?? ""}
                    onChange={(e) => setQ(i, { limit: e.target.value ? Number(e.target.value) : null, unit: q.unit ?? "words" })}
                    placeholder="Limit"
                    className="w-24"
                    aria-label="Limit"
                  />
                  <Select value={q.unit ?? "words"} onValueChange={(v) => setQ(i, { unit: v as Question["unit"] })}>
                    <SelectTrigger className="w-[120px]" aria-label="Limit unit">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="words">words</SelectItem>
                      <SelectItem value="characters">characters</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button variant="ghost" size="sm" onClick={() => setQuestions((qs) => qs.filter((_, j) => j !== i))} aria-label="Remove question">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
            <Button variant="outline" size="sm" onClick={() => setQuestions((qs) => [...qs, { id: newId(), text: "", limit: null, unit: null }])}>
              <Plus className="mr-1.5 h-3.5 w-3.5" /> Add a question
            </Button>
          </div>
          <label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-primary" checked={withNote} onChange={(e) => setWithNote(e.target.checked)} />
            Also write a 2-page concept note (many foundations ask for one first)
          </label>

          <div className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1.5">
              <Label>3. Which project is this for?</Label>
              {projects.length ? (
                <Select value={projectId || undefined} onValueChange={setProjectId}>
                  <SelectTrigger aria-label="Project">
                    <SelectValue placeholder="Choose a project" />
                  </SelectTrigger>
                  <SelectContent>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p className="text-sm text-muted-foreground">
                  You have no project yet.{" "}
                  <Link to="/dashboard/projects" search={{ id: undefined }} className="underline">
                    Add one in My projects
                  </Link>{" "}
                  first: answers are written only from its facts.
                </p>
              )}
            </div>
            <Button onClick={create} disabled={!!busy || !questions.some((q) => q.text.trim())}>
              {busy === "saving" && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Create proposal
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

// ─── Editor ─────────────────────────────────────────────────────────────────

function ProposalEditor({ id }: { id: string }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const getFn = useServerFn(getProposal);
  const saveFn = useServerFn(saveProposal);
  const delFn = useServerFn(deleteProposal);
  const draftFn = useServerFn(draftAnswers);
  const projectsFn = useServerFn(listGrantProjects);
  const { data: loaded, error } = useQuery({ queryKey: ["proposal", id], queryFn: () => getFn({ data: { id } }), refetchOnWindowFocus: true });
  const { data: projects = [] } = useQuery({ queryKey: ["grant-projects"], queryFn: () => projectsFn() });

  const [p, setP] = useState<Proposal | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<"" | "saving" | "drafting">("");
  const [showCall, setShowCall] = useState(false);
  // Latest state for async actions (drafting, saving) so they never work on a stale copy.
  const pRef = useRef<Proposal | null>(null);
  pRef.current = p;
  useEffect(() => {
    if (!loaded) return;
    if (!p) return setP(loaded);
    // Questions added elsewhere (Grant Assistant drafts) appear here without touching local edits.
    const known = new Set(p.questions.map((q) => q.id));
    const extra = loaded.questions.filter((q) => !known.has(q.id));
    if (extra.length) {
      setP((cur) =>
        cur
          ? {
              ...cur,
              questions: [...cur.questions, ...extra],
              answers: { ...Object.fromEntries(extra.flatMap((q) => (loaded.answers[q.id] ? [[q.id, loaded.answers[q.id]]] : []))), ...cur.answers },
            }
          : cur,
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);
  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const update = (patch: Partial<Proposal>) => {
    setP((cur) => (cur ? { ...cur, ...patch } : cur));
    setDirty(true);
  };
  const setAnswer = (qid: string, text: string, ai = false) => {
    setDirty(true);
    setP((cur) => {
      if (!cur) return cur;
      return { ...cur, answers: { ...cur.answers, [qid]: { text, ai: ai || !!cur.answers[qid]?.ai, updated_at: new Date().toISOString() } } };
    });
  };

  const save = async (next?: Proposal, quiet = false) => {
    const cur = next ?? p;
    if (!cur) return;
    setBusy("saving");
    try {
      const saved = await saveFn({ data: cur });
      qc.setQueryData(["proposal", id], saved);
      qc.invalidateQueries({ queryKey: ["proposals"] });
      // Only "saved" if nothing changed while the request was running.
      if (pRef.current === cur) setDirty(false);
      if (!quiet) toast.success("Saved.");
    } catch (e: any) {
      toast.error(e.message ?? "Could not save.");
    } finally {
      setBusy("");
    }
  };

  const draftAll = async () => {
    if (!p) return;
    if (!p.project_id) return toast.error("Choose a project first: answers are written from its facts.");
    const empty = p.questions.filter((q) => !p.answers[q.id]?.text.trim());
    if (!empty.length) return toast.info("Every question already has an answer. Use the buttons on each answer to improve it.");
    setBusy("drafting");
    try {
      const drafts = await draftFn({ data: { project_id: p.project_id, questions: empty, call: { title: p.title, funder: p.funder ?? "", call_info: p.call_info } } });
      // Merge into the CURRENT state, and only into answers that are still empty
      // (the user may have typed or redrafted while this was running).
      const now = new Date().toISOString();
      const cur = pRef.current ?? p;
      const fresh = Object.entries(drafts).filter(([k]) => !cur.answers[k]?.text.trim());
      const next: Proposal = {
        ...cur,
        answers: { ...cur.answers, ...Object.fromEntries(fresh.map(([k, v]) => [k, { text: v, ai: true, updated_at: now }])) },
      };
      setP(next);
      setDirty(true);
      const missing = empty.length - Object.keys(drafts).length;
      toast.success(`Drafted ${Object.keys(drafts).length} answers${missing ? ` (${missing} failed, try again)` : ""}. Check each one.`);
      await save(next, true);
    } catch (e: any) {
      toast.error(e.message ?? "Could not draft answers.");
      setBusy("");
    }
  };

  const remove = async () => {
    if (!p || !window.confirm(`Delete “${p.title}”?`)) return;
    try {
      await delFn({ data: { id: p.id } });
      qc.invalidateQueries({ queryKey: ["proposals"] });
      navigate({ to: "/dashboard/proposals", search: {} });
    } catch (e: any) {
      toast.error(e.message ?? "Could not delete.");
    }
  };

  const allText = useMemo(
    () =>
      p
        ? [p.title, ...p.questions.map((q, i) => `${i + 1}. ${q.text}\n\n${p.answers[q.id]?.text ?? ""}`)].join("\n\n")
        : "",
    [p],
  );
  const exportWord = () => {
    if (!p) return;
    const blob = buildDocx(p.title, [
      ...(p.funder || p.deadline ? [{ note: [p.funder, p.deadline && `Deadline: ${p.deadline}`].filter(Boolean).join(" · ") }] : []),
      ...p.questions.map((q, i) => ({
        heading: `${i + 1}. ${q.text}`,
        note: q.limit ? `Limit: ${q.limit} ${q.unit} · ${countOf(p.answers[q.id]?.text ?? "", q.unit)} used` : undefined,
        text: p.answers[q.id]?.text ?? "",
      })),
    ]);
    downloadBlob(blob, `${p.title.replace(/[^\w\- ]+/g, "").slice(0, 60) || "proposal"}.docx`);
  };
  const copy = async (text: string, what = "Copied.") => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(what);
    } catch {
      toast.error("Copy is blocked in this browser. Select the text and copy it yourself.");
    }
  };

  if (error) return <Card className="border-border p-8 text-center text-sm text-muted-foreground">{(error as Error).message}</Card>;
  if (!p) return <Card className="border-border p-8 text-center text-sm text-muted-foreground">Loading…</Card>;

  const answered = p.questions.filter((q) => p.answers[q.id]?.text.trim()).length;
  const toAdd = p.questions.reduce((n, q) => n + placeholders(p.answers[q.id]?.text ?? ""), 0);
  const aiUsed = Object.values(p.answers).some((a) => a.ai);

  return (
    <>
      <div className="space-y-3">
        <Button variant="ghost" size="sm" asChild className="-ml-2">
          <Link to="/dashboard/proposals" search={{}}>
            <ArrowLeft className="mr-1.5 h-4 w-4" /> All proposals
          </Link>
        </Button>
        <Input value={p.title} onChange={(e) => update({ title: e.target.value })} className="h-auto border-0 px-0 text-2xl font-semibold tracking-tight shadow-none focus-visible:ring-0" aria-label="Proposal title" />
        <div className="grid gap-3 sm:grid-cols-4">
          <Input value={p.funder ?? ""} onChange={(e) => update({ funder: e.target.value })} placeholder="Funder" aria-label="Funder" className="sm:col-span-2" />
          <Input value={p.deadline ?? ""} onChange={(e) => update({ deadline: e.target.value })} placeholder="Deadline" aria-label="Deadline" />
          <Select value={p.status} onValueChange={(v) => update({ status: v as Proposal["status"] })}>
            <SelectTrigger aria-label="Status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(STATUS_LABEL).map(([k, l]) => (
                <SelectItem key={k} value={k}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <span className="text-sm text-muted-foreground">Project:</span>
          <Select value={p.project_id ?? undefined} onValueChange={(v) => update({ project_id: v })}>
            <SelectTrigger className="sm:w-[280px]" aria-label="Project">
              <SelectValue placeholder="Choose a project" />
            </SelectTrigger>
            <SelectContent>
              {projects.map((x) => (
                <SelectItem key={x.id} value={x.id}>
                  {x.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {p.call_url && (
            <a href={p.call_url} target="_blank" rel="noopener noreferrer" className="text-sm underline">
              Open the call
            </a>
          )}
          <button type="button" className="text-left text-sm underline" onClick={() => setShowCall((v) => !v)}>
            {showCall ? "Hide" : "Show"} call details
          </button>
        </div>
        {showCall && (
          <Card className="space-y-2 border-border p-4 text-sm">
            {p.call_info.summary && <p>{p.call_info.summary}</p>}
            {p.call_info.eligibility && (
              <p>
                <b>Eligibility:</b> {p.call_info.eligibility}
              </p>
            )}
            {p.call_info.criteria.length > 0 && (
              <div>
                <b>Evaluation criteria:</b>
                <ul className="ml-5 list-disc text-muted-foreground">
                  {p.call_info.criteria.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        )}
      </div>

      <Card className="flex flex-col gap-3 border-border p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm">
          <b>{answered}</b> of {p.questions.length} answered
          {toAdd > 0 && (
            <span className="text-amber-700 dark:text-amber-400"> · {toAdd} facts to add ([add: …])</span>
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={draftAll} disabled={!!busy}>
            {busy === "drafting" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1.5 h-4 w-4" />}
            {busy === "drafting" ? "Drafting…" : "Draft empty answers"}
          </Button>
          <Button variant="outline" onClick={exportWord}>
            <FileDown className="mr-1.5 h-4 w-4" /> Word
          </Button>
          <Button variant="outline" onClick={() => copy(allText, "All answers copied.")}>
            <Copy className="mr-1.5 h-4 w-4" /> Copy all
          </Button>
          <Button variant="ghost" onClick={remove} aria-label="Delete proposal">
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </Card>

      {p.questions.map((q, i) => (
        <AnswerCard
          key={q.id}
          n={i + 1}
          q={q}
          text={p.answers[q.id]?.text ?? ""}
          projectId={p.project_id}
          criteria={p.call_info.criteria}
          call={{ title: p.title, funder: p.funder ?? "", call_info: p.call_info }}
          onChange={(t, ai) => setAnswer(q.id, t, ai)}
          onCopy={(t) => copy(t)}
        />
      ))}

      {aiUsed && (
        <Card className="space-y-2 border-border p-4 text-sm">
          <p className="font-medium">About AI help</p>
          <p className="text-muted-foreground">
            Some funders (for example UKRI, Wellcome and EU programmes) ask you to say if you used AI. Check every fact
            before you submit; the answers must be yours. A sentence you can use:
          </p>
          <p className="rounded bg-muted p-2">{AI_NOTE}</p>
          <Button variant="outline" size="sm" onClick={() => copy(AI_NOTE)}>
            <Copy className="mr-1.5 h-3.5 w-3.5" /> Copy sentence
          </Button>
        </Card>
      )}

      <div className="sticky bottom-0 z-10 -mx-1 flex items-center justify-between gap-2 border-t border-border bg-background/95 px-1 py-3 backdrop-blur">
        <span className="text-xs text-muted-foreground">{dirty ? "Unsaved changes" : "All changes saved"}</span>
        <Button onClick={() => save()} disabled={!!busy || !dirty}>
          {busy === "saving" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />} Save
        </Button>
      </div>
    </>
  );
}

function AnswerCard({
  n,
  q,
  text,
  projectId,
  criteria,
  call,
  onChange,
  onCopy,
}: {
  n: number;
  q: Question;
  text: string;
  projectId: string | null;
  criteria: string[];
  call: { title: string; funder: string; call_info: CallInfo };
  onChange: (text: string, ai?: boolean) => void;
  onCopy: (text: string) => void;
}) {
  const reviseFn = useServerFn(reviseAnswer);
  const checkFn = useServerFn(checkAnswer);
  const draftFn = useServerFn(draftAnswers);
  const [busy, setBusy] = useState("");
  const [check, setCheck] = useState<AnswerCheck | null>(null);
  const [previous, setPrevious] = useState<string | null>(null);

  const used = countOf(text, q.unit);
  const over = q.limit ? used > q.limit : false;
  const adds = placeholders(text);

  const run = async (mode: "draft" | "shorter" | "stronger" | "simpler" | "fit" | "check") => {
    if (mode !== "check" && mode !== "draft" && !text.trim()) return toast.error("Write or draft an answer first.");
    if (mode === "draft" && !projectId) return toast.error("Choose a project first: answers are written from its facts.");
    setBusy(mode);
    try {
      if (mode === "check") {
        setCheck(await checkFn({ data: { question: q, answer: text, criteria } }));
      } else if (mode === "draft") {
        const r = await draftFn({ data: { project_id: projectId!, questions: [q], call } });
        if (r[q.id]) {
          setPrevious(text || null);
          onChange(r[q.id], true);
          setCheck(null);
        }
      } else {
        const r = await reviseFn({ data: { question: q, answer: text, mode, project_id: projectId ?? undefined } });
        setPrevious(text);
        onChange(r, true);
        setCheck(null);
      }
    } catch (e: any) {
      toast.error(e.message ?? "The AI could not do that right now.");
    } finally {
      setBusy("");
    }
  };

  const spin = (m: string) => (busy === m ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null);

  return (
    <Card className="space-y-3 border-border p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium">
          {n}. {q.text}
        </p>
        {q.limit && (
          <span className={`shrink-0 text-xs tabular-nums ${over ? "font-semibold text-red-600 dark:text-red-400" : "text-muted-foreground"}`}>
            {used}/{q.limit} {q.unit}
          </span>
        )}
      </div>
      {q.guidance && <p className="text-xs text-muted-foreground">{q.guidance}</p>}
      <Textarea value={text} readOnly={!!busy} onChange={(e) => onChange(e.target.value)} rows={Math.min(18, Math.max(5, Math.ceil(text.length / 90)))} aria-label={`Answer ${n}`} placeholder="Write your answer, or press Draft." />
      {adds > 0 && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          {adds} missing fact{adds > 1 ? "s" : ""} marked [add: …]. Replace them, or add the facts to your project and redraft.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={text.trim() ? "outline" : "default"} onClick={() => run("draft")} disabled={!!busy}>
          {spin("draft") ?? <Sparkles className="mr-1.5 h-3.5 w-3.5" />} {text.trim() ? "Redraft" : "Draft"}
        </Button>
        {over && (
          <Button size="sm" variant="outline" onClick={() => run("fit")} disabled={!!busy}>
            {spin("fit")} Fit the limit
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={() => run("shorter")} disabled={!!busy}>
          {spin("shorter")} Shorter
        </Button>
        <Button size="sm" variant="outline" onClick={() => run("stronger")} disabled={!!busy}>
          {spin("stronger") ?? <Wand2 className="mr-1.5 h-3.5 w-3.5" />} Stronger
        </Button>
        <Button size="sm" variant="outline" onClick={() => run("simpler")} disabled={!!busy}>
          {spin("simpler")} Simpler
        </Button>
        <Button size="sm" variant="outline" onClick={() => run("check")} disabled={!!busy || !text.trim()}>
          {spin("check") ?? <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />} Check
        </Button>
        <Button size="sm" variant="ghost" onClick={() => onCopy(text)} disabled={!text.trim()} aria-label="Copy answer">
          <Copy className="h-3.5 w-3.5" />
        </Button>
        {previous !== null && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              onChange(previous);
              setPrevious(null);
            }}
          >
            Undo
          </Button>
        )}
      </div>
      {check && (
        <div className="rounded border border-border bg-muted/40 p-3 text-sm">
          <p className="font-medium">Reviewer check: {check.score}/10</p>
          {check.strengths.length > 0 && (
            <p className="mt-1 text-muted-foreground">
              <b className="text-foreground">Good:</b> {check.strengths.join(" · ")}
            </p>
          )}
          {check.improve.length > 0 && (
            <ul className="mt-1 ml-5 list-disc">
              {check.improve.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}
