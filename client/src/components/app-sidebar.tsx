import { Link, useLocation } from "wouter";
import {
  LayoutDashboard,
  Globe,
  Activity,
  ChevronRight,
  Zap,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import { useQuery } from "@tanstack/react-query";
import type { ChangeEvent } from "@shared/schema";

const navItems = [
  { title: "Dashboard", url: "/app", icon: LayoutDashboard },
  { title: "Monitors", url: "/app/monitors", icon: Globe },
  { title: "Activity", url: "/app/activity", icon: Activity },
];

// SVG Logo mark — geometric eye/radar icon
function PageWatchLogo({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-label="PageWatch AI"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Outer ring */}
      <circle cx="16" cy="16" r="13" stroke="currentColor" strokeWidth="1.5" />
      {/* Inner circle — the "eye" */}
      <circle cx="16" cy="16" r="5" fill="currentColor" />
      {/* Scan line top */}
      <line x1="16" y1="3" x2="16" y2="8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      {/* Scan line bottom */}
      <line x1="16" y1="24" x2="16" y2="29" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      {/* Scan line left */}
      <line x1="3" y1="16" x2="8" y2="16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      {/* Scan line right */}
      <line x1="24" y1="16" x2="29" y2="16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function AppSidebar() {
  const [location] = useLocation();

  const { data: recentEvents } = useQuery<ChangeEvent[]>({
    queryKey: ["/api/change-events"],
  });

  // Count unread (last 24h)
  const recentCount = recentEvents?.filter((e) => {
    const d = new Date(e.detectedAt);
    const now = new Date();
    return now.getTime() - d.getTime() < 24 * 60 * 60 * 1000;
  }).length ?? 0;

  return (
    <Sidebar>
      <SidebarHeader className="px-4 py-4 border-b border-sidebar-border">
        <Link href="/">
          <div className="flex items-center gap-2.5 cursor-pointer" data-testid="link-logo">
            <span className="text-primary">
              <PageWatchLogo size={22} />
            </span>
            <div className="flex flex-col leading-none">
              <span className="font-semibold text-sm tracking-tight text-sidebar-foreground">
                PageWatch
              </span>
              <span className="text-[10px] text-muted-foreground tracking-widest uppercase font-medium">
                AI
              </span>
            </div>
          </div>
        </Link>
      </SidebarHeader>

      <SidebarContent className="pt-2">
        <SidebarGroup>
          <SidebarGroupLabel className="text-[10px] uppercase tracking-widest text-muted-foreground px-4 pb-1">
            Navigation
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => {
                const isActive =
                  item.url === "/app"
                    ? location === "/app" || location === "/app/"
                    : location.startsWith(item.url);
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton asChild data-active={isActive} data-testid={`nav-${item.title.toLowerCase()}`}>
                      <Link href={item.url} className="flex items-center gap-2.5">
                        <item.icon
                          className={`w-4 h-4 ${isActive ? "text-primary" : "text-muted-foreground"}`}
                        />
                        <span className={isActive ? "text-sidebar-foreground font-medium" : "text-muted-foreground"}>
                          {item.title}
                        </span>
                        {item.title === "Dashboard" && recentCount > 0 && (
                          <Badge
                            className="ml-auto text-[10px] px-1.5 py-0 h-4 min-w-[1.25rem] bg-destructive/15 text-destructive border-0"
                            data-testid="badge-recent-changes"
                          >
                            {recentCount}
                          </Badge>
                        )}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="px-4 py-4 border-t border-sidebar-border">
        <div className="flex items-center gap-2">
          <Zap className="w-3.5 h-3.5 text-primary" />
          <span className="text-xs text-muted-foreground">Pro Plan</span>
          <ChevronRight className="w-3 h-3 text-muted-foreground ml-auto" />
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
