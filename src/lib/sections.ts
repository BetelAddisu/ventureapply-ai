// The two sections of the app: "jobs" (find a job and apply) and "funding" (find grants for a project or
// startup and prepare applications). Nothing is locked: the sidebar switch only changes which pages it shows.
export type AppSection = "jobs" | "funding";

const KEY = "va-section";
export const FUNDING_PATHS = ["/dashboard/funding", "/dashboard/projects", "/dashboard/grants", "/dashboard/proposals", "/dashboard/grant-assistant"];
export const JOBS_PATHS = ["/dashboard/applicant", "/dashboard/cv-builder", "/dashboard/tailor", "/dashboard/resumes", "/dashboard/jobs", "/dashboard/matches", "/dashboard/agent"];

const under = (path: string, list: string[]) => list.some((p) => path === p || path.startsWith(p + "/"));

export const isHomePath = (path: string) => path === "/dashboard" || path === "/dashboard/";

/** The section a page belongs to ("/dashboard" is Jobs home), or null for shared pages (settings). */
export function sectionOfPath(path: string): AppSection | null {
  if (isHomePath(path)) return "jobs"; // Jobs home
  if (under(path, FUNDING_PATHS)) return "funding";
  if (under(path, JOBS_PATHS)) return "jobs";
  return null;
}

export function rememberedSection(): AppSection {
  try {
    return localStorage.getItem(KEY) === "funding" ? "funding" : "jobs";
  } catch {
    return "jobs";
  }
}

export function rememberSection(s: AppSection) {
  try {
    localStorage.setItem(KEY, s);
  } catch {
    /* storage unavailable: fine */
  }
}

export const SECTION_HOME: Record<AppSection, string> = { jobs: "/dashboard", funding: "/dashboard/funding" };
