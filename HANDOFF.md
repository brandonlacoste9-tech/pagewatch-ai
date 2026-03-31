# PageWatch AI — Handoff Notes

## What Was Built

A complete fullstack SaaS prototype for AI-powered page monitoring. The app monitors competitor pages, pricing pages, landing pages, and legal docs — then shows AI summaries explaining business impact, not just raw text diffs.

**Stack:** Express + Vite + React + Tailwind CSS + shadcn/ui + Drizzle ORM + SQLite (better-sqlite3)

---

## Pages

| Route | Description |
|---|---|
| `/#/` | Marketing landing page with hero, use cases, testimonials, pricing |
| `/#/app` | Dashboard — KPI metrics, recent changes, active monitors |
| `/#/app/monitors` | Monitors list — search, filter by type/status, CRUD |
| `/#/app/monitors/:id` | Monitor detail — change history timeline, activity log, scan |
| `/#/app/activity` | Full audit trail across all monitors |

---

## Features Implemented

- **Schema**: `monitors`, `change_events`, `activity_logs` tables in SQLite via Drizzle ORM
- **Seed data**: 6 monitors (Stripe, Linear, Vercel, Notion, Figma, Intercom), 6 change events, 15 activity log entries — all realistic and business-plausible
- **CRUD for monitors**: Create, edit, delete, pause/resume — all via API mutations with cache invalidation
- **Simulated scan**: POST `/api/monitors/:id/scan` — 70% chance of detecting a change, picks from 7 realistic scan templates (pricing, copy, CTA, legal, addition, removal, layout), creates ChangeEvent + ActivityLog, updates `lastCheckedAt`
- **Change history**: Expandable cards showing AI summary, before/after diff in monospace, Business Impact panel
- **Filters**: By severity and change type on monitor detail; by type and status on monitors list; search on monitors list
- **Dashboard metrics**: Total monitors, active monitors, changes in last 7 days, critical changes in last 7 days
- **Dark mode**: Dark-first, system preference defaulting, toggle in header on all pages
- **Landing page**: Hero, stats strip, 4 use cases, example detection card, 3 testimonials, 3-tier pricing + enterprise
- **Activity page**: Full chronological log with color-coded action badges

---

## API Routes

| Method | Path | Description |
|---|---|---|
| GET | `/api/monitors` | List all monitors |
| GET | `/api/monitors/:id` | Get single monitor |
| POST | `/api/monitors` | Create monitor |
| PATCH | `/api/monitors/:id` | Update monitor |
| DELETE | `/api/monitors/:id` | Delete monitor (cascades) |
| POST | `/api/monitors/:id/scan` | Run simulated scan |
| POST | `/api/monitors/:id/toggle` | Pause/resume monitor |
| GET | `/api/change-events?monitorId=` | List change events |
| GET | `/api/change-events/:id` | Get single event |
| GET | `/api/activity-logs?monitorId=` | List activity logs |
| GET | `/api/dashboard/metrics` | Dashboard KPIs |

---

## Design System

- **Palette**: Deep graphite surfaces (HSL 220 14% 8% dark / 220 14% 96% light), electric teal primary (186 65% 52% dark / 186 72% 30% light), destructive red for critical, amber for high severity
- **Fonts**: General Sans (UI, loaded via Fontshare CDN), JetBrains Mono (data/code, Google Fonts)
- **No emoji, no generic AI purple gradients, no icon-in-circle patterns**
- **Dark-first**: The ThemeProvider seeds from `window.matchMedia("(prefers-color-scheme: dark)")`

---

## Running Locally

```bash
cd /home/user/workspace/pagewatch-ai
npm install
npm run dev
# Opens at http://localhost:5000
```

---

## Production Build

```bash
npm run build
NODE_ENV=production node dist/index.cjs
```

Then deploy the static frontend with `deploy_website(project_path="dist/public")`. The backend must run separately for API calls to work (the static deploy alone gives the landing page only).

---

## Known Issues & Remaining Work

1. **Static deploy limitation**: The deployed static URL shows only the landing page — the app pages require the Express backend to serve API data. To fully deploy with a working backend, use a Node hosting service (Railway, Render, Fly.io) and deploy the `dist/index.cjs` server alongside.

2. **No authentication**: The prototype is auth-free by design (per spec). Add Passport.js session auth if needed — the package is already installed.

3. **No real page scanning**: The scan action uses simulated random templates. Real scanning would require a headless browser (Playwright) worker service, HTML diffing, and an LLM API call for AI summaries.

4. **`staleTime: Infinity`** on queryClient: This prevents automatic refetch. After mutations, cache is manually invalidated. This is intentional for the prototype but may need adjusting for real-time production use.

5. **Theme persistence**: `localStorage` is blocked in sandboxed iframes, so theme preference doesn't survive page refreshes. In production, use a server-side cookie or move outside the iframe constraint.

6. **Landing page scroll-to-section**: Uses `scrollIntoView` (not hash anchors) to avoid conflicts with hash routing.

---

## File Structure

```
pagewatch-ai/
├── client/
│   ├── index.html              # Font loading, meta tags
│   ├── public/favicon.svg      # SVG radar/eye icon
│   └── src/
│       ├── App.tsx             # Router, ThemeProvider, AppShell
│       ├── index.css           # Palette, typography tokens
│       ├── components/
│       │   ├── app-sidebar.tsx # Navigation sidebar with logo
│       │   └── theme-provider.tsx
│       ├── pages/
│       │   ├── landing.tsx     # Marketing landing page
│       │   ├── dashboard.tsx   # KPI overview
│       │   ├── monitors-list.tsx
│       │   ├── monitor-detail.tsx
│       │   ├── activity.tsx
│       │   └── not-found.tsx
│       └── lib/queryClient.ts  # apiRequest, TanStack Query setup
├── server/
│   ├── index.ts                # Express server entry
│   ├── routes.ts               # All API routes
│   └── storage.ts              # Drizzle ORM + seed data
└── shared/
    └── schema.ts               # Drizzle tables + Zod schemas
```
