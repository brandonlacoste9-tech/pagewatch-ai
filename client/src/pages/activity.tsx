import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Activity, Clock, Bot, MousePointerClick } from "lucide-react";
import type { ActivityLog, Monitor } from "@shared/schema";
import { formatDistanceToNow, format } from "date-fns";

function actionColor(action: string) {
  switch (action) {
    case "scan":
      return "bg-primary/10 text-primary border-primary/20";
    case "created":
      return "bg-muted text-muted-foreground border-muted";
    case "deleted":
      return "bg-destructive/10 text-destructive border-destructive/20";
    case "paused":
      return "bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 border-yellow-500/20";
    case "resumed":
      return "bg-primary/10 text-primary border-primary/20";
    default:
      return "bg-muted text-muted-foreground border-muted";
  }
}

export default function ActivityPage() {
  const { data: logs, isLoading } = useQuery<ActivityLog[]>({
    queryKey: ["/api/activity-logs"],
  });

  const { data: monitors } = useQuery<Monitor[]>({
    queryKey: ["/api/monitors"],
  });

  const monitorMap = new Map(monitors?.map((m) => [m.id, m]) ?? []);

  return (
    <div className="p-6 md:p-8 max-w-4xl mx-auto">
      <div className="mb-6">
        <h1 className="text-lg font-semibold tracking-tight mb-1" data-testid="heading-activity">
          Activity
        </h1>
        <p className="text-sm text-muted-foreground">
          Full audit trail of all monitor events
        </p>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="bg-card border border-card-border rounded-md p-3.5">
              <div className="flex items-center gap-3">
                <Skeleton className="h-4 w-16" />
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-4 w-24 ml-auto" />
              </div>
            </div>
          ))}
        </div>
      ) : !logs?.length ? (
        <div className="bg-card border border-card-border rounded-md p-16 text-center">
          <Activity className="w-8 h-8 text-muted-foreground mx-auto mb-3 opacity-30" />
          <p className="text-sm text-muted-foreground">No activity yet.</p>
        </div>
      ) : (
        <div className="space-y-1.5" data-testid="list-activity">
          {logs.map((log) => {
            const monitor = monitorMap.get(log.monitorId);
            const hasChange = log.details?.includes("Change detected");
            return (
              <div
                key={log.id}
                className="bg-card border border-card-border rounded-md px-4 py-3"
                data-testid={`row-log-${log.id}`}
              >
                <div className="flex items-center gap-3 flex-wrap">
                  <Badge className={`text-[10px] px-1.5 py-0 h-4 border flex-shrink-0 capitalize ${actionColor(log.action)}`}>
                    {log.action}
                  </Badge>

                  <Link href={`/app/monitors/${log.monitorId}`}>
                    <span className="text-sm text-foreground hover:text-primary transition-colors cursor-pointer truncate max-w-[200px]">
                      {monitor?.name ?? `Monitor #${log.monitorId}`}
                    </span>
                  </Link>

                  {hasChange && log.details && (
                    <span className={`text-xs ${
                      log.details.includes("critical")
                        ? "text-destructive"
                        : log.details.includes("high")
                        ? "text-orange-500 dark:text-orange-400"
                        : "text-muted-foreground"
                    }`}>
                      {log.details}
                    </span>
                  )}

                  {!hasChange && log.details && log.details !== "Monitor created" && log.details !== "Monitor settings updated" && (
                    <span className="text-xs text-muted-foreground">{log.details}</span>
                  )}

                  {/* Scan source indicator */}
                  {(log.action === "scan" || log.action === "auto_scan" || log.action === "baseline") && (
                    <span className="flex items-center gap-0.5 text-[10px] text-muted-foreground flex-shrink-0">
                      {log.scanSource === "automatic" ? (
                        <><Bot className="w-3 h-3" /> auto</>
                      ) : (
                        <><MousePointerClick className="w-3 h-3" /> manual</>
                      )}
                    </span>
                  )}

                  <div className="flex items-center gap-1 text-[11px] text-muted-foreground ml-auto flex-shrink-0">
                    <Clock className="w-3 h-3" />
                    <span title={format(new Date(log.createdAt), "PPp")}>
                      {formatDistanceToNow(new Date(log.createdAt), { addSuffix: true })}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
