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
} from "lucide-react";
import type { Monitor, ChangeEvent } from "@shared/schema";
import { formatDistanceToNow } from "date-fns";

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

interface MetricsData {
  totalMonitors: number;
  activeMonitors: number;
  changesLast7Days: number;
  criticalChanges: number;
}

export default function Dashboard() {
  const { data: metrics, isLoading: metricsLoading } = useQuery<MetricsData>({
    queryKey: ["/api/dashboard/metrics"],
  });

  const { data: monitors, isLoading: monitorsLoading } = useQuery<Monitor[]>({
    queryKey: ["/api/monitors"],
  });

  const { data: events, isLoading: eventsLoading } = useQuery<ChangeEvent[]>({
    queryKey: ["/api/change-events"],
  });

  const recentEvents = events?.slice(0, 6) ?? [];
  const activeMonitors = monitors?.filter((m) => m.status === "active") ?? [];

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto">
      {/* Page header */}
      <div className="mb-8">
        <h1 className="text-lg font-semibold tracking-tight mb-1" data-testid="heading-dashboard">
          Dashboard
        </h1>
        <p className="text-sm text-muted-foreground">
          Your monitoring overview at a glance
        </p>
      </div>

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

        {/* Active monitors */}
        <Card data-testid="metric-active-monitors">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Active
            </CardTitle>
            <Activity className="w-3.5 h-3.5 text-primary" />
          </CardHeader>
          <CardContent>
            {metricsLoading ? (
              <Skeleton className="h-7 w-10" />
            ) : (
              <div className="text-2xl font-semibold tabular-nums" data-testid="value-active-monitors">
                {metrics?.activeMonitors ?? 0}
              </div>
            )}
            <p className="text-xs text-muted-foreground mt-1">
              {metricsLoading ? <Skeleton className="h-3 w-16" /> : "running now"}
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
                        <div className="w-1.5 h-1.5 rounded-full bg-primary flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-medium truncate">{monitor.name}</div>
                          <div className="text-[10px] text-muted-foreground capitalize">{monitor.type} · {monitor.frequency}</div>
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
