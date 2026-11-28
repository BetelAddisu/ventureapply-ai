// Applicant profile field definitions — the single source of truth for the profile page
// and (later) the browser extension's form filler. Stored in applicant_profiles.fields (jsonb).
// `sensitive` fields are only filled with the applicant's explicit answer, never guessed.

export type FieldType = "text" | "email" | "tel" | "date" | "number" | "select" | "textarea" | "yesno";

export type FieldDef = {
  key: string;
  label: string;
  type: FieldType;
  options?: string[];
  placeholder?: string;
  help?: string;
  sensitive?: boolean;
  un?: boolean; // asked mainly by UN / international organisations
};

export type Section = { id: string; title: string; desc: string; fields: FieldDef[] };

export const LANGUAGE_LEVELS = ["Native", "Fluent", "Good", "Basic"] as const;
export type LanguageRow = { language: string; read: string; write: string; speak: string; understand: string };

export const PROFILE_SECTIONS: Section[] = [
  {
    id: "personal",
    title: "Personal details",
    desc: "As they appear on your passport or ID.",
    fields: [
      { key: "legal_first_name", label: "First name (legal)", type: "text" },
      { key: "legal_last_name", label: "Last name (legal)", type: "text" },
      { key: "middle_name", label: "Middle name", type: "text" },
      { key: "salutation", label: "Title", type: "select", options: ["Ms", "Mr", "Mx", "Dr"] },
      { key: "preferred_name", label: "Preferred name", type: "text" },
      { key: "date_of_birth", label: "Date of birth", type: "date", un: true },
      { key: "nationality", label: "Nationality", type: "text", placeholder: "Ethiopian" },
      { key: "second_nationality", label: "Other nationality", type: "text", un: true },
      { key: "gender", label: "Gender", type: "select", options: ["Female", "Male", "Non-binary", "Prefer not to say"], sensitive: true },
      { key: "marital_status", label: "Marital status", type: "select", options: ["Single", "Married", "Divorced", "Widowed", "Prefer not to say"], sensitive: true, un: true },
    ],
  },
  {
    id: "contact",
    title: "Contact and address",
    desc: "Used on every application.",
    fields: [
      { key: "email", label: "Email", type: "email" },
      { key: "phone", label: "Phone (with country code)", type: "tel", placeholder: "+251 …" },
      { key: "address_line", label: "Street address", type: "text" },
      { key: "address_line_2", label: "Address line 2", type: "text" },
      { key: "city", label: "City", type: "text" },
      { key: "postal_code", label: "Postal code", type: "text" },
      { key: "region", label: "State / region", type: "text" },
      { key: "country_of_residence", label: "Country of residence", type: "text" },
      { key: "linkedin", label: "LinkedIn URL", type: "text" },
      { key: "website", label: "Portfolio / website", type: "text" },
      { key: "github", label: "GitHub", type: "text" },
    ],
  },
  {
    id: "work",
    title: "Work eligibility and availability",
    desc: "Common screening questions.",
    fields: [
      { key: "authorized_countries", label: "Countries where you can work without a visa", type: "text", placeholder: "Ethiopia, Kenya" },
      { key: "needs_sponsorship", label: "Do you need visa sponsorship?", type: "yesno", sensitive: true },
      { key: "notice_period", label: "Notice period", type: "select", options: ["Immediately", "2 weeks", "1 month", "2 months", "3 months or more"] },
      { key: "earliest_start", label: "Earliest start date", type: "date" },
      { key: "willing_to_relocate", label: "Willing to relocate?", type: "yesno" },
      { key: "willing_to_travel", label: "Willing to travel?", type: "select", options: ["No", "Up to 25%", "Up to 50%", "More than 50%"] },
      { key: "salary_expectation", label: "Salary expectation", type: "text", placeholder: "e.g. 3,000 USD per month" },
      { key: "highest_education", label: "Highest education level", type: "select", options: ["Secondary", "Diploma", "Bachelor's", "Master's", "Doctorate"] },
      { key: "years_experience", label: "Years of work experience", type: "number" },
    ],
  },
  {
    id: "un",
    title: "UN and international organisations",
    desc: "Questions UN Careers and similar portals ask.",
    fields: [
      { key: "un_staff", label: "Are you a current UN staff member?", type: "yesno", un: true },
      { key: "un_index_number", label: "UN index number (if staff)", type: "text", un: true },
      { key: "relatives_in_un", label: "Relatives employed by the UN?", type: "yesno", un: true, help: "UN forms ask this. Give details in your saved answers if yes." },
      { key: "un_grade_level", label: "Current grade / level (if any)", type: "text", placeholder: "e.g. P-3, NO-B, G-6", un: true },
      { key: "duty_station_preferences", label: "Preferred duty stations", type: "text", placeholder: "Addis Ababa, Nairobi, Geneva", un: true },
    ],
  },
  {
    id: "voluntary",
    title: "Voluntary questions",
    desc: "Only filled in if you answer here. Never guessed.",
    fields: [
      { key: "disability", label: "Do you have a disability?", type: "select", options: ["No", "Yes", "Prefer not to say"], sensitive: true },
      { key: "veteran", label: "Veteran status (US forms)", type: "select", options: ["Not a veteran", "Veteran", "Prefer not to say"], sensitive: true },
    ],
  },
];

export type ApplicantFields = { [key: string]: string | LanguageRow[] | undefined; languages?: LanguageRow[] };

/** Stable key for a free-text question, so the same question asked by different sites matches. */
export function questionKey(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
}
