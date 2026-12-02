import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Bell, Bookmark, Building2, ExternalLink, Link2, Loader2, MapPin, Search, Sparkles, Trash2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { createAlert, deleteAlert, getTelegramStatus, listAlerts, MAX_ALERTS } from "@/lib/alerts.functions";
import { TelegramConnect } from "@/components/telegram-connect";
import { toast } from "sonner";
import { fetchJobs, logUserSearch, scrapeJob } from "@/lib/jobs.functions";
import { RELOCATION_BOARDS } from "@/lib/relocation";
import { getApplicantProfile } from "@/lib/applicant.functions";
import {
  listMyApplications,
  listMyJobs,
  trackApplication,
  type ScrapedJob,
} from "@/lib/job-lists.functions";
import {
  EmptyState,
  LocationFilters,
  SourceSelect,
  filterHint,
  relTime,
  sourceLabel,
  RelocationBadge,
  type JobSource,
  type WorkType,
} from "@/components/jobs/shared";

const myJobsQO = queryOptions({ queryKey: ["my-jobs"], queryFn: () => listMyJobs() });
const appsQO = queryOptions({ queryKey: ["my-applications"], queryFn: () => listMyApplications() });

export const Route = createFileRoute("/_authenticated/dashboard/jobs")({
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(myJobsQO);
    context.queryClient.ensureQueryData(appsQO);
  },
  errorComponent: ({ error }) => (
    <div className="p-8 text-center text-sm text-muted-foreground">{(error as Error).message}</div>
  ),
  component: FindJobs,
});

// ─── Search bar: keyword · country · work type ─────────────────────────────

function SearchBar({ onDone }: { onDone: () => void }) {
  const [keyword, setKeyword] = useState("");
  const [country, setCountry] = useState("anywhere");
  const [workType, setWorkType] = useState<WorkType>("any");
  const [source, setSource] = useState<JobSource>("all");
  const [sourceTouched, setSourceTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  // Users who said they need visa sponsorship start with visa-sponsored jobs.
  const profileFn = useServerFn(getApplicantProfile);
  const { data: profile } = useQuery({ queryKey: ["applicant-profile"], queryFn: () => profileFn(), staleTime: 5 * 60_000 });
  const needsVisa = profile?.fields?.needs_sponsorship === "Yes";
  useEffect(() => {
    if (needsVisa && !sourceTouched) setSource("relocation");
  }, [needsVisa, sourceTouched]);
  const fetchJobsFn = useServerFn(fetchJobs);
  const logSearchFn = useServerFn(logUserSearch);
  const createAlertFn = useServerFn(createAlert);
  const queryClient = useQueryClient();

  const saveAlert = async () => {
    if (!keyword.trim()) return toast.error("Type a job title or skill first.");
    try {
      const r = await createAlertFn({
        data: { query: keyword.trim(), country: country === "anywhere" ? undefined : country, work_type: workType, source },
      });
      queryClient.invalidateQueries({ queryKey: ["job-alerts"] });
      toast.success(
        r.connected
          ? `Daily alert saved. ${r.sentNow ? `${r.sentNow} jobs sent to your Telegram now.` : "No new jobs right now."} More every morning.`
          : "Daily alert saved. Connect Telegram below to receive it.",
      );
    } catch (e: any) {
      toast.error(e.message ?? "Could not save the alert.");
    }
  };

  const run = async () => {
    if (!keyword.trim()) return toast.error("Type a job title or skill to search.");
    setBusy(true);
    try {
      const result = await fetchJobsFn({
        data: {
          target_role: keyword.trim(),
          location_type: workType,
          country: country === "anywhere" ? undefined : country,
          source,
        },
      });
      logSearchFn({
        data: { keyword: keyword.trim(), location_type: workType, results_count: result.total_found ?? 0 },
      }).catch(() => {});
      toast.success(result.message);
      onDone();
    } catch (e: any) {
      toast.error(e.message ?? "Search failed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="border-border p-4 sm:p-5">
      <div className="flex flex-col gap-2 lg:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !busy && run()}
            placeholder="Job title or skill, e.g. data analyst"
            className="pl-9"
            disabled={busy}
            aria-label="Job title or skill"
          />
        </div>
        <LocationFilters
          country={country}
          onCountry={setCountry}
          workType={workType}
          onWorkType={setWorkType}
          disabled={busy}
        />
        <SourceSelect
          value={source}
          onChange={(v) => {
            setSourceTouched(true);
            setSource(v);
          }}
          disabled={busy}
        />
        <Button onClick={run} disabled={busy} className="sm:w-[120px]">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Search"}
        </Button>
        <Button variant="outline" onClick={saveAlert} disabled={busy} title="Get this search every morning on Telegram">
          <Bell className="mr-1.5 h-4 w-4" /> Daily alert
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{filterHint(country, workType)}</p>
      {source === "relocation" && <RelocationBoards />}
    </Card>
  );
}

// ─── Relocation boards we can't search for you: links to search them directly ──

function RelocationBoards() {
  return (
    <div className="mt-3 rounded-md border border-border bg-muted/40 p-3">
      <p className="text-xs text-muted-foreground">
        This searches visa-sponsored jobs from Arbeitnow (mostly Europe). These boards also list jobs with visa
        sponsorship or relocation, but can only be searched on their own sites:
      </p>
      <ul className="mt-2 grid gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2">
        {RELOCATION_BOARDS.map((b) => (
          <li key={b.name}>
            <a href={b.url} target="_blank" rel="noopener noreferrer" className="font-medium underline">
              {b.name}
            </a>
            <span className="text-muted-foreground"> · {b.note}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─── Daily alerts (Telegram) ───────────────────────────────────────────────

function AlertsPanel() {
  const queryClient = useQueryClient();
  const listFn = useServerFn(listAlerts);
  const statusFn = useServerFn(getTelegramStatus);
  const delFn = useServerFn(deleteAlert);
  const { data: alerts = [] } = useQuery({ queryKey: ["job-alerts"], queryFn: () => listFn() });
  const { data: tgStatus } = useQuery({ queryKey: ["telegram-status"], queryFn: () => statusFn() });
  if (!alerts.length) return null;
  return (
    <Card className="space-y-3 border-border p-4">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Bell className="h-4 w-4" /> Daily alerts ({alerts.length}/{MAX_ALERTS})
        </h2>
        <span className="text-xs text-muted-foreground">Sent every morning around 8:00 (East Africa Time)</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {alerts.map((a) => (
          <span key={a.id} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs">
            {a.query}
            {a.country ? ` · ${a.country}` : ""}
            {a.work_type !== "any" ? ` · ${a.work_type}` : ""}
            <button
              aria-label={`Delete alert ${a.query}`}
              className="text-muted-foreground hover:text-destructive"
              onClick={async () => {
                await delFn({ data: { id: a.id } });
                queryClient.invalidateQueries({ queryKey: ["job-alerts"] });
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </span>
        ))}
      </div>
      {tgStatus && !tgStatus.connected && <TelegramConnect compact />}
    </Card>
  );
}

// ─── Add a posting by link (secondary) ─────────────────────────────────────

function AddByLink({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const scrapeJobFn = useServerFn(scrapeJob);

  const add = async () => {
    if (!url.trim()) return;
    setBusy(true);
    try {
      const r = await scrapeJobFn({ data: { url: url.trim() } });
      toast.success(`Added "${r.title}"`);
      setUrl("");
      onDone();
      onClose();
    } catch (e: any) {
      toast.error(e.message ?? "Could not add that posting");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add a posting by link</DialogTitle>
          <DialogDescription>Found a job elsewhere? Paste its link to keep it with your other jobs.</DialogDescription>
        </DialogHeader>
        <div className="flex gap-2 pt-2">
          <Input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !busy && add()}
            placeholder="https://…"
            disabled={busy}
          />
          <Button onClick={add} disabled={busy || !url.trim()}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── One job row ───────────────────────────────────────────────────────────

export function JobRow({
  job,
  saved,
  saving,
  onSave,
}: {
  job: ScrapedJob;
  saved: boolean;
  saving?: boolean;
  onSave: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{job.job_title}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Building2 className="h-3.5 w-3.5" /> {job.company}
          </span>
          {job.location && (
            <span className="flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" /> {job.location}
            </span>
          )}
          {job.salary_range && <span>{job.salary_range}</span>}
          {job.source === "arbeitnow" ? (
            <span>
              via{" "}
              <a href="https://www.arbeitnow.com/" target="_blank" rel="noopener noreferrer" className="underline">
                Arbeitnow
              </a>
            </span>
          ) : (
            job.source && <span>via {sourceLabel(job.source)}</span>
          )}
          {job.relocation && <RelocationBadge />}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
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
  );
}

// ─── Page ──────────────────────────────────────────────────────────────────

function FindJobs() {
  const queryClient = useQueryClient();
  const { data: jobs } = useSuspenseQuery(myJobsQO);
  const { data: apps } = useSuspenseQuery(appsQO);
  const [linkOpen, setLinkOpen] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [visaOnly, setVisaOnly] = useState(false);
  const trackFn = useServerFn(trackApplication);
  const visaCount = useMemo(() => jobs.filter((j) => j.relocation).length, [jobs]);

  const savedJobIds = useMemo(() => new Set(apps.map((a) => a.job_id).filter(Boolean)), [apps]);

  // Group results by the search that found them (newest search first).
  const groups = useMemo(() => {
    const m = new Map<string, ScrapedJob[]>();
    for (const j of jobs) {
      if (visaOnly && !j.relocation) continue;
      const k = j.search_query ?? "Added by link";
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(j);
    }
    return [...m.entries()];
  }, [jobs, visaOnly]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["my-jobs"] });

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

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Find Jobs</h1>
          <p className="text-sm text-muted-foreground">Search by keyword. Results are saved under each search.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setLinkOpen(true)}>
            <Link2 className="mr-1.5 h-3.5 w-3.5" /> Add by link
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link to="/dashboard/matches">
              <Sparkles className="mr-1.5 h-3.5 w-3.5" /> Jobs for my CV
            </Link>
          </Button>
        </div>
      </div>

      <SearchBar onDone={refresh} />
      <AlertsPanel />
      <AddByLink open={linkOpen} onClose={() => setLinkOpen(false)} onDone={refresh} />

      {(visaCount > 0 || visaOnly) && (
        <label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="h-4 w-4 accent-primary"
            checked={visaOnly}
            onChange={(e) => setVisaOnly(e.target.checked)}
          />
          Show only visa / relocation jobs <span className="text-muted-foreground">({visaCount})</span>
        </label>
      )}

      {groups.length === 0 ? (
        <Card className="border-border">
          <EmptyState
            icon={<Search className="h-7 w-7" />}
            title={visaOnly ? "No visa / relocation jobs yet" : "No searches yet"}
            desc={
              visaOnly
                ? "Try the source “Visa sponsorship / relocation”, or untick the filter to see all jobs."
                : "Search for a job title above. To find jobs that fit your CV instead, use Jobs for my CV."
            }
          />
        </Card>
      ) : (
        groups.map(([query, list]) => (
          <section key={query} className="space-y-2">
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-semibold">
                “{query}” <span className="font-normal text-muted-foreground">· {list.length} jobs</span>
              </h2>
              <span className="text-xs text-muted-foreground">{relTime(list[0].created_at)}</span>
            </div>
            <Card className="divide-y divide-border border-border">
              {list.map((j) => (
                <JobRow
                  key={j.id}
                  job={j}
                  saved={savedJobIds.has(j.id)}
                  saving={savingId === j.id}
                  onSave={() => save(j.id)}
                />
              ))}
            </Card>
          </section>
        ))
      )}
    </div>
  );
}
