import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
  User, CreditCard, LogOut, Check, Zap, Building2, Rocket, Sparkles,
  AlertCircle, Globe, Bell, Mail, MessageSquare, Webhook, Trash2, TestTube,
  ChevronRight, Shield, Clock, ArrowUpRight, Send, CheckCircle2, XCircle,
  Loader2, Crown, Plus, ExternalLink, CalendarDays, Activity, Server,
  AlertTriangle, CircleDot, Settings2, Radio, Database, Key, RotateCcw
} from "lucide-react";
import { useLocation } from "wouter";
import { cn } from "@/lib/utils";

// ── Types ────────────────────────────────────────────────────────────────────

interface BillingState {
  mode: "mock" | "live";
  plan: string;
  planName: string;
  price: number | null;
  label: string;
  subscription: {
    id: number;
    stripeSubscriptionId: string | null;
    status: string;
    currentPeriodStart: string;
    currentPeriodEnd: string;
    cancelAtPeriodEnd: boolean;
  } | null;
  stripeCustomerId: string | null;
}

interface UsageData {
  plan: string;
  planName: string;
  monitorsUsed: number;
  monitorsLimit: number;
  scansThisMonth: number;
  nextBillingDate: string | null;
  capabilities: { notifications: boolean; webhooks: boolean; apiAccess: boolean };
}

interface PlanDef {
  key: string;
  name: string;
  price: number | null;
  monitorLimit: number;
  scanFrequency: string;
  label: string;
  features: string[];
  capabilities: { notifications: boolean; webhooks: boolean; apiAccess: boolean };
}

interface NotificationDest {
  id: number;
  userId: number;
  type: string;
  name: string;
  config: string;
  enabled: number;
  verified: number;
  lastTestedAt: string | null;
  createdAt: string;
}

interface NotificationPrefs {
  userId: number;
  severityFilter: string;
  includeErrors: number;
  deliveryMode: string;
  digestFrequency: string;
  quietHoursEnabled: number;
  quietHoursStart: string;
  quietHoursEnd: string;
}

interface DeliveryLogEntry {
  id: number;
  alertId: number;
  destinationId: number;
  userId: number;
  status: string;
  statusMessage: string;
  attemptedAt: string | null;
  createdAt: string;
  alertTitle: string;
  alertSeverity: string;
  destinationName: string;
  destinationType: string;
}

interface OperationsStatus {
  billing: {
    mode: "mock" | "live";
    stripeKeyPresent: boolean;
    stripeKeyType: string;
    webhookSecretPresent: boolean;
    appUrlPresent: boolean;
    missingPriceIds: string[];
    issues: string[];
    ready: boolean;
  };
  notifications: {
    mode: "mock" | "live";
    emailProvider: string;
    sendgridKeyPresent: boolean;
    resendKeyPresent: boolean;
    slackMode: string;
    webhookMode: string;
    issues: string[];
    ready: boolean;
  };
  scheduler: {
    running: boolean;
    lastTickAt: string | null;
    scansSinceStart: number;
    intervalMs: number;
  };
  lastWebhookEvent: {
    id: number;
    source: string;
    eventType: string;
    status: string;
    statusMessage: string;
    createdAt: string;
  } | null;
  recentWebhooks: Array<{
    id: number;
    source: string;
    eventType: string;
    status: string;
    statusMessage: string;
    createdAt: string;
  }>;
  envVars: Array<{
    key: string;
    present: boolean;
    category: string;
  }>;
  checklist: Array<{
    id: string;
    label: string;
    description: string;
    status: "ready" | "partial" | "pending";
    category: string;
  }>;
  serverTime: string;
  nodeEnv: string;
}

const PLAN_ICONS: Record<string, typeof Zap> = {
  starter: Zap,
  pro: Rocket,
  agency: Building2,
  enterprise: Sparkles,
};

const DEST_ICONS: Record<string, typeof Mail> = {
  email: Mail,
  slack: MessageSquare,
  webhook: Webhook,
};

// ── Profile Section ──────────────────────────────────────────────────────────

function ProfileSection() {
  const { user, refreshUser } = useAuth();
  const { toast } = useToast();

  const schema = z.object({ name: z.string().min(1, "Name is required") });
  const form = useForm<{ name: string }>({
    resolver: zodResolver(schema),
    defaultValues: { name: user?.name || "" },
  });

  const mutation = useMutation({
    mutationFn: async (data: { name: string }) => {
      const res = await apiRequest("PATCH", "/api/auth/profile", data);
      if (!res.ok) throw new Error("Failed to update profile");
      return res.json();
    },
    onSuccess: async () => {
      await refreshUser();
      toast({ title: "Profile updated" });
    },
    onError: () => toast({ title: "Failed to update", variant: "destructive" }),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center flex-shrink-0">
          <User className="w-4 h-4 text-primary" />
        </div>
        <div>
          <h2 className="text-sm font-semibold">Profile</h2>
          <p className="text-xs text-muted-foreground">{user?.email}</p>
        </div>
      </div>

      <form
        onSubmit={form.handleSubmit((d) => mutation.mutate(d))}
        className="space-y-3"
      >
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Display name</Label>
          <Input
            {...form.register("name")}
            placeholder="Your name"
            className="h-9 max-w-sm"
            data-testid="input-profile-name"
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Email</Label>
          <Input value={user?.email || ""} disabled className="h-9 max-w-sm opacity-60" data-testid="text-profile-email" />
          <p className="text-xs text-muted-foreground">Email cannot be changed.</p>
        </div>
        <Button
          type="submit"
          size="sm"
          disabled={mutation.isPending}
          data-testid="button-save-profile"
        >
          {mutation.isPending ? "Saving\u2026" : "Save changes"}
        </Button>
      </form>
    </div>
  );
}

// ── Subscription Status Card ─────────────────────────────────────────────────

function SubscriptionCard({ billing, usage }: { billing: BillingState; usage: UsageData }) {
  const { toast } = useToast();
  const planKey = billing.plan;
  const Icon = PLAN_ICONS[planKey] || Zap;
  const sub = billing.subscription;

  const cancelMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/billing/cancel");
      if (!res.ok) throw new Error("Cancel failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/billing/state"] });
      queryClient.invalidateQueries({ queryKey: ["/api/billing/usage"] });
      toast({ title: "Subscription will cancel at period end" });
    },
    onError: () => toast({ title: "Cancel failed", variant: "destructive" }),
  });

  const resumeMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/billing/resume");
      if (!res.ok) throw new Error("Resume failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/billing/state"] });
      toast({ title: "Subscription resumed" });
    },
    onError: () => toast({ title: "Resume failed", variant: "destructive" }),
  });

  const pct = usage.monitorsLimit > 0
    ? Math.min(100, Math.round((usage.monitorsUsed / usage.monitorsLimit) * 100))
    : 0;
  const nearLimit = pct >= 80;

  return (
    <div className="rounded-lg border border-border bg-card">
      {/* Plan header */}
      <div className="p-4 border-b border-border/60">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={cn(
              "w-10 h-10 rounded-lg flex items-center justify-center",
              planKey === "starter" ? "bg-muted" : "bg-primary/15 border border-primary/30"
            )}>
              <Icon className={cn("w-5 h-5", planKey === "starter" ? "text-muted-foreground" : "text-primary")} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">{billing.planName} Plan</span>
                {sub?.status === "active" && !sub.cancelAtPeriodEnd && (
                  <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-500 bg-emerald-500/5">
                    Active
                  </Badge>
                )}
                {sub?.cancelAtPeriodEnd && (
                  <Badge variant="outline" className="text-[10px] border-amber-500/40 text-amber-500 bg-amber-500/5">
                    Canceling
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {billing.price === 0 || billing.price === null
                  ? planKey === "enterprise" ? "Custom pricing" : "Free forever"
                  : `$${billing.price}/month`}
              </p>
            </div>
          </div>
          {billing.mode === "mock" && (
            <Badge variant="outline" className="text-[10px] border-violet-500/30 text-violet-400 bg-violet-500/5">
              Dev Mode
            </Badge>
          )}
        </div>
      </div>

      {/* Usage stats */}
      <div className="p-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="bg-muted/40 rounded-lg border border-border/60 p-3">
            <div className="flex items-end justify-between mb-2">
              <span className="text-xs text-muted-foreground">Monitors</span>
              <span className={cn("text-xs font-mono font-medium", nearLimit ? "text-amber-500" : "text-foreground")}>
                {usage.monitorsUsed} / {usage.monitorsLimit === 9999 ? "\u221e" : usage.monitorsLimit}
              </span>
            </div>
            <Progress value={pct} className="h-1.5" />
            {nearLimit && (
              <div className="flex items-center gap-1 mt-2 text-xs text-amber-600 dark:text-amber-400">
                <AlertCircle className="w-3 h-3" />
                Approaching limit
              </div>
            )}
          </div>

          <div className="bg-muted/40 rounded-lg border border-border/60 p-3">
            <span className="text-xs text-muted-foreground block mb-1">Scans this month</span>
            <span className="text-lg font-semibold font-mono tabular-nums">{usage.scansThisMonth.toLocaleString()}</span>
          </div>
        </div>

        {/* Subscription details */}
        {sub && (
          <div className="bg-muted/40 rounded-lg border border-border/60 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                <CalendarDays className="w-3 h-3" />
                {sub.cancelAtPeriodEnd ? "Access until" : "Renews"}
              </span>
              <span className="text-xs font-mono">
                {new Date(sub.currentPeriodEnd).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Shield className="w-3 h-3" />
                Status
              </span>
              <span className="text-xs font-medium capitalize">{sub.status}</span>
            </div>
          </div>
        )}

        {/* Cancel / Resume */}
        {sub && planKey !== "starter" && (
          <div className="flex gap-2">
            {sub.cancelAtPeriodEnd ? (
              <Button
                variant="outline"
                size="sm"
                className="text-xs h-8"
                onClick={() => resumeMutation.mutate()}
                disabled={resumeMutation.isPending}
                data-testid="button-resume-subscription"
              >
                {resumeMutation.isPending ? "Resuming\u2026" : "Resume subscription"}
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                className="text-xs h-8 text-muted-foreground hover:text-destructive"
                onClick={() => cancelMutation.mutate()}
                disabled={cancelMutation.isPending}
                data-testid="button-cancel-subscription"
              >
                {cancelMutation.isPending ? "Canceling\u2026" : "Cancel at period end"}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Plan Comparison ─────────────────────────────────────────────────────────

function PlanComparison({ currentPlan, plans }: { currentPlan: string; plans: PlanDef[] }) {
  const { toast } = useToast();
  const [upgrading, setUpgrading] = useState<string | null>(null);

  const checkoutMutation = useMutation({
    mutationFn: async (plan: string) => {
      const res = await apiRequest("POST", "/api/billing/checkout", { plan });
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/billing/state"] });
      queryClient.invalidateQueries({ queryKey: ["/api/billing/usage"] });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
      toast({ title: "Plan upgraded successfully" });
      setUpgrading(null);
    },
    onError: (err: any) => {
      toast({ title: "Checkout failed", description: err?.message, variant: "destructive" });
      setUpgrading(null);
    },
  });

  const downgradeMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/billing/downgrade");
      if (!res.ok) throw new Error("Downgrade failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/billing/state"] });
      queryClient.invalidateQueries({ queryKey: ["/api/billing/usage"] });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
      toast({ title: "Downgraded to Starter" });
    },
    onError: () => toast({ title: "Downgrade failed", variant: "destructive" }),
  });

  const handleAction = async (planKey: string) => {
    if (planKey === "enterprise") {
      toast({ title: "Enterprise plan", description: "Our team will be in touch shortly." });
      return;
    }
    if (planKey === "starter") {
      downgradeMutation.mutate();
      return;
    }
    setUpgrading(planKey);
    checkoutMutation.mutate(planKey);
  };

  const planOrder: Record<string, number> = { starter: 0, pro: 1, agency: 2, enterprise: 3 };
  const currentTier = planOrder[currentPlan] ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center flex-shrink-0">
          <Crown className="w-4 h-4 text-primary" />
        </div>
        <div>
          <h2 className="text-sm font-semibold">Plans</h2>
          <p className="text-xs text-muted-foreground">Compare plans and upgrade</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {plans.map((plan) => {
          const Icon = PLAN_ICONS[plan.key] || Zap;
          const isCurrent = plan.key === currentPlan;
          const planTier = planOrder[plan.key] ?? 0;
          const isUpgrade = planTier > currentTier;
          const isDowngrade = planTier < currentTier;

          return (
            <div
              key={plan.key}
              data-testid={`card-plan-${plan.key}`}
              className={cn(
                "rounded-lg border p-4 space-y-3 transition-all",
                isCurrent
                  ? "border-primary bg-primary/5"
                  : isUpgrade
                  ? "border-border/60 bg-card hover:border-primary/40 hover:bg-primary/[0.02]"
                  : "border-border/60 bg-card hover:border-border"
              )}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <Icon className={cn("w-4 h-4", isCurrent ? "text-primary" : "text-muted-foreground")} />
                  <span className="text-sm font-semibold">{plan.name}</span>
                </div>
                {isCurrent && (
                  <Badge variant="outline" className="text-[10px] border-primary/40 text-primary bg-primary/5">
                    Current
                  </Badge>
                )}
              </div>

              <div>
                {plan.price === null ? (
                  <span className="text-lg font-bold">Custom</span>
                ) : plan.price === 0 ? (
                  <span className="text-lg font-bold">Free</span>
                ) : (
                  <div className="flex items-baseline gap-1">
                    <span className="text-lg font-bold">${plan.price}</span>
                    <span className="text-xs text-muted-foreground">/month</span>
                  </div>
                )}
              </div>

              <ul className="space-y-1">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Check className="w-3 h-3 text-primary flex-shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>

              {!isCurrent && (
                <Button
                  size="sm"
                  variant={plan.key === "enterprise" ? "outline" : isUpgrade ? "default" : "outline"}
                  className={cn("w-full h-8 text-xs", isUpgrade && "gap-1.5")}
                  onClick={() => handleAction(plan.key)}
                  disabled={upgrading === plan.key || checkoutMutation.isPending || downgradeMutation.isPending}
                  data-testid={`button-upgrade-${plan.key}`}
                >
                  {upgrading === plan.key ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Processing\u2026
                    </>
                  ) : plan.key === "enterprise" ? (
                    <>Contact sales <ExternalLink className="w-3 h-3" /></>
                  ) : isUpgrade ? (
                    <>Upgrade to {plan.name} <ArrowUpRight className="w-3 h-3" /></>
                  ) : (
                    "Downgrade"
                  )}
                </Button>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-xs text-muted-foreground flex items-center gap-1.5">
        <CreditCard className="w-3 h-3" />
        Billing powered by Stripe &mdash; no payment info stored on our servers.
        {' '}<span className="text-violet-400 font-mono text-[10px]">(dev mode)</span>
      </p>
    </div>
  );
}

// ── Notification Destinations ────────────────────────────────────────────────

function NotificationDestinations() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [addOpen, setAddOpen] = useState(false);
  const [newType, setNewType] = useState<string>("email");
  const [newName, setNewName] = useState("");
  const [newConfig, setNewConfig] = useState("");

  const { data: destinations = [], isLoading } = useQuery<NotificationDest[]>({
    queryKey: ["/api/notifications/destinations"],
    enabled: !!user,
  });

  const { data: usage } = useQuery<UsageData>({
    queryKey: ["/api/billing/usage"],
    enabled: !!user,
  });

  const hasNotifications = usage?.capabilities?.notifications ?? false;

  const createMutation = useMutation({
    mutationFn: async () => {
      let config: any = {};
      if (newType === "email") config = { email: newConfig };
      else config = { webhookUrl: newConfig };

      const res = await apiRequest("POST", "/api/notifications/destinations", {
        type: newType,
        name: newName,
        config: JSON.stringify(config),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to create");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/destinations"] });
      setAddOpen(false);
      setNewName("");
      setNewConfig("");
      toast({ title: "Destination added" });
    },
    onError: (e: any) => toast({ title: e?.message || "Failed to add destination", variant: "destructive" }),
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, enabled }: { id: number; enabled: number }) => {
      const res = await apiRequest("PATCH", `/api/notifications/destinations/${id}`, { enabled });
      if (!res.ok) throw new Error("Update failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/destinations"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("DELETE", `/api/notifications/destinations/${id}`);
      if (!res.ok) throw new Error("Delete failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/destinations"] });
      toast({ title: "Destination removed" });
    },
    onError: () => toast({ title: "Delete failed", variant: "destructive" }),
  });

  const testMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("POST", `/api/notifications/destinations/${id}/test`);
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/destinations"] });
      const providerInfo = data.provider && data.provider !== "unknown" ? ` via ${data.provider}` : "";
      const modeInfo = data.mode ? ` (${data.mode} mode)` : "";
      toast({
        title: data.success ? "Test sent successfully" : "Test failed",
        description: `${data.message}${providerInfo}${modeInfo}`,
        variant: data.success ? "default" : "destructive",
      });
    },
    onError: () => toast({ title: "Test failed", variant: "destructive" }),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center flex-shrink-0">
            <Send className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h2 className="text-sm font-semibold">Notification Destinations</h2>
            <p className="text-xs text-muted-foreground">Where your alerts get delivered</p>
          </div>
        </div>

        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogTrigger asChild>
            <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5" data-testid="button-add-destination">
              <Plus className="w-3 h-3" /> Add destination
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Add notification destination</DialogTitle>
              <DialogDescription>
                Choose where you'd like to receive alert notifications.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Type</Label>
                <Select value={newType} onValueChange={setNewType}>
                  <SelectTrigger className="h-9" data-testid="select-dest-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="email">Email</SelectItem>
                    <SelectItem value="slack" disabled={!hasNotifications}>
                      Slack {!hasNotifications && "(Pro+)"}
                    </SelectItem>
                    <SelectItem value="webhook" disabled={!hasNotifications}>
                      Webhook {!hasNotifications && "(Pro+)"}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Name</Label>
                <Input
                  placeholder={newType === "email" ? "Team alerts" : "Slack #alerts"}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="h-9"
                  data-testid="input-dest-name"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">{newType === "email" ? "Email address" : "Webhook URL"}</Label>
                <Input
                  placeholder={newType === "email" ? "alerts@yourcompany.com" : "https://hooks.slack.com/services/..."}
                  value={newConfig}
                  onChange={(e) => setNewConfig(e.target.value)}
                  className="h-9"
                  data-testid="input-dest-config"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                onClick={() => createMutation.mutate()}
                disabled={!newName || !newConfig || createMutation.isPending}
                size="sm"
                data-testid="button-save-destination"
              >
                {createMutation.isPending ? "Adding\u2026" : "Add destination"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {!hasNotifications && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 flex items-start gap-2">
          <Zap className="w-4 h-4 text-amber-500 mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-xs font-medium text-amber-500">Upgrade to unlock external notifications</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Starter plan alerts are in-app only. Upgrade to Pro for email, Slack, and webhook delivery.
            </p>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
      ) : destinations.length === 0 ? (
        <div className="text-center py-8 text-xs text-muted-foreground">
          No destinations configured. Add one to start receiving external notifications.
        </div>
      ) : (
        <div className="space-y-2">
          {destinations.map((dest) => {
            const Icon = DEST_ICONS[dest.type] || Bell;
            const config = JSON.parse(dest.config || "{}");
            const detail = dest.type === "email" ? config.email : config.webhookUrl;

            return (
              <div
                key={dest.id}
                data-testid={`card-destination-${dest.id}`}
                className="rounded-lg border border-border/60 bg-card p-3 flex items-center gap-3"
              >
                <div className={cn(
                  "w-8 h-8 rounded-md flex items-center justify-center flex-shrink-0",
                  dest.enabled ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                )}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium truncate">{dest.name}</span>
                    {dest.verified === 1 && (
                      <CheckCircle2 className="w-3 h-3 text-emerald-500 flex-shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground truncate">{detail || dest.type}</p>
                  {dest.lastTestedAt && (
                    <p className="text-[10px] text-muted-foreground/60 mt-0.5">
                      Last tested: {new Date(dest.lastTestedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => testMutation.mutate(dest.id)}
                    disabled={testMutation.isPending}
                    data-testid={`button-test-dest-${dest.id}`}
                  >
                    <TestTube className="w-3.5 h-3.5" />
                  </Button>
                  <Switch
                    checked={dest.enabled === 1}
                    onCheckedChange={(checked) => toggleMutation.mutate({ id: dest.id, enabled: checked ? 1 : 0 })}
                    data-testid={`switch-dest-${dest.id}`}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    onClick={() => deleteMutation.mutate(dest.id)}
                    data-testid={`button-delete-dest-${dest.id}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Notification Preferences ─────────────────────────────────────────────────

function NotificationPreferencesSection() {
  const { user } = useAuth();
  const { toast } = useToast();

  const { data: prefs } = useQuery<NotificationPrefs>({
    queryKey: ["/api/notifications/preferences"],
    enabled: !!user,
  });

  const updateMutation = useMutation({
    mutationFn: async (data: Partial<NotificationPrefs>) => {
      const res = await apiRequest("PUT", "/api/notifications/preferences", data);
      if (!res.ok) throw new Error("Update failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/preferences"] });
      toast({ title: "Preferences updated" });
    },
    onError: () => toast({ title: "Update failed", variant: "destructive" }),
  });

  if (!prefs) return null;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center flex-shrink-0">
          <Bell className="w-4 h-4 text-primary" />
        </div>
        <div>
          <h2 className="text-sm font-semibold">Notification Preferences</h2>
          <p className="text-xs text-muted-foreground">Control what alerts get delivered</p>
        </div>
      </div>

      <div className="space-y-3">
        <div className="rounded-lg border border-border/60 bg-card p-3 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Severity filter</p>
              <p className="text-xs text-muted-foreground">Only notify for certain severity levels</p>
            </div>
            <Select
              value={prefs.severityFilter}
              onValueChange={(v) => updateMutation.mutate({ ...prefs, severityFilter: v })}
            >
              <SelectTrigger className="h-8 w-40 text-xs" data-testid="select-severity-filter">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All changes</SelectItem>
                <SelectItem value="high_critical">High & Critical</SelectItem>
                <SelectItem value="critical_only">Critical only</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Separator />

          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Include scan errors</p>
              <p className="text-xs text-muted-foreground">Notify when a scan fails</p>
            </div>
            <Switch
              checked={prefs.includeErrors === 1}
              onCheckedChange={(checked) => updateMutation.mutate({ ...prefs, includeErrors: checked ? 1 : 0 })}
              data-testid="switch-include-errors"
            />
          </div>

          <Separator />

          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Delivery mode</p>
              <p className="text-xs text-muted-foreground">Send immediately or batch as digest</p>
            </div>
            <Select
              value={prefs.deliveryMode}
              onValueChange={(v) => updateMutation.mutate({ ...prefs, deliveryMode: v })}
            >
              <SelectTrigger className="h-8 w-40 text-xs" data-testid="select-delivery-mode">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="immediate">Immediate</SelectItem>
                <SelectItem value="digest">Digest</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {prefs.deliveryMode === "digest" && (
            <>
              <Separator />
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Digest frequency</p>
                  <p className="text-xs text-muted-foreground">How often to send digest emails</p>
                </div>
                <Select
                  value={prefs.digestFrequency}
                  onValueChange={(v) => updateMutation.mutate({ ...prefs, digestFrequency: v })}
                >
                  <SelectTrigger className="h-8 w-40 text-xs" data-testid="select-digest-frequency">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="hourly">Hourly</SelectItem>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Delivery Log ─────────────────────────────────────────────────────────────

function DeliveryLog() {
  const { user } = useAuth();

  const { data: attempts = [], isLoading } = useQuery<DeliveryLogEntry[]>({
    queryKey: ["/api/notifications/delivery-log"],
    enabled: !!user,
  });

  const statusIcon = (status: string) => {
    switch (status) {
      case "sent": return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />;
      case "failed": return <XCircle className="w-3.5 h-3.5 text-destructive" />;
      case "skipped": return <Clock className="w-3.5 h-3.5 text-amber-500" />;
      default: return <Clock className="w-3.5 h-3.5 text-muted-foreground" />;
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center flex-shrink-0">
          <Clock className="w-4 h-4 text-primary" />
        </div>
        <div>
          <h2 className="text-sm font-semibold">Delivery Log</h2>
          <p className="text-xs text-muted-foreground">History of notification delivery attempts</p>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
      ) : attempts.length === 0 ? (
        <div className="text-center py-8 text-xs text-muted-foreground">
          No delivery attempts yet. Notifications will appear here once alerts are triggered.
        </div>
      ) : (
        <div className="space-y-1">
          {attempts.slice(0, 25).map((a) => {
            const DestIcon = DEST_ICONS[a.destinationType] || Bell;
            return (
              <div
                key={a.id}
                data-testid={`delivery-log-${a.id}`}
                className="rounded-lg border border-border/40 bg-card/50 p-2.5 flex items-center gap-3"
              >
                {statusIcon(a.status)}
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium truncate">{a.alertTitle}</p>
                  <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5">
                    <DestIcon className="w-3 h-3" />
                    <span>{a.destinationName}</span>
                    <span>&middot;</span>
                    <span className="capitalize">{a.status}</span>
                    {a.statusMessage && (
                      <>
                        <span>&middot;</span>
                        <span className="truncate max-w-[200px]">{a.statusMessage}</span>
                      </>
                    )}
                    {a.attemptedAt && (
                      <>
                        <span>&middot;</span>
                        <span>{new Date(a.attemptedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
                      </>
                    )}
                  </div>
                </div>
                <Badge
                  variant="outline"
                  className={cn(
                    "text-[10px] px-1.5",
                    a.alertSeverity === "critical" && "border-red-500/40 text-red-500",
                    a.alertSeverity === "high" && "border-orange-500/40 text-orange-500",
                    a.alertSeverity === "medium" && "border-amber-500/40 text-amber-500",
                    a.alertSeverity === "low" && "border-muted-foreground/40 text-muted-foreground",
                  )}
                >
                  {a.alertSeverity}
                </Badge>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Operations / Provider Status (Phase 5) ──────────────────────────────────

function ProviderStatusBadge({ mode }: { mode: "mock" | "live" }) {
  if (mode === "live") {
    return (
      <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-500 bg-emerald-500/5 gap-1">
        <CircleDot className="w-2.5 h-2.5" /> Live
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="text-[10px] border-violet-500/30 text-violet-400 bg-violet-500/5 gap-1">
      <CircleDot className="w-2.5 h-2.5" /> Mock
    </Badge>
  );
}

function ChecklistStatusIcon({ status }: { status: string }) {
  if (status === "ready") return <CheckCircle2 className="w-4 h-4 text-emerald-500" />;
  if (status === "partial") return <AlertTriangle className="w-4 h-4 text-amber-500" />;
  return <CircleDot className="w-4 h-4 text-muted-foreground/40" />;
}

function OperationsSection() {
  const { user } = useAuth();

  const { data: ops, isLoading, refetch } = useQuery<OperationsStatus>({
    queryKey: ["/api/operations/status"],
    enabled: !!user,
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  if (isLoading || !ops) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const readyCount = ops.checklist.filter(c => c.status === "ready").length;
  const totalCount = ops.checklist.length;
  const readyPct = Math.round((readyCount / totalCount) * 100);

  return (
    <div className="space-y-6">
      {/* Provider Status Cards */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center flex-shrink-0">
              <Server className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">Provider Status</h2>
              <p className="text-xs text-muted-foreground">Real-time status of connected services</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs gap-1.5"
            onClick={() => refetch()}
            data-testid="button-refresh-status"
          >
            <RotateCcw className="w-3 h-3" /> Refresh
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {/* Billing Provider */}
          <div className="rounded-lg border border-border/60 bg-card p-3 space-y-2" data-testid="card-billing-provider">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-muted-foreground" />
                <span className="text-xs font-semibold">Billing</span>
              </div>
              <ProviderStatusBadge mode={ops.billing.mode} />
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-muted-foreground">Stripe key</span>
                <span className={ops.billing.stripeKeyPresent ? "text-emerald-500" : "text-muted-foreground/50"}>
                  {ops.billing.stripeKeyPresent ? ops.billing.stripeKeyType : "Not set"}
                </span>
              </div>
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-muted-foreground">Webhook secret</span>
                <span className={ops.billing.webhookSecretPresent ? "text-emerald-500" : "text-muted-foreground/50"}>
                  {ops.billing.webhookSecretPresent ? "Configured" : "Not set"}
                </span>
              </div>
            </div>
          </div>

          {/* Email Provider */}
          <div className="rounded-lg border border-border/60 bg-card p-3 space-y-2" data-testid="card-email-provider">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-muted-foreground" />
                <span className="text-xs font-semibold">Email</span>
              </div>
              <ProviderStatusBadge mode={ops.notifications.mode} />
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-muted-foreground">Provider</span>
                <span className={ops.notifications.emailProvider !== "none" ? "text-emerald-500 capitalize" : "text-muted-foreground/50"}>
                  {ops.notifications.emailProvider !== "none" ? ops.notifications.emailProvider : "None"}
                </span>
              </div>
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-muted-foreground">Slack / Webhook</span>
                <span className="text-muted-foreground/70">Per-destination</span>
              </div>
            </div>
          </div>

          {/* Scheduler */}
          <div className="rounded-lg border border-border/60 bg-card p-3 space-y-2" data-testid="card-scheduler-status">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-muted-foreground" />
                <span className="text-xs font-semibold">Scheduler</span>
              </div>
              {ops.scheduler.running ? (
                <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-500 bg-emerald-500/5 gap-1">
                  <Radio className="w-2.5 h-2.5" /> Running
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[10px] border-red-500/40 text-red-500 bg-red-500/5">
                  Stopped
                </Badge>
              )}
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-muted-foreground">Scans since start</span>
                <span className="font-mono">{ops.scheduler.scansSinceStart}</span>
              </div>
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-muted-foreground">Last tick</span>
                <span className="font-mono text-muted-foreground/70">
                  {ops.scheduler.lastTickAt
                    ? new Date(ops.scheduler.lastTickAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" })
                    : "Never"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Provider issues */}
        {(ops.billing.issues.length > 0 || ops.notifications.issues.length > 0) && (
          <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-medium text-amber-500">
              <AlertTriangle className="w-3.5 h-3.5" /> Provider Notes
            </div>
            {ops.billing.issues.map((issue, i) => (
              <p key={`b-${i}`} className="text-[11px] text-muted-foreground pl-5">&bull; {issue}</p>
            ))}
            {ops.notifications.issues.map((issue, i) => (
              <p key={`n-${i}`} className="text-[11px] text-muted-foreground pl-5">&bull; {issue}</p>
            ))}
          </div>
        )}
      </div>

      <Separator />

      {/* Environment Variables */}
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center flex-shrink-0">
            <Key className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h2 className="text-sm font-semibold">Environment Variables</h2>
            <p className="text-xs text-muted-foreground">Configuration status for production readiness</p>
          </div>
        </div>

        <div className="rounded-lg border border-border/60 bg-card divide-y divide-border/40">
          {ops.envVars.map((env) => (
            <div key={env.key} className="flex items-center justify-between px-3 py-2" data-testid={`env-var-${env.key}`}>
              <div className="flex items-center gap-2">
                <code className="text-[11px] font-mono text-muted-foreground">{env.key}</code>
                <Badge variant="outline" className="text-[9px] px-1 py-0 border-border/40 text-muted-foreground/60">
                  {env.category}
                </Badge>
              </div>
              <div className="flex items-center gap-1.5">
                {env.present ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    <span className="text-[10px] text-emerald-500">Set</span>
                  </>
                ) : (
                  <>
                    <CircleDot className="w-3.5 h-3.5 text-muted-foreground/30" />
                    <span className="text-[10px] text-muted-foreground/50">Not set</span>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        <p className="text-[10px] text-muted-foreground/60 flex items-center gap-1">
          <Shield className="w-3 h-3" />
          Variable values are never exposed — only presence is shown.
        </p>
      </div>

      <Separator />

      {/* Launch Readiness Checklist */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center flex-shrink-0">
              <Rocket className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">Launch Checklist</h2>
              <p className="text-xs text-muted-foreground">{readyCount} of {totalCount} items ready</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Progress value={readyPct} className="h-1.5 w-20" />
            <span className="text-xs font-mono text-muted-foreground">{readyPct}%</span>
          </div>
        </div>

        <div className="space-y-1">
          {ops.checklist.map((item) => (
            <div
              key={item.id}
              data-testid={`checklist-${item.id}`}
              className={cn(
                "rounded-lg border p-3 flex items-start gap-3 transition-colors",
                item.status === "ready" ? "border-emerald-500/20 bg-emerald-500/[0.02]" :
                item.status === "partial" ? "border-amber-500/20 bg-amber-500/[0.02]" :
                "border-border/40 bg-card/50"
              )}
            >
              <ChecklistStatusIcon status={item.status} />
              <div className="flex-1 min-w-0">
                <p className={cn(
                  "text-xs font-medium",
                  item.status === "ready" ? "text-emerald-500" : ""
                )}>
                  {item.label}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5">{item.description}</p>
              </div>
              <Badge
                variant="outline"
                className={cn(
                  "text-[9px] capitalize",
                  item.category === "billing" && "border-blue-500/30 text-blue-400",
                  item.category === "email" && "border-purple-500/30 text-purple-400",
                  item.category === "production" && "border-slate-500/30 text-slate-400",
                )}
              >
                {item.category}
              </Badge>
            </div>
          ))}
        </div>
      </div>

      <Separator />

      {/* Webhook Event Log */}
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center flex-shrink-0">
            <Globe className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h2 className="text-sm font-semibold">Webhook Events</h2>
            <p className="text-xs text-muted-foreground">Recent Stripe webhook activity</p>
          </div>
        </div>

        {ops.recentWebhooks.length === 0 ? (
          <div className="text-center py-6 text-xs text-muted-foreground">
            No webhook events recorded yet. Events will appear here when Stripe sends webhooks or billing actions occur.
          </div>
        ) : (
          <div className="space-y-1">
            {ops.recentWebhooks.map((evt) => {
              const statusColor = evt.status === "processed" ? "text-emerald-500" :
                evt.status === "failed" ? "text-red-500" :
                evt.status === "ignored" ? "text-muted-foreground" : "text-amber-500";
              const statusBg = evt.status === "processed" ? "border-emerald-500/20" :
                evt.status === "failed" ? "border-red-500/20" :
                "border-border/40";
              return (
                <div
                  key={evt.id}
                  data-testid={`webhook-event-${evt.id}`}
                  className={cn("rounded-lg border p-2.5 flex items-center gap-3", statusBg)}
                >
                  <div className={cn("w-1.5 h-1.5 rounded-full flex-shrink-0", 
                    evt.status === "processed" ? "bg-emerald-500" :
                    evt.status === "failed" ? "bg-red-500" :
                    evt.status === "ignored" ? "bg-muted-foreground/30" : "bg-amber-500"
                  )} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <code className="text-[11px] font-mono font-medium">{evt.eventType}</code>
                      <Badge variant="outline" className="text-[9px] px-1 py-0">{evt.source}</Badge>
                    </div>
                    {evt.statusMessage && (
                      <p className="text-[10px] text-muted-foreground truncate mt-0.5">{evt.statusMessage}</p>
                    )}
                  </div>
                  <div className="text-right flex-shrink-0">
                    <span className={cn("text-[10px] capitalize", statusColor)}>{evt.status}</span>
                    <p className="text-[9px] text-muted-foreground/50 font-mono">
                      {new Date(evt.createdAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" })}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Server Info */}
      <div className="rounded-lg border border-border/40 bg-muted/20 p-3 flex items-center justify-between">
        <div className="flex items-center gap-2 text-[10px] text-muted-foreground/60">
          <Database className="w-3 h-3" />
          <span>Environment: <code className="font-mono">{ops.nodeEnv}</code></span>
          <span>&middot;</span>
          <span>Server time: {new Date(ops.serverTime).toLocaleTimeString()}</span>
        </div>
        <Badge variant="outline" className="text-[9px] border-border/40 text-muted-foreground/50">
          Phase 5
        </Badge>
      </div>
    </div>
  );
}

// ── Main Settings Page ──────────────────────────────────────────────────────

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const [, setLocation] = useLocation();

  const { data: billing } = useQuery<BillingState>({
    queryKey: ["/api/billing/state"],
    enabled: !!user,
  });

  const { data: usage } = useQuery<UsageData>({
    queryKey: ["/api/billing/usage"],
    enabled: !!user,
  });

  const { data: plansData } = useQuery<{ plans: PlanDef[] }>({
    queryKey: ["/api/billing/plans"],
  });

  const handleLogout = async () => {
    await logout();
    setLocation("/");
  };

  const plans = plansData?.plans || [];

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-1">
      {/* Header */}
      <div className="pb-4">
        <h1 className="text-lg font-semibold tracking-tight" data-testid="text-settings-title">Settings</h1>
        <p className="text-sm text-muted-foreground">Manage your account, billing, notifications, and operations</p>
      </div>

      <Tabs defaultValue="account" className="w-full">
        <TabsList className="w-full grid grid-cols-4 h-9 mb-6">
          <TabsTrigger value="account" className="text-xs" data-testid="tab-account">Account</TabsTrigger>
          <TabsTrigger value="billing" className="text-xs" data-testid="tab-billing">Billing</TabsTrigger>
          <TabsTrigger value="notifications" className="text-xs" data-testid="tab-notifications">Notifications</TabsTrigger>
          <TabsTrigger value="operations" className="text-xs" data-testid="tab-operations">
            <Settings2 className="w-3 h-3 mr-1" /> Ops
          </TabsTrigger>
        </TabsList>

        {/* ── Account tab ──────────────────────────────────────────────────── */}
        <TabsContent value="account" className="space-y-6">
          <ProfileSection />
          <Separator />
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-muted-foreground">Account</h2>
            <div className="flex items-center justify-between rounded-lg border border-border/60 bg-card px-4 py-3">
              <div>
                <p className="text-sm font-medium">Sign out</p>
                <p className="text-xs text-muted-foreground">End your current session</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs gap-1.5"
                onClick={handleLogout}
                data-testid="button-logout"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </Button>
            </div>
          </div>
        </TabsContent>

        {/* ── Billing tab ──────────────────────────────────────────────────── */}
        <TabsContent value="billing" className="space-y-6">
          {billing && usage && (
            <SubscriptionCard billing={billing} usage={usage} />
          )}
          <Separator />
          {plans.length > 0 && (
            <PlanComparison
              currentPlan={user?.plan || "starter"}
              plans={plans}
            />
          )}
        </TabsContent>

        {/* ── Notifications tab ────────────────────────────────────────────── */}
        <TabsContent value="notifications" className="space-y-6">
          <NotificationDestinations />
          <Separator />
          <NotificationPreferencesSection />
          <Separator />
          <DeliveryLog />
        </TabsContent>

        {/* ── Operations tab (Phase 5) ─────────────────────────────────────── */}
        <TabsContent value="operations" className="space-y-6">
          <OperationsSection />
        </TabsContent>
      </Tabs>
    </div>
  );
}
