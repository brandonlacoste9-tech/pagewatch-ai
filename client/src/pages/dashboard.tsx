import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Globe,
  Activity,
  AlertTriangle,
  TrendingUp,
  ArrowRight,
  Clock,
  Plus,
  Bell,
  XCircle,
  Bot,
  MousePointerClick,
  Rocket,
  Zap,
  Mail,
  MessageSquare,
} from "lucide-react";
import type { Monitor, ChangeEvent, Alert } from "@shared/schema";
import { formatDistanceToNow } from "date-fns";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

function severityColor(severity: string) {
  switch (severity) {
    case "critical": return "bg-destructive/10 text-destructive border-destructive/20";
    case "high": return "bg-orange-500/10 text-orange-500 dark:text-orange-400 border-orange-500/20";
    case "medium": return "bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 border-yellow-500/20";
    default: return "bg-muted text-muted-foreground border-muted";
  }
}

function changeTypeLabel(type: string) {
  const map: Record<string, string> = {
    pricing: "Pricing",
    copy: "Copy",
    cta: "CTA",
    legal: "Legal",
    layout: "Layout",
    product: "Product",
    removal: "Removal",
    addition: "Addition",
  };
  return map[type] ?? type;
}

function statusDot(status: string) {
  if (status === "active") return "bg-primary";
  if (status === "paused") return "bg-muted-foreground";
  if (status === "scanning") return "bg-primary animate-pulse";
  if (status === "error") return "bg-destructive";
  return "bg-muted-foreground";
}

interface MetricsData {
  totalMonitors: number;
  activeMonitors: number;
  changesLast7Days: number;
  criticalChanges: number;
  unreadAlerts: number;
  plan: string;
  planName: string;
  capabilities: { notifications: boolean; webhooks: boolean; apiAccess: boolean };
  subscription: { status: string; currentPeriodEnd: string; cancelAtPeriodEnd: boolean } | null;
}

export default function Dashboard() {
  const { user } = useAuth();
  const { data: metrics, isLoading: metricsLoading } = useQuery<MetricsData>({
    queryKey: ["/api/dashboard/metrics"],
  });

  const { data: monitors, isLoading: monitorsLoading } = useQuery<Monitor[]>({
    queryKey: ["/api/monitors"],
  });

  const { data: events, isLoading: eventsLoading } = useQuery<ChangeEvent[]>({
    queryKey: ["/api/change-events"],
  });

  const { data: alertsData } = useQuery<Alert[]>({
    queryKey: ["/api/alerts"],
    refetchInterval: 30000,
  });

  const recentEvents = events?.slice(0, 6) ?? [];
  const activeMonitors = monitors?.filter((m) => m.status === "active" || m.status === "scanning") ?? [];
  const unreadAlerts = (alertsData ?? []).filter(a => a.read === 0).slice(0, 5);

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto">
      {/* Page header */}
      <div className="mb-8">
        <h1 className="text-lg font-semibold tracking-tight mb-1" data-testid="heading-dashboard">
          {user?.name ? `Good work, ${user.name.split(" ")[0]}` : "Dashboard"}
        </h1>
        <p className="text-sm text-muted-foreground">
          Your monitoring overview at a glance
        </p>
      </div>

      {/* Upgrade nudge for Starter users */}
      {!metricsLoading && metrics?.plan === "starter" && (metrics?.totalMonitors ?? 0) > 0 && (
        <div className="mb-6 rounded-lg border border-primary/20 bg-gradient-to-r from-primary/[0.04] to-transparent p-4" data-testid="banner-upgrade-nudge">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center flex-shrink-0">
              <Rocket className="w-4 h-4 text-primary" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold">Unlock the full power of PageWatch</p>
              <p className="text-xs text-muted-foreground mt-0.5">Upgrade to Pro for hourly scans, 25 monitors, and real-time email & Slack notifications.</p>
              <div className="flex items-center gap-4 mt-3">
                <Link href="/app/settings">
                  <Button size="sm" className="h-7 text-xs gap-1.5" data-testid="button-upgrade-cta">
                    <Zap className="w-3 h-3" /> Upgrade to Pro — $49/mo
                  </Button>
                </Link>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> Hourly scans</span>
                  <span className="flex items-center gap-1"><Mail className="w-3 h-3" /> Email alerts</span>
                  <span className="flex items-center gap-1"><MessageSquare className="w-3 h-3" /> Slack</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* First-time CTA banner */}
      {!metricsLoading && metrics?.totalMonitors === 0 && (
        <div className="mb-8 flex items-center justify-between gap-4 rounded-lg border border-primary/25 bg-primary/5 px-5 py-4" data-testid="banner-empty-dashboard">
          <div>
            <p className="text-sm font-medium">No monitors yet</p>
            <p className="text-xs text-muted-foreground mt-0.5">Add a competitor URL to start tracking changes automatically.</p>
          </div>
          <Link href="/app/monitors">
            <Button size="sm" className="flex-shrink-0 gap-1.5" data-testid="button-add-monitor-banner">
              <Plus className="w-3.5 h-3.5" />
              Add monitor
            </Button>
          </Link>
        </div>
      )}

      {/* Unread alerts banner */}
      {unreadAlerts.length > 0 && (
        <div className="mb-6 rounded-lg border border-primary/20 bg-primary/[0.03] p-4" data-testid="banner-unread-alerts">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-primary" />
              <h2 className="text-sm font-semibold">Unread Alerts</h2>
              <Badge variant="destructive" className="text-[10px] px-1.5 py-0 h-4 rounded-full">
                {metrics?.unreadAlerts ?? unreadAlerts.length}
              </Badge>
            </div>
            <Link href="/app/alerts">
              <Button variant="ghost" size="sm" className="text-xs text-muted-foreground gap-1" data-testid="link-view-all-alerts">
                View all
                <ArrowRight className="w-3 h-3" />
              </Button>
            </Link>
          </div>
          <div className="space-y-1.5">
            {unreadAlerts.map((alert) => {
              const mon = monitors?.find(m => m.id === alert.monitorId);
              return (
                <Link key={alert.id} href={`/app/monitors/${alert.monitorId}`}>
                  <div
                    className="flex items-start gap-2.5 px-3 py-2 rounded-md hover:bg-background/50 transition-colors cursor-pointer"
                    data-testid={`card-alert-unread-${alert.id}`}
                  >
                    <div className={cn("mt-0.5 flex-shrink-0", alert.severity === "critical" ? "text-destructive" : alert.severity === "high" ? "text-orange-500" : "text-yellow-600 dark:text-yellow-400")}>
                      {alert.type === "error" ? <XCircle className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-medium truncate">{alert.title}</span>
                        {alert.scanSource === "automatic" && <Bot className="w-3 h-3 text-muted-foreground flex-shrink-0" />}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {mon?.name} · {formatDistanceToNow(new Date(alert.createdAt), { addSuffix: true })}
                      </div>
                    </div>
                    <Badge className={`text-[10px] px-1.5 py-0 h-4 border flex-shrink-0 ${severityColor(alert.severity)}`}>
                      {alert.severity}
                    </Badge>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* KPI metrics row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {/* Total monitors */}
        <Card data-testid="metric-total-monitors">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Monitors
            </CardTitle>
            <Globe className="w-3.5 h-3.5 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {metricsLoading ? (
              <Skeleton className="h-7 w-12" />
            ) : (
              <div className="text-2xl font-semibold tabular-nums" data-testid="value-total-monitors">
                {metrics?.totalMonitors ?? 0}
              </div>
            )}
            <p className="text-xs text-muted-foreground mt-1">
              {metricsLoading ? <Skeleton className="h-3 w-16" /> : `${metrics?.activeMonitors ?? 0} active`}
            </p>
          </CardContent>
        </Card>

        {/* Changes this week */}
        <Card data-testid="metric-changes-week">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Changes / 7d
            </CardTitle>
            <TrendingUp className="w-3.5 h-3.5 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {metricsLoading ? (
              <Skeleton className="h-7 w-10" />
            ) : (
              <div className="text-2xl font-semibold tabular-nums" data-testid="value-changes-week">
                {metrics?.changesLast7Days ?? 0}
              </div>
            )}
            <p className="text-xs text-muted-foreground mt-1">
              {metricsLoading ? <Skeleton className="h-3 w-20" /> : "across all monitors"}
            </p>
          </CardContent>
        </Card>

        {/* Critical changes */}
        <Card data-testid="metric-critical-changes">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Critical
            </CardTitle>
            <AlertTriangle className="w-3.5 h-3.5 text-destructive" />
          </CardHeader>
          <CardContent>
            {metricsLoading ? (
              <Skeleton className="h-7 w-8" />
            ) : (
              <div
                className={`text-2xl font-semibold tabular-nums ${
                  (metrics?.criticalChanges ?? 0) > 0 ? "text-destructive" : ""
                }`}
                data-testid="value-critical-changes"
              >
                {metrics?.criticalChanges ?? 0}
              </div>
            )}
            <p className="text-xs text-muted-foreground mt-1">
              {metricsLoading ? <Skeleton className="h-3 w-14" /> : "last 7 days"}
            </p>
          </CardContent>
        </Card>

        {/* Unread alerts */}
        <Card data-testid="metric-unread-alerts">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Unread
            </CardTitle>
            <Bell className="w-3.5 h-3.5 text-primary" />
          </CardHeader>
          <CardContent>
            {metricsLoading ? (
              <Skeleton className="h-7 w-10" />
            ) : (
              <div
                className={`text-2xl font-semibold tabular-nums ${
                  (metrics?.unreadAlerts ?? 0) > 0 ? "text-primary" : ""
                }`}
                data-testid="value-unread-alerts"
              >
                {metrics?.unreadAlerts ?? 0}
              </div>
            )}
            <p className="text-xs text-muted-foreground mt-1">
              {metricsLoading ? <Skeleton className="h-3 w-16" /> : "alerts pending"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Two-column layout: recent changes + active monitors */}
      <div className="grid md:grid-cols-5 gap-6">
        {/* Recent change events — wide column */}
        <div className="md:col-span-3">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold tracking-tight">Recent Changes</h2>
            <Link href="/app/monitors">
              <Button variant="ghost" size="sm" className="text-xs text-muted-foreground gap-1">
                All monitors
                <ArrowRight className="w-3 h-3" />
              </Button>
            </Link>
          </div>

          {eventsLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="bg-card border border-card-border rounded-md p-4">
                  <div className="flex items-start gap-3">
                    <Skeleton className="h-4 w-4 mt-0.5 rounded" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-48" />
                      <Skeleton className="h-3 w-full" />
                      <Skeleton className="h-3 w-3/4" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : recentEvents.length === 0 ? (
            <div className="bg-card border border-card-border rounded-md p-10 text-center">
              <Activity className="w-8 h-8 text-muted-foreground mx-auto mb-3 opacity-40" />
              <p className="text-sm text-muted-foreground">No changes detected yet.</p>
              <p className="text-xs text-muted-foreground mt-1">
                Add monitors and run a scan to start tracking changes.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentEvents.map((event) => {
                const monitor = monitors?.find((m) => m.id === event.monitorId);
                return (
                  <Link key={event.id} href={`/app/monitors/${event.monitorId}`}>
                    <div
                      className="bg-card border border-card-border rounded-md p-4 hover-elevate cursor-pointer"
                      data-testid={`card-event-${event.id}`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex-shrink-0">
                          <AlertTriangle
                            className={`w-4 h-4 ${
                              event.severity === "critical"
                                ? "text-destructive"
                                : event.severity === "high"
                                ? "text-orange-500 dark:text-orange-400"
                                : event.severity === "medium"
                                ? "text-yellow-600 dark:text-yellow-400"
                                : "text-muted-foreground"
                            }`}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <span className="text-sm font-medium truncate">
                              {monitor?.name ?? "Unknown monitor"}
                            </span>
                            <Badge className={`text-[10px] px-1.5 py-0 h-4 border ${severityColor(event.severity)}`} data-testid={`badge-severity-${event.id}`}>
                              {event.severity}
                            </Badge>
                            <Badge className="text-[10px] px-1.5 py-0 h-4 bg-muted text-muted-foreground border-0">
                              {changeTypeLabel(event.changeType)}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground line-clamp-2">{event.aiSummary}</p>
                          <div className="flex items-center gap-1 mt-2 text-[10px] text-muted-foreground">
                            <Clock className="w-3 h-3" />
                            {formatDistanceToNow(new Date(event.detectedAt), { addSuffix: true })}
                          </div>
                        </div>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Active monitors — narrow column */}
        <div className="md:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold tracking-tight">Active Monitors</h2>
            <Link href="/app/monitors">
              <Button variant="ghost" size="sm" className="text-xs text-muted-foreground gap-1">
                Manage
                <ArrowRight className="w-3 h-3" />
              </Button>
            </Link>
          </div>

          {monitorsLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="bg-card border border-card-border rounded-md p-3">
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-3 w-3 rounded-full" />
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-4 w-12 ml-auto" />
                  </div>
                </div>
              ))}
            </div>
          ) : activeMonitors.length === 0 ? (
            <div className="bg-card border border-card-border rounded-md p-8 text-center">
              <Globe className="w-7 h-7 text-muted-foreground mx-auto mb-2 opacity-40" />
              <p className="text-xs text-muted-foreground">No active monitors.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {activeMonitors.slice(0, 7).map((monitor) => {
                const monitorEvents = events?.filter((e) => e.monitorId === monitor.id) ?? [];
                const latestEvent = monitorEvents[0];
                return (
                  <Link key={monitor.id} href={`/app/monitors/${monitor.id}`}>
                    <div
                      className="bg-card border border-card-border rounded-md p-3 hover-elevate cursor-pointer"
                      data-testid={`card-monitor-active-${monitor.id}`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div className={cn("w-1.5 h-1.5 rounded-full flex-shrink-0", statusDot(monitor.status))} />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-medium truncate">{monitor.name}</div>
                          <div className="text-[10px] text-muted-foreground capitalize">
                            {monitor.type} · {monitor.frequency}
                            {monitor.status === "scanning" && (
                              <span className="text-primary ml-1">scanning...</span>
                            )}
                          </div>
                        </div>
                        {latestEvent && (
                          <Badge className={`text-[10px] px-1.5 py-0 h-4 border flex-shrink-0 ${severityColor(latestEvent.severity)}`}>
                            {latestEvent.severity}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
