/**
 * JSON Resume Standard Schema Types
 * @see https://jsonresume.org/schema/
 */

export interface ResumeProfile {
  network: string;
  username: string;
  url: string;
}

export interface ResumeBasics {
  name: string;
  label?: string;
  image?: string;
  email?: string;
  phone?: string;
  url?: string;
  summary?: string;
  location?: {
    address?: string;
    postalCode?: string;
    city?: string;
    countryCode?: string;
    region?: string;
  };
  profiles?: ResumeProfile[];
}

export interface ResumeWork {
  name?: string;
  company?: string;
  position?: string;
  url?: string;
  startDate?: string;
  endDate?: string;
  summary?: string;
  highlights?: string[];
}

export interface ResumeEducation {
  institution?: string;
  url?: string;
  area?: string;
  studyType?: string;
  startDate?: string;
  endDate?: string;
  score?: string;
  courses?: string[];
}

export interface ResumeSkill {
  name?: string;
  level?: string;
  keywords?: string[];
}

export interface ResumeProject {
  name?: string;
  description?: string;
  highlights?: string[];
  keywords?: string[];
  startDate?: string;
  endDate?: string;
  url?: string;
  roles?: string[];
  entity?: string;
  type?: string;
}

export interface ResumeReference {
  name?: string;
  description?: string;
  institution?: string;
}

export interface ResumeInterest {
  name?: string;
  keywords?: string[];
}

export interface ResumeLanguage {
  language?: string;
  fluency?: string;
}

export interface ResumeCertificate {
  name?: string;
  date?: string;
  issuer?: string;
  url?: string;
}

export interface ResumePublication {
  name?: string;
  publisher?: string;
  releaseDate?: string;
  website?: string;
  summary?: string;
}

/**
 * Full JSON Resume document structure
 */
export interface ResumeData {
  /** Optional extra sections added in the CV Builder (certifications, volunteering, …). */
  sections?: import("./sections").CvSection[];
  basics?: ResumeBasics;
  work?: ResumeWork[];
  education?: ResumeEducation[];
  skills?: ResumeSkill[];
  projects?: ResumeProject[];
  publications?: ResumePublication[];
  certificates?: ResumeCertificate[];
  interests?: ResumeInterest[];
  languages?: ResumeLanguage[];
  references?: ResumeReference[];
  meta?: {
    canonical?: string;
    version?: string;
    lastModified?: string;
    origin?: string;
  };
}

/**
 * Internal CV Builder format (used in dashboard.cv-builder.tsx)
 * This is converted to ResumeData for theme rendering
 */
export interface CVBuilderData {
  profile: {
    name: string;
    title: string;
    email: string;
    phone: string;
    summary: string;
    /** Optional (added 2026-11): city/country, links, for Europass & international CVs */
    location?: string;
    links?: string;
  };
  experiences: Array<{
    role: string;
    company: string;
    period: string;
    bullets: string;
  }>;
  education: Array<{
    degree: string;
    school: string;
    year: string;
  }>;
  skills: string;
  /** Optional: "English (Fluent), Amharic (Native)" */
  languages?: string;
  /** Optional extra sections ("+ Add section"). */
  sections?: import("./sections").CvSection[];
}

/**
 * Convert CVBuilderData to ResumeData for theme rendering
 */
export function cvBuilderToResumeData(cv: CVBuilderData): ResumeData {
  return {
    basics: {
      name: cv.profile.name,
      label: cv.profile.title,
      email: cv.profile.email,
      phone: cv.profile.phone,
      summary: cv.profile.summary,
      location: cv.profile.location ? { city: cv.profile.location } : undefined,
      profiles: (cv.profile.links ?? "")
        .split(/[\n,]+/)
        .map((u) => u.trim())
        .filter(Boolean)
        .map((url) => ({ network: "", username: "", url })),
    },
    work: cv.experiences
      .filter((e) => e.role || e.company)
      .map((e) => ({
        company: e.company,
        position: e.role,
        startDate: e.period.split(" - ")[0] || "",
        endDate: e.period.split(" - ")[1] || "",
        highlights: e.bullets ? e.bullets.split("\n").filter(Boolean) : [],
      })),
    education: cv.education
      .filter((e) => e.degree || e.school)
      .map((e) => ({
        institution: e.school,
        studyType: e.degree,
        endDate: e.year,
      })),
    skills: cv.skills
      ? cv.skills
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .map((name) => ({ name }))
      : [],
    projects: [],
    sections: cv.sections ?? [],
    languages: (cv.languages ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => {
        const m = s.match(/^(.*?)\s*\((.*)\)\s*$/);
        return m ? { language: m[1], fluency: m[2] } : { language: s };
      }),
  };
}

export type TemplateId =
  | "minimalist"
  | "creative"
  | "executive"
  | "ats"
  | "modern"
  | "europass"
  | "international";

/** Template picker options, shared by CV Builder and Resume Vault. */
export const TEMPLATES: { id: TemplateId; name: string; hint: string }[] = [
  { id: "ats", name: "ATS Classic", hint: "Plain one column. Safest for application systems." },
  { id: "minimalist", name: "Minimalist", hint: "Clean and modern, one column." },
  { id: "modern", name: "Modern two-column", hint: "Sidebar for contact, skills and languages." },
  { id: "executive", name: "Executive", hint: "Formal, for senior roles." },
  { id: "creative", name: "Creative", hint: "Colour accent, for design and media." },
  { id: "europass", name: "Europass-style", hint: "EU layout with languages. For EU applications." },
  { id: "international", name: "International organisation", hint: "UN/AU style: languages, competencies, full dates." },
];
