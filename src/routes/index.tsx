import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import {
  Bell,
  Building2,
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
      { title: "VentureApply — Find the right jobs and apply faster" },
      {
        name: "description",
        content:
          "Jobs from the UN, NGOs and top companies, CVs that fit each role, daily Telegram alerts, and an assistant that fills application forms for you to review. Free during beta.",
      },
      { property: "og:title", content: "VentureApply" },
      {
        property: "og:description",
        content: "Find UN, NGO and company jobs, build the right CV, and fill applications faster. Free during beta.",
      },
    ],
  }),
  component: Index,
});

const STEPS = [
  { icon: UserRound, title: "Build your profile once", desc: "Sign up, upload your CV or fill a short form. Your first CV is ready in minutes." },
  { icon: Search, title: "Find jobs that fit", desc: "Search by title, country and work type, or let us rank jobs against your CV." },
  { icon: Bell, title: "Get daily alerts", desc: "Connect Telegram in one tap and receive new matching jobs every morning." },
  { icon: MousePointerClick, title: "Apply faster", desc: "The VentureApply Assistant fills application forms from your profile. You check and submit." },
];

const FEATURES = [
  { icon: Globe2, title: "UN, NGO and international jobs", desc: "UN Careers, ReliefWeb (UN agencies and NGOs) and Google Jobs, alongside openings at companies people love to work for." },
  { icon: Target, title: "Jobs for my CV", desc: "Each job gets a fit score against your CV, with suggestions on what to add to your CV for that role." },
  { icon: FileText, title: "7 CV templates", desc: "ATS Classic, Modern, Europass-style, International organisation and more. Download as a real, text-based PDF." },
  { icon: Bell, title: "Telegram job alerts", desc: "Save up to 3 searches. New jobs arrive in Telegram each morning, never the same job twice." },
  { icon: MousePointerClick, title: "Application assistant", desc: "A browser extension that fills forms (UNDP and more), remembers your answers and works page by page." },
  { icon: RefreshCw, title: "Track every application", desc: "Saved, in progress, applied: see where each application stands in one place." },
];

const SOURCES = ["UN Careers", "ReliefWeb", "Google Jobs", "Greenhouse & Ashby company boards", "Jobicy (remote)", "Arbeitnow (visa sponsorship)"];

const PRINCIPLES = [
  { icon: ShieldCheck, title: "You stay in control", desc: "The assistant never submits an application unless you allow it, and never answers declarations or legal questions for you." },
  { icon: Lock, title: "Your data stays yours", desc: "Only you can see your data. Saved job-site logins are encrypted. We don't sell your information." },
  { icon: Building2, title: "Built for international careers", desc: "Country filters, per-skill language levels, UN-style questions, and CV formats for international organisations." },
];

const PERSONAS = [
  { icon: GraduationCap, title: "Graduates and young professionals", desc: "Find your first role and present your experience the way employers expect." },
  { icon: Globe2, title: "International-organisation careers", desc: "UN, NGO and development jobs in one search, with forms that ask the same questions filled for you." },
  { icon: RefreshCw, title: "Career switchers", desc: "See which roles fit your CV today and what to add to reach the ones you want." },
];

function Index() {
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
            Find the right jobs, and apply faster.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base text-muted-foreground md:text-lg">
            Jobs from the UN, NGOs and top companies, CVs that fit each role, daily alerts on Telegram, and an assistant
            that fills application forms for you to review.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link to="/auth">
              <Button size="lg">Build my profile</Button>
            </Link>
            <a href="#how">
              <Button size="lg" variant="outline">How it works</Button>
            </a>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="mt-20">
          <h2 className="mb-8 text-center text-2xl font-semibold">How it works</h2>
          <ol className="grid gap-4 md:grid-cols-4">
            {STEPS.map(({ icon: Icon, title, desc }, i) => (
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
        </section>

        {/* Features */}
        <section className="mt-20">
          <h2 className="mb-8 text-center text-2xl font-semibold">What you get</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="rounded-xl border border-border bg-card p-6">
                <Icon className="mb-3 h-5 w-5 text-primary" />
                <h3 className="font-medium">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
              </div>
            ))}
          </div>
          <p className="mt-6 text-center text-sm text-muted-foreground">
            Job sources: {SOURCES.join(" · ")}
          </p>
        </section>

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

        {/* Personas */}
        <section className="mt-20">
          <h2 className="mb-8 text-center text-2xl font-semibold">Who it helps</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {PERSONAS.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="rounded-xl border border-border bg-card p-6 text-center">
                <Icon className="mx-auto mb-3 h-6 w-6 text-primary" />
                <h3 className="font-medium">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="mt-20 rounded-2xl border border-border bg-card px-6 py-10 text-center">
          <h2 className="text-2xl font-semibold">Start with your profile</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
            It takes a few minutes, and everything is free during the beta.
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
