import { Switch, Route, Router, useLocation } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider, useTheme } from "@/components/theme-provider";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { Button } from "@/components/ui/button";
import { Sun, Moon } from "lucide-react";

// Pages
import Landing from "@/pages/landing";
import Dashboard from "@/pages/dashboard";
import MonitorsList from "@/pages/monitors-list";
import MonitorDetail from "@/pages/monitor-detail";
import ActivityPage from "@/pages/activity";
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

function AppRouter() {
  return (
    <Switch>
      {/* Landing */}
      <Route path="/" component={Landing} />

      {/* App pages - all wrapped in AppShell */}
      <Route path="/app">
        {() => (
          <AppShell>
            <Dashboard />
          </AppShell>
        )}
      </Route>
      <Route path="/app/monitors">
        {() => (
          <AppShell>
            <MonitorsList />
          </AppShell>
        )}
      </Route>
      <Route path="/app/monitors/:id">
        {(params) => (
          <AppShell>
            <MonitorDetail />
          </AppShell>
        )}
      </Route>
      <Route path="/app/activity">
        {() => (
          <AppShell>
            <ActivityPage />
          </AppShell>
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
      <ThemeProvider>
        <TooltipProvider>
          <Router hook={useHashLocation}>
            <AppRouter />
          </Router>
          <Toaster />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
