# PageWatch AI — Handoff Notes (Phase 5)

## What Was Built

A production-ready fullstack SaaS for AI-powered page monitoring. **Phase 5** adds production-readiness tooling: an Operations tab with real-time provider status, environment variable checklist, and launch readiness tracker; hardened Stripe billing with webhook event logging and diagnostics; hardened email delivery with multi-provider support (SendGrid + Resend) and diagnostics; and a webhook event audit trail — on top of Phases 1–4 (prototype, auth/scanning, scheduling/alerts, billing/notifications).

**Stack:** Express + Vite + React + Tailwind CSS + shadcn/ui + Drizzle ORM + SQLite (better-sqlite3) + Passport.js + bcryptjs + node-html-parser + diff

---

## Pages

| Route | Description | Auth required |
|---|---|---|
| `/#/` | Marketing landing page — hero, use cases, testimonials, pricing | No |
| `/#/login` | Sign-in form (demo login button included) | No (redirects to /app if logged in) |
| `/#/register` | Sign-up form | No (redirects to /app if logged in) |
| `/#/onboarding` | 3-step onboarding: welcome → create first monitor → done | Yes (login only) |
| `/#/app` | Dashboard — KPI metrics, unread alerts banner, upgrade nudge for Starter users | Yes + onboarding complete |
| `/#/app/monitors` | Monitors list — search, filter, CRUD, upgrade nudges, next scan time | Yes |
| `/#/app/monitors/:id` | Monitor detail — status badge, baseline info, next scan, error banner, scan source indicators | Yes |
| `/#/app/alerts` | Alerts center — filters (read/unread, severity, type), mark-read, mark-all-read | Yes |
| `/#/app/activity` | Full audit trail with scan source indicators (manual/automatic) | Yes |
| `/#/app/settings` | **Tabbed UI**: Account, Billing, Notifications, **Ops (Phase 5)** | Yes |

---

## Phase 5 Features

### Operations Tab (Settings → Ops)
A new fourth tab in Settings providing production-readiness visibility:

- **Provider Status cards** — Real-time status of three core services:
  - **Billing**: Mock/Live mode, Stripe key presence, webhook secret presence
  - **Email**: Mock/Live mode, detected provider (SendGrid/Resend/None), Slack/webhook destination status
  - **Scheduler**: Running/Stopped state, scan count since start, last tick timestamp
- **Provider Notes** — Contextual warnings when providers need attention (e.g. "No email provider configured")
- **Environment Variables** — Lists all 6 production env vars with category badges (billing/email/production) and set/not-set status. Values are never exposed — only presence is shown.
- **Launch Checklist** — 8-item production readiness tracker with progress bar:
  1. Stripe API key configured (Billing)
  2. Stripe webhook secret configured (Billing)
  3. Stripe price IDs configured (Billing) — auto-detected from schema
  4. Email delivery provider configured (Email)
  5. Application URL set (Production)
  6. Production session store (Production)
  7. Backend hosting configured (Production)
  8. Scheduler reliability (Production) — advisory item
- **Webhook Events** — Recent Stripe webhook activity log with event type, source, status (processed/failed), and timestamp
- **Server Info Footer** — Environment name, server time, phase version

### Provider Status API (`GET /api/operations/status`)
Comprehensive diagnostics endpoint aggregating billing, email, and scheduler status. Returns provider modes, configuration state, environment variable presence, launch checklist progress, and recent webhook events. Powers the Ops tab.

### Webhook Event Logging (`webhookEvents` table)
All Stripe webhook events are now logged to a persistent `webhook_events` table with event type, source, status, payload summary, and processing notes. Provides an audit trail for debugging billing issues.

### Hardened Billing Service (`server/billing.ts`)
- **`getBillingDiagnostics()`** — Returns billing mode, Stripe key/webhook secret presence, and advisory notes
- **Webhook event logging** — `handleWebhookEvent()` now records every event to `webhookEvents` table
- **`CheckoutResult`/`PortalResult`** — Now include `mode` field indicating mock/live
- **Enhanced checkout payload** — Includes `APP_URL` support for success/cancel URLs, better metadata

### Hardened Email Delivery Service (`server/notifications.ts`)
- **`getNotificationDiagnostics()`** — Returns email mode, detected provider, Slack/webhook destination status, and advisory notes
- **Real SendGrid sender** (`sendEmailSendGrid`) — Ready for live email delivery when `SENDGRID_API_KEY` is set
- **Real Resend sender** (`sendEmailResend`) — Alternative email provider when `RESEND_API_KEY` is set
- **Provider auto-detection** — System detects which email provider is configured and reports it in diagnostics
- **Enhanced `testDestination()`** — Returns provider name and mode info alongside success/failure

### Webhook Event Log in Ops Tab
- Displays recent webhook events with event type badge, source, processing status, and timestamp
- Color-coded status indicators (green for processed, red for failed)

---

## API Routes

### Auth
| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/auth/register` | No | Create account, auto-login |
| POST | `/api/auth/login` | No | Login |
| POST | `/api/auth/logout` | No | End session |
| GET | `/api/auth/me` | Yes | Current user (no passwordHash) |
| PATCH | `/api/auth/profile` | Yes | Update display name |
| POST | `/api/auth/complete-onboarding` | Yes | Mark onboarding complete |

### Billing
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/billing/plans` | No | List all plan definitions |
| POST | `/api/billing/upgrade` | Yes | Legacy upgrade endpoint (preserved for backward compat) |
| GET | `/api/billing/usage` | Yes | Current usage counters + `allowedFrequencies` array |
| GET | `/api/billing/state` | Yes | Full billing state: subscription, plan, usage, capabilities |
| POST | `/api/billing/checkout` | Yes | Create Stripe checkout session (returns URL) |
| POST | `/api/billing/portal` | Yes | Create Stripe customer portal session |
| POST | `/api/billing/cancel` | Yes | Cancel subscription at period end |
| POST | `/api/billing/resume` | Yes | Resume pending-cancellation subscription |
| POST | `/api/billing/downgrade` | Yes | Immediate downgrade to Starter plan |
| POST | `/api/billing/webhook` | No | Stripe webhook handler (raw body parsing) |
| GET | `/api/billing/events` | Yes | User's billing event history |

### Monitors (all require auth)
| Method | Path | Description |
|---|---|---|
| GET | `/api/monitors` | List user's monitors only |
| GET | `/api/monitors/:id` | Get monitor (enriched with `hasBaseline`, `snapshotCount`, `latestSnapshotAt`, `latestWordCount`) |
| POST | `/api/monitors` | Create (enforces monitor limit + frequency gating) |
| PATCH | `/api/monitors/:id` | Update (enforces frequency gating, recalculates `nextScanAt` on frequency change) |
| DELETE | `/api/monitors/:id` | Delete (cascades alerts, change events, activity logs, snapshots) |
| POST | `/api/monitors/:id/scan` | Manual scan — fetch, diff, store, create alert if change/error, **trigger delivery pipeline** |
| POST | `/api/monitors/:id/toggle` | Pause/resume (sets `nextScanAt` on resume) |

### Alerts (all require auth)
| Method | Path | Description |
|---|---|---|
| GET | `/api/alerts` | List user's alerts (query params: `read`, `type`, `severity` for filtering) |
| GET | `/api/alerts/unread-count` | Get unread alert count for current user |
| PATCH | `/api/alerts/:id/read` | Mark single alert as read |
| POST | `/api/alerts/mark-all-read` | Mark all user's alerts as read |

### Notifications (all require auth)
| Method | Path | Description |
|---|---|---|
| GET | `/api/notifications/destinations` | List user's notification destinations |
| POST | `/api/notifications/destinations` | Create a notification destination |
| PATCH | `/api/notifications/destinations/:id` | Update destination (name, enabled, config) |
| DELETE | `/api/notifications/destinations/:id` | Delete a destination |
| POST | `/api/notifications/destinations/:id/test` | Send test notification to destination |
| GET | `/api/notifications/preferences` | Get user's notification preferences |
| PUT | `/api/notifications/preferences` | Update notification preferences |
| GET | `/api/notifications/delivery-log` | List delivery attempts (last 50) |
| GET | `/api/notifications/mode` | Check notification delivery mode (mock/live) |

### Operations — **NEW in Phase 5**
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/operations/status` | Yes | Full operations diagnostics: provider status, env vars, launch checklist, webhook events |
| GET | `/api/operations/webhook-events` | Yes | List recent webhook events (last 50) |

### Other (all require auth)
| Method | Path | Description |
|---|---|---|
| GET | `/api/change-events` | List (user-scoped) |
| GET | `/api/change-events/:id` | Single event |
| GET | `/api/activity-logs` | List (user-scoped) |
| GET | `/api/dashboard/metrics` | User-scoped KPIs + `unreadAlerts` count + plan/capabilities/subscription info |
| GET | `/api/scheduler/status` | Scheduler running state, last tick, scan count |

---

## Schema (complete)

```sql
users (id, email, password_hash, name, plan, monitor_limit, stripe_customer_id, onboarding_completed, created_at)
  -- stripe_customer_id: Phase 4 addition

monitors (id, user_id, name, url, type, frequency, status, last_checked_at, next_scan_at, tags, notes, created_at)
  -- status: active|paused|error|scanning
  -- next_scan_at: computed from frequency on create/update/scan

page_snapshots (id, monitor_id, captured_at, content_hash, text_content, word_count, status_code, fetch_error)

change_events (id, monitor_id, detected_at, severity, change_type, before_text, after_text, ai_summary, business_impact, screenshot_before, screenshot_after)

activity_logs (id, monitor_id, action, created_at, details, scan_source)
  -- action: scan|created|updated|paused|resumed|deleted|baseline|auto_scan
  -- scan_source: manual|automatic

alerts (id, user_id, monitor_id, change_event_id, type, severity, title, message, read, scan_source, created_at)
  -- type: change|error
  -- read: 0|1
  -- scan_source: manual|automatic

-- Phase 4 tables:

subscriptions (id, user_id, plan, status, stripe_subscription_id, stripe_customer_id, current_period_start, current_period_end, cancel_at_period_end, created_at)
  -- status: active|canceled|past_due|trialing

billing_events (id, user_id, type, plan, amount, currency, stripe_event_id, metadata, created_at)

notification_destinations (id, user_id, type, name, config, enabled, verified, last_tested_at, created_at)
  -- type: email|slack|webhook

notification_preferences (id, user_id, severity_filter, include_errors, delivery_mode, digest_frequency, quiet_hours_start, quiet_hours_end, created_at)
  -- severity_filter: all|high_and_critical|critical_only
  -- delivery_mode: immediate|digest

delivery_attempts (id, alert_id, destination_id, status, error_message, response_code, attempted_at)
  -- status: sent|failed|skipped

-- Phase 5 table:

webhook_events (id, event_type, source, status, payload_summary, processing_notes, received_at)
  -- source: stripe|manual
  -- status: processed|failed
```

---

## Plan Definitions & Capabilities

```ts
PLANS = {
  starter:    { price: 0,   monitors: 3,   scanFrequency: "daily",  historyDays: 7,  ... },
  pro:        { price: 49,  monitors: 25,  scanFrequency: "hourly", historyDays: 90, ... },
  agency:     { price: 149, monitors: 100, scanFrequency: "hourly", historyDays: 365, ... },
  enterprise: { price: 499, monitors: -1,  scanFrequency: "hourly", historyDays: -1, ... },
}

PLAN_CAPABILITIES = {
  starter:    { notifications: false, emailAlerts: false, slackAlerts: false, webhookAlerts: false, apiAccess: false },
  pro:        { notifications: true,  emailAlerts: true,  slackAlerts: true,  webhookAlerts: true,  apiAccess: true  },
  agency:     { notifications: true,  emailAlerts: true,  slackAlerts: true,  webhookAlerts: true,  apiAccess: true  },
  enterprise: { notifications: true,  emailAlerts: true,  slackAlerts: true,  webhookAlerts: true,  apiAccess: true  },
}
```

---

## Environment Variables

### Required for Live Mode

| Variable | Category | Purpose |
|---|---|---|
| `STRIPE_SECRET_KEY` | Billing | Enables live Stripe billing (must start with `sk_`) |
| `STRIPE_WEBHOOK_SECRET` | Billing | Validates Stripe webhook signatures (`whsec_...`) |
| `SENDGRID_API_KEY` | Email | Enables live email delivery via SendGrid |
| `RESEND_API_KEY` | Email | Alternative: enables live email delivery via Resend (use one or the other) |
| `APP_URL` | Production | Base URL for email links and Stripe redirects (e.g. `https://app.pagewatch.ai`) |
| `SESSION_SECRET` | Production | Secret for Express session signing (random 32+ char string) |

### Mock Mode (Default)

All features work without any env vars set. The system defaults to mock mode:
- **Billing**: Checkout/portal return `#` URLs, webhooks are simulated, plan changes are instant
- **Email**: Delivery is logged to console, test destinations return success
- **Scheduler**: Runs normally regardless of mode

The Ops tab in Settings shows real-time status of which providers are in mock vs. live mode.

---

## Production Launch Guide

### Step 1: Stripe Billing

1. Create a Stripe account and get API keys from the Dashboard
2. Create Products and Prices for Pro ($49/mo), Agency ($149/mo), Enterprise ($499/mo)
3. Update `PLANS` in `shared/schema.ts` — set `stripePriceId` for each plan to the Stripe price ID
4. Set `STRIPE_SECRET_KEY` env var to your live secret key
5. Configure a webhook endpoint in Stripe Dashboard pointing to `{APP_URL}/api/billing/webhook`
6. Set `STRIPE_WEBHOOK_SECRET` to the webhook signing secret from Stripe
7. Verify via the Ops tab — Billing card should show "Live" and checklist items turn green

### Step 2: Email Delivery

1. Choose SendGrid or Resend and create an account
2. Set `SENDGRID_API_KEY` or `RESEND_API_KEY` env var
3. Configure a verified sender domain in your email provider
4. Verify via the Ops tab — Email card should show "Live" with provider name

### Step 3: Production Environment

1. Set `APP_URL` to your production domain (e.g. `https://app.pagewatch.ai`)
2. Set `SESSION_SECRET` to a random 32+ character string
3. Replace in-memory session store with Redis or PostgreSQL (`connect-redis` or `connect-pg-simple`)
4. Deploy `dist/index.cjs` to Railway, Render, or Fly.io
5. Verify via the Ops tab — Launch Checklist should show all items green

### Step 4: Build & Deploy

```bash
npm run build                              # TypeScript check, Vite bundle, esbuild server
NODE_ENV=production node dist/index.cjs    # Start production server
```

Build output:
- `dist/public/` — static frontend (CSS ~80kb, JS ~622kb)
- `dist/index.cjs` — Express server with all routes + scheduler + delivery pipeline

---

## Auth Flow (Frontend)

`AuthProvider` in `client/src/lib/auth.tsx`:
- Fetches `/api/auth/me` on mount to restore session
- Exposes `user`, `isLoading`, `login()`, `register()`, `logout()`
- `ProtectedRoute` — requires login; shows spinner while checking
- `AppProtectedRoute` — requires login AND `onboardingCompleted = 1`
- `PublicOnlyRoute` — redirects logged-in users away from auth pages

---

## Design System (unchanged)

- **Palette**: Deep graphite (HSL 220 14% 8% dark / 220 14% 96% light), electric teal primary (186 65% 52%)
- **Fonts**: General Sans (Fontshare) + JetBrains Mono (code/data)
- **Dark-first**: ThemeProvider seeds from `window.matchMedia`

---

## Running Locally

```bash
cd /home/user/workspace/pagewatch-ai
rm -f data.db          # Delete DB for clean schema (required after upgrade)
npm install
npm run dev
# Opens at http://localhost:5000
# Demo: demo@pagewatch.ai / demo1234 (Pro plan)
# Scheduler starts automatically on server boot
```

---

## Known Limitations & Remaining Work

1. **Stripe is mock-only**: The billing service architecture is fully wired and Stripe-ready. To go live: set `STRIPE_SECRET_KEY`, add Stripe price IDs to `PLANS.stripePriceId`, configure webhook endpoint in Stripe Dashboard, and set `STRIPE_WEBHOOK_SECRET`.

2. **Email delivery is mock-only**: Real SendGrid and Resend senders are implemented but untested with live keys. To go live: set `SENDGRID_API_KEY` or `RESEND_API_KEY`. Verify via the Ops tab.

3. **No email verification**: Registration accepts any email. Add email verification via SendGrid/Resend before production launch.

4. **Scanner blocked by some sites**: Pages with heavy JavaScript rendering return minimal text because the scanner doesn't run JS. For full JS-rendered scanning, add a Playwright worker service.

5. **Session store is in-memory**: `memorystore` clears on server restart. For production, use `connect-pg-simple` or `connect-redis`.

6. **Theme persistence**: `localStorage` blocked in sandboxed iframes. In production deploy (not sandboxed), this works natively with browser storage.

7. **Password reset**: Not implemented. Add `/api/auth/forgot-password` with time-limited tokens and email delivery when ready.

8. **Scheduler is single-instance**: The scheduler runs in the same Node.js process. For horizontal scaling, extract to a separate worker service or use a job queue (BullMQ/pg-boss).

9. **Digest delivery mode**: The `digest` delivery mode preference is stored but not yet implemented. Requires a scheduled digest job that batches alerts over a time window.

10. **Quiet hours**: Quiet hours fields are in the schema but not enforced in the delivery pipeline. Add time-zone-aware quiet hours filtering when needed.

---

## File Structure

```
pagewatch-ai/
├── client/
│   ├── index.html              # Font loading, meta tags
│   └── src/
│       ├── App.tsx             # Router, AuthProvider, ThemeProvider, protected routes
│       ├── index.css           # Palette, typography tokens
│       ├── lib/
│       │   ├── auth.tsx        # AuthContext, useAuth, AuthProvider
│       │   └── queryClient.ts  # apiRequest, TanStack Query setup
│       ├── components/
│       │   ├── app-sidebar.tsx # Navigation, user identity, dropdown, alerts badge
│       │   └── theme-provider.tsx
│       └── pages/
│           ├── landing.tsx     # Marketing landing page
│           ├── auth.tsx        # Sign in + sign up (tabbed)
│           ├── onboarding.tsx  # 3-step onboarding flow
│           ├── dashboard.tsx   # KPI overview + unread alerts banner + upgrade nudge
│           ├── monitors-list.tsx # Search, filter, CRUD, upgrade nudges
│           ├── monitor-detail.tsx # StatusBadge, baseline info, scan source
│           ├── alerts.tsx      # Alerts center with filters
│           ├── activity.tsx    # Audit trail with scan source indicators
│           ├── settings.tsx    # REWRITTEN: 4-tab (Account/Billing/Notifications/Ops)
│           └── not-found.tsx
├── server/
│   ├── index.ts                # Express server entry, calls startScheduler on boot
│   ├── auth.ts                 # passport-local, session, requireAuth middleware
│   ├── routes.ts               # All API routes (auth + billing + monitors + alerts + notifications + operations + scheduler)
│   ├── scanner.ts              # Real page fetching, text extraction, diff logic
│   ├── scheduler.ts            # Automatic scan scheduler (60s tick) — calls delivery pipeline
│   ├── billing.ts              # Billing service (mock/Stripe live) + diagnostics + webhook logging
│   ├── notifications.ts        # Notification delivery (mock/SendGrid/Resend live) + diagnostics
│   └── storage.ts              # Drizzle ORM + seed data + IStorage (all CRUD incl. Phase 4+5 tables)
└── shared/
    └── schema.ts               # All tables + PLANS + PLAN_FEATURES + PLAN_CAPABILITIES + ENV_VAR_CHECKLIST
```
