import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, Link } from "wouter";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ArrowLeft,
  ExternalLink,
  Play,
  Clock,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Activity,
  PauseCircle,
  PlayCircle,
  Bot,
  MousePointerClick,
  Loader2,
  CheckCircle2,
  XCircle,
  Radio,
  Database,
} from "lucide-react";
import type { Monitor, ChangeEvent, ActivityLog } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { formatDistanceToNow, format } from "date-fns";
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
    pricing: "Pricing", copy: "Copy", cta: "CTA", legal: "Legal",
    layout: "Layout", product: "Product", removal: "Removal", addition: "Addition",
  };
  return map[type] ?? type;
}

interface EnrichedMonitor extends Monitor {
  hasBaseline?: boolean;
  snapshotCount?: number;
  latestSnapshotAt?: string | null;
  latestWordCount?: number | null;
}

function StatusBadge({ status }: { status: string }) {
  const configs: Record<string, { label: string; className: string; icon?: React.ReactNode }> = {
    active: { label: "Active", className: "bg-primary/10 text-primary border-primary/20", icon: <CheckCircle2 className="w-3 h-3" /> },
    paused: { label: "Paused", className: "bg-muted text-muted-foreground border-muted", icon: <PauseCircle className="w-3 h-3" /> },
    error: { label: "Error", className: "bg-destructive/10 text-destructive border-destructive/20", icon: <XCircle className="w-3 h-3" /> },
    scanning: { label: "Scanning...", className: "bg-primary/10 text-primary border-primary/20", icon: <Loader2 className="w-3 h-3 animate-spin" /> },
  };
  const config = configs[status] || configs.active;
  return (
    <Badge className={`text-[10px] px-1.5 py-0 h-4 border gap-1 ${config.className}`} data-testid="badge-monitor-status">
      {config.icon}
      {config.label}
    </Badge>
  );
}

function ChangeEventCard({ event }: { event: ChangeEvent }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      className="bg-card border border-card-border rounded-md overflow-hidden"
      data-testid={`card-change-event-${event.id}`}
    >
      {/* Event header */}
      <div className="px-4 py-3 flex items-center gap-2.5">
        <AlertTriangle
          className={`w-4 h-4 flex-shrink-0 ${
            event.severity === "critical"
              ? "text-destructive"
              : event.severity === "high"
              ? "text-orange-500 dark:text-orange-400"
              : event.severity === "medium"
              ? "text-yellow-600 dark:text-yellow-400"
              : "text-muted-foreground"
          }`}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge className={`text-[10px] px-1.5 py-0 h-4 border ${severityColor(event.severity)}`} data-testid={`badge-severity-event-${event.id}`}>
              {event.severity}
            </Badge>
            <Badge className="text-[10px] px-1.5 py-0 h-4 bg-muted text-muted-foreground border-0">
              {changeTypeLabel(event.changeType)}
            </Badge>
            <span className="text-[11px] text-muted-foreground">
              {formatDistanceToNow(new Date(event.detectedAt), { addSuffix: true })}
            </span>
            <span className="text-[10px] text-muted-foreground">
              {format(new Date(event.detectedAt), "MMM d, yyyy · HH:mm")}
            </span>
          </div>
        </div>
        <Button
          size="icon"
          variant="ghost"
          onClick={() => setExpanded((e) => !e)}
          data-testid={`button-expand-event-${event.id}`}
          aria-label={expanded ? "Collapse" : "Expand"}
        >
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </Button>
      </div>

      {/* AI Summary — always visible */}
      <div className="px-4 pb-3">
        <p className="text-sm text-foreground leading-relaxed" data-testid={`text-ai-summary-${event.id}`}>
          {event.aiSummary}
        </p>
      </div>

      {/* Expanded: before/after + business impact */}
      {expanded && (
        <div className="border-t border-border px-4 py-4 space-y-4">
          {/* Before / After diff */}
          {(event.beforeText || event.afterText) && (
            <div className="grid md:grid-cols-2 gap-3">
              {event.beforeText && (
                <div>
                  <span className="text-[10px] uppercase tracking-widest text-muted-foreground block mb-1.5">
                    Before
                  </span>
                  <div className="bg-muted/50 rounded px-3 py-2.5 text-xs font-mono leading-relaxed text-muted-foreground" data-testid={`text-before-${event.id}`}>
                    {event.beforeText}
                  </div>
                </div>
              )}
              {event.afterText && (
                <div>
                  <span className="text-[10px] uppercase tracking-widest text-muted-foreground block mb-1.5">
                    After
                  </span>
                  <div className={`rounded px-3 py-2.5 text-xs font-mono leading-relaxed ${
                    event.severity === "critical"
                      ? "bg-destructive/8 text-foreground border border-destructive/15"
                      : event.severity === "high"
                      ? "bg-orange-500/8 text-foreground border border-orange-500/15"
                      : "bg-primary/5 text-foreground border border-primary/10"
                  }`} data-testid={`text-after-${event.id}`}>
                    {event.afterText}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Business Impact */}
          {event.businessImpact && (
            <div className="bg-accent/50 border border-border rounded px-3 py-3">
              <span className="text-[10px] uppercase tracking-widest text-primary block mb-1.5">
                Business Impact
              </span>
              <p className="text-xs text-muted-foreground leading-relaxed" data-testid={`text-impact-${event.id}`}>
                {event.businessImpact}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function MonitorDetail() {
  const { id } = useParams<{ id: string }>();
  const monitorId = parseInt(id ?? "0");
  const { toast } = useToast();
  const [severityFilter, setSeverityFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");

  const { data: monitor, isLoading: monitorLoading } = useQuery<EnrichedMonitor>({
    queryKey: ["/api/monitors", monitorId],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/monitors/${monitorId}`);
      return res.json();
    },
    enabled: !!monitorId,
  });

  const { data: events, isLoading: eventsLoading } = useQuery<ChangeEvent[]>({
    queryKey: ["/api/change-events", { monitorId }],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/change-events?monitorId=${monitorId}`);
      return res.json();
    },
    enabled: !!monitorId,
  });

  const { data: logs } = useQuery<ActivityLog[]>({
    queryKey: ["/api/activity-logs", { monitorId }],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/activity-logs?monitorId=${monitorId}`);
      return res.json();
    },
    enabled: !!monitorId,
  });

  const scanMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/monitors/${monitorId}/scan`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Scan failed");
      }
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/monitors", monitorId] });
      queryClient.invalidateQueries({ queryKey: ["/api/monitors"] });
      queryClient.invalidateQueries({ queryKey: ["/api/change-events", { monitorId }] });
      queryClient.invalidateQueries({ queryKey: ["/api/change-events"] });
      queryClient.invalidateQueries({ queryKey: ["/api/activity-logs", { monitorId }] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/metrics"] });
      queryClient.invalidateQueries({ queryKey: ["/api/alerts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/alerts/unread-count"] });
      if (data.error) {
        toast({
          title: "Scan error",
          description: data.error,
          variant: "destructive",
        });
      } else if (data.baseline) {
        toast({
          title: "Baseline created",
          description: data.message || `Captured ${data.wordCount} words`,
        });
      } else if (data.changed) {
        toast({
          title: "Change detected",
          description: `${data.changeType} — ${data.event?.severity ?? "unknown"} severity`,
        });
      } else {
        toast({ title: "Scan complete", description: data.message || "No changes detected" });
      }
    },
    onError: (err: any) => toast({
      title: "Scan failed",
      description: err?.message || "Could not reach the page",
      variant: "destructive",
    }),
  });

  const toggleMutation = useMutation({
    mutationFn: () => apiRequest("POST", `/api/monitors/${monitorId}/toggle`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/monitors", monitorId] });
      queryClient.invalidateQueries({ queryKey: ["/api/monitors"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/metrics"] });
    },
    onError: () => toast({ title: "Failed to toggle monitor", variant: "destructive" }),
  });

  const filteredEvents = (events ?? []).filter((e) => {
    const matchSeverity = severityFilter === "all" || e.severity === severityFilter;
    const matchType = typeFilter === "all" || e.changeType === typeFilter;
    return matchSeverity && matchType;
  });

  const uniqueChangeTypes = Array.from(new Set((events ?? []).map((e) => e.changeType)));

  if (monitorLoading) {
    return (
      <div className="p-6 md:p-8 max-w-5xl mx-auto space-y-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-4 w-64" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-md" />)}
        </div>
      </div>
    );
  }

  if (!monitor) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted-foreground">Monitor not found.</p>
        <Link href="/app/monitors">
          <Button variant="outline" className="mt-4">Back to monitors</Button>
        </Link>
      </div>
    );
  }

  const tagsArr = (() => {
    try { return JSON.parse(monitor.tags ?? "[]") as string[]; }
    catch { return []; }
  })();

  const criticalCount = (events ?? []).filter((e) => e.severity === "critical").length;
  const highCount = (events ?? []).filter((e) => e.severity === "high").length;

  return (
    <div className="p-6 md:p-8 max-w-5xl mx-auto">
      {/* Breadcrumb */}
      <div className="mb-6">
        <Link href="/app/monitors">
          <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground -ml-2" data-testid="link-back-monitors">
            <ArrowLeft className="w-3.5 h-3.5" />
            Monitors
          </Button>
        </Link>
      </div>

      {/* Monitor header */}
      <div className="flex items-start justify-between gap-4 mb-6 flex-wrap">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1.5 flex-wrap">
            <h1 className="text-lg font-semibold tracking-tight" data-testid="heading-monitor-name">
              {monitor.name}
            </h1>
            <StatusBadge status={monitor.status} />
            <Badge className="text-[10px] px-1.5 py-0 h-4 bg-muted text-muted-foreground border-0 capitalize">
              {monitor.type}
            </Badge>
            <Badge className="text-[10px] px-1.5 py-0 h-4 bg-muted text-muted-foreground border-0 capitalize">
              {monitor.frequency}
            </Badge>
          </div>
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <ExternalLink className="w-3 h-3" />
            <a
              href={monitor.url}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground transition-colors truncate max-w-sm"
              data-testid="link-monitor-url"
            >
              {monitor.url}
            </a>
          </div>

          {/* Operational info line */}
          <div className="flex items-center gap-4 mt-2 flex-wrap">
            {monitor.lastCheckedAt && (
              <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <Clock className="w-3 h-3" />
                Last checked {formatDistanceToNow(new Date(monitor.lastCheckedAt), { addSuffix: true })}
              </div>
            )}
            {monitor.nextScanAt && monitor.status === "active" && (
              <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <Radio className="w-3 h-3" />
                Next scan {formatDistanceToNow(new Date(monitor.nextScanAt), { addSuffix: true })}
              </div>
            )}
            {monitor.hasBaseline !== undefined && (
              <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <Database className="w-3 h-3" />
                {monitor.hasBaseline
                  ? `Baseline: ${monitor.snapshotCount ?? 0} snapshots · ${monitor.latestWordCount ?? 0} words`
                  : "No baseline yet — run a scan to create one"}
              </div>
            )}
          </div>

          {/* Error banner */}
          {monitor.status === "error" && (
            <div className="flex items-center gap-2 mt-2 p-2 rounded-md bg-destructive/10 border border-destructive/20">
              <XCircle className="w-3.5 h-3.5 text-destructive flex-shrink-0" />
              <span className="text-xs text-destructive">
                Last scan encountered an error. Run a manual scan or check the activity log for details.
              </span>
            </div>
          )}

          {tagsArr.length > 0 && (
            <div className="flex items-center gap-1 mt-2 flex-wrap">
              {tagsArr.map((tag: string) => (
                <Badge key={tag} className="text-[10px] px-1.5 py-0 h-4 bg-accent text-accent-foreground border-0">
                  {tag}
                </Badge>
              ))}
            </div>
          )}
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => toggleMutation.mutate()}
            disabled={toggleMutation.isPending}
            className="gap-1.5"
            data-testid="button-toggle-monitor"
          >
            {monitor.status === "active" || monitor.status === "scanning" ? (
              <>
                <PauseCircle className="w-3.5 h-3.5" />
                Pause
              </>
            ) : (
              <>
                <PlayCircle className="w-3.5 h-3.5" />
                Resume
              </>
            )}
          </Button>
          <Button
            size="sm"
            onClick={() => scanMutation.mutate()}
            disabled={scanMutation.isPending || monitor.status === "scanning"}
            className="gap-1.5"
            data-testid="button-run-scan"
          >
            {scanMutation.isPending || monitor.status === "scanning" ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Scanning...
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                Run scan
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
        <Card data-testid="stat-total-events">
          <CardHeader className="pb-1 pt-4 px-4">
            <CardTitle className="text-[10px] uppercase tracking-widest text-muted-foreground">Total changes</CardTitle>
          </CardHeader>
          <CardContent className="pb-4 px-4">
            <div className="text-xl font-semibold tabular-nums" data-testid="value-total-events">{events?.length ?? 0}</div>
          </CardContent>
        </Card>
        <Card data-testid="stat-critical-events">
          <CardHeader className="pb-1 pt-4 px-4">
            <CardTitle className="text-[10px] uppercase tracking-widest text-muted-foreground">Critical</CardTitle>
          </CardHeader>
          <CardContent className="pb-4 px-4">
            <div className={`text-xl font-semibold tabular-nums ${criticalCount > 0 ? "text-destructive" : ""}`} data-testid="value-critical-events">
              {criticalCount}
            </div>
          </CardContent>
        </Card>
        <Card data-testid="stat-high-events">
          <CardHeader className="pb-1 pt-4 px-4">
            <CardTitle className="text-[10px] uppercase tracking-widest text-muted-foreground">High</CardTitle>
          </CardHeader>
          <CardContent className="pb-4 px-4">
            <div className={`text-xl font-semibold tabular-nums ${highCount > 0 ? "text-orange-500 dark:text-orange-400" : ""}`} data-testid="value-high-events">
              {highCount}
            </div>
          </CardContent>
        </Card>
        <Card data-testid="stat-scans">
          <CardHeader className="pb-1 pt-4 px-4">
            <CardTitle className="text-[10px] uppercase tracking-widest text-muted-foreground">Scans run</CardTitle>
          </CardHeader>
          <CardContent className="pb-4 px-4">
            <div className="text-xl font-semibold tabular-nums" data-testid="value-scans">
              {logs?.filter((l) => l.action === "scan" || l.action === "auto_scan" || l.action === "baseline").length ?? 0}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Two-column: change events + activity log */}
      <div className="grid md:grid-cols-3 gap-6">
        {/* Change events — 2/3 */}
        <div className="md:col-span-2">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
            <h2 className="text-sm font-semibold">Change History</h2>
            <div className="flex items-center gap-2">
              <Select value={severityFilter} onValueChange={setSeverityFilter}>
                <SelectTrigger className="h-8 text-xs w-28" data-testid="select-filter-severity">
                  <SelectValue placeholder="Severity" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All severity</SelectItem>
                  <SelectItem value="critical">Critical</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                </SelectContent>
              </Select>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="h-8 text-xs w-28" data-testid="select-filter-change-type">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  {uniqueChangeTypes.map((t) => (
                    <SelectItem key={t} value={t} className="capitalize">{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {eventsLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-24 rounded-md" />
              ))}
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="bg-card border border-card-border rounded-md p-12 text-center">
              <AlertTriangle className="w-8 h-8 text-muted-foreground mx-auto mb-3 opacity-30" />
              <p className="text-sm text-muted-foreground">
                {(events ?? []).length === 0
                  ? "No changes detected yet. Run a scan to check for changes."
                  : "No changes match your current filters."}
              </p>
              {(events ?? []).length === 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-4 gap-1.5"
                  onClick={() => scanMutation.mutate()}
                  disabled={scanMutation.isPending}
                  data-testid="button-run-scan-empty"
                >
                  <Play className="w-3.5 h-3.5" />
                  Run first scan
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-3" data-testid="list-change-events">
              {filteredEvents.map((event) => (
                <ChangeEventCard key={event.id} event={event} />
              ))}
            </div>
          )}
        </div>

        {/* Activity log — 1/3 */}
        <div>
          <h2 className="text-sm font-semibold mb-4">Activity Log</h2>
          {!logs ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 rounded-md" />
              ))}
            </div>
          ) : (
            <div className="space-y-1" data-testid="list-activity-log">
              {logs.slice(0, 20).map((log) => (
                <div
                  key={log.id}
                  className="py-2.5 px-3 rounded-md bg-card border border-card-border text-xs"
                  data-testid={`row-activity-${log.id}`}
                >
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <Activity className="w-3 h-3 text-muted-foreground flex-shrink-0" />
                    <span className="font-medium capitalize">{log.action === "auto_scan" ? "auto scan" : log.action}</span>
                    {/* Scan source indicator */}
                    {(log.action === "scan" || log.action === "auto_scan" || log.action === "baseline") && (
                      <span className="ml-auto">
                        {log.scanSource === "automatic" ? (
                          <Bot className="w-3 h-3 text-muted-foreground" title="Automatic scan" />
                        ) : (
                          <MousePointerClick className="w-3 h-3 text-muted-foreground" title="Manual scan" />
                        )}
                      </span>
                    )}
                    {log.details && log.details !== "Monitor created" && !log.details.includes("Change detected") && (
                      <span className="ml-auto text-[10px] text-muted-foreground truncate max-w-[100px]">
                        {/* Show truncated details for non-change items */}
                      </span>
                    )}
                    {log.details && log.details.includes("Change detected") && (
                      <span
                        className={cn(
                          "ml-auto text-[10px]",
                          log.details.includes("critical")
                            ? "text-destructive"
                            : log.details.includes("high")
                            ? "text-orange-500 dark:text-orange-400"
                            : "text-muted-foreground"
                        )}
                      >
                        {log.details.split(": ").slice(1).join(": ")}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {formatDistanceToNow(new Date(log.createdAt), { addSuffix: true })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Notes */}
      {monitor.notes && (
        <div className="mt-8 bg-card border border-card-border rounded-md p-4">
          <h3 className="text-xs font-medium uppercase tracking-widest text-muted-foreground mb-2">Notes</h3>
          <p className="text-sm text-muted-foreground leading-relaxed" data-testid="text-monitor-notes">{monitor.notes}</p>
        </div>
      )}
    </div>
  );
}
