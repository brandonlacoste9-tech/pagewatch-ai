import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useTheme } from "@/components/theme-provider";
import { Sun, Moon, Check, ArrowRight, Eye, Zap, Bell, FileText } from "lucide-react";

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  return (
    <Button
      size="icon"
      variant="ghost"
      onClick={toggleTheme}
      data-testid="button-theme-toggle-landing"
      aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
    >
      {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </Button>
  );
}

// Inline SVG logo
function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-label="PageWatch AI logo">
      <circle cx="16" cy="16" r="13" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="16" cy="16" r="5" fill="currentColor" />
      <line x1="16" y1="3" x2="16" y2="8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="16" y1="24" x2="16" y2="29" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="3" y1="16" x2="8" y2="16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="24" y1="16" x2="29" y2="16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

const PRICING = [
  {
    name: "Starter",
    price: "$19",
    period: "/month",
    description: "For founders tracking a handful of key pages",
    features: [
      "15 monitors",
      "Daily checks",
      "AI change summaries",
      "Email alerts",
      "7-day change history",
    ],
    cta: "Start free trial",
    highlight: false,
  },
  {
    name: "Pro",
    price: "$49",
    period: "/month",
    description: "For operators who need hourly visibility",
    features: [
      "75 monitors",
      "Hourly checks",
      "AI change summaries",
      "Slack + webhook alerts",
      "90-day change history",
      "Priority support",
    ],
    cta: "Start free trial",
    highlight: true,
  },
  {
    name: "Agency",
    price: "$129",
    period: "/month",
    description: "For agencies managing multiple clients",
    features: [
      "300 monitors",
      "Hourly checks",
      "White-label reports",
      "Team seats",
      "API access",
      "Unlimited history",
    ],
    cta: "Start free trial",
    highlight: false,
  },
];

const USE_CASES = [
  {
    icon: Zap,
    title: "Competitor pricing shifts",
    body: "Know the moment a competitor changes their pricing page. Get an AI summary explaining the strategic move, not just a text diff.",
  },
  {
    icon: Eye,
    title: "Landing page repositioning",
    body: "Track when competitors rewrite their hero copy, change their ICP, or adjust their value proposition — before it affects your pipeline.",
  },
  {
    icon: FileText,
    title: "Legal and ToS changes",
    body: "Surface changes to terms, privacy policies, and data handling clauses. Understand the business impact before your legal team does.",
  },
  {
    icon: Bell,
    title: "Feature launch signals",
    body: "Detect new feature additions, product page updates, and changelog entries. Stay ahead of competitor product announcements.",
  },
];

const TESTIMONIALS = [
  {
    quote: "We caught a competitor's pricing restructuring 48 hours before it was announced publicly. That kind of lead time is invaluable.",
    name: "Sarah K.",
    role: "Head of Growth, Series B SaaS",
  },
  {
    quote: "The AI summaries are what make this different. Not 'something changed' — but 'here's what it means for you.'",
    name: "Marcus L.",
    role: "Founder, Indie SaaS",
  },
  {
    quote: "We run it across 40+ client competitors. The signal-to-noise ratio is finally something I can put in front of clients.",
    name: "Priya T.",
    role: "Director, Digital Agency",
  },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Nav */}
      <header className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="text-primary">
              <Logo size={20} />
            </span>
            <span className="font-semibold text-sm tracking-tight">PageWatch AI</span>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm text-muted-foreground">
            <button
              onClick={() => document.getElementById("features")?.scrollIntoView({ behavior: "smooth" })}
              className="hover:text-foreground transition-colors"
              data-testid="link-features"
            >
              Features
            </button>
            <button
              onClick={() => document.getElementById("pricing")?.scrollIntoView({ behavior: "smooth" })}
              className="hover:text-foreground transition-colors"
              data-testid="link-pricing-nav"
            >
              Pricing
            </button>
            <button
              onClick={() => document.getElementById("testimonials")?.scrollIntoView({ behavior: "smooth" })}
              className="hover:text-foreground transition-colors"
              data-testid="link-testimonials-nav"
            >
              Customers
            </button>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link href="/register">
              <Button size="sm" data-testid="button-open-app">
                Open app
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-6xl mx-auto px-6 pt-20 pb-24 md:pt-28 md:pb-32">
        <div className="max-w-3xl">
          <Badge
            className="mb-6 text-xs font-medium bg-primary/10 text-primary border-primary/20"
            data-testid="badge-hero-label"
          >
            AI-powered page monitoring
          </Badge>
          <h1 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight leading-[1.1] mb-6">
            Know what changed,{" "}
            <br />
            <span className="text-primary">not just that something changed.</span>
          </h1>
          <p className="text-lg text-muted-foreground leading-relaxed mb-8 max-w-xl">
            PageWatch monitors your competitors' pricing pages, landing pages, legal docs, and product pages — then
            delivers AI summaries that explain the business impact, not just a text diff.
          </p>
          <div className="flex items-center gap-3 flex-wrap">
            <Link href="/register">
              <Button size="lg" className="gap-2" data-testid="button-hero-cta">
                View live demo
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
            <button
              onClick={() => document.getElementById("pricing")?.scrollIntoView({ behavior: "smooth" })}
              className="text-sm text-muted-foreground hover:text-foreground transition-colors underline underline-offset-4"
              data-testid="button-see-pricing"
            >
              See pricing
            </button>
          </div>
          <p className="text-xs text-muted-foreground mt-4">
            No credit card required — 14-day free trial
          </p>
        </div>
      </section>

      {/* Feature strip — key metrics */}
      <section className="border-y border-border bg-card">
        <div className="max-w-6xl mx-auto px-6 py-10 grid grid-cols-2 md:grid-cols-4 gap-8">
          {[
            { value: "2 min", label: "Average time to first alert" },
            { value: "94%", label: "Signal accuracy rate" },
            { value: "300+", label: "Page types monitored" },
            { value: "47k", label: "Changes detected this month" },
          ].map((stat) => (
            <div key={stat.label} className="text-center md:text-left" data-testid={`stat-${stat.label.replace(/\s+/g, "-").toLowerCase()}`}>
              <div className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">{stat.value}</div>
              <div className="text-xs text-muted-foreground mt-1">{stat.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Use cases */}
      <section id="features" className="max-w-6xl mx-auto px-6 py-20 md:py-28">
        <div className="mb-12">
          <h2 className="text-xl md:text-2xl font-semibold tracking-tight mb-3">
            Built for operators who need signal, not noise
          </h2>
          <p className="text-muted-foreground max-w-xl">
            Existing monitoring tools flood you with raw diffs. PageWatch adds the layer of understanding — what changed, and what you should do about it.
          </p>
        </div>
        <div className="grid md:grid-cols-2 gap-6">
          {USE_CASES.map((uc, i) => (
            <div
              key={uc.title}
              className="bg-card border border-card-border rounded-md p-6 hover-elevate"
              data-testid={`card-usecase-${i}`}
            >
              <div className="flex items-start gap-4">
                <div className="mt-0.5">
                  <uc.icon className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm mb-1.5">{uc.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{uc.body}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Change event example — visual proof */}
      <section className="border-y border-border bg-card py-16 md:py-24">
        <div className="max-w-6xl mx-auto px-6">
          <div className="grid md:grid-cols-2 gap-12 items-start">
            <div>
              <Badge className="mb-4 text-xs bg-primary/10 text-primary border-primary/20">
                Example detection
              </Badge>
              <h2 className="text-xl md:text-2xl font-semibold tracking-tight mb-4">
                A pricing change detected in real time
              </h2>
              <p className="text-muted-foreground text-sm leading-relaxed mb-6">
                Below is an example PageWatch alert. The AI doesn't just show what changed — it explains why it matters to your business and what to do next.
              </p>
              <div className="space-y-2 text-sm">
                {[
                  "Detected within 1 hour of the change going live",
                  "Before / after comparison with line-level diff",
                  "AI summary written for a business audience",
                  "Business impact assessment with action items",
                ].map((point) => (
                  <div key={point} className="flex items-center gap-2 text-muted-foreground">
                    <Check className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                    <span>{point}</span>
                  </div>
                ))}
              </div>
            </div>
            {/* Mock change event card */}
            <div className="bg-background border border-border rounded-md overflow-hidden" data-testid="card-example-event">
              {/* Header */}
              <div className="px-4 py-3 border-b border-border flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-destructive animate-pulse" />
                <span className="text-xs font-medium text-foreground">Critical change detected</span>
                <Badge className="ml-auto text-[10px] bg-destructive/10 text-destructive border-destructive/20 px-1.5 py-0">
                  pricing
                </Badge>
              </div>
              {/* Before/after */}
              <div className="p-4 space-y-3">
                <div>
                  <span className="text-[10px] uppercase tracking-widest text-muted-foreground">Before</span>
                  <div className="mt-1 bg-muted/40 rounded px-3 py-2 text-xs text-muted-foreground font-mono">
                    Standard plan: $29/month
                  </div>
                </div>
                <div>
                  <span className="text-[10px] uppercase tracking-widest text-muted-foreground">After</span>
                  <div className="mt-1 bg-destructive/5 border border-destructive/10 rounded px-3 py-2 text-xs font-mono">
                    Standard plan: $39/month (+$10). Annual billing now required for lowest rate.
                  </div>
                </div>
                {/* AI Summary */}
                <div className="pt-2 border-t border-border">
                  <span className="text-[10px] uppercase tracking-widest text-muted-foreground block mb-1.5">
                    AI Summary
                  </span>
                  <p className="text-xs text-foreground leading-relaxed">
                    Competitor raised their Standard plan price by 34% and shifted the discount structure to require annual commitment. The effective monthly rate for monthly billing is now $39 vs $29.
                  </p>
                </div>
                {/* Business impact */}
                <div className="bg-primary/5 border border-primary/10 rounded px-3 py-2.5">
                  <span className="text-[10px] uppercase tracking-widest text-primary block mb-1">
                    Business Impact
                  </span>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Customers on their monthly billing will see an immediate cost increase. This may drive churned customers to evaluate alternatives — now is the time to reach out.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section id="testimonials" className="max-w-6xl mx-auto px-6 py-20 md:py-28">
        <h2 className="text-xl md:text-2xl font-semibold tracking-tight mb-10">
          Used by growth teams, founders, and agencies
        </h2>
        <div className="grid md:grid-cols-3 gap-6">
          {TESTIMONIALS.map((t, i) => (
            <div
              key={i}
              className="bg-card border border-card-border rounded-md p-6 hover-elevate"
              data-testid={`card-testimonial-${i}`}
            >
              <p className="text-sm text-muted-foreground leading-relaxed mb-4">"{t.quote}"</p>
              <div>
                <div className="text-sm font-medium text-foreground">{t.name}</div>
                <div className="text-xs text-muted-foreground">{t.role}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="border-t border-border bg-card py-20 md:py-28">
        <div className="max-w-6xl mx-auto px-6">
          <div className="mb-12">
            <h2 className="text-xl md:text-2xl font-semibold tracking-tight mb-3">Straightforward pricing</h2>
            <p className="text-muted-foreground text-sm">All plans include a 14-day free trial. No credit card required to start.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {PRICING.map((plan) => (
              <div
                key={plan.name}
                className={`rounded-md p-6 flex flex-col ${
                  plan.highlight
                    ? "bg-primary/10 border border-primary/30"
                    : "bg-background border border-border"
                }`}
                data-testid={`card-pricing-${plan.name.toLowerCase()}`}
              >
                {plan.highlight && (
                  <Badge className="w-fit mb-3 text-[10px] bg-primary text-primary-foreground border-0">
                    Most popular
                  </Badge>
                )}
                <div className="mb-1">
                  <span className="text-xl font-semibold tracking-tight">{plan.price}</span>
                  <span className="text-muted-foreground text-sm">{plan.period}</span>
                </div>
                <div className="font-medium text-sm mb-1">{plan.name}</div>
                <div className="text-xs text-muted-foreground mb-5">{plan.description}</div>
                <ul className="space-y-2 mb-6 flex-1">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Check className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Link href="/register">
                  <Button
                    variant={plan.highlight ? "default" : "outline"}
                    className="w-full"
                    data-testid={`button-pricing-${plan.name.toLowerCase()}`}
                  >
                    {plan.cta}
                  </Button>
                </Link>
              </div>
            ))}
          </div>

          {/* Enterprise */}
          <div className="mt-6 bg-background border border-border rounded-md p-6 flex flex-col md:flex-row md:items-center justify-between gap-4" data-testid="card-pricing-enterprise">
            <div>
              <div className="font-medium text-sm mb-0.5">Enterprise</div>
              <div className="text-xs text-muted-foreground">Custom pricing for large teams. 300+ monitors, SLA, dedicated support, and white-label options.</div>
            </div>
            <Button variant="outline" size="sm" data-testid="button-pricing-enterprise">
              Contact sales
            </Button>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="max-w-6xl mx-auto px-6 py-20 md:py-28">
        <div className="max-w-2xl">
          <h2 className="text-2xl md:text-3xl font-semibold tracking-tight mb-4">
            Start monitoring in minutes
          </h2>
          <p className="text-muted-foreground mb-8">
            Add a URL, set a frequency, and let PageWatch do the watching. You'll get an AI-powered summary every time something worth knowing changes.
          </p>
          <Link href="/register">
            <Button size="lg" className="gap-2" data-testid="button-footer-cta">
              View the demo
              <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-8">
        <div className="max-w-6xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <span className="text-primary">
              <Logo size={14} />
            </span>
            <span>PageWatch AI</span>
          </div>
          <span>
            Know what changed, not just that something changed.
          </span>
        </div>
      </footer>
    </div>
  );
}
