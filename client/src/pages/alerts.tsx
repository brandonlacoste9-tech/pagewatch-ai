import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link } from "wouter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Bell,
  BellOff,
  CheckCheck,
  AlertTriangle,
  XCircle,
  Clock,
  Radio,
  Bot,
  MousePointerClick,
  ArrowRight,
} from "lucide-react";
import type { Alert, Monitor } from "@shared/schema";
import { formatDistanceToNow, format } from "date-fns";
import { queryClient, apiRequest } from "@/lib/queryClient";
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

function severityIcon(severity: string) {
  switch (severity) {
    case "critical":
    case "high":
      return <AlertTriangle className="w-4 h-4" />;
    case "medium":
      return <AlertTriangle className="w-4 h-4" />;
    default:
      return <Bell className="w-4 h-4" />;
  }
}

function severityIconColor(severity: string) {
  switch (severity) {
    case "critical": return "text-destructive";
    case "high": return "text-orange-500 dark:text-orange-400";
    case "medium": return "text-yellow-600 dark:text-yellow-400";
    default: return "text-muted-foreground";
  }
}

export default function AlertsPage() {
  const { user } = useAuth();
  const [typeFilter, setTypeFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [readFilter, setReadFilter] = useState("all");

  const { data: alertsData, isLoading } = useQuery<Alert[]>({
    queryKey: ["/api/alerts"],
    enabled: !!user,
    refetchInterval: 30000, // Poll every 30s for new alerts
  });

  const { data: monitors } = useQuery<Monitor[]>({
    queryKey: ["/api/monitors"],
    enabled: !!user,
  });

  const monitorMap = new Map(monitors?.map((m) => [m.id, m]) ?? []);

  const markReadMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("PATCH", `/api/alerts/${id}/read`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/alerts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/alerts/unread-count"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/metrics"] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/alerts/mark-all-read");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/alerts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/alerts/unread-count"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/metrics"] });
    },
  });

  const alerts = alertsData ?? [];
  const unreadCount = alerts.filter(a => a.read === 0).length;

  const filtered = alerts.filter((a) => {
    if (typeFilter !== "all" && a.type !== typeFilter) return false;
    if (severityFilter !== "all" && a.severity !== severityFilter) return false;
    if (readFilter === "unread" && a.read !== 0) return false;
    if (readFilter === "read" && a.read !== 1) return false;
    return true;
  });

  return (
    <div className="p-6 md:p-8 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight flex items-center gap-2" data-testid="heading-alerts">
            <Bell className="w-4.5 h-4.5 text-primary" />
            Alerts
            {unreadCount > 0 && (
              <Badge variant="destructive" className="text-[10px] px-1.5 py-0 h-4 rounded-full" data-testid="badge-unread-total">
                {unreadCount}
              </Badge>
            )}
          </h1>
          <p className="text-sm text-muted-foreground">
            {alerts.length} total alerts · {unreadCount} unread
          </p>
        </div>
        {unreadCount > 0 && (
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 text-xs"
            onClick={() => markAllReadMutation.mutate()}
            disabled={markAllReadMutation.isPending}
            data-testid="button-mark-all-read"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Mark all read
          </Button>
        )}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-2 mb-6 flex-wrap">
        <Select value={readFilter} onValueChange={setReadFilter}>
          <SelectTrigger className="w-28 h-8 text-xs" data-testid="select-filter-read">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="unread">Unread</SelectItem>
            <SelectItem value="read">Read</SelectItem>
          </SelectContent>
        </Select>

        <Select value={severityFilter} onValueChange={setSeverityFilter}>
          <SelectTrigger className="w-28 h-8 text-xs" data-testid="select-filter-severity">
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
          <SelectTrigger className="w-28 h-8 text-xs" data-testid="select-filter-type">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            <SelectItem value="change">Changes</SelectItem>
            <SelectItem value="error">Errors</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Alert list */}
      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="bg-card border border-card-border rounded-md p-4">
              <div className="flex items-center gap-3">
                <Skeleton className="h-4 w-4 rounded" />
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-4 w-20 ml-auto" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-card border border-card-border rounded-md p-16 text-center">
          <BellOff className="w-8 h-8 text-muted-foreground mx-auto mb-3 opacity-30" />
          <p className="text-sm text-muted-foreground">
            {alerts.length === 0
              ? "No alerts yet. Alerts appear when scans detect changes or errors."
              : "No alerts match your current filters."}
          </p>
        </div>
      ) : (
        <div className="space-y-1.5" data-testid="list-alerts">
          {filtered.map((alert) => {
            const monitor = monitorMap.get(alert.monitorId);
            const isUnread = alert.read === 0;
            return (
              <div
                key={alert.id}
                className={cn(
                  "bg-card border rounded-md px-4 py-3 transition-all",
                  isUnread
                    ? "border-primary/20 bg-primary/[0.02]"
                    : "border-card-border"
                )}
                data-testid={`row-alert-${alert.id}`}
              >
                <div className="flex items-start gap-3">
                  {/* Severity icon */}
                  <div className={cn("mt-0.5 flex-shrink-0", severityIconColor(alert.severity))}>
                    {alert.type === "error" ? (
                      <XCircle className="w-4 h-4" />
                    ) : (
                      severityIcon(alert.severity)
                    )}
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                      {isUnread && (
                        <div className="w-1.5 h-1.5 rounded-full bg-primary flex-shrink-0" />
                      )}
                      <span className={cn("text-sm truncate", isUnread ? "font-medium" : "text-muted-foreground")}>
                        {alert.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <Badge className={`text-[10px] px-1.5 py-0 h-4 border ${severityColor(alert.severity)}`}>
                        {alert.severity}
                      </Badge>
                      <Badge className="text-[10px] px-1.5 py-0 h-4 bg-muted text-muted-foreground border-0 capitalize">
                        {alert.type}
                      </Badge>
                      {alert.scanSource === "automatic" ? (
                        <span className="flex items-center gap-0.5 text-[10px] text-muted-foreground">
                          <Bot className="w-3 h-3" />
                          auto
                        </span>
                      ) : (
                        <span className="flex items-center gap-0.5 text-[10px] text-muted-foreground">
                          <MousePointerClick className="w-3 h-3" />
                          manual
                        </span>
                      )}
                    </div>

                    {alert.message && (
                      <p className="text-xs text-muted-foreground line-clamp-2">{alert.message}</p>
                    )}

                    <div className="flex items-center gap-3 mt-2">
                      <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                        <Clock className="w-3 h-3" />
                        <span title={format(new Date(alert.createdAt), "PPp")}>
                          {formatDistanceToNow(new Date(alert.createdAt), { addSuffix: true })}
                        </span>
                      </div>
                      {monitor && (
                        <Link href={`/app/monitors/${monitor.id}`}>
                          <span className="text-[10px] text-primary hover:underline cursor-pointer flex items-center gap-0.5">
                            {monitor.name}
                            <ArrowRight className="w-2.5 h-2.5" />
                          </span>
                        </Link>
                      )}
                    </div>
                  </div>

                  {/* Mark read */}
                  {isUnread && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="flex-shrink-0 h-7 w-7"
                      title="Mark as read"
                      onClick={() => markReadMutation.mutate(alert.id)}
                      disabled={markReadMutation.isPending}
                      data-testid={`button-mark-read-${alert.id}`}
                    >
                      <CheckCheck className="w-3.5 h-3.5 text-muted-foreground" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
