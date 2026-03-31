import { Link } from "wouter";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] p-8 text-center">
      <div className="text-5xl font-semibold text-muted-foreground/20 mb-4 tabular-nums">404</div>
      <h1 className="text-lg font-semibold mb-2">Page not found</h1>
      <p className="text-sm text-muted-foreground mb-6 max-w-xs">
        The page you're looking for doesn't exist or has been moved.
      </p>
      <div className="flex items-center gap-3">
        <Link href="/">
          <Button variant="outline" size="sm" data-testid="button-back-home">
            Back to home
          </Button>
        </Link>
        <Link href="/app">
          <Button size="sm" data-testid="button-back-dashboard">
            Go to dashboard
          </Button>
        </Link>
      </div>
    </div>
  );
}
