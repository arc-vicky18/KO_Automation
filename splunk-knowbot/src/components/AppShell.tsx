import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, ScanSearch, Sparkles, Wand2, BellRing, BarChart3, Regex, Database, Plug, Settings as SettingsIcon, Activity, Tags, Telescope, Workflow, GitMerge, Briefcase, FileText } from "lucide-react";
import { motion } from "framer-motion";
import { api } from "@/lib/api";
import { useLiveMetrics } from "@/hooks/use-realtime";

const nav = [
  { group: "Operate", items: [
    { to: "/", label: "Dashboard", icon: LayoutDashboard },
    { to: "/log-explorer", label: "Log Explorer", icon: ScanSearch },
    { to: "/activity", label: "Activity Monitor", icon: Activity },
  ]},
  { group: "Intelligence", items: [
    { to: "/tags", label: "Tag Studio", icon: Tags },
    { to: "/threat-hunting", label: "Threat Hunting", icon: Telescope },
    { to: "/correlation", label: "Correlation", icon: GitMerge },
  ]},
  { group: "Response", items: [
    { to: "/alerts", label: "Alert Studio", icon: BellRing },
    { to: "/cases", label: "Cases", icon: Briefcase },
    { to: "/playbooks", label: "Playbooks", icon: Workflow },
  ]},
  { group: "Knowledge", items: [
    { to: "/dashboards", label: "Dashboard Builder", icon: BarChart3 },
    { to: "/generator", label: "KO Generator", icon: Wand2 },
    { to: "/repository", label: "Repository", icon: Database },
    { to: "/reports", label: "Reports", icon: FileText },
  ]},
  { group: "Lab", items: [
    { to: "/ai-assistant", label: "AI Assistant", icon: Sparkles },
    { to: "/regex-lab", label: "Regex Lab", icon: Regex },
    { to: "/integrations", label: "Integrations", icon: Plug },
    { to: "/settings", label: "Settings", icon: SettingsIcon },
  ]},
] as const;

export function AppShell() {
  const { location } = useRouterState();
  const metrics = useLiveMetrics();
  return (
    <div className="min-h-screen flex bg-background text-foreground">
      <aside className="w-60 shrink-0 border-r border-sidebar-border bg-sidebar text-sidebar-foreground flex flex-col">
        <div className="px-4 h-14 flex items-center gap-2 border-b border-sidebar-border">
          <div className="size-7 rounded-md bg-primary/20 grid place-items-center glow-primary">
            <span className="text-primary font-bold text-sm">K</span>
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold">Splunk KnowBot</div>
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Intelligence Layer</div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto py-2">
          {nav.map(group => (
            <div key={group.group} className="mb-2">
              <div className="px-4 py-1 text-[10px] uppercase tracking-widest text-muted-foreground/70">{group.group}</div>
              {group.items.map(({ to, label, icon: Icon }) => {
                const active = location.pathname === to || (to !== "/" && location.pathname.startsWith(to));
                return (
                  <Link key={to} to={to} className={`relative flex items-center gap-2.5 px-4 py-1.5 text-sm transition-colors ${active ? "text-sidebar-primary" : "text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-sidebar-accent"}`}>
                    {active && <motion.span layoutId="nav-active" className="absolute left-0 top-1 bottom-1 w-0.5 bg-primary rounded-r" />}
                    <Icon className="size-4" />
                    <span>{label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="px-4 py-3 border-t border-sidebar-border text-[11px] text-muted-foreground space-y-1">
          <div className="flex items-center gap-2">
            <span className={`size-2 rounded-full ${api.usingMock ? "bg-warning" : "bg-success"} animate-pulse`} />
            {api.usingMock ? "Mock mode" : "Live backend"}
          </div>
          <div className="flex items-center justify-between">
            <span>Stream</span>
            <span className="tabular-nums text-primary">{metrics.eps} EPS</span>
          </div>
        </div>
      </aside>
      <main className="flex-1 min-w-0 flex flex-col">
        <Outlet />
      </main>
    </div>
  );
}
