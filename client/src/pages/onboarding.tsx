import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { CheckCircle2, ArrowRight, Globe, TrendingUp, Scale, FileText, Layers, Users, SkipForward } from "lucide-react";
import { cn } from "@/lib/utils";

const MONITOR_TYPES = [
  { value: "pricing", label: "Pricing page", icon: TrendingUp, desc: "Track price changes and plan restructuring" },
  { value: "landing", label: "Landing page", icon: Globe, desc: "Catch messaging, CTA and positioning shifts" },
  { value: "product", label: "Product page", icon: Layers, desc: "Monitor feature additions and removals" },
  { value: "legal", label: "Legal / Terms", icon: Scale, desc: "Get alerted to policy and compliance changes" },
  { value: "competitor", label: "Competitor", icon: Users, desc: "Track any competitor page broadly" },
] as const;

const monitorSchema = z.object({
  name: z.string().min(1, "Name is required"),
  url: z.string().url("Must be a valid URL starting with https://"),
  type: z.string().min(1, "Select a type"),
  frequency: z.enum(["hourly", "daily", "weekly"]),
  notes: z.string().default(""),
});

type MonitorForm = z.infer<typeof monitorSchema>;

function StepIndicator({ step, total }: { step: number; total: number }) {
  return (
    <div className="flex items-center gap-1.5">
      {Array.from({ length: total }).map((_, i) => (
        <div
          key={i}
          className={cn(
            "h-1 rounded-full transition-all duration-300",
            i < step ? "bg-primary w-6" : i === step ? "bg-primary w-4" : "bg-muted w-2"
          )}
        />
      ))}
    </div>
  );
}

function WelcomeStep({ name, onNext }: { name: string; onNext: () => void }) {
  return (
    <div className="text-center space-y-6">
      <div className="space-y-2">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 mb-2">
          <Globe className="w-7 h-7 text-primary" />
        </div>
        <h1 className="text-xl font-semibold tracking-tight">
          Welcome to PageWatch{name ? `, ${name.split(" ")[0]}` : ""}
        </h1>
        <p className="text-sm text-muted-foreground max-w-xs mx-auto">
          You're 60 seconds away from your first competitor monitor. Let's set one up.
        </p>
      </div>

      <div className="space-y-2 text-left bg-muted/40 rounded-lg p-4 border border-border/60">
        {[
          "Add a URL — pricing page, landing page, or legal doc",
          "We fetch and snapshot the page content",
          "You get an AI summary whenever something meaningful changes",
        ].map((item, i) => (
          <div key={i} className="flex items-start gap-2.5 text-sm">
            <CheckCircle2 className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
            <span className="text-foreground/80">{item}</span>
          </div>
        ))}
      </div>

      <Button className="w-full h-10" onClick={onNext} data-testid="button-onboarding-start">
        Set up your first monitor <ArrowRight className="w-4 h-4 ml-1" />
      </Button>
    </div>
  );
}

function MonitorStep({ onComplete, onSkip }: { onComplete: () => void; onSkip: () => void }) {
  const { toast } = useToast();
  const [selectedType, setSelectedType] = useState("pricing");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<MonitorForm>({
    resolver: zodResolver(monitorSchema),
    defaultValues: {
      name: "",
      url: "",
      type: "pricing",
      frequency: "daily",
      notes: "",
    },
  });

  const onSubmit = async (data: MonitorForm) => {
    setIsSubmitting(true);
    try {
      await apiRequest("POST", "/api/monitors", {
        ...data,
        tags: "[]",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/monitors"] });
      onComplete();
    } catch (err: any) {
      toast({
        title: "Failed to create monitor",
        description: err.message || "Please try again",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">Add your first monitor</h2>
        <p className="text-sm text-muted-foreground mt-0.5">Choose a competitor page you want to watch</p>
      </div>

      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        {/* Type selector */}
        <div className="space-y-2">
          <Label className="text-sm font-medium">Page type</Label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {MONITOR_TYPES.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => {
                    setSelectedType(t.value);
                    form.setValue("type", t.value);
                  }}
                  data-testid={`button-type-${t.value}`}
                  className={cn(
                    "flex flex-col items-start gap-1 rounded-lg border px-3 py-2.5 text-left text-sm transition-all",
                    selectedType === t.value
                      ? "border-primary bg-primary/5 text-foreground"
                      : "border-border/60 bg-background hover:border-border text-foreground/70 hover:text-foreground"
                  )}
                >
                  <Icon className={cn("w-4 h-4", selectedType === t.value ? "text-primary" : "text-muted-foreground")} />
                  <span className="font-medium leading-none">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Monitor name */}
        <div className="space-y-1.5">
          <Label htmlFor="ob-name" className="text-sm font-medium">Monitor name</Label>
          <Input
            id="ob-name"
            placeholder='e.g. "Stripe Pricing Page"'
            data-testid="input-monitor-name"
            {...form.register("name")}
            className="h-10"
          />
          {form.formState.errors.name && (
            <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
          )}
        </div>

        {/* URL */}
        <div className="space-y-1.5">
          <Label htmlFor="ob-url" className="text-sm font-medium">Page URL</Label>
          <Input
            id="ob-url"
            type="url"
            placeholder="https://competitor.com/pricing"
            data-testid="input-monitor-url"
            {...form.register("url")}
            className="h-10"
          />
          {form.formState.errors.url && (
            <p className="text-xs text-destructive">{form.formState.errors.url.message}</p>
          )}
        </div>

        {/* Frequency */}
        <div className="space-y-1.5">
          <Label className="text-sm font-medium">Check frequency</Label>
          <div className="flex gap-2">
            {(["daily", "weekly", "hourly"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => form.setValue("frequency", f)}
                data-testid={`button-freq-${f}`}
                className={cn(
                  "flex-1 py-2 rounded-md text-sm border transition-all capitalize",
                  form.watch("frequency") === f
                    ? "border-primary bg-primary/5 text-foreground font-medium"
                    : "border-border/60 text-muted-foreground hover:border-border"
                )}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-2 pt-1">
          <Button
            type="button"
            variant="ghost"
            className="flex-1 h-10 text-muted-foreground"
            onClick={onSkip}
            data-testid="button-onboarding-skip"
          >
            <SkipForward className="w-4 h-4 mr-1" />
            Skip for now
          </Button>
          <Button
            type="submit"
            className="flex-1 h-10"
            disabled={isSubmitting}
            data-testid="button-create-monitor"
          >
            {isSubmitting ? "Creating…" : "Create monitor"}
            {!isSubmitting && <ArrowRight className="w-4 h-4 ml-1" />}
          </Button>
        </div>
      </form>
    </div>
  );
}

function CompleteStep({ onDone }: { onDone: () => void }) {
  return (
    <div className="text-center space-y-6">
      <div className="space-y-2">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 mb-2">
          <CheckCircle2 className="w-7 h-7 text-primary" />
        </div>
        <h2 className="text-xl font-semibold tracking-tight">You're all set</h2>
        <p className="text-sm text-muted-foreground max-w-xs mx-auto">
          Your monitor is live. Run your first scan to capture a baseline snapshot.
        </p>
      </div>

      <div className="bg-muted/40 rounded-lg p-4 border border-border/60 text-left space-y-2">
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3">What happens next</p>
        {[
          "First scan creates a baseline — no changes logged yet",
          "Subsequent scans diff against the baseline",
          "When content changes, you get an AI-written summary",
        ].map((item, i) => (
          <div key={i} className="flex items-start gap-2 text-sm">
            <span className="text-primary font-mono text-xs mt-0.5">{i + 1}.</span>
            <span className="text-foreground/80">{item}</span>
          </div>
        ))}
      </div>

      <Button className="w-full h-10" onClick={onDone} data-testid="button-go-to-dashboard">
        Go to dashboard <ArrowRight className="w-4 h-4 ml-1" />
      </Button>
    </div>
  );
}

export default function OnboardingPage() {
  const { user, refreshUser } = useAuth();
  const [, setLocation] = useLocation();
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (user?.onboardingCompleted) {
      setLocation("/app");
    }
  }, [user?.onboardingCompleted, setLocation]);

  const handleComplete = async () => {
    await apiRequest("POST", "/api/auth/complete-onboarding", {});
    await refreshUser();
    setLocation("/app");
  };

  const handleSkip = async () => {
    await apiRequest("POST", "/api/auth/complete-onboarding", {});
    await refreshUser();
    setLocation("/app");
  };

  const handleMonitorCreated = () => setStep(2);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div
        className="fixed inset-0 opacity-[0.03] dark:opacity-[0.05] pointer-events-none"
        style={{
          backgroundImage: "linear-gradient(hsl(var(--primary)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--primary)) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      />

      <div className="w-full max-w-md relative">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2 text-primary">
            <svg width={22} height={22} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
              <circle cx="16" cy="16" r="13" stroke="currentColor" strokeWidth="1.5" />
              <circle cx="16" cy="16" r="5" fill="currentColor" />
              <line x1="16" y1="3" x2="16" y2="8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              <line x1="16" y1="24" x2="16" y2="29" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              <line x1="3" y1="16" x2="8" y2="16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              <line x1="24" y1="16" x2="29" y2="16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <span className="text-sm font-medium text-foreground">PageWatch AI</span>
          </div>
          <StepIndicator step={step} total={3} />
        </div>

        <div className="bg-card border border-border/60 rounded-xl p-6 shadow-xl">
          {step === 0 && <WelcomeStep name={user?.name || ""} onNext={() => setStep(1)} />}
          {step === 1 && <MonitorStep onComplete={handleMonitorCreated} onSkip={handleSkip} />}
          {step === 2 && <CompleteStep onDone={handleComplete} />}
        </div>
      </div>
    </div>
  );
}
