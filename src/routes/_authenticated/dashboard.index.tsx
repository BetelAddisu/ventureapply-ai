import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { FileText, Sparkles, Search, Bot, ArrowRight, HandCoins } from "lucide-react";
import { rememberedSection } from "@/lib/sections";

export const Route = createFileRoute("/_authenticated/dashboard/")({
  component: DashboardHome,
});

interface DashboardMetrics {
  totalCVs: number;
  matchedJobs: number;
  tailoredCVs: number;
  appliedJobs: number;
}

function DashboardHome() {
  const navigate = useNavigate();
  // After sign-in (once per browser session), open the section the user uses: Funding users land on Funding home.
  useEffect(() => {
    try {
      if (sessionStorage.getItem("va-landed")) return;
      sessionStorage.setItem("va-landed", "1");
    } catch {
      return;
    }
    if (rememberedSection() === "funding") navigate({ to: "/dashboard/funding", replace: true });
  }, [navigate]);
  const [name, setName] = useState<string>("");
  const [metrics, setMetrics] = useState<DashboardMetrics>({
    totalCVs: 0,
    matchedJobs: 0,
    tailoredCVs: 0,
    appliedJobs: 0,
  });
  const [loading, setLoading] = useState(true);

  const fetchUserData = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    // Fetch user profile for name
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .maybeSingle();
    if (profile?.full_name) setName(profile.full_name);

    // Fetch all metrics in parallel
    const [cvsResult, matchesResult, tailoredResult, applicationsResult] = await Promise.all([
      supabase.from("cvs").select("id", { count: "exact" }).eq("user_id", user.id),
      supabase.from("job_matches").select("id", { count: "exact" }).eq("user_id", user.id),
      supabase.from("cvs").select("title").eq("user_id", user.id).ilike("title", "%tailored%"),
      supabase.from("job_applications").select("id", { count: "exact" }).eq("user_id", user.id),
    ]);

    setMetrics({
      totalCVs: cvsResult.count ?? 0,
      matchedJobs: matchesResult.count ?? 0,
      tailoredCVs: tailoredResult.data?.length ?? 0,
      appliedJobs: applicationsResult.count ?? 0,
    });
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchUserData();
  }, [fetchUserData]);

  const cards = [
    { to: "/dashboard/cv-builder", icon: FileText, title: "CV Builder", desc: "Create an ATS-ready CV." },
    { to: "/dashboard/jobs", icon: Search, title: "Find Jobs", desc: "Search by job title, country and work type." },
    { to: "/dashboard/matches", icon: Sparkles, title: "Jobs for my CV", desc: "Jobs ranked by fit, with what to add to your CV." },
    { to: "/dashboard/agent", icon: Bot, title: "Applications", desc: "Track saved jobs and applications." },
  ];

  const statCards = [
    { label: "Saved CVs", value: metrics.totalCVs },
    { label: "Matched Jobs", value: metrics.matchedJobs },
    { label: "Tailored", value: metrics.tailoredCVs },
    { label: "Applications", value: metrics.appliedJobs },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <p className="text-xs uppercase tracking-widest text-muted-foreground">Jobs</p>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-semibold">Welcome back{name ? `, ${name.split(" ")[0]}` : ""}</h1>
          <span className="rounded-md border border-border px-2.5 py-1 text-xs text-muted-foreground">All features free during beta</span>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {loading
          ? statCards.map((s) => (
              <Card key={s.label} className="glass border-border p-5 animate-pulse">
                <p className="text-xs text-muted-foreground">{s.label}</p>
                <div className="mt-2 h-8 w-12 rounded bg-muted" />
              </Card>
            ))
          : statCards.map((s) => (
              <Card key={s.label} className="glass border-border p-5">
                <p className="text-xs text-muted-foreground">{s.label}</p>
                <p className="mt-2 text-2xl font-semibold">{s.value}</p>
              </Card>
            ))}
      </div>

      <Link to="/dashboard/funding" className="group block">
        <Card className="flex items-center gap-3 border-dashed border-border p-4 text-sm transition hover:border-primary/50">
          <HandCoins className="h-4 w-4 text-primary" />
          <span className="flex-1">
            Looking for grants or programmes for a project or startup? <b>Open the Funding section</b>.
          </span>
          <ArrowRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-1" />
        </Card>
      </Link>

      <div className="grid gap-4 md:grid-cols-2">
        {cards.map((c) => (
          <Link key={c.to} to={c.to} className="group">
            <Card className="glass flex items-center gap-4 border-border p-5 transition hover:border-primary/50 hover:glow">
              <div className="grid h-11 w-11 place-items-center rounded-lg bg-transparent text-primary">
                <c.icon className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <div className="font-medium">{c.title}</div>
                <div className="text-sm text-muted-foreground">{c.desc}</div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-primary" />
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
