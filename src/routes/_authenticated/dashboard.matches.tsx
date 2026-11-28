import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Bookmark, Building2, ChevronDown, ExternalLink, Loader2, MapPin, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { fetchJobs } from "@/lib/jobs.functions";
import { matchJobsToCV } from "@/lib/match.functions";
import {
  listMyApplications,
  listMyCVs,
  listMyMatches,
  trackApplication,
  type JobMatch,
} from "@/lib/job-lists.functions";
import { EmptyState, LocationFilters, ScoreBadge, filterHint, type WorkType } from "@/components/jobs/shared";

const matchesQO = (cvId: string) =>
  queryOptions({ queryKey: ["my-matches", cvId], queryFn: () => listMyMatches({ data: { cv_id: cvId || undefined } }) });
const cvsQO = queryOptions({ queryKey: ["my-cvs"], queryFn: () => listMyCVs() });
const appsQO = queryOptions({ queryKey: ["my-applications"], queryFn: () => listMyApplications() });

export const Route = createFileRoute("/_authenticated/dashboard/matches")({
  loader: async ({ context }) => {
    const cvs = await context.queryClient.ensureQueryData(cvsQO);
    context.queryClient.ensureQueryData(matchesQO(cvs[0]?.id ?? ""));
    context.queryClient.ensureQueryData(appsQO);
  },
  errorComponent: ({ error }) => (
    <div className="p-8 text-center text-sm text-muted-foreground">{(error as Error).message}</div>
  ),
  component: ForYou,
});

// ─── One match card: fit %, job, and what to add to the CV ─────────────────

function MatchCard({
  m,
  saved,
  saving,
  onSave,
}: {
  m: JobMatch;
  saved: boolean;
  saving: boolean;
  onSave: () => void;
}) {
  const [open, setOpen] = useState(false);
  const job = m.scraped_jobs;
  if (!job) return null;
  return (
    <div className="px-5 py-4">
      <div className="flex gap-4">
        <ScoreBadge score={m.match_score ?? 0} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{job.job_title}</p>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Building2 className="h-3.5 w-3.5" /> {job.company}
            </span>
            {job.location && (
              <span className="flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" /> {job.location}
              </span>
            )}
            {job.salary_range && <span>{job.salary_range}</span>}
          </div>
          {m.tailor_suggestions && (
            <button
              onClick={() => setOpen((v) => !v)}
              className="mt-2 flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              <Wand2 className="h-3.5 w-3.5" /> What to add to your CV
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
          )}
          {open && m.tailor_suggestions && (
            <p className="mt-2 whitespace-pre-line rounded-md border border-border bg-muted/40 p-3 text-xs leading-relaxed text-foreground">
              {m.tailor_suggestions}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-start">
          <Button size="sm" variant={saved ? "secondary" : "outline"} onClick={onSave} disabled={saved || saving}>
            <Bookmark className="mr-1.5 h-3.5 w-3.5" />
            {saved ? "Saved" : "Save"}
          </Button>
          {job.url && (
            <Button size="sm" variant="ghost" asChild>
              <a href={job.url} target="_blank" rel="noopener noreferrer" aria-label="Open posting">
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Page ──────────────────────────────────────────────────────────────────

function ForYou() {
  const queryClient = useQueryClient();
  const { data: cvs } = useSuspenseQuery(cvsQO);
  const { data: apps } = useSuspenseQuery(appsQO);
  const [cvId, setCvId] = useState(cvs[0]?.id ?? "");
  // Matches shown are the scores for the selected CV.
  const { data: matches } = useSuspenseQuery(matchesQO(cvId));
  const [country, setCountry] = useState("anywhere");
  const [workType, setWorkType] = useState<WorkType>("any");
  const [step, setStep] = useState<"" | "searching" | "scoring">("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const fetchJobsFn = useServerFn(fetchJobs);
  const matchFn = useServerFn(matchJobsToCV);
  const trackFn = useServerFn(trackApplication);

  const savedJobIds = useMemo(() => new Set(apps.map((a) => a.job_id).filter(Boolean)), [apps]);

  // 1) search using the CV's job title, 2) score the user's jobs against that CV.
  const run = async () => {
    if (!cvId) return;
    try {
      setStep("searching");
      const found = await fetchJobsFn({
        data: { cv_id: cvId, location_type: workType, country: country === "anywhere" ? undefined : country },
      });
      setStep("scoring");
      const scored = await matchFn({ data: { cv_id: cvId } });
      toast.success(`${found.message} ${scored.message}`);
      queryClient.invalidateQueries({ queryKey: ["my-matches"] });
      queryClient.invalidateQueries({ queryKey: ["my-jobs"] });
    } catch (e: any) {
      toast.error(e.message ?? "Something went wrong. Please try again.");
    } finally {
      setStep("");
    }
  };

  const save = async (jobId: string) => {
    if (savingId) return;
    setSavingId(jobId);
    try {
      await trackFn({ data: { job_id: jobId } });
      queryClient.invalidateQueries({ queryKey: ["my-applications"] });
      toast.success("Saved to Applications");
    } catch (e: any) {
      toast.error(e.message ?? "Could not save");
    } finally {
      setSavingId(null);
    }
  };

  const busy = step !== "";

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Jobs for my CV</h1>
        <p className="text-sm text-muted-foreground">
          Pick a CV. We search using its job title, then score each job against it and suggest what to add.
        </p>
      </div>

      {cvs.length === 0 ? (
        <Card className="border-border">
          <EmptyState
            icon={<Sparkles className="h-7 w-7" />}
            title="No CV yet"
            desc="Build or upload a CV first, then come back to see jobs that fit it."
          />
          <div className="flex justify-center pb-8">
            <Button asChild>
              <Link to="/dashboard/cv-builder">Open CV Builder</Link>
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="border-border p-4 sm:p-5">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Select value={cvId} onValueChange={setCvId} disabled={busy}>
              <SelectTrigger className="w-full sm:flex-1" aria-label="CV">
                <SelectValue placeholder="Choose a CV" />
              </SelectTrigger>
              <SelectContent>
                {cvs.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <LocationFilters
              country={country}
              onCountry={setCountry}
              workType={workType}
              onWorkType={setWorkType}
              disabled={busy}
            />
            <Button onClick={run} disabled={busy || !cvId} className="sm:w-[150px]">
              {busy ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {step === "searching" ? "Searching…" : "Scoring…"}
                </>
              ) : (
                "Find matches"
              )}
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{filterHint(country, workType)}</p>
        </Card>
      )}

      <Card className="divide-y divide-border border-border">
        {matches.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="h-7 w-7" />}
            title="No matches yet"
            desc="Choose a CV and click Find matches. Jobs appear here ranked by how well they fit."
          />
        ) : (
          matches.map((m) => (
            <MatchCard
              key={m.id}
              m={m}
              saved={!!m.scraped_jobs && savedJobIds.has(m.scraped_jobs.id)}
              saving={!!m.scraped_jobs && savingId === m.scraped_jobs.id}
              onSave={() => m.scraped_jobs && save(m.scraped_jobs.id)}
            />
          ))
        )}
      </Card>
    </div>
  );
}
