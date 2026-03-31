import { Link, useLocation } from "wouter";
import {
  LayoutDashboard,
  Globe,
  Activity,
  Settings,
  LogOut,
  CreditCard,
  ChevronUp,
  Zap,
  Bell,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { useLocation as useWouterLocation } from "wouter";
import { cn } from "@/lib/utils";

const navItems = [
  { title: "Dashboard", url: "/app", icon: LayoutDashboard },
  { title: "Monitors", url: "/app/monitors", icon: Globe },
  { title: "Alerts", url: "/app/alerts", icon: Bell },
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
      <circle cx="16" cy="16" r="13" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="16" cy="16" r="5" fill="currentColor" />
      <line x1="16" y1="3" x2="16" y2="8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="16" y1="24" x2="16" y2="29" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="3" y1="16" x2="8" y2="16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="24" y1="16" x2="29" y2="16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

const PLAN_LABELS: Record<string, { label: string; color: string }> = {
  starter: { label: "Starter", color: "text-muted-foreground" },
  pro: { label: "Pro", color: "text-primary" },
  agency: { label: "Agency", color: "text-amber-500" },
  enterprise: { label: "Enterprise", color: "text-violet-400" },
};

function UserAvatar({ name, size = 28 }: { name: string; size?: number }) {
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
  return (
    <div
      style={{ width: size, height: size }}
      className="rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center flex-shrink-0"
    >
      <span className="text-[10px] font-semibold text-primary leading-none">{initials || "?"}</span>
    </div>
  );
}

export function AppSidebar() {
  const [location] = useWouterLocation();
  const { user, logout } = useAuth();
  const [, setLocation] = useLocation();

  const { data: unreadData } = useQuery<{ count: number }>({
    queryKey: ["/api/alerts/unread-count"],
    enabled: !!user,
    refetchInterval: 30000, // Poll for new alerts every 30s
  });

  const unreadCount = unreadData?.count ?? 0;

  const handleLogout = async () => {
    await logout();
    setLocation("/");
  };

  const planInfo = PLAN_LABELS[user?.plan || "starter"] || PLAN_LABELS.starter;

  return (
    <Sidebar>
      <SidebarHeader className="px-4 py-4 border-b border-sidebar-border">
        <Link href="/">
          <div className="flex items-center gap-2.5 cursor-pointer" data-testid="link-logo">
            <span className="text-primary">
              <PageWatchLogo size={22} />
            </span>
            <div className="flex flex-col leading-none">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-semibold tracking-tight text-sidebar-foreground">
                  PageWatch
                </span>
                <span className="text-[10px] font-mono font-medium px-1 py-0.5 rounded bg-primary/15 text-primary border border-primary/25">
                  AI
                </span>
              </div>
              <span className="text-[10px] text-sidebar-foreground/40 mt-0.5 tracking-wide">
                competitor intelligence
              </span>
            </div>
          </div>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-xs text-sidebar-foreground/40 uppercase tracking-widest px-4 pt-4 pb-1">
            Navigation
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => {
                const isActive = location === item.url;
                const showAlertBadge = item.title === "Alerts" && unreadCount > 0;
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      className={cn(
                        "text-sm",
                        isActive
                          ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                          : "text-sidebar-foreground/70 hover:text-sidebar-foreground"
                      )}
                    >
                      <Link href={item.url} data-testid={`link-nav-${item.title.toLowerCase()}`}>
                        <item.icon className="w-4 h-4" />
                        <span>{item.title}</span>
                        {showAlertBadge && (
                          <Badge
                            variant="destructive"
                            className="ml-auto text-[10px] px-1.5 py-0 min-w-[1.25rem] h-4 rounded-full"
                            data-testid="badge-alerts-count"
                          >
                            {unreadCount}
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

        {/* Settings link */}
        <SidebarGroup className="mt-auto">
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={location === "/app/settings"}
                  className={cn(
                    "text-sm",
                    location === "/app/settings"
                      ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                      : "text-sidebar-foreground/50 hover:text-sidebar-foreground"
                  )}
                >
                  <Link href="/app/settings" data-testid="link-nav-settings">
                    <Settings className="w-4 h-4" />
                    <span>Settings</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-2">
        {user ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="w-full flex items-center gap-2.5 rounded-lg px-2 py-2 hover:bg-sidebar-accent transition-colors"
                data-testid="button-user-menu"
              >
                <UserAvatar name={user.name || user.email} />
                <div className="flex-1 min-w-0 text-left">
                  <p className="text-xs font-medium text-sidebar-foreground truncate leading-none mb-0.5">
                    {user.name || user.email}
                  </p>
                  <p className={cn("text-[10px] leading-none", planInfo.color)}>
                    {planInfo.label} plan
                  </p>
                </div>
                <ChevronUp className="w-3.5 h-3.5 text-sidebar-foreground/40" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="w-48 mb-1">
              <div className="px-2 py-1.5">
                <p className="text-xs font-medium truncate">{user.email}</p>
                <p className={cn("text-[10px]", planInfo.color)}>{planInfo.label} plan</p>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/app/settings" className="cursor-pointer gap-2" data-testid="link-settings">
                  <Settings className="w-3.5 h-3.5" />
                  Settings & Billing
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={handleLogout}
                className="gap-2 text-destructive focus:text-destructive"
                data-testid="button-sidebar-logout"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <div className="px-2 py-2">
            <Link href="/login">
              <button className="w-full text-xs text-sidebar-foreground/50 hover:text-sidebar-foreground transition-colors">
                Sign in
              </button>
            </Link>
          </div>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}
