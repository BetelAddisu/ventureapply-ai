import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import { FileText, Sparkles, Search, Target, ClipboardList, UserRound, LogOut, Zap, Settings, Home, FolderOpen, Landmark, FolderKanban, FilePen } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent,
  SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar,
} from "@/components/ui/sidebar";
import { toast } from "sonner";
import { useCVCache } from "@/hooks/use-cv-cache";

// Sidebar follows the user journey, which also runs Free → Paid → Premium.
// `tier` is kept for future pricing but not shown: everything is free during the beta.
type NavItem = { title: string; url: string; icon: typeof Home; tier: "Free" | "Paid" | "Premium" };
const groups: { label: string; items: NavItem[] }[] = [
  {
    label: "Get started",
    items: [
      { title: "Dashboard", url: "/dashboard", icon: Home, tier: "Free" },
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
    label: "Funding",
    items: [
      { title: "My projects", url: "/dashboard/projects", icon: FolderKanban, tier: "Free" },
      { title: "Find Grants", url: "/dashboard/grants", icon: Landmark, tier: "Free" },
      { title: "Proposals", url: "/dashboard/proposals", icon: FilePen, tier: "Free" },
    ],
  },
  {
    label: "Apply",
    items: [{ title: "Applications", url: "/dashboard/agent", icon: ClipboardList, tier: "Premium" }],
  },
];

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const path = useRouterState({ select: (r) => r.location.pathname });
  const navigate = useNavigate();
  const { hasUnsavedCache, clearCache, cachedTitle } = useCVCache();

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
        {groups.map((g) => (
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
