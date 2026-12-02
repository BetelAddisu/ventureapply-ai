import type { ReactNode } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type WorkType = "any" | "remote" | "hybrid" | "onsite";

// Countries offered in the filter (sent to Google Jobs as `location`).
export const COUNTRIES = [
  "Australia", "Canada", "Egypt", "Ethiopia", "France", "Germany", "Ghana", "India", "Ireland",
  "Kenya", "Netherlands", "Nigeria", "Rwanda", "South Africa", "Spain", "Sweden", "Switzerland",
  "Uganda", "United Arab Emirates", "United Kingdom", "United States",
];

/** Country + work type, used by Find Jobs and For You. "anywhere" = no country. */
export function LocationFilters({
  country,
  onCountry,
  workType,
  onWorkType,
  disabled,
}: {
  country: string;
  onCountry: (v: string) => void;
  workType: WorkType;
  onWorkType: (v: WorkType) => void;
  disabled?: boolean;
}) {
  return (
    <>
      <Select value={country} onValueChange={onCountry} disabled={disabled}>
        <SelectTrigger className="w-full sm:w-[180px]" aria-label="Country">
          <SelectValue placeholder="Country" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="anywhere">Anywhere</SelectItem>
          {COUNTRIES.map((c) => (
            <SelectItem key={c} value={c}>
              {c}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={workType} onValueChange={(v) => onWorkType(v as WorkType)} disabled={disabled}>
        <SelectTrigger className="w-full sm:w-[150px]" aria-label="Work type">
          <SelectValue placeholder="Work type" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="any">Any work type</SelectItem>
          <SelectItem value="remote">Remote</SelectItem>
          <SelectItem value="hybrid">Hybrid</SelectItem>
          <SelectItem value="onsite">On-site</SelectItem>
        </SelectContent>
      </Select>
    </>
  );
}

export function filterHint(country: string, workType: WorkType) {
  const where = country === "anywhere" ? "any country" : country;
  if (workType === "remote") {
    return country === "anywhere"
      ? "Remote jobs, worldwide."
      : `Remote jobs open to people in ${country}, plus worldwide remote roles.`;
  }
  if (workType === "any") return `All jobs in ${where}.`;
  return `${workType === "onsite" ? "On-site" : "Hybrid"} jobs in ${where}.`;
}

export function relTime(iso: string) {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

/** Match percentage as a ring-free, print-friendly block. */
export function ScoreBadge({ score }: { score: number }) {
  const tone =
    score >= 80
      ? "border-emerald-600/30 bg-emerald-600/10 text-emerald-700 dark:text-emerald-400"
      : score >= 60
        ? "border-primary/30 bg-primary/10 text-primary"
        : "border-border bg-muted text-muted-foreground";
  return (
    <div className={`flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-md border ${tone}`}>
      <span className="text-base font-semibold leading-none">{score}%</span>
      <span className="mt-1 text-[10px] uppercase tracking-wide opacity-80">fit</span>
    </div>
  );
}

const APP_STATUS: Record<string, { label: string; cls: string }> = {
  queued: { label: "Saved", cls: "border-border bg-muted text-foreground" },
  processing: { label: "In progress", cls: "border-amber-600/30 bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  submitted: { label: "Applied", cls: "border-emerald-600/30 bg-emerald-600/10 text-emerald-700 dark:text-emerald-400" },
  failed: { label: "Not moving forward", cls: "border-destructive/30 bg-destructive/10 text-destructive" },
};

export function ApplicationStatus({ status }: { status: string }) {
  const s = APP_STATUS[status] ?? { label: status, cls: "border-border bg-muted text-foreground" };
  return <span className={`inline-flex rounded border px-2 py-0.5 text-xs font-medium ${s.cls}`}>{s.label}</span>;
}

export function EmptyState({ icon, title, desc }: { icon: ReactNode; title: string; desc: string }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
      <div className="text-muted-foreground">{icon}</div>
      <p className="text-sm font-medium">{title}</p>
      <p className="max-w-sm text-sm text-muted-foreground">{desc}</p>
    </div>
  );
}

export type JobSource = "all" | "intl" | "companies" | "general" | "relocation";

export function SourceSelect({
  value,
  onChange,
  disabled,
}: {
  value: JobSource;
  onChange: (v: JobSource) => void;
  disabled?: boolean;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as JobSource)} disabled={disabled}>
      <SelectTrigger className="w-full sm:w-[200px]" aria-label="Source">
        <SelectValue placeholder="Source" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All sources</SelectItem>
        <SelectItem value="intl">UN &amp; international orgs</SelectItem>
        <SelectItem value="companies">Top companies</SelectItem>
        <SelectItem value="general">General job boards</SelectItem>
        <SelectItem value="relocation">Visa sponsorship / relocation</SelectItem>
      </SelectContent>
    </Select>
  );
}

const SOURCE_LABEL: Record<string, string> = {
  serpapi: "Google Jobs",
  jobicy: "Jobicy",
  arbeitnow: "Arbeitnow",
  reliefweb: "ReliefWeb",
  un_careers: "UN Careers",
  greenhouse: "company careers site",
  ashby: "company careers site",
  manual: "added by link",
};
export const sourceLabel = (s: string | null) => (s ? (SOURCE_LABEL[s] ?? s) : "");

/** Small badge for jobs that mention visa sponsorship or relocation help. */
export function RelocationBadge() {
  return (
    <span
      className="inline-flex items-center rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400"
      title="The posting mentions visa sponsorship or relocation help. Check the details on the employer's page."
    >
      Visa / relocation
    </span>
  );
}
