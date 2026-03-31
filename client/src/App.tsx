import { Switch, Route, Router, useLocation } from "wouter";
import { useEffect } from "react";
import { useHashLocation } from "wouter/use-hash-location";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider, useTheme } from "@/components/theme-provider";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { Button } from "@/components/ui/button";
import { Sun, Moon, Loader2 } from "lucide-react";
import { AuthProvider, useAuth } from "@/lib/auth";

// Pages
import Landing from "@/pages/landing";
import Dashboard from "@/pages/dashboard";
import MonitorsList from "@/pages/monitors-list";
import MonitorDetail from "@/pages/monitor-detail";
import ActivityPage from "@/pages/activity";
import AlertsPage from "@/pages/alerts";
import AuthPage from "@/pages/auth";
import OnboardingPage from "@/pages/onboarding";
import SettingsPage from "@/pages/settings";
import NotFound from "@/pages/not-found";

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  return (
    <Button
      size="icon"
      variant="ghost"
      onClick={toggleTheme}
      data-testid="button-theme-toggle"
      aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
    >
      {theme === "dark" ? (
        <Sun className="w-4 h-4" />
      ) : (
        <Moon className="w-4 h-4" />
      )}
    </Button>
  );
}

function AppShell({ children }: { children: React.ReactNode }) {
  const sidebarStyle = {
    "--sidebar-width": "15rem",
    "--sidebar-width-icon": "3.5rem",
  };

  return (
    <SidebarProvider style={sidebarStyle as React.CSSProperties}>
      <div className="flex h-screen w-full overflow-hidden bg-background">
        <AppSidebar />
        <div className="flex flex-col flex-1 min-w-0">
          {/* Top bar */}
          <header className="flex items-center justify-between px-4 py-2 border-b border-border bg-background sticky top-0 z-50">
            <SidebarTrigger data-testid="button-sidebar-toggle" />
            <ThemeToggle />
          </header>
          {/* Main scrollable area */}
          <main className="flex-1 overflow-y-auto overscroll-contain">
            {children}
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

function RouteTransition({ to }: { to: string }) {
  const [, setLocation] = useLocation();

  useEffect(() => {
    setLocation(to);
  }, [setLocation, to]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <Loader2 className="w-6 h-6 animate-spin text-primary" />
    </div>
  );
}

// ── Auth guard: redirects unauthenticated users to /login ─────────────────────
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return <RouteTransition to="/login" />;
  }

  return <>{children}</>;
}

// ── Onboarding guard: redirects new users to /onboarding after login ──────────
function AppProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return <RouteTransition to="/login" />;
  }

  if (!user.onboardingCompleted) {
    return <RouteTransition to="/onboarding" />;
  }

  return (
    <AppShell>
      {children}
    </AppShell>
  );
}

// ── Public-only route: redirects logged-in users to /app ─────────────────────
function PublicOnlyRoute({ children, redirectTo = "/app" }: { children: React.ReactNode; redirectTo?: string }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (user) {
    return <RouteTransition to={redirectTo} />;
  }

  return <>{children}</>;
}

function AppRouter() {
  return (
    <Switch>
      {/* Public landing */}
      <Route path="/" component={Landing} />

      {/* Auth routes (redirect to app if already logged in) */}
      <Route path="/login">
        {() => (
          <PublicOnlyRoute>
            <AuthPage defaultMode="login" />
          </PublicOnlyRoute>
        )}
      </Route>
      <Route path="/register">
        {() => (
          <PublicOnlyRoute>
            <AuthPage defaultMode="register" />
          </PublicOnlyRoute>
        )}
      </Route>

      {/* Onboarding (must be logged in) */}
      <Route path="/onboarding">
        {() => (
          <ProtectedRoute>
            <OnboardingPage />
          </ProtectedRoute>
        )}
      </Route>

      {/* App pages — must be logged in AND onboarding complete */}
      <Route path="/app">
        {() => (
          <AppProtectedRoute>
            <Dashboard />
          </AppProtectedRoute>
        )}
      </Route>
      <Route path="/app/monitors">
        {() => (
          <AppProtectedRoute>
            <MonitorsList />
          </AppProtectedRoute>
        )}
      </Route>
      <Route path="/app/monitors/:id">
        {() => (
          <AppProtectedRoute>
            <MonitorDetail />
          </AppProtectedRoute>
        )}
      </Route>
      <Route path="/app/alerts">
        {() => (
          <AppProtectedRoute>
            <AlertsPage />
          </AppProtectedRoute>
        )}
      </Route>
      <Route path="/app/activity">
        {() => (
          <AppProtectedRoute>
            <ActivityPage />
          </AppProtectedRoute>
        )}
      </Route>
      <Route path="/app/settings">
        {() => (
          <AppProtectedRoute>
            <SettingsPage />
          </AppProtectedRoute>
        )}
      </Route>

      {/* Catch-all */}
      <Route component={NotFound} />
    </Switch>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ThemeProvider>
          <TooltipProvider>
            <Router hook={useHashLocation}>
              <AppRouter />
            </Router>
            <Toaster />
          </TooltipProvider>
        </ThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
