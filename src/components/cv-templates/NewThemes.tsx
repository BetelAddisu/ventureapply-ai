import type { ReactNode } from "react";
import type { ResumeData, ResumeWork } from "./types";
import { ExtraSections } from "./sections";

// Four templates added 2026-11: ATS Classic, Modern two-column, Europass-style,
// International organisation. All use explicit print-safe colours and keep each
// entry together across page breaks.

type Props = { data: ResumeData };

const dates = (w: { startDate?: string; endDate?: string }) =>
  [w.startDate, w.endDate].filter(Boolean).join(" – ");

function contactBits(data: ResumeData) {
  const b = data.basics ?? { name: "" };
  return [b.email, b.phone, b.location?.city, ...(b.profiles ?? []).map((p) => p.url)].filter(Boolean) as string[];
}

function Entry({ children }: { children: ReactNode }) {
  return <div className="mb-3 break-inside-avoid">{children}</div>;
}

function Highlights({ items }: { items?: string[] }) {
  if (!items?.length) return null;
  return (
    <ul className="mt-1 list-disc space-y-0.5 pl-5">
      {items.map((h, i) => (
        <li key={i}>{h.replace(/^[•\-–]\s*/, "")}</li>
      ))}
    </ul>
  );
}

// ─── ATS Classic: one column, standard headings, no colour or graphics ─────

export function AtsClassicTheme({ data }: Props) {
  const b = data.basics ?? { name: "" };
  const H = ({ children }: { children: ReactNode }) => (
    <h2 className="mb-2 mt-5 border-b border-black pb-0.5 text-sm font-bold uppercase">{children}</h2>
  );
  return (
    <div className="bg-white font-serif text-[13px] leading-snug text-black">
      <h1 className="text-2xl font-bold">{b.name || "Your Name"}</h1>
      {b.label && <p className="text-sm">{b.label}</p>}
      <p className="mt-1 text-xs">{contactBits(data).join(" | ")}</p>
      {b.summary && (
        <>
          <H>Summary</H>
          <p>{b.summary}</p>
        </>
      )}
      {!!data.work?.length && (
        <>
          <H>Experience</H>
          {data.work.map((w, i) => (
            <Entry key={i}>
              <p className="font-bold">
                {w.position}
                {w.company && `, ${w.company}`}
              </p>
              {dates(w) && <p className="text-xs">{dates(w)}</p>}
              <Highlights items={w.highlights} />
            </Entry>
          ))}
        </>
      )}
      {!!data.education?.length && (
        <>
          <H>Education</H>
          {data.education.map((e, i) => (
            <Entry key={i}>
              <p className="font-bold">{e.studyType}</p>
              <p>
                {e.institution}
                {e.endDate && `, ${e.endDate}`}
              </p>
            </Entry>
          ))}
        </>
      )}
      {!!data.skills?.length && (
        <>
          <H>Skills</H>
          <p>{data.skills.map((s) => s.name).join(", ")}</p>
        </>
      )}
      {!!data.languages?.length && (
        <>
          <H>Languages</H>
          <p>{data.languages.map((l) => (l.fluency ? `${l.language} (${l.fluency})` : l.language)).join(", ")}</p>
        </>
      )}
      <ExtraSections sections={data.sections} heading={(t) => <H>{t}</H>} compact muted="text-black" />
    </div>
  );
}

// ─── Modern two-column: sidebar with contact, skills, languages ────────────

export function ModernTwoColumnTheme({ data }: Props) {
  const b = data.basics ?? { name: "" };
  const Side = ({ title, children }: { title: string; children: ReactNode }) => (
    <section className="mb-5">
      <h2 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">{title}</h2>
      {children}
    </section>
  );
  const Main = ({ title, children }: { title: string; children: ReactNode }) => (
    <section className="mb-5">
      <h2 className="mb-2 border-b border-slate-200 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-700">
        {title}
      </h2>
      {children}
    </section>
  );
  return (
    <div className="grid grid-cols-[34%_66%] bg-white text-[13px] leading-snug text-slate-800">
      <aside className="bg-slate-800 p-5 text-slate-100">
        <h1 className="text-xl font-bold leading-tight text-white">{b.name || "Your Name"}</h1>
        {b.label && <p className="mt-1 text-sm text-slate-300">{b.label}</p>}
        <div className="mt-5">
          <Side title="Contact">
            {contactBits(data).map((c, i) => (
              <p key={i} className="break-all text-xs">
                {c}
              </p>
            ))}
          </Side>
          {!!data.skills?.length && (
            <Side title="Skills">
              <ul className="space-y-0.5 text-xs">
                {data.skills.map((s, i) => (
                  <li key={i}>{s.name}</li>
                ))}
              </ul>
            </Side>
          )}
          {!!data.languages?.length && (
            <Side title="Languages">
              {data.languages.map((l, i) => (
                <p key={i} className="text-xs">
                  {l.language}
                  {l.fluency && <span className="text-slate-400"> · {l.fluency}</span>}
                </p>
              ))}
            </Side>
          )}
        </div>
      </aside>
      <main className="p-6">
        {b.summary && (
          <Main title="Profile">
            <p>{b.summary}</p>
          </Main>
        )}
        {!!data.work?.length && (
          <Main title="Experience">
            {data.work.map((w, i) => (
              <Entry key={i}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-semibold text-slate-900">{w.position}</p>
                  <p className="shrink-0 text-xs text-slate-500">{dates(w)}</p>
                </div>
                <p className="text-xs text-slate-600">{w.company}</p>
                <Highlights items={w.highlights} />
              </Entry>
            ))}
          </Main>
        )}
        {!!data.education?.length && (
          <Main title="Education">
            {data.education.map((e, i) => (
              <Entry key={i}>
                <p className="font-semibold text-slate-900">{e.studyType}</p>
                <p className="text-xs text-slate-600">
                  {e.institution}
                  {e.endDate && ` · ${e.endDate}`}
                </p>
              </Entry>
            ))}
          </Main>
        )}
        <ExtraSections
          sections={data.sections}
          heading={(t) => (
            <h2 className="mb-2 border-b border-slate-200 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-700">{t}</h2>
          )}
          muted="text-slate-500"
        />
      </main>
    </div>
  );
}

// ─── Europass-style: label column on the left, EU section order ───────────

export function EuropassTheme({ data }: Props) {
  const b = data.basics ?? { name: "" };
  const Row = ({ label, children }: { label: string; children: ReactNode }) => (
    <div className="grid grid-cols-[28%_72%] gap-4 break-inside-avoid border-t border-blue-100 py-3">
      <p className="text-right text-[11px] font-semibold uppercase tracking-wide text-blue-800">{label}</p>
      <div>{children}</div>
    </div>
  );
  const work = (w: ResumeWork, i: number) => (
    <Entry key={i}>
      {dates(w) && <p className="text-xs text-blue-800">{dates(w)}</p>}
      <p className="font-semibold">{w.position}</p>
      <p className="text-xs text-gray-600">{w.company}</p>
      <Highlights items={w.highlights} />
    </Entry>
  );
  return (
    <div className="bg-white text-[13px] leading-snug text-gray-900">
      <div className="mb-2 grid grid-cols-[28%_72%] gap-4 border-b-4 border-blue-800 pb-3">
        <p className="text-right text-xs font-semibold uppercase tracking-widest text-blue-800">Curriculum vitae</p>
        <div>
          <h1 className="text-2xl font-bold">{b.name || "Your Name"}</h1>
          {b.label && <p className="text-sm text-gray-700">{b.label}</p>}
        </div>
      </div>
      <Row label="Personal information">
        {contactBits(data).map((c, i) => (
          <p key={i}>{c}</p>
        ))}
      </Row>
      {b.summary && (
        <Row label="About me">
          <p>{b.summary}</p>
        </Row>
      )}
      {!!data.work?.length && <Row label="Work experience">{data.work.map(work)}</Row>}
      {!!data.education?.length && (
        <Row label="Education and training">
          {data.education.map((e, i) => (
            <Entry key={i}>
              {e.endDate && <p className="text-xs text-blue-800">{e.endDate}</p>}
              <p className="font-semibold">{e.studyType}</p>
              <p className="text-xs text-gray-600">{e.institution}</p>
            </Entry>
          ))}
        </Row>
      )}
      {!!data.languages?.length && (
        <Row label="Language skills">
          <table className="w-full text-left text-xs">
            <tbody>
              {data.languages.map((l, i) => (
                <tr key={i} className="border-b border-gray-100">
                  <td className="py-1 font-semibold">{l.language}</td>
                  <td className="py-1 text-gray-700">{l.fluency ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Row>
      )}
      {!!data.skills?.length && (
        <Row label="Digital and other skills">
          <p>{data.skills.map((s) => s.name).join(" · ")}</p>
        </Row>
      )}
      {(data.sections ?? [])
        .filter((sec) => sec.items.some((i) => i.title?.trim()))
        .map((sec) => (
          <Row key={sec.id} label={sec.title}>
            <ExtraSections sections={[{ ...sec, title: "" }]} heading={() => null} />
          </Row>
        ))}
    </div>
  );
}

// ─── International organisation (UN/AU style) ──────────────────────────────

export function InternationalOrgTheme({ data }: Props) {
  const b = data.basics ?? { name: "" };
  const H = ({ children }: { children: ReactNode }) => (
    <h2 className="mb-2 mt-5 bg-sky-50 px-2 py-1 text-xs font-bold uppercase tracking-wider text-sky-900">{children}</h2>
  );
  return (
    <div className="bg-white text-[13px] leading-snug text-gray-900">
      <div className="border-b-2 border-sky-900 pb-3">
        <h1 className="text-2xl font-bold text-sky-950">{b.name || "Your Name"}</h1>
        {b.label && <p className="text-sm font-medium text-gray-700">{b.label}</p>}
        <p className="mt-1 text-xs text-gray-700">{contactBits(data).join("  •  ")}</p>
      </div>
      {b.summary && (
        <>
          <H>Professional summary</H>
          <p>{b.summary}</p>
        </>
      )}
      {!!data.languages?.length && (
        <>
          <H>Languages</H>
          <div className="grid grid-cols-2 gap-x-6 text-xs">
            {data.languages.map((l, i) => (
              <p key={i}>
                <span className="font-semibold">{l.language}</span>
                {l.fluency && `: ${l.fluency}`}
              </p>
            ))}
          </div>
        </>
      )}
      {!!data.work?.length && (
        <>
          <H>Professional experience</H>
          {data.work.map((w, i) => (
            <Entry key={i}>
              <div className="grid grid-cols-[24%_76%] gap-3">
                <p className="text-xs font-medium text-sky-900">{dates(w) || "Dates"}</p>
                <div>
                  <p className="font-semibold">{w.position}</p>
                  <p className="text-xs italic text-gray-600">{w.company}</p>
                  <Highlights items={w.highlights} />
                </div>
              </div>
            </Entry>
          ))}
        </>
      )}
      {!!data.education?.length && (
        <>
          <H>Education</H>
          {data.education.map((e, i) => (
            <Entry key={i}>
              <div className="grid grid-cols-[24%_76%] gap-3">
                <p className="text-xs font-medium text-sky-900">{e.endDate}</p>
                <div>
                  <p className="font-semibold">{e.studyType}</p>
                  <p className="text-xs text-gray-600">{e.institution}</p>
                </div>
              </div>
            </Entry>
          ))}
        </>
      )}
      {!!data.skills?.length && (
        <>
          <H>Core competencies and skills</H>
          <p>{data.skills.map((s) => s.name).join(" • ")}</p>
        </>
      )}
      <ExtraSections sections={data.sections} heading={(t) => <H>{t}</H>} />
    </div>
  );
}
