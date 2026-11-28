import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Building2, CheckCircle2, ExternalLink, Inbox, Search, Wand2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { listMyApplications, setApplicationStatus, type Application } from "@/lib/job-lists.functions";
import { ApplicationStatus, EmptyState, relTime } from "@/components/jobs/shared";

// Route path kept as /dashboard/agent so existing links keep working.
const appsQO = queryOptions({ queryKey: ["my-applications"], queryFn: () => listMyApplications() });

export const Route = createFileRoute("/_authenticated/dashboard/agent")({
  loader: ({ context }) => context.queryClient.ensureQueryData(appsQO),
  errorComponent: ({ error }) => (
    <div className="p-8 text-center text-sm text-muted-foreground">{(error as Error).message}</div>
  ),
  component: Applications,
});

const FILTERS = [
  { key: "all", label: "All" },
  { key: "queued", label: "Saved" },
  { key: "submitted", label: "Applied" },
  { key: "failed", label: "Not moving forward" },
] as const;

function Row({ a, onStatus }: { a: Application; onStatus: (s: "queued" | "submitted" | "failed") => void }) {
  return (
    <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-sm font-medium">{a.title}</p>
          <ApplicationStatus status={a.status} />
        </div>
        <div className="mt-1 flex flex-wrap gap-x-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Building2 className="h-3.5 w-3.5" /> {a.company}
          </span>
          <span>
            {a.status === "submitted" && a.applied_at ? `Applied ${relTime(a.applied_at)}` : `Saved ${relTime(a.created_at)}`}
          </span>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {a.url && (
          <Button size="sm" variant="outline" asChild>
            <a href={a.url} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Open posting
            </a>
          </Button>
        )}
        {a.status !== "submitted" ? (
          <Button size="sm" onClick={() => onStatus("submitted")}>
            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> Mark applied
          </Button>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => onStatus("failed")}>
            <XCircle className="mr-1.5 h-3.5 w-3.5" /> Not moving forward
          </Button>
        )}
      </div>
    </div>
  );
}

function Applications() {
  const queryClient = useQueryClient();
  const { data: apps } = useSuspenseQuery(appsQO);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const statusFn = useServerFn(setApplicationStatus);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: apps.length };
    for (const a of apps) c[a.status] = (c[a.status] ?? 0) + 1;
    return c;
  }, [apps]);
  const shown = filter === "all" ? apps : apps.filter((a) => a.status === filter);

  const setStatus = async (id: string, status: "queued" | "submitted" | "failed") => {
    try {
      await statusFn({ data: { id, status } });
      queryClient.invalidateQueries({ queryKey: ["my-applications"] });
    } catch (e: any) {
      toast.error(e.message ?? "Could not update");
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Applications</h1>
        <p className="text-sm text-muted-foreground">Jobs you saved, and where each application stands.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: "Saved", value: counts.queued ?? 0 },
          { label: "Applied", value: counts.submitted ?? 0 },
          { label: "Not moving forward", value: counts.failed ?? 0 },
        ].map((s) => (
          <Card key={s.label} className="border-border p-4">
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className="mt-1 text-2xl font-semibold">{s.value}</p>
          </Card>
        ))}
      </div>

      <Card className="border-border p-4">
        <div className="flex items-start gap-3">
          <Wand2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <div className="text-sm">
            <p className="font-medium">Assisted apply is coming</p>
            <p className="text-muted-foreground">
              Soon VentureApply will fill in application forms for you while you stay logged in to the job site. It
              will ask you for anything it doesn't know, and you check and submit.
            </p>
          </div>
        </div>
      </Card>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Button
            key={f.key}
            size="sm"
            variant={filter === f.key ? "default" : "outline"}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
            <span className="ml-1.5 text-xs opacity-70">{counts[f.key] ?? 0}</span>
          </Button>
        ))}
      </div>

      <Card className="divide-y divide-border border-border">
        {shown.length === 0 ? (
          <div>
            <EmptyState
              icon={<Inbox className="h-7 w-7" />}
              title="Nothing here yet"
              desc="Save jobs from Find Jobs or Jobs for my CV. They appear here so you can track them."
            />
            <div className="flex justify-center pb-8">
              <Button variant="outline" asChild>
                <Link to="/dashboard/jobs">
                  <Search className="mr-1.5 h-3.5 w-3.5" /> Find jobs
                </Link>
              </Button>
            </div>
          </div>
        ) : (
          shown.map((a) => <Row key={a.id} a={a} onStatus={(s) => setStatus(a.id, s)} />)
        )}
      </Card>
    </div>
  );
}
