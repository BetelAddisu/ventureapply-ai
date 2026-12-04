import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { CalendarClock, ExternalLink, FileUp, FolderPlus, Landmark, Loader2, Search, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/jobs/shared";
import { extractDocumentText } from "@/lib/office-text";
import { PROGRAMMES_REVIEWED } from "@/lib/grant-programmes";
import { extractProjectFields, saveGrantProject } from "@/lib/grant-projects.functions";
import { storeHandoff } from "@/lib/proposal-handoff";
import { analyzeProject, rankGrants, searchGrants, type ProjectProfile, type RankedGrant } from "@/lib/grants.functions";

export const Route = createFileRoute("/_authenticated/dashboard/grants")({
  component: GrantsPage,
});

const SOURCE_LABEL: Record<RankedGrant["source"], string> = {
  grants_gov: "Grants.gov",
  eu: "EU Funding & Tenders",
  curated: "VentureApply list",
};
const MIN_SCORE = 40; // weaker matches are hidden behind "Show all"

// Whole days from today to the deadline date (Grants.gov closes at the start of US Eastern days, so
// "closes today" may already be past for some calls: the funder's page has the exact time).
function daysLeft(iso: string) {
  const today = new Date();
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const [y, m, d0] = iso.split("-").map(Number);
  const d = Math.round((Date.UTC(y, m - 1, d0) - start) / 86_400_000);
  return d <= 0 ? "closes today" : d === 1 ? "1 day left" : `${d} days left`;
}

function GrantsPage() {
  const analyzeFn = useServerFn(analyzeProject);
  const searchFn = useServerFn(searchGrants);
  const rankFn = useServerFn(rankGrants);
  const extractProjectFn = useServerFn(extractProjectFields);
  const saveProjectFn = useServerFn(saveGrantProject);
  const navigate = useNavigate();
  const [savingProject, setSavingProject] = useState(false);

  // Keep the project for proposals: fill the full project profile from the same text and save it.
  const saveAsProject = async () => {
    setSavingProject(true);
    try {
      const r = await extractProjectFn({ data: { text } });
      const p = await saveProjectFn({ data: { name: r.name || profile?.title || "My project", fields: r.fields } });
      toast.success(`Saved “${p.name}” to My projects.`, {
        action: { label: "Open", onClick: () => navigate({ to: "/dashboard/projects", search: { id: p.id } }) },
      });
    } catch (e: any) {
      toast.error(e.message ?? "Could not save the project.");
    } finally {
      setSavingProject(false);
    }
  };
  const fileRef = useRef<HTMLInputElement>(null);

  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [profile, setProfile] = useState<ProjectProfile | null>(null);
  const [keywords, setKeywords] = useState("");
  const [results, setResults] = useState<RankedGrant[] | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [step, setStep] = useState<"" | "reading" | "analyzing" | "searching" | "ranking">("");
  const busy = step !== "";

  const onFile = async (file: File) => {
    setStep("reading");
    try {
      const t = await extractDocumentText(file);
      setText(t);
      setFileName(file.name);
      toast.success("Document read. Now press “Read my project”.");
    } catch (e: any) {
      toast.error(e.message ?? "Could not read that file.");
    } finally {
      setStep("");
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const analyze = async () => {
    setStep("analyzing");
    setResults(null);
    try {
      const p = await analyzeFn({ data: { text } });
      setProfile(p);
      setKeywords(p.keywords.join(", "));
    } catch (e: any) {
      toast.error(e.message ?? "Could not read the project.");
    } finally {
      setStep("");
    }
  };

  const find = async () => {
    if (!profile) return;
    const kw = keywords.split(",").map((k) => k.trim()).filter(Boolean);
    if (!kw.length) return toast.error("Add at least one search word.");
    setShowAll(false);
    try {
      setStep("searching");
      const found = await searchFn({ data: { keywords: kw } });
      if (!found.length) {
        setResults([]);
        return;
      }
      setStep("ranking");
      setResults(await rankFn({ data: { profile: { ...profile, keywords: kw }, grants: found } }));
    } catch (e: any) {
      toast.error(e.message ?? "Search failed. Please try again.");
    } finally {
      setStep("");
    }
  };

  const shown = results ? (showAll ? results : results.filter((g) => g.score >= MIN_SCORE)) : [];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Find Grants</h1>
        <p className="text-sm text-muted-foreground">
          Add your project (concept note, pitch deck or proposal). We read it, search open funding calls and programmes for African founders, and rank them by fit.
        </p>
      </div>

      {/* 1. Project */}
      <Card className="space-y-3 border-border p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">1. Your project</h2>
          <div className="flex items-center gap-2">
            {fileName && <span className="text-xs text-muted-foreground">{fileName}</span>}
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.txt,.pptx,.docx"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
            />
            <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={busy}>
              {step === "reading" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <FileUp className="mr-1.5 h-3.5 w-3.5" />}
              Upload PDF, PowerPoint or Word
            </Button>
          </div>
        </div>
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="…or paste the text here: what the project does, for whom, where, and how much funding you need."
          rows={7}
          disabled={busy}
          aria-label="Project text"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            PDF, PowerPoint (.pptx), Word (.docx) or text. The text is only used for this search and is not stored.
          </p>
          <Button onClick={analyze} disabled={busy || text.trim().length < 80}>
            {step === "analyzing" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
            Read my project
          </Button>
        </div>
      </Card>

      {/* 2. Profile */}
      {profile && (
        <Card className="space-y-3 border-border p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">2. Check what we understood</h2>
            <Button variant="outline" size="sm" onClick={saveAsProject} disabled={busy || savingProject}>
              {savingProject ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <FolderPlus className="mr-1.5 h-3.5 w-3.5" />}
              Save as a project
            </Button>
          </div>
          {profile.title && <p className="text-sm font-medium">{profile.title}</p>}
          {profile.summary && <p className="text-sm text-muted-foreground">{profile.summary}</p>}
          <dl className="grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
            {(
              [
                ["Sector", profile.sector],
                ["Countries", profile.countries],
                ["Stage", profile.stage],
                ["Organisation", profile.organisation_type],
                ["Funding needed", profile.funding_needed],
              ] as const
            )
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k} className="flex gap-2">
                  <dt className="text-muted-foreground">{k}:</dt>
                  <dd>{v}</dd>
                </div>
              ))}
          </dl>
          <div className="space-y-1.5">
            <Label htmlFor="grant-kw">Search words (comma-separated, up to 4 are used)</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="grant-kw"
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !busy && find()}
                disabled={busy}
              />
              <Button onClick={find} disabled={busy} className="sm:w-[160px]">
                {step === "searching" || step === "ranking" ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Search className="mr-1.5 h-4 w-4" />
                )}
                {step === "searching" ? "Searching…" : step === "ranking" ? "Ranking…" : "Find grants"}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* 3. Results */}
      {results && (
        <section className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">
              3. Open funding calls{" "}
              <span className="font-normal text-muted-foreground">
                · {shown.length} of {results.length}
                {!showAll && results.length > shown.length ? ` (fit ${MIN_SCORE}+)` : ""}
              </span>
            </h2>
            {results.length > shown.length || showAll ? (
              <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setShowAll((v) => !v)}>
                {showAll ? "Show good matches only" : "Show all"}
              </Button>
            ) : null}
          </div>
          {shown.length === 0 ? (
            <Card className="border-border">
              <EmptyState
                icon={<Landmark className="h-7 w-7" />}
                title={results.length ? "No strong matches" : "No open calls found"}
                desc={
                  results.length
                    ? "Press “Show all” to see weaker matches, or try broader search words."
                    : "Try broader or different search words, e.g. “clean energy” instead of a product name."
                }
              />
            </Card>
          ) : (
            <Card className="divide-y divide-border border-border">
              {shown.map((g) => (
                <GrantRow key={g.id} g={g} />
              ))}
            </Card>
          )}
          <p className="text-xs text-muted-foreground">
            Sources: Grants.gov (US), the EU Funding &amp; Tenders portal, and the VentureApply list of programmes for
            African founders (checked {PROGRAMMES_REVIEWED}; windows are typical months from past years). The fit score
            is the AI's estimate, not advice. Always check eligibility and the deadline on the funder's page before applying.
          </p>
        </section>
      )}
    </div>
  );
}

function GrantRow({ g }: { g: RankedGrant }) {
  const navigate = useNavigate();
  const tailor = () => {
    storeHandoff({
      title: g.title,
      funder: g.funder,
      deadline: g.deadline ?? "",
      url: g.url,
      text: [
        g.title,
        `Funder: ${g.funder}`,
        g.amount && `Amount: ${g.amount}`,
        g.deadline ? `Deadline: ${g.deadline}` : g.window,
        g.eligibility && `Eligibility: ${g.eligibility}`,
        g.description,
        "(Summary from Find Grants. For the best result, paste the full call and its application questions here.)",
      ]
        .filter(Boolean)
        .join("\n"),
    });
    navigate({ to: "/dashboard/proposals", search: { id: undefined, project: undefined, from: "grant" } });
  };
  const tone =
    g.score >= 70
      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
      : g.score >= 40
        ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
        : "border-border bg-muted text-muted-foreground";
  return (
    <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start">
      <span className={`inline-flex w-fit shrink-0 rounded border px-2 py-0.5 text-xs font-semibold ${tone}`} title="Fit score">
        {g.score}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm font-medium">{g.title}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Landmark className="h-3.5 w-3.5" /> {g.funder}
          </span>
          {g.deadline ? (
            <span className="flex items-center gap-1">
              <CalendarClock className="h-3.5 w-3.5" /> {g.deadline} · {daysLeft(g.deadline)}
            </span>
          ) : g.window ? (
            <span className="flex items-center gap-1">
              <CalendarClock className="h-3.5 w-3.5" /> {g.window}
            </span>
          ) : (
            <span>Deadline: see call</span>
          )}
          {g.open_now && (
            <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-medium text-emerald-700 dark:text-emerald-400">
              Usually open now
            </span>
          )}
          {g.amount && <span>{g.amount}</span>}
          <span>via {SOURCE_LABEL[g.source]}</span>
        </div>
        {g.why && <p className="text-sm">{g.why}</p>}
        {[g.eligibility_note, g.note]
          .filter((x, i, all): x is string => !!x && all.indexOf(x) === i)
          .map((x) => (
            <p key={x} className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
              <TriangleAlert className="h-3.5 w-3.5 shrink-0" /> {x}
            </p>
          ))}
      </div>
      <div className="flex shrink-0 flex-row gap-2 sm:flex-col">
        <Button size="sm" variant="outline" asChild>
          <a href={g.url} target="_blank" rel="noopener noreferrer">
            Open call <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
          </a>
        </Button>
        <Button size="sm" variant="ghost" onClick={tailor}>
          Tailor a proposal
        </Button>
      </div>
    </div>
  );
}
