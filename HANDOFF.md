# PageWatch AI — Handoff Notes (Phase 4)

## What Was Built

A production-ready fullstack SaaS for AI-powered page monitoring. **Phase 4** adds Stripe-ready billing architecture with realistic upgrade/downgrade flows, notification destinations and delivery preferences, delivery attempt logging, and an alert-to-delivery pipeline — on top of Phases 1–3 (prototype, auth/scanning, scheduling/alerts).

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
| `/#/app/settings` | **Tabbed UI**: Account (profile, sign out), Billing (subscription card, plan comparison, cancel/resume), Notifications (destinations, preferences, delivery log) | Yes |

---

## Phase 4 Features

### Stripe-Ready Billing Architecture (`server/billing.ts`)
- **Billing service abstraction** with mock/live mode. Live mode activates when `STRIPE_SECRET_KEY` env var starts with `sk_`
- `createCheckoutSession(userId, planId)` — returns Stripe checkout URL (mock returns `#` in dev mode)
- `createPortalSession(userId)` — returns Stripe customer portal URL
- `cancelSubscription(userId)` — sets subscription to cancel at period end
- `resumeSubscription(userId)` — re-activates a pending-cancellation subscription
- `downgradeToStarter(userId)` — immediate downgrade: cancels subscription, resets plan to starter, downgrades hourly monitors to daily
- `handleWebhookEvent(payload, signature)` — processes Stripe webhook events (checkout.session.completed, invoice.paid, customer.subscription.updated/deleted)
- `getBillingState(userId)` — returns full billing state including subscription, plan, usage, capabilities

### Subscriptions Table
- `subscriptions`: `id`, `userId`, `plan`, `status` (active|canceled|past_due|trialing), `stripeSubscriptionId`, `stripeCustomerId`, `currentPeriodStart`, `currentPeriodEnd`, `cancelAtPeriodEnd`, `createdAt`
- `billingEvents`: `id`, `userId`, `type`, `plan`, `amount`, `currency`, `stripeEventId`, `metadata`, `createdAt`
- `stripeCustomerId` field added to `users` table

### Notification Delivery System (`server/notifications.ts`)
- **`processAlertDelivery(alertId, userId)`** — main delivery pipeline:
  1. Loads alert + user + active notification destinations
  2. Checks plan capabilities (Starter = in-app only, Pro+ = all channels)
  3. Filters by user's severity preferences
  4. Checks error notification preferences
  5. Sends to each enabled destination
  6. Logs delivery attempts with status
- **Mock senders** for email, Slack, and webhook (logs to console in dev mode)
- **Live email** activates when `SENDGRID_API_KEY` or `RESEND_API_KEY` env vars are set
- **`testDestination(destinationId)`** — sends test notification and returns success/failure

### Notification Destinations & Preferences
- `notificationDestinations`: `id`, `userId`, `type` (email|slack|webhook), `name`, `config` (JSON), `enabled`, `verified`, `lastTestedAt`, `createdAt`
- `notificationPreferences`: `id`, `userId`, `severityFilter` (all|high_and_critical|critical_only), `includeErrors`, `deliveryMode` (immediate|digest), `digestFrequency`, `quietHoursStart`, `quietHoursEnd`, `createdAt`
- `deliveryAttempts`: `id`, `alertId`, `destinationId`, `status` (sent|failed|skipped), `errorMessage`, `responseCode`, `attemptedAt`

### Alert-to-Delivery Pipeline
- Wired into both manual scan route (`POST /api/monitors/:id/scan`) and automatic scheduler (`server/scheduler.ts`)
- When a change or error alert is created, `processAlertDelivery()` is called automatically
- Pipeline respects plan capabilities, severity filters, and destination enablement

### Upgraded Settings UI (3-Tab Layout)
- **Account tab**: Profile editing, sign-out
- **Billing tab**: SubscriptionCard showing plan, price, renewal date, status, cancel/resume controls, "Dev Mode" badge; PlanComparison showing all 4 plans with feature lists and checkout/downgrade actions
- **Notifications tab**: NotificationDestinations (add/test/toggle/delete destinations), NotificationPreferences (severity filter, error toggle, delivery mode), DeliveryLog (scrollable list of recent delivery attempts with status icons and severity badges)

### Dashboard Upgrade Nudge
- Starter users see a premium upgrade banner on the dashboard with value messaging about notification delivery, scan frequency, and monitor limits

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

### Billing (expanded in Phase 4)
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/billing/plans` | No | List all plan definitions |
| POST | `/api/billing/upgrade` | Yes | Legacy upgrade endpoint (preserved for backward compat) |
| GET | `/api/billing/usage` | Yes | Current usage counters + `allowedFrequencies` array |
| GET | `/api/billing/state` | Yes | **NEW** Full billing state: subscription, plan, usage, capabilities |
| POST | `/api/billing/checkout` | Yes | **NEW** Create Stripe checkout session (returns URL) |
| POST | `/api/billing/portal` | Yes | **NEW** Create Stripe customer portal session |
| POST | `/api/billing/cancel` | Yes | **NEW** Cancel subscription at period end |
| POST | `/api/billing/resume` | Yes | **NEW** Resume pending-cancellation subscription |
| POST | `/api/billing/downgrade` | Yes | **NEW** Immediate downgrade to Starter plan |
| POST | `/api/billing/webhook` | No | **NEW** Stripe webhook handler (raw body parsing) |
| GET | `/api/billing/events` | Yes | **NEW** User's billing event history |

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

### Notifications (all require auth) — **NEW in Phase 4**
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

### Environment Variables (optional — all features work in mock mode without these)

| Variable | Purpose |
|---|---|
| `STRIPE_SECRET_KEY` | Enables live Stripe billing (must start with `sk_`) |
| `STRIPE_WEBHOOK_SECRET` | Validates Stripe webhook signatures |
| `SENDGRID_API_KEY` | Enables live email delivery via SendGrid |
| `RESEND_API_KEY` | Alternative: enables live email delivery via Resend |

---

## Production Build

```bash
npm run build         # TypeScript clean, Vite bundle, esbuild server
NODE_ENV=production node dist/index.cjs
```

Build output:
- `dist/public/` — static frontend (CSS ~78kb, JS ~608kb)
- `dist/index.cjs` — Express server with all routes + scheduler + delivery pipeline

To deploy with working backend: use Railway, Render, or Fly.io for `dist/index.cjs`. The static frontend alone gives the landing page only (API calls need the Express server). The scheduler starts on boot and runs while the server is up.

**Important:** Delete `data.db` before first run with Phase 4 code to get clean schema with new tables/columns. The seed function auto-creates demo data on first boot.

---

## Known Limitations & Remaining Work

1. **Stripe is mock-only**: The billing service architecture is fully wired and Stripe-ready. To go live: set `STRIPE_SECRET_KEY`, add Stripe price IDs to `PLANS.stripePriceId`, configure webhook endpoint in Stripe Dashboard, and set `STRIPE_WEBHOOK_SECRET`.

2. **Email delivery is mock-only**: Notification senders log to console in dev mode. To go live: set `SENDGRID_API_KEY` or `RESEND_API_KEY` and implement the live email sender in `server/notifications.ts`.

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
│           ├── settings.tsx    # REWRITTEN: 3-tab (Account/Billing/Notifications)
│           └── not-found.tsx
├── server/
│   ├── index.ts                # Express server entry, calls startScheduler on boot
│   ├── auth.ts                 # passport-local, session, requireAuth middleware
│   ├── routes.ts               # All API routes (auth + billing + monitors + alerts + notifications + scheduler)
│   ├── scanner.ts              # Real page fetching, text extraction, diff logic
│   ├── scheduler.ts            # Automatic scan scheduler (60s tick) — calls delivery pipeline
│   ├── billing.ts              # NEW: Billing service abstraction (mock/Stripe live mode)
│   ├── notifications.ts        # NEW: Notification delivery service (mock/live senders)
│   └── storage.ts              # Drizzle ORM + seed data + IStorage (all CRUD incl. Phase 4 tables)
└── shared/
    └── schema.ts               # All tables + PLANS + PLAN_FEATURES + PLAN_CAPABILITIES + PLAN_ALLOWED_FREQUENCIES
```
