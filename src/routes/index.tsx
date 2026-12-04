import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Bell,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  CheckCircle2,
  FileDown,
  FolderKanban,
  HandCoins,
  Landmark,
  Lightbulb,
  Puzzle,
  Rocket,
  FileText,
  Globe2,
  GraduationCap,
  Lock,
  MousePointerClick,
  RefreshCw,
  Search,
  ShieldCheck,
  Target,
  UserRound,
  Zap,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { SiteFooter } from "@/components/site/legal";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "VentureApply — Find jobs and funding that fit you. Apply with less effort." },
      {
        name: "description",
        content:
          "Find UN, NGO and company jobs, or grants and programmes for your project or startup. Tailored CVs and proposals, daily job alerts, and assistants that fill application forms for you to review. Free during beta.",
      },
      { property: "og:title", content: "VentureApply" },
      {
        property: "og:description",
        content: "Find jobs and funding that fit you, and apply with less effort. Free during beta.",
      },
    ],
  }),
  component: Index,
});

type Item = { icon: typeof Bell; title: string; desc: string };
type Track = { steps: Item[]; features: Item[]; sourcesLabel: string; sources: string[]; personas: Item[]; cta: string; note?: string };

const TRACKS: Record<"jobs" | "funding", Track> = {
  jobs: {
    steps: [
      { icon: UserRound, title: "Build your profile once", desc: "Sign up, upload your CV or fill a short form. Your first CV is ready in minutes." },
      { icon: Search, title: "Find jobs that fit", desc: "Search by title, country and work type, or let us rank jobs against your CV." },
      { icon: Bell, title: "Get daily alerts", desc: "Connect Telegram in one tap and receive new matching jobs every morning." },
      { icon: MousePointerClick, title: "Apply faster", desc: "The VentureApply Assistant fills application forms from your profile. You check and submit." },
    ],
    features: [
      { icon: Globe2, title: "UN, NGO and international jobs", desc: "UN Careers, ReliefWeb (UN agencies and NGOs) and Google Jobs, alongside openings at companies people love to work for." },
      { icon: Target, title: "Jobs for my CV", desc: "Each job gets a fit score against your CV, with suggestions on what to add to your CV for that role." },
      { icon: Building2, title: "Visa sponsorship and relocation", desc: "Search jobs that offer visa sponsorship, see a badge on jobs that mention relocation help, and links to relocation job boards." },
      { icon: FileText, title: "7 CV templates", desc: "ATS Classic, Modern, Europass-style, International organisation and more. Download as a real, text-based PDF." },
      { icon: Bell, title: "Telegram job alerts", desc: "Save up to 3 searches. New jobs arrive in Telegram each morning, never the same job twice." },
      { icon: MousePointerClick, title: "Application assistant", desc: "A browser extension that fills forms (UNDP and more), remembers your answers and works page by page. Track every application in one place." },
    ],
    sourcesLabel: "Job sources",
    sources: ["UN Careers", "ReliefWeb", "Google Jobs", "Greenhouse & Ashby company boards", "Jobicy (remote)", "Arbeitnow (visa sponsorship)"],
    personas: [
      { icon: GraduationCap, title: "Graduates and young professionals", desc: "Find your first role and present your experience the way employers expect." },
      { icon: Globe2, title: "International-organisation careers", desc: "UN, NGO and development jobs in one search, with forms that ask the same questions filled for you." },
      { icon: RefreshCw, title: "Career switchers and people moving abroad", desc: "See which roles fit your CV today, and find jobs that sponsor visas." },
    ],
    cta: "Find jobs",
  },
  funding: {
    note: "VentureApply doesn't give grants. Like with jobs, it helps you find the right opportunities and prepare stronger applications.",
    steps: [
      { icon: FolderKanban, title: "Describe your project once", desc: "Upload a concept note or pitch deck (PDF, PowerPoint, Word). The facts are reused in every application." },
      { icon: Search, title: "Find grants that fit", desc: "Open calls and programmes ranked by fit with your project, with deadlines and eligibility warnings." },
      { icon: FileText, title: "Prepare the application", desc: "Paste the funding call. Answers are drafted from your project's facts, within each question's limit." },
      { icon: Puzzle, title: "Fill the online form", desc: "The Grant Assistant extension fills the funder's form from your proposal. You check and submit." },
    ],
    features: [
      { icon: Landmark, title: "Grant finder", desc: "Searches Grants.gov and the EU Funding & Tenders portal, plus a hand-picked list of programmes for African founders, and scores each against your project." },
      { icon: CalendarClock, title: "Programmes for African founders", desc: "24 grants, prizes, fellowships and accelerators (Tony Elumelu Foundation, Africa's Business Heroes, Anzisha, GSMA, UNICEF and more), with the months they usually open." },
      { icon: Lightbulb, title: "Proposals tailored to each call", desc: "The call's own questions, word limits and scoring criteria, answered from your facts. Missing facts are marked, never invented." },
      { icon: CheckCircle2, title: "Reviewer check", desc: "Score each answer against the funder's criteria and get concrete tips. Make it shorter, stronger or simpler in one click." },
      { icon: FileDown, title: "Concept note and Word export", desc: "Add a 2-page concept note and download the whole proposal as a Word file to share with your team." },
      { icon: Puzzle, title: "Grant Assistant extension", desc: "Fills online grant forms from your proposal and drafts answers to new questions. Never submits or signs for you." },
    ],
    sourcesLabel: "Funding sources",
    sources: ["Grants.gov", "EU Funding & Tenders portal", "VentureApply list of 24 programmes for African founders"],
    personas: [
      { icon: Rocket, title: "Founders and startups", desc: "Find equity-free grants, prizes and accelerators, and apply without starting from a blank page." },
      { icon: HandCoins, title: "NGOs and social enterprises", desc: "Match your projects to open calls and prepare concept notes and proposals faster." },
      { icon: Lightbulb, title: "Young innovators", desc: "Programmes for young founders and engineers across Africa, with what each one asks for." },
    ],
    cta: "Find funding",
  },
};

const PRINCIPLES = [
  { icon: ShieldCheck, title: "You stay in control", desc: "The assistants never submit an application unless you allow it, and never answer declarations, certifications or legal questions for you." },
  { icon: CheckCircle2, title: "Facts, not inventions", desc: "AI drafts use only what you wrote in your CV or project. Missing facts are marked for you to add. A ready sentence helps if a funder asks about AI use." },
  { icon: Lock, title: "Your data stays yours", desc: "Only you can see your CVs, projects and proposals. Saved job-site logins are encrypted. We don't sell your information." },
];

function Index() {
  // Two tabs; /#jobs and /#funding open the right one (shareable links).
  const [tab, setTab] = useState<"jobs" | "funding">("jobs");
  useEffect(() => {
    const read = () => setTab(window.location.hash === "#funding" ? "funding" : "jobs");
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const choose = (t: "jobs" | "funding") => {
    setTab(t);
    try {
      history.replaceState(null, "", `#${t}`);
    } catch {
      /* ignore */
    }
  };
  const track = TRACKS[tab];
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
        <Link to="/" className="flex items-center gap-2">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary">
            <Zap className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="text-lg font-semibold tracking-tight">VentureApply</span>
        </Link>
        <nav className="flex items-center gap-2">
          <ThemeToggle />
          <Link to="/auth" className="hidden sm:block">
            <Button variant="ghost" size="sm">Sign in</Button>
          </Link>
          <Link to="/auth">
            <Button size="sm">Get started free</Button>
          </Link>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 pb-20 pt-10">
        {/* Hero */}
        <section className="text-center">
          <p className="mx-auto mb-5 inline-flex rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
            Free during beta
          </p>
          <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight md:text-5xl">
            Find jobs and funding that fit you. Apply with less effort.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base text-muted-foreground md:text-lg">
            Looking for a job, or for grants for your project or startup? VentureApply finds the opportunities that fit,
            helps you prepare strong applications, and fills the forms for you to review.
          </p>
          <div role="tablist" aria-label="What are you looking for?" className="mx-auto mt-8 grid max-w-xl grid-cols-1 gap-2 rounded-xl border border-border bg-card p-1.5 sm:grid-cols-2">
            {(
              [
                ["jobs", "I'm looking for a job", BriefcaseBusiness],
                ["funding", "I'm looking for funding", HandCoins],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                role="tab"
                id={`tab-${key}`}
                aria-selected={tab === key}
                aria-controls="track"
                onClick={() => choose(key)}
                className={`flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-medium transition-colors ${
                  tab === key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4" /> {label}
              </button>
            ))}
          </div>
          {tab === "funding" && <p className="mx-auto mt-3 max-w-xl text-xs text-muted-foreground">For a project, startup or NGO.</p>}
        </section>

        <div id="track" role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {track.note && <p className="mx-auto mt-10 max-w-2xl rounded-lg border border-border bg-card px-4 py-3 text-center text-sm">{track.note}</p>}

          {/* How it works */}
          <section id="how" className="mt-14">
            <h2 className="mb-8 text-center text-2xl font-semibold">How it works</h2>
            <ol className="grid gap-4 md:grid-cols-4">
              {track.steps.map(({ icon: Icon, title, desc }, i) => (
                <li key={title} className="rounded-xl border border-border bg-card p-5">
                  <div className="mb-3 flex items-center gap-2 text-primary">
                    <span className="grid h-7 w-7 place-items-center rounded-full border border-primary/30 text-xs font-semibold">{i + 1}</span>
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="font-medium">{title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
                </li>
              ))}
            </ol>
            <div className="mt-6 text-center">
              <Link to="/auth">
                <Button size="lg">{track.cta}</Button>
              </Link>
            </div>
          </section>

          {/* Features */}
          <section className="mt-20">
            <h2 className="mb-8 text-center text-2xl font-semibold">What you get</h2>
            <div className="grid gap-4 md:grid-cols-3">
              {track.features.map(({ icon: Icon, title, desc }) => (
                <div key={title} className="rounded-xl border border-border bg-card p-6">
                  <Icon className="mb-3 h-5 w-5 text-primary" />
                  <h3 className="font-medium">{title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
                </div>
              ))}
            </div>
            <p className="mt-6 text-center text-sm text-muted-foreground">
              {track.sourcesLabel}: {track.sources.join(" · ")}
            </p>
          </section>

          {/* Personas */}
          <section className="mt-20">
            <h2 className="mb-8 text-center text-2xl font-semibold">Who it helps</h2>
            <div className="grid gap-4 md:grid-cols-3">
              {track.personas.map(({ icon: Icon, title, desc }) => (
                <div key={title} className="rounded-xl border border-border bg-card p-6 text-center">
                  <Icon className="mx-auto mb-3 h-6 w-6 text-primary" />
                  <h3 className="font-medium">{title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Principles */}
        <section className="mt-20">
          <h2 className="mb-8 text-center text-2xl font-semibold">Responsible by design</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {PRINCIPLES.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="rounded-xl border border-border bg-card p-6">
                <Icon className="mb-3 h-5 w-5 text-primary" />
                <h3 className="font-medium">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="mt-20 rounded-2xl border border-border bg-card px-6 py-10 text-center">
          <h2 className="text-2xl font-semibold">One account for jobs and funding</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
            Switch between the Jobs and Funding sections any time. It takes a few minutes to start, and everything is free
            during the beta.
          </p>
          <Link to="/auth">
            <Button size="lg" className="mt-5">Get started free</Button>
          </Link>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
