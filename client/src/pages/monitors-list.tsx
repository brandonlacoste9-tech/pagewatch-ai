import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link } from "wouter";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Plus,
  Search,
  Globe,
  Pencil,
  Trash2,
  PauseCircle,
  PlayCircle,
  Clock,
  ExternalLink,
  Filter,
  Lock,
  Zap,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import type { Monitor } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { formatDistanceToNow } from "date-fns";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

const MONITOR_TYPES = ["pricing", "landing", "product", "legal", "competitor"] as const;
const FREQUENCIES = ["hourly", "daily", "weekly"] as const;

function statusDot(status: string) {
  if (status === "active") return "bg-primary";
  if (status === "paused") return "bg-muted-foreground";
  if (status === "scanning") return "bg-primary animate-pulse";
  return "bg-destructive";
}

function statusLabel(status: string) {
  if (status === "scanning") return "Scanning...";
  if (status === "error") return "Error";
  return status;
}

interface MonitorFormData {
  name: string;
  url: string;
  type: string;
  frequency: string;
  notes: string;
  tags: string;
  status: string;
}

function MonitorForm({
  initial,
  onSubmit,
  isPending,
  allowedFrequencies,
  userPlan,
}: {
  initial?: Partial<MonitorFormData>;
  onSubmit: (data: MonitorFormData) => void;
  isPending: boolean;
  allowedFrequencies: string[];
  userPlan: string;
}) {
  const [form, setForm] = useState<MonitorFormData>({
    name: initial?.name ?? "",
    url: initial?.url ?? "",
    type: initial?.type ?? "pricing",
    frequency: initial?.frequency ?? "daily",
    notes: initial?.notes ?? "",
    tags: initial?.tags
      ? typeof initial.tags === "string" && initial.tags.startsWith("[")
        ? JSON.parse(initial.tags).join(", ")
        : initial.tags
      : "",
    status: initial?.status ?? "active",
  });

  const [showUpgradeHint, setShowUpgradeHint] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(form);
  };

  const set = (field: keyof MonitorFormData) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const handleFrequencyChange = (v: string) => {
    if (!allowedFrequencies.includes(v)) {
      setShowUpgradeHint(true);
      return;
    }
    setShowUpgradeHint(false);
    setForm((f) => ({ ...f, frequency: v }));
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="monitor-name">Name</Label>
        <Input
          id="monitor-name"
          placeholder="Stripe Pricing Page"
          value={form.name}
          onChange={set("name")}
          required
          data-testid="input-monitor-name"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="monitor-url">URL</Label>
        <Input
          id="monitor-url"
          type="url"
          placeholder="https://example.com/pricing"
          value={form.url}
          onChange={set("url")}
          required
          data-testid="input-monitor-url"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Type</Label>
          <Select
            value={form.type}
            onValueChange={(v) => setForm((f) => ({ ...f, type: v }))}
          >
            <SelectTrigger data-testid="select-monitor-type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MONITOR_TYPES.map((t) => (
                <SelectItem key={t} value={t} className="capitalize">
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Frequency</Label>
          <Select
            value={form.frequency}
            onValueChange={handleFrequencyChange}
          >
            <SelectTrigger data-testid="select-monitor-frequency">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FREQUENCIES.map((f) => {
                const locked = !allowedFrequencies.includes(f);
                return (
                  <SelectItem key={f} value={f} className={cn("capitalize", locked && "opacity-50")}>
                    <div className="flex items-center gap-1.5">
                      {f}
                      {locked && <Lock className="w-3 h-3 text-muted-foreground" />}
                    </div>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
          {showUpgradeHint && (
            <div className="flex items-center gap-1.5 p-2 rounded-md bg-amber-500/10 border border-amber-500/20 mt-1">
              <Zap className="w-3 h-3 text-amber-500 flex-shrink-0" />
              <span className="text-[11px] text-amber-600 dark:text-amber-400">
                Hourly scans require Pro plan or above.{" "}
                <Link href="/app/settings" className="underline font-medium">Upgrade</Link>
              </span>
            </div>
          )}
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="monitor-tags">Tags (comma separated)</Label>
        <Input
          id="monitor-tags"
          placeholder="competitor, pricing"
          value={form.tags}
          onChange={set("tags")}
          data-testid="input-monitor-tags"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="monitor-notes">Notes</Label>
        <Textarea
          id="monitor-notes"
          placeholder="What to watch for on this page..."
          value={form.notes}
          onChange={set("notes")}
          rows={2}
          data-testid="input-monitor-notes"
        />
      </div>
      <DialogFooter>
        <Button type="submit" disabled={isPending} data-testid="button-monitor-submit">
          {isPending ? "Saving..." : "Save monitor"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export default function MonitorsList() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [editMonitor, setEditMonitor] = useState<Monitor | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Monitor | null>(null);
  const [showLimitNudge, setShowLimitNudge] = useState(false);

  const { data: monitors, isLoading } = useQuery<Monitor[]>({
    queryKey: ["/api/monitors"],
  });

  const { data: usageData } = useQuery<{
    plan: string;
    monitorsUsed: number;
    monitorsLimit: number;
    allowedFrequencies: string[];
  }>({
    queryKey: ["/api/billing/usage"],
    enabled: !!user,
  });

  const allowedFrequencies = usageData?.allowedFrequencies ?? ["daily"];
  const userPlan = usageData?.plan ?? user?.plan ?? "starter";
  const atLimit = (usageData?.monitorsUsed ?? 0) >= (usageData?.monitorsLimit ?? 3);

  const createMutation = useMutation({
    mutationFn: async (data: Record<string, unknown>) => {
      const res = await apiRequest("POST", "/api/monitors", data);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to create monitor");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/monitors"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/metrics"] });
      queryClient.invalidateQueries({ queryKey: ["/api/billing/usage"] });
      setCreateOpen(false);
      toast({ title: "Monitor created" });
    },
    onError: (err: any) => toast({
      title: "Could not create monitor",
      description: err?.message || "Please try again",
      variant: "destructive"
    }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Record<string, unknown> }) =>
      apiRequest("PATCH", `/api/monitors/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/monitors"] });
      setEditMonitor(null);
      toast({ title: "Monitor updated" });
    },
    onError: () => toast({ title: "Failed to update monitor", variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/monitors/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/monitors"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/metrics"] });
      queryClient.invalidateQueries({ queryKey: ["/api/change-events"] });
      queryClient.invalidateQueries({ queryKey: ["/api/billing/usage"] });
      setDeleteTarget(null);
      toast({ title: "Monitor deleted" });
    },
    onError: () => toast({ title: "Failed to delete monitor", variant: "destructive" }),
  });

  const toggleMutation = useMutation({
    mutationFn: (id: number) => apiRequest("POST", `/api/monitors/${id}/toggle`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/monitors"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/metrics"] });
    },
    onError: () => toast({ title: "Failed to toggle monitor", variant: "destructive" }),
  });

  const handleCreate = (form: { name: string; url: string; type: string; frequency: string; notes: string; tags: string; status: string }) => {
    const tags = form.tags.split(",").map((t) => t.trim()).filter(Boolean);
    createMutation.mutate({ ...form, tags: JSON.stringify(tags) });
  };

  const handleEdit = (form: { name: string; url: string; type: string; frequency: string; notes: string; tags: string; status: string }) => {
    if (!editMonitor) return;
    const tags = form.tags.split(",").map((t) => t.trim()).filter(Boolean);
    updateMutation.mutate({ id: editMonitor.id, data: { ...form, tags: JSON.stringify(tags) } });
  };

  const handleAddClick = () => {
    if (atLimit) {
      setShowLimitNudge(true);
    } else {
      setCreateOpen(true);
    }
  };

  // Filtered monitors
  const filtered = (monitors ?? []).filter((m) => {
    const matchSearch =
      !search ||
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      m.url.toLowerCase().includes(search.toLowerCase());
    const matchType = typeFilter === "all" || m.type === typeFilter;
    const matchStatus = statusFilter === "all" || m.status === statusFilter;
    return matchSearch && matchType && matchStatus;
  });

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-lg font-semibold tracking-tight" data-testid="heading-monitors">
            Monitors
          </h1>
          <p className="text-sm text-muted-foreground">
            {monitors?.length ?? 0} of {usageData?.monitorsLimit ?? "?"} monitors used
          </p>
        </div>
        <Button onClick={handleAddClick} className="gap-2" data-testid="button-add-monitor">
          <Plus className="w-4 h-4" />
          Add monitor
        </Button>
      </div>

      {/* Monitor limit nudge */}
      {atLimit && (
        <div className="mb-6 flex items-center justify-between gap-4 rounded-lg border border-amber-500/25 bg-amber-500/5 px-5 py-3" data-testid="banner-limit-reached">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium">Monitor limit reached</p>
              <p className="text-xs text-muted-foreground">
                Your {usageData?.plan || "Starter"} plan allows {usageData?.monitorsLimit} monitors. Upgrade to add more.
              </p>
            </div>
          </div>
          <Link href="/app/settings">
            <Button size="sm" variant="outline" className="gap-1.5 flex-shrink-0 border-amber-500/30 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10" data-testid="button-upgrade-from-limit">
              <Zap className="w-3.5 h-3.5" />
              Upgrade
            </Button>
          </Link>
        </div>
      )}

      {/* Filters */}
      <div className="flex items-center gap-3 mb-6 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
          <Input
            placeholder="Search monitors..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
            data-testid="input-search-monitors"
          />
        </div>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-36" data-testid="select-filter-type">
            <Filter className="w-3.5 h-3.5 mr-1.5" />
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            {MONITOR_TYPES.map((t) => (
              <SelectItem key={t} value={t} className="capitalize">{t}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-36" data-testid="select-filter-status">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="paused">Paused</SelectItem>
            <SelectItem value="error">Error</SelectItem>
            <SelectItem value="scanning">Scanning</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Monitor cards */}
      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="bg-card border border-card-border rounded-md p-4">
              <div className="flex items-center gap-3">
                <Skeleton className="h-3 w-3 rounded-full" />
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-4 w-16 ml-auto" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-card border border-card-border rounded-md p-16 text-center">
          <Globe className="w-10 h-10 text-muted-foreground mx-auto mb-4 opacity-30" />
          <p className="text-sm text-muted-foreground mb-1">
            {monitors?.length === 0 ? "No monitors yet" : "No monitors match your filters"}
          </p>
          {monitors?.length === 0 && (
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={handleAddClick}
              data-testid="button-add-first-monitor"
            >
              Add your first monitor
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-2" data-testid="list-monitors">
          {filtered.map((monitor) => {
            const tagsArr = (() => {
              try { return JSON.parse(monitor.tags ?? "[]") as string[]; }
              catch { return []; }
            })();

            return (
              <div
                key={monitor.id}
                className={cn(
                  "bg-card border rounded-md p-4 hover-elevate",
                  monitor.status === "error" && "border-destructive/20"
                )}
                data-testid={`row-monitor-${monitor.id}`}
              >
                <div className="flex items-start gap-3">
                  {/* Status dot */}
                  <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${statusDot(monitor.status)}`} />

                  {/* Main content — clickable */}
                  <Link href={`/app/monitors/${monitor.id}`} className="flex-1 min-w-0 cursor-pointer">
                    <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                      <span className="text-sm font-medium">{monitor.name}</span>
                      <Badge className={cn(
                        "text-[10px] px-1.5 py-0 h-4 border-0 capitalize",
                        monitor.status === "error"
                          ? "bg-destructive/10 text-destructive"
                          : monitor.status === "scanning"
                          ? "bg-primary/10 text-primary"
                          : "bg-muted text-muted-foreground"
                      )}>
                        {statusLabel(monitor.status)}
                      </Badge>
                      <Badge className="text-[10px] px-1.5 py-0 h-4 bg-muted text-muted-foreground border-0 capitalize">
                        {monitor.type}
                      </Badge>
                      <Badge className="text-[10px] px-1.5 py-0 h-4 bg-muted text-muted-foreground border-0 capitalize">
                        {monitor.frequency}
                      </Badge>
                      {tagsArr.slice(0, 2).map((tag: string) => (
                        <Badge key={tag} className="text-[10px] px-1.5 py-0 h-4 bg-accent text-accent-foreground border-0">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                    <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                      <ExternalLink className="w-3 h-3" />
                      <span className="truncate max-w-xs">{monitor.url}</span>
                    </div>
                    {monitor.lastCheckedAt && (
                      <div className="flex items-center gap-1 text-[10px] text-muted-foreground mt-0.5">
                        <Clock className="w-3 h-3" />
                        Checked {formatDistanceToNow(new Date(monitor.lastCheckedAt), { addSuffix: true })}
                        {monitor.status === "scanning" && (
                          <span className="flex items-center gap-1 text-primary ml-2">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            scanning now
                          </span>
                        )}
                      </div>
                    )}
                    {monitor.nextScanAt && monitor.status === "active" && (
                      <div className="flex items-center gap-1 text-[10px] text-muted-foreground mt-0.5">
                        <Clock className="w-3 h-3" />
                        Next scan {formatDistanceToNow(new Date(monitor.nextScanAt), { addSuffix: true })}
                      </div>
                    )}
                  </Link>

                  {/* Actions */}
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <Button
                      size="icon"
                      variant="ghost"
                      title={monitor.status === "active" ? "Pause" : "Resume"}
                      onClick={(e) => { e.preventDefault(); toggleMutation.mutate(monitor.id); }}
                      data-testid={`button-toggle-monitor-${monitor.id}`}
                    >
                      {monitor.status === "active" || monitor.status === "scanning" ? (
                        <PauseCircle className="w-4 h-4 text-muted-foreground" />
                      ) : (
                        <PlayCircle className="w-4 h-4 text-muted-foreground" />
                      )}
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      title="Edit"
                      onClick={(e) => { e.preventDefault(); setEditMonitor(monitor); }}
                      data-testid={`button-edit-monitor-${monitor.id}`}
                    >
                      <Pencil className="w-4 h-4 text-muted-foreground" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      title="Delete"
                      onClick={(e) => { e.preventDefault(); setDeleteTarget(monitor); }}
                      data-testid={`button-delete-monitor-${monitor.id}`}
                    >
                      <Trash2 className="w-4 h-4 text-muted-foreground" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add monitor</DialogTitle>
          </DialogHeader>
          <MonitorForm
            onSubmit={handleCreate}
            isPending={createMutation.isPending}
            allowedFrequencies={allowedFrequencies}
            userPlan={userPlan}
          />
        </DialogContent>
      </Dialog>

      {/* Edit dialog */}
      <Dialog open={!!editMonitor} onOpenChange={(open) => !open && setEditMonitor(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit monitor</DialogTitle>
          </DialogHeader>
          {editMonitor && (
            <MonitorForm
              initial={editMonitor ? { ...editMonitor, notes: editMonitor.notes ?? "" } : undefined}
              onSubmit={handleEdit}
              isPending={updateMutation.isPending}
              allowedFrequencies={allowedFrequencies}
              userPlan={userPlan}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete monitor?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete "{deleteTarget?.name}" and all its change history. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-delete"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Limit reached upgrade nudge dialog */}
      <AlertDialog open={showLimitNudge} onOpenChange={setShowLimitNudge}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Zap className="w-5 h-5 text-amber-500" />
              Monitor limit reached
            </AlertDialogTitle>
            <AlertDialogDescription>
              Your {usageData?.plan ? usageData.plan.charAt(0).toUpperCase() + usageData.plan.slice(1) : "current"} plan allows {usageData?.monitorsLimit ?? 3} monitors. Upgrade your plan to monitor more pages.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Link href="/app/settings">
              <AlertDialogAction className="gap-1.5" data-testid="button-upgrade-from-dialog">
                <Zap className="w-3.5 h-3.5" />
                View plans
              </AlertDialogAction>
            </Link>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
