import { useEffect, useState } from "react";
import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import { FileText, Sparkles, Search, Target, ClipboardList, UserRound, LogOut, Zap, Settings, Home, FolderOpen, Landmark, FolderKanban, FilePen, Puzzle, BriefcaseBusiness, HandCoins } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent,
  SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar,
} from "@/components/ui/sidebar";
import { isHomePath, rememberedSection, rememberSection, SECTION_HOME, sectionOfPath, type AppSection } from "@/lib/sections";
import { toast } from "sonner";
import { useCVCache } from "@/hooks/use-cv-cache";

// Two sections, chosen with the switch at the top: Jobs (find a job, apply) and Funding (find grants for a
// project or startup, prepare applications). Each follows its own journey.
// `tier` is kept for future pricing but not shown: everything is free during the beta.
type NavItem = { title: string; url: string; icon: typeof Home; tier: "Free" | "Paid" | "Premium" };
type NavGroup = { label: string; items: NavItem[] };
const SECTIONS: Record<AppSection, NavGroup[]> = {
  jobs: [
    {
      label: "Get started",
      items: [
        { title: "Jobs home", url: "/dashboard", icon: Home, tier: "Free" },
        { title: "Applicant profile", url: "/dashboard/applicant", icon: UserRound, tier: "Free" },
        { title: "CV Builder", url: "/dashboard/cv-builder", icon: FileText, tier: "Free" },
        { title: "AI Tailor", url: "/dashboard/tailor", icon: Sparkles, tier: "Free" },
        { title: "Resume Vault", url: "/dashboard/resumes", icon: FolderOpen, tier: "Free" },
      ],
    },
    {
      label: "Find work",
      items: [
        { title: "Find Jobs", url: "/dashboard/jobs", icon: Search, tier: "Paid" },
        { title: "Jobs for my CV", url: "/dashboard/matches", icon: Target, tier: "Paid" },
      ],
    },
    {
      label: "Apply",
      items: [{ title: "Applications", url: "/dashboard/agent", icon: ClipboardList, tier: "Premium" }],
    },
  ],
  funding: [
    {
      label: "Get started",
      items: [
        { title: "Funding home", url: "/dashboard/funding", icon: Home, tier: "Free" },
        { title: "My projects", url: "/dashboard/projects", icon: FolderKanban, tier: "Free" },
      ],
    },
    {
      label: "Find funding",
      items: [{ title: "Find Grants", url: "/dashboard/grants", icon: Landmark, tier: "Free" }],
    },
    {
      label: "Apply",
      items: [
        { title: "Proposals", url: "/dashboard/proposals", icon: FilePen, tier: "Free" },
        { title: "Grant Assistant", url: "/dashboard/grant-assistant", icon: Puzzle, tier: "Free" },
      ],
    },
  ],
};

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const path = useRouterState({ select: (r) => r.location.pathname });
  const navigate = useNavigate();
  const { hasUnsavedCache, clearCache, cachedTitle } = useCVCache();
  // The section follows the page you're on; on shared pages (settings) it's the one you chose last.
  // Initial value from the URL only, so server and first client render agree (no flash on Funding pages).
  const [section, setSection] = useState<AppSection>(() => sectionOfPath(path) ?? "jobs");
  useEffect(() => {
    const fromPath = sectionOfPath(path);
    setSection(fromPath ?? rememberedSection());
    // Jobs home is where everyone lands after sign-in: don't let it overwrite the remembered section
    // (Jobs home itself sends Funding users on to Funding home). The switch remembers explicit choices.
    if (fromPath && !isHomePath(path)) rememberSection(fromPath);
  }, [path]);
  const switchTo = (s: AppSection) => {
    if (s === section) return;
    rememberSection(s);
    setSection(s);
    navigate({ to: SECTION_HOME[s] });
  };

  const signOut = async () => {
    // Check for unsaved CV cache before signing out
    if (hasUnsavedCache()) {
      const confirmed = window.confirm(
        `You have an unsaved CV "${cachedTitle}" in cache. Would you like to save it first?\n\nClick OK to save, or Cancel to discard.`
      );
      if (confirmed) {
        // Navigate to CV builder to save first
        navigate({ to: "/dashboard/cv-builder" });
        toast.info("Go to CV Builder to save your CV");
        return;
      } else {
        // Discard unsaved cache
        clearCache();
      }
    }

    await supabase.auth.signOut();
    toast.success("Signed out successfully");
    navigate({ to: "/auth", replace: true });
  };

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border">
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex items-center gap-2 px-2 py-1.5">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary glow">
            <Zap className="h-4 w-4 text-primary-foreground" />
          </div>
          {!collapsed && <span className="font-semibold tracking-tight">VentureApply</span>}
        </div>
        {!collapsed && (
          <div className="px-2 pb-1.5">
            <p className="rounded-md border border-sidebar-border px-2 py-1 text-xs text-muted-foreground">
              All features free during beta
            </p>
          </div>
        )}
      </SidebarHeader>
      <SidebarContent>
        <div className={`px-2 pt-2 ${collapsed ? "space-y-1" : ""}`} role="tablist" aria-label="Section">
          <div className={collapsed ? "flex flex-col gap-1" : "grid grid-cols-2 gap-1 rounded-lg border border-sidebar-border p-1"}>
            {(
              [
                ["jobs", "Jobs", BriefcaseBusiness],
                ["funding", "Funding", HandCoins],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={section === key}
                title={collapsed ? label : undefined}
                onClick={() => switchTo(key)}
                className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium transition-colors ${
                  section === key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && label}
              </button>
            ))}
          </div>
        </div>
        {SECTIONS[section].map((g) => (
          <SidebarGroup key={g.label}>
            <SidebarGroupLabel>{g.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {g.items.map((item) => {
                  const active =
                    item.url === "/dashboard"
                      ? path === "/dashboard" || path === "/dashboard/"
                      : path === item.url || path.startsWith(item.url + "/");
                  return (
                    <SidebarMenuItem key={item.url}>
                      <SidebarMenuButton asChild isActive={active} tooltip={item.title}>
                        <Link to={item.url} className="flex items-center gap-2">
                          <item.icon className="h-4 w-4" />
                          {!collapsed && <span className="flex-1">{item.title}</span>}
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild>
              <Link to="/dashboard/settings"><Settings className="h-4 w-4" />{!collapsed && <span>Settings</span>}</Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={signOut}><LogOut className="h-4 w-4" />{!collapsed && <span>Sign out</span>}</SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
