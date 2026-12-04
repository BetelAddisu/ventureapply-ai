import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ArrowRight, BriefcaseBusiness, CalendarClock, ExternalLink, FilePen, FolderKanban, Landmark, Plus, Puzzle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { listGrantProjects } from "@/lib/grant-projects.functions";
import { listProposals } from "@/lib/proposals.functions";
import { filledCount, PROJECT_KEYS } from "@/lib/grant-project-fields";
import { inWindow, PROGRAMMES, PROGRAMMES_REVIEWED } from "@/lib/grant-programmes";

export const Route = createFileRoute("/_authenticated/dashboard/funding")({
  component: FundingHome,
});

const STATUS_LABEL = { draft: "Draft", ready: "Ready", submitted: "Submitted" } as const;

function FundingHome() {
  const projectsFn = useServerFn(listGrantProjects);
  const proposalsFn = useServerFn(listProposals);
  const { data: projects = [], isLoading: lp } = useQuery({ queryKey: ["grant-projects"], queryFn: () => projectsFn() });
  const { data: proposals = [], isLoading: lq } = useQuery({ queryKey: ["proposals"], queryFn: () => proposalsFn() });

  // The user's own month, set after mount (the server runs in UTC: avoids a hydration mismatch).
  const [month, setMonth] = useState<number | null>(null);
  useEffect(() => setMonth(new Date().getMonth() + 1), []);
  const next = month ? (month % 12) + 1 : null;
  const openNow = month ? PROGRAMMES.filter((p) => inWindow(p.window, month)) : [];
  const openingNext = month && next ? PROGRAMMES.filter((p) => !inWindow(p.window, month) && inWindow(p.window, next)) : [];
  const active = proposals.filter((p) => p.status !== "submitted");

  const steps = [
    { done: projects.length > 0, title: "Describe your project once", desc: "Upload a concept note or pitch deck; the facts are reused in every application.", to: "/dashboard/projects" as const, cta: "My projects" },
    { done: false, title: "Find grants that fit", desc: "Grants.gov, the EU portal and programmes for African founders, ranked by fit.", to: "/dashboard/grants" as const, cta: "Find Grants" },
    { done: proposals.length > 0, title: "Prepare the application", desc: "Paste the call; get answers drafted from your project, within the limits.", to: "/dashboard/proposals" as const, cta: "Proposals" },
    { done: false, title: "Fill the online form", desc: "The Grant Assistant extension fills it from your proposal. You review and submit.", to: "/dashboard/grant-assistant" as const, cta: "Grant Assistant" },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <p className="text-xs uppercase tracking-widest text-muted-foreground">Funding</p>
        <h1 className="mt-1 text-3xl font-semibold">Find funding for your project or startup</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          VentureApply doesn't give grants. It helps you find grants, prizes and programmes that fit, and prepare
          stronger applications, the same way it helps with jobs.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {steps.map((s, i) => (
          <Card key={s.title} className="flex flex-col gap-2 border-border p-4">
            <p className="text-xs text-muted-foreground">
              Step {i + 1}
              {s.done && <span className="ml-2 font-medium text-emerald-600 dark:text-emerald-400">done</span>}
            </p>
            <p className="font-medium">{s.title}</p>
            <p className="flex-1 text-sm text-muted-foreground">{s.desc}</p>
            <Button variant="outline" size="sm" asChild className="w-fit">
              <Link to={s.to}>
                {s.cta} <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3 border-border p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-semibold">
              <FilePen className="h-4 w-4 text-primary" /> Proposals in progress
            </h2>
            <Button size="sm" variant="ghost" asChild>
              <Link to="/dashboard/proposals" search={{ id: undefined, project: undefined, from: undefined }}>
                <Plus className="mr-1 h-3.5 w-3.5" /> New
              </Link>
            </Button>
          </div>
          {lq ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : active.length === 0 ? (
            <p className="text-sm text-muted-foreground">No proposals in progress. Use “Tailor a proposal” on a grant, or start a new one.</p>
          ) : (
            <ul className="divide-y divide-border">
              {active.slice(0, 6).map((p) => (
                <li key={p.id}>
                  <Link to="/dashboard/proposals" search={{ id: p.id }} className="flex items-center justify-between gap-3 py-2 text-sm hover:text-primary">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{p.title}</span>
                      <span className="text-xs text-muted-foreground">
                        {[p.funder, p.deadline && `Deadline ${p.deadline}`].filter(Boolean).join(" · ") || STATUS_LABEL[p.status]}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {p.answered}/{p.total}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="space-y-3 border-border p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-semibold">
              <FolderKanban className="h-4 w-4 text-primary" /> My projects
            </h2>
            <Button size="sm" variant="ghost" asChild>
              <Link to="/dashboard/projects" search={{ id: undefined }}>
                Open <ArrowRight className="ml-1 h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
          {lp ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : projects.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No project yet. Add one so proposals can be drafted from its facts: upload a concept note or pitch deck.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {projects.map((p) => {
                const pct = Math.round((filledCount(p.fields) / PROJECT_KEYS.length) * 100);
                return (
                  <li key={p.id}>
                    <Link to="/dashboard/projects" search={{ id: p.id }} className="flex items-center justify-between gap-3 py-2 text-sm hover:text-primary">
                      <span className="truncate font-medium">{p.name}</span>
                      <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                        <span className="h-1.5 w-20 overflow-hidden rounded bg-muted">
                          <span className="block h-full bg-primary" style={{ width: `${pct}%` }} />
                        </span>
                        {pct}% filled
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card className="space-y-3 border-border p-5">
        <h2 className="flex items-center gap-2 font-semibold">
          <CalendarClock className="h-4 w-4 text-primary" /> Programmes usually open now
        </h2>
        <p className="text-xs text-muted-foreground">
          From the VentureApply list of programmes for African founders (checked {PROGRAMMES_REVIEWED}). Windows are typical
          months from past years: always check the official page.
        </p>
        {month === null ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : [...openNow.map((p) => ({ p, when: "Usually open now" })), ...openingNext.map((p) => ({ p, when: "Usually opens next month" }))].length === 0 ? (
          <p className="text-sm text-muted-foreground">None of the listed programmes usually opens this month or next. Find Grants searches all sources.</p>
        ) : (
          <ul className="grid gap-2 md:grid-cols-2">
            {[...openNow.map((p) => ({ p, when: "Usually open now" })), ...openingNext.map((p) => ({ p, when: "Usually opens next month" }))].map(({ p, when }) => (
              <li key={p.id} className="rounded border border-border p-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-medium">{p.name}</span>
                  <a href={p.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${p.name}`} className="shrink-0 text-muted-foreground hover:text-primary">
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
                <p className="text-xs text-muted-foreground">
                  {when} · {p.kind} · {p.amount}
                </p>
                {p.note && <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">{p.note}</p>}
              </li>
            ))}
          </ul>
        )}
        <Button variant="outline" size="sm" asChild>
          <Link to="/dashboard/grants">
            <Landmark className="mr-1.5 h-3.5 w-3.5" /> Find grants for my project
          </Link>
        </Button>
      </Card>

      <div className="grid gap-3 md:grid-cols-2">
        <Link to="/dashboard/grant-assistant" className="group">
          <Card className="flex items-center gap-3 border-border p-4 text-sm transition hover:border-primary/50">
            <Puzzle className="h-4 w-4 text-primary" />
            <span className="flex-1">Grant Assistant extension: fill online grant forms from your proposal.</span>
            <ArrowRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-1" />
          </Card>
        </Link>
        <Link to="/dashboard" className="group">
          <Card className="flex items-center gap-3 border-dashed border-border p-4 text-sm transition hover:border-primary/50">
            <BriefcaseBusiness className="h-4 w-4 text-primary" />
            <span className="flex-1">Looking for a job instead? Open the Jobs section.</span>
            <ArrowRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-1" />
          </Card>
        </Link>
      </div>
    </div>
  );
}
