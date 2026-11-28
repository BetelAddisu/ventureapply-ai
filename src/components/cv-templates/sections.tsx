import type { ReactNode } from "react";

// Optional CV sections users can add in the CV Builder ("+ Add section"). Based on what common
// CV builders offer (Europass, Zety, Novoresume, Kickresume, Resume.io). One generic entry shape
// keeps storage and templates simple; each type only relabels the fields it uses.

export type SectionType =
  | "certifications"
  | "courses"
  | "volunteering"
  | "projects"
  | "awards"
  | "publications"
  | "conferences"
  | "memberships"
  | "interests"
  | "references"
  | "custom";

export type SectionItem = { title: string; subtitle?: string; date?: string; url?: string; description?: string };
export type CvSection = { id: string; type: SectionType; title: string; items: SectionItem[] };

type FieldKey = keyof SectionItem;
export const SECTION_TYPES: { type: SectionType; title: string; fields: Partial<Record<FieldKey, string>> }[] = [
  { type: "certifications", title: "Certifications & licences", fields: { title: "Certificate", subtitle: "Issuer", date: "Date", url: "Credential link" } },
  { type: "courses", title: "Courses & trainings", fields: { title: "Course", subtitle: "Institution / platform", date: "Date", description: "What you learned" } },
  { type: "volunteering", title: "Volunteering", fields: { title: "Role", subtitle: "Organisation", date: "Period", description: "What you did" } },
  { type: "projects", title: "Projects", fields: { title: "Project", subtitle: "Your role / tools", date: "Date", url: "Link", description: "Description" } },
  { type: "awards", title: "Awards & honours", fields: { title: "Award", subtitle: "Awarded by", date: "Date", description: "Details" } },
  { type: "publications", title: "Publications", fields: { title: "Title", subtitle: "Publisher / journal", date: "Date", url: "Link" } },
  { type: "conferences", title: "Conferences & presentations", fields: { title: "Talk or event", subtitle: "Event, place", date: "Date" } },
  { type: "memberships", title: "Memberships & affiliations", fields: { title: "Organisation", subtitle: "Role", date: "Since" } },
  { type: "interests", title: "Interests", fields: { title: "Interest", description: "Details (optional)" } },
  { type: "references", title: "References", fields: { title: "Name", subtitle: "Position, organisation", description: "Email / phone" } },
  { type: "custom", title: "Custom section", fields: { title: "Title", subtitle: "Subtitle", date: "Date", description: "Description" } },
];

export const sectionDef = (t: SectionType) => SECTION_TYPES.find((s) => s.type === t)!;

/** Renders the user's extra sections inside a template, using that template's heading style. */
export function ExtraSections({
  sections,
  heading,
  muted = "text-gray-600",
  compact = false,
}: {
  sections?: CvSection[];
  heading: (title: string) => ReactNode;
  muted?: string;
  compact?: boolean;
}) {
  const shown = (sections ?? []).filter((s) => s.items.some((i) => i.title?.trim()));
  if (!shown.length) return null;
  return (
    <>
      {shown.map((s) => (
        <section key={s.id} className="mt-5">
          {heading(s.title)}
          {s.type === "interests" && compact ? (
            <p>{s.items.map((i) => i.title).filter(Boolean).join(", ")}</p>
          ) : (
            s.items
              .filter((i) => i.title?.trim())
              .map((i, k) => (
                <div key={k} className="mb-2 break-inside-avoid">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-semibold">
                      {i.title}
                      {i.subtitle && <span className={`font-normal ${muted}`}>, {i.subtitle}</span>}
                    </p>
                    {i.date && <p className={`shrink-0 text-xs ${muted}`}>{i.date}</p>}
                  </div>
                  {i.url && <p className={`break-all text-xs ${muted}`}>{i.url}</p>}
                  {i.description && <p className="mt-0.5 whitespace-pre-line">{i.description}</p>}
                </div>
              ))
          )}
        </section>
      ))}
    </>
  );
}
