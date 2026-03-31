import { useState } from "react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth";
import { Eye, EyeOff, ArrowRight, AlertCircle } from "lucide-react";

// ── Reuse PageWatch logo mark ──────────────────────────────────────────────────
function PageWatchLogo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-label="PageWatch AI" xmlns="http://www.w3.org/2000/svg">
      <circle cx="16" cy="16" r="13" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="16" cy="16" r="5" fill="currentColor" />
      <line x1="16" y1="3" x2="16" y2="8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="16" y1="24" x2="16" y2="29" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="3" y1="16" x2="8" y2="16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="24" y1="16" x2="29" y2="16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

const registerSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

type LoginForm = z.infer<typeof loginSchema>;
type RegisterForm = z.infer<typeof registerSchema>;

function LoginForm({ onSwitch }: { onSwitch: () => void }) {
  const { login } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState("");

  const form = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (data: LoginForm) => {
    setAuthError("");
    try {
      await login(data.email, data.password);
      setLocation("/app");
    } catch (err: any) {
      setAuthError(err.message || "Login failed");
    }
  };

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="login-email" className="text-sm font-medium">Email</Label>
        <Input
          id="login-email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          data-testid="input-email"
          {...form.register("email")}
          className="h-10"
        />
        {form.formState.errors.email && (
          <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="login-password" className="text-sm font-medium">Password</Label>
        <div className="relative">
          <Input
            id="login-password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="••••••••"
            data-testid="input-password"
            {...form.register("password")}
            className="h-10 pr-10"
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            tabIndex={-1}
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        {form.formState.errors.password && (
          <p className="text-xs text-destructive">{form.formState.errors.password.message}</p>
        )}
      </div>

      {authError && (
        <div className="flex items-center gap-2 rounded-md bg-destructive/10 border border-destructive/20 px-3 py-2 text-sm text-destructive" data-testid="text-auth-error">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {authError}
        </div>
      )}

      <Button
        type="submit"
        className="w-full h-10"
        disabled={form.formState.isSubmitting}
        data-testid="button-login"
      >
        {form.formState.isSubmitting ? "Signing in…" : "Sign in"}
        {!form.formState.isSubmitting && <ArrowRight className="w-4 h-4 ml-1" />}
      </Button>

      <div className="text-center text-sm text-muted-foreground">
        No account?{" "}
        <button
          type="button"
          onClick={onSwitch}
          className="text-primary hover:underline font-medium"
          data-testid="link-switch-to-register"
        >
          Create one free
        </button>
      </div>

      <div className="border-t border-border pt-4">
        <p className="text-xs text-muted-foreground text-center mb-2">Demo account</p>
        <Button
          type="button"
          variant="outline"
          className="w-full h-9 text-sm"
          data-testid="button-demo-login"
          onClick={() => {
            form.setValue("email", "demo@pagewatch.ai");
            form.setValue("password", "demo1234");
            form.handleSubmit(onSubmit)();
          }}
        >
          Sign in as Demo User
        </Button>
      </div>
    </form>
  );
}

function RegisterForm({ onSwitch }: { onSwitch: () => void }) {
  const { register } = useAuth();
  const [, setLocation] = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState("");

  const form = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", password: "" },
  });

  const onSubmit = async (data: RegisterForm) => {
    setAuthError("");
    try {
      await register(data.email, data.password, data.name);
      setLocation("/onboarding");
    } catch (err: any) {
      setAuthError(err.message || "Registration failed");
    }
  };

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="reg-name" className="text-sm font-medium">Your name</Label>
        <Input
          id="reg-name"
          type="text"
          autoComplete="name"
          placeholder="Alex Chen"
          data-testid="input-name"
          {...form.register("name")}
          className="h-10"
        />
        {form.formState.errors.name && (
          <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="reg-email" className="text-sm font-medium">Work email</Label>
        <Input
          id="reg-email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          data-testid="input-register-email"
          {...form.register("email")}
          className="h-10"
        />
        {form.formState.errors.email && (
          <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="reg-password" className="text-sm font-medium">Password</Label>
        <div className="relative">
          <Input
            id="reg-password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder="Min. 8 characters"
            data-testid="input-register-password"
            {...form.register("password")}
            className="h-10 pr-10"
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            tabIndex={-1}
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        {form.formState.errors.password && (
          <p className="text-xs text-destructive">{form.formState.errors.password.message}</p>
        )}
      </div>

      {authError && (
        <div className="flex items-center gap-2 rounded-md bg-destructive/10 border border-destructive/20 px-3 py-2 text-sm text-destructive" data-testid="text-auth-error">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {authError}
        </div>
      )}

      <Button
        type="submit"
        className="w-full h-10"
        disabled={form.formState.isSubmitting}
        data-testid="button-register"
      >
        {form.formState.isSubmitting ? "Creating account…" : "Create free account"}
        {!form.formState.isSubmitting && <ArrowRight className="w-4 h-4 ml-1" />}
      </Button>

      <p className="text-xs text-muted-foreground text-center">
        By signing up you agree to our{" "}
        <a href="#" className="text-primary hover:underline">Terms</a> and{" "}
        <a href="#" className="text-primary hover:underline">Privacy Policy</a>.
      </p>

      <div className="text-center text-sm text-muted-foreground border-t border-border pt-4">
        Already have an account?{" "}
        <button
          type="button"
          onClick={onSwitch}
          className="text-primary hover:underline font-medium"
          data-testid="link-switch-to-login"
        >
          Sign in
        </button>
      </div>
    </form>
  );
}

export default function AuthPage({ defaultMode = "login" }: { defaultMode?: "login" | "register" }) {
  const [mode, setMode] = useState<"login" | "register">(defaultMode);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      {/* Background grid */}
      <div
        className="fixed inset-0 opacity-[0.03] dark:opacity-[0.05] pointer-events-none"
        style={{
          backgroundImage: "linear-gradient(hsl(var(--primary)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--primary)) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      />

      <div className="w-full max-w-sm relative">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-2.5 text-primary mb-1">
            <PageWatchLogo size={28} />
            <span className="text-xl font-semibold tracking-tight text-foreground">PageWatch</span>
            <span className="text-xs font-mono font-medium px-1.5 py-0.5 rounded bg-primary/15 text-primary border border-primary/20">AI</span>
          </div>
          <p className="text-sm text-muted-foreground mt-2">
            {mode === "login" ? "Welcome back" : "Start monitoring competitors for free"}
          </p>
        </div>

        <Card className="border-border/60 shadow-xl">
          <CardContent className="pt-6 pb-6">
            {mode === "login" ? (
              <LoginForm onSwitch={() => setMode("register")} />
            ) : (
              <RegisterForm onSwitch={() => setMode("login")} />
            )}
          </CardContent>
        </Card>

        {/* Social proof */}
        {mode === "register" && (
          <p className="text-center text-xs text-muted-foreground mt-4">
            Trusted by 1,200+ product and growth teams
          </p>
        )}
      </div>
    </div>
  );
}
