import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { requireAuth } from "./auth";
import { scanPage, compareSnapshots } from "./scanner";
import { getSchedulerStatus } from "./scheduler";
import { createCheckoutSession, createPortalSession, cancelSubscription, resumeSubscription, downgradeToStarter, handleWebhookEvent, getBillingState, getBillingMode, getBillingDiagnostics } from "./billing";
import { processAlertDelivery, testDestination, getNotificationMode, getNotificationDiagnostics } from "./notifications";
import { insertMonitorSchema, loginSchema, registerSchema, PLANS, PLAN_FEATURES, PLAN_CAPABILITIES, PLAN_ALLOWED_FREQUENCIES, type PlanKey } from "@shared/schema";
import { z } from "zod";
import bcrypt from "bcryptjs";
import passport from "passport";

function computeNextScan(frequency: string): string {
  const d = new Date();
  if (frequency === "hourly") d.setHours(d.getHours() + 1);
  else if (frequency === "daily") d.setDate(d.getDate() + 1);
  else d.setDate(d.getDate() + 7);
  return d.toISOString();
}

export async function registerRoutes(httpServer: Server, app: Express): Promise<void> {
  // ── Auth routes ───────────────────────────────────────────────────────────
  app.post("/api/auth/register", async (req, res) => {
    try {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid registration data", details: parsed.error.flatten() });
      }

      const existing = storage.getUserByEmail(parsed.data.email);
      if (existing) {
        return res.status(409).json({ error: "An account with this email already exists" });
      }

      const passwordHash = await bcrypt.hash(parsed.data.password, 10);
      const user = storage.createUser({
        email: parsed.data.email,
        passwordHash,
        name: parsed.data.name,
      });

      // Create default notification preferences
      storage.upsertNotificationPreferences({
        userId: user.id,
        severityFilter: "all",
        includeErrors: 1,
        deliveryMode: "immediate",
        digestFrequency: "daily",
        quietHoursEnabled: 0,
        quietHoursStart: "22:00",
        quietHoursEnd: "08:00",
        updatedAt: new Date().toISOString(),
      });

      // Auto-create email destination from registration email
      storage.createNotificationDestination({
        userId: user.id,
        type: "email",
        name: "Primary Email",
        config: JSON.stringify({ email: parsed.data.email }),
        enabled: 1,
        verified: 1,
        createdAt: new Date().toISOString(),
      });

      req.login(user, (err) => {
        if (err) return res.status(500).json({ error: "Login after registration failed" });
        const { passwordHash: _h, ...safeUser } = user;
        return res.json({ user: safeUser });
      });
    } catch (e) {
      console.error("Register error:", e);
      res.status(500).json({ error: "Registration failed" });
    }
  });

  app.post("/api/auth/login", (req, res, next) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid credentials", details: parsed.error.flatten() });
    }

    passport.authenticate("local", (err: any, user: any, info: any) => {
      if (err) return res.status(500).json({ error: "Authentication error" });
      if (!user) return res.status(401).json({ error: info?.message || "Invalid email or password" });

      req.login(user, (loginErr) => {
        if (loginErr) return res.status(500).json({ error: "Login failed" });
        const { passwordHash: _h, ...safeUser } = user;
        return res.json({ user: safeUser });
      });
    })(req, res, next);
  });

  app.post("/api/auth/logout", (req, res) => {
    req.logout((err) => {
      if (err) return res.status(500).json({ error: "Logout failed" });
      res.json({ ok: true });
    });
  });

  app.get("/api/auth/me", (req, res) => {
    if (!req.isAuthenticated() || !req.user) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    const user = storage.getUserById((req.user as any).id);
    if (!user) return res.status(404).json({ error: "User not found" });
    const { passwordHash: _h, ...safeUser } = user;
    res.json({ user: safeUser });
  });

  app.patch("/api/auth/profile", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      const schema = z.object({ name: z.string().min(1) });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Invalid data" });

      const updated = storage.updateUser(userId, { name: parsed.data.name });
      if (!updated) return res.status(404).json({ error: "User not found" });
      const { passwordHash: _h, ...safeUser } = updated;
      res.json({ user: safeUser });
    } catch (e) {
      res.status(500).json({ error: "Update failed" });
    }
  });

  app.post("/api/auth/complete-onboarding", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      storage.updateUser(userId, { onboardingCompleted: 1 });
      res.json({ ok: true });
    } catch (e) {
      res.status(500).json({ error: "Update failed" });
    }
  });

  // ── Billing routes (Phase 4: Stripe-ready) ─────────────────────────────────
  app.get("/api/billing/plans", (_req, res) => {
    const plans = Object.entries(PLANS).map(([key, val]) => ({
      key,
      ...val,
      features: PLAN_FEATURES[key as PlanKey] || [],
      capabilities: PLAN_CAPABILITIES[key as PlanKey],
    }));
    res.json({ plans });
  });

  app.get("/api/billing/state", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      const state = getBillingState(userId);
      if (!state) return res.status(404).json({ error: "User not found" });
      res.json(state);
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch billing state" });
    }
  });

  app.post("/api/billing/checkout", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      const schema = z.object({ plan: z.enum(["pro", "agency"]) });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Invalid plan" });

      const result = await createCheckoutSession(userId, parsed.data.plan as PlanKey);
      res.json(result);
    } catch (e: any) {
      res.status(400).json({ error: e?.message || "Checkout failed" });
    }
  });

  app.post("/api/billing/portal", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      const result = await createPortalSession(userId);
      res.json(result);
    } catch (e: any) {
      res.status(400).json({ error: e?.message || "Portal session failed" });
    }
  });

  app.post("/api/billing/cancel", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      await cancelSubscription(userId);
      res.json({ ok: true });
    } catch (e: any) {
      res.status(400).json({ error: e?.message || "Cancel failed" });
    }
  });

  app.post("/api/billing/resume", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      await resumeSubscription(userId);
      res.json({ ok: true });
    } catch (e: any) {
      res.status(400).json({ error: e?.message || "Resume failed" });
    }
  });

  app.post("/api/billing/downgrade", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      await downgradeToStarter(userId);
      res.json({ ok: true });
    } catch (e: any) {
      res.status(400).json({ error: e?.message || "Downgrade failed" });
    }
  });

  // Keep legacy upgrade endpoint for enterprise contact-sales flow
  app.post("/api/billing/upgrade", requireAuth, async (req, res) => {
    try {
      const schema = z.object({ plan: z.enum(["starter", "pro", "agency", "enterprise"]) });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Invalid plan" });

      const planKey = parsed.data.plan as PlanKey;

      if (planKey === "enterprise") {
        return res.json({
          action: "contact_sales",
          message: "Enterprise plans require a sales conversation",
          calendarUrl: "https://calendly.com/pagewatch/enterprise",
        });
      }

      if (planKey === "starter") {
        const userId = (req.user as any).id;
        await downgradeToStarter(userId);
        const updatedUser = storage.getUserById(userId);
        if (!updatedUser) return res.status(404).json({ error: "User not found" });
        const { passwordHash: _h, ...safeUser } = updatedUser;
        return res.json({ action: "downgraded", user: safeUser });
      }

      // For paid plans, create checkout
      const userId = (req.user as any).id;
      const result = await createCheckoutSession(userId, planKey);
      const updatedUser = storage.getUserById(userId);
      if (!updatedUser) return res.status(404).json({ error: "User not found" });
      const { passwordHash: _h, ...safeUser } = updatedUser;
      return res.json({ action: "upgraded", user: safeUser, checkout: result });
    } catch (e: any) {
      res.status(500).json({ error: e?.message || "Upgrade failed" });
    }
  });

  app.get("/api/billing/usage", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      const user = storage.getUserById(userId);
      if (!user) return res.status(404).json({ error: "User not found" });

      const monitors = storage.getMonitors(userId);
      const planKey = user.plan as PlanKey;
      const planConfig = PLANS[planKey] || PLANS.starter;
      const allowedFrequencies = PLAN_ALLOWED_FREQUENCIES[planKey] || PLAN_ALLOWED_FREQUENCIES.starter;
      const sub = storage.getSubscription(userId);

      res.json({
        plan: planKey,
        planName: planConfig.name,
        monitorsUsed: monitors.length,
        monitorsLimit: user.monitorLimit,
        scansThisMonth: monitors.length * 30,
        nextBillingDate: sub?.currentPeriodEnd || null,
        allowedFrequencies,
        capabilities: PLAN_CAPABILITIES[planKey],
      });
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch usage" });
    }
  });

  app.get("/api/billing/events", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      res.json(storage.getBillingEvents(userId));
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch billing events" });
    }
  });

  // Stripe webhook endpoint (Phase 5: enhanced with event logging)
  app.post("/api/billing/webhook", async (req, res) => {
    try {
      const sig = req.headers["stripe-signature"] as string || "";
      const rawBody = (req as any).rawBody as Buffer;
      const result = await handleWebhookEvent(rawBody, sig);
      res.json({ received: true, ...result });
    } catch (e: any) {
      res.status(400).json({ error: e?.message || "Webhook failed" });
    }
  });

  // ── Notification Destinations (Phase 4) ───────────────────────────────────
  app.get("/api/notifications/destinations", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      res.json(storage.getNotificationDestinations(userId));
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch destinations" });
    }
  });

  app.post("/api/notifications/destinations", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      const schema = z.object({
        type: z.enum(["email", "slack", "webhook"]),
        name: z.string().min(1),
        config: z.string(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Invalid destination data", details: parsed.error.flatten() });

      // Check plan capability for non-email destinations
      const user = storage.getUserById(userId);
      if (user) {
        const planKey = (user.plan || "starter") as PlanKey;
        const caps = PLAN_CAPABILITIES[planKey];
        if (!caps.notifications && parsed.data.type !== "email") {
          return res.status(403).json({ error: "Upgrade to Pro or higher for external notifications", upgrade: true });
        }
        if (!caps.webhooks && parsed.data.type === "webhook") {
          return res.status(403).json({ error: "Upgrade to Pro or higher for webhook notifications", upgrade: true });
        }
      }

      const dest = storage.createNotificationDestination({
        userId,
        type: parsed.data.type,
        name: parsed.data.name,
        config: parsed.data.config,
        enabled: 1,
        verified: parsed.data.type === "email" ? 1 : 0, // Email auto-verified in dev
        createdAt: new Date().toISOString(),
      });
      res.status(201).json(dest);
    } catch (e) {
      res.status(500).json({ error: "Failed to create destination" });
    }
  });

  app.patch("/api/notifications/destinations/:id", requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userId = (req.user as any).id;
      const dest = storage.getNotificationDestination(id);
      if (!dest) return res.status(404).json({ error: "Destination not found" });
      if (dest.userId !== userId) return res.status(403).json({ error: "Forbidden" });

      const schema = z.object({
        name: z.string().min(1).optional(),
        config: z.string().optional(),
        enabled: z.number().min(0).max(1).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Invalid data" });

      const updated = storage.updateNotificationDestination(id, parsed.data);
      res.json(updated);
    } catch (e) {
      res.status(500).json({ error: "Failed to update destination" });
    }
  });

  app.delete("/api/notifications/destinations/:id", requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userId = (req.user as any).id;
      const dest = storage.getNotificationDestination(id);
      if (!dest) return res.status(404).json({ error: "Destination not found" });
      if (dest.userId !== userId) return res.status(403).json({ error: "Forbidden" });

      storage.deleteNotificationDestination(id);
      res.json({ ok: true });
    } catch (e) {
      res.status(500).json({ error: "Failed to delete destination" });
    }
  });

  app.post("/api/notifications/destinations/:id/test", requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userId = (req.user as any).id;
      const result = await testDestination(id, userId);
      // Phase 5: return richer test result with provider and mode info
      res.json(result);
    } catch (e: any) {
      res.status(500).json({ error: e?.message || "Test failed" });
    }
  });

  // ── Notification Preferences (Phase 4) ────────────────────────────────────
  app.get("/api/notifications/preferences", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      const prefs = storage.getNotificationPreferences(userId);
      res.json(prefs || {
        userId,
        severityFilter: "all",
        includeErrors: 1,
        deliveryMode: "immediate",
        digestFrequency: "daily",
        quietHoursEnabled: 0,
        quietHoursStart: "22:00",
        quietHoursEnd: "08:00",
      });
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch preferences" });
    }
  });

  app.put("/api/notifications/preferences", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      const schema = z.object({
        severityFilter: z.enum(["all", "high_critical", "critical_only"]).optional(),
        includeErrors: z.number().min(0).max(1).optional(),
        deliveryMode: z.enum(["immediate", "digest"]).optional(),
        digestFrequency: z.enum(["hourly", "daily", "weekly"]).optional(),
        quietHoursEnabled: z.number().min(0).max(1).optional(),
        quietHoursStart: z.string().optional(),
        quietHoursEnd: z.string().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Invalid preferences" });

      const prefs = storage.upsertNotificationPreferences({
        userId,
        severityFilter: parsed.data.severityFilter || "all",
        includeErrors: parsed.data.includeErrors ?? 1,
        deliveryMode: parsed.data.deliveryMode || "immediate",
        digestFrequency: parsed.data.digestFrequency || "daily",
        quietHoursEnabled: parsed.data.quietHoursEnabled ?? 0,
        quietHoursStart: parsed.data.quietHoursStart || "22:00",
        quietHoursEnd: parsed.data.quietHoursEnd || "08:00",
        updatedAt: new Date().toISOString(),
      });
      res.json(prefs);
    } catch (e) {
      res.status(500).json({ error: "Failed to update preferences" });
    }
  });

  // ── Delivery Logs (Phase 4) ───────────────────────────────────────────────
  app.get("/api/notifications/delivery-log", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      const limit = req.query.limit ? parseInt(req.query.limit as string) : 50;
      const alertId = req.query.alertId ? parseInt(req.query.alertId as string) : undefined;
      const destinationId = req.query.destinationId ? parseInt(req.query.destinationId as string) : undefined;

      const attempts = storage.getDeliveryAttempts(userId, { alertId, destinationId, limit });

      // Enrich with alert and destination info
      const enriched = attempts.map(a => {
        const alert = storage.getAlert(a.alertId);
        const dest = storage.getNotificationDestination(a.destinationId);
        return {
          ...a,
          alertTitle: alert?.title || "Unknown alert",
          alertSeverity: alert?.severity || "unknown",
          destinationName: dest?.name || "Unknown",
          destinationType: dest?.type || "unknown",
        };
      });

      res.json(enriched);
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch delivery log" });
    }
  });

  app.get("/api/notifications/mode", (_req, res) => {
    res.json({ mode: getNotificationMode(), billingMode: getBillingMode() });
  });

  // ── Operations / Provider Status (Phase 5) ────────────────────────────────
  app.get("/api/operations/status", requireAuth, async (_req, res) => {
    try {
      const billingDiag = getBillingDiagnostics();
      const notifDiag = getNotificationDiagnostics();
      const schedulerStatus = getSchedulerStatus();
      const lastWebhook = storage.getLatestWebhookEvent();

      // Gather global delivery stats
      const recentWebhooks = storage.getWebhookEvents(10);

      // Environment variable status
      const envVars = [
        { key: "STRIPE_SECRET_KEY", present: !!process.env.STRIPE_SECRET_KEY, category: "billing" },
        { key: "STRIPE_WEBHOOK_SECRET", present: !!process.env.STRIPE_WEBHOOK_SECRET, category: "billing" },
        { key: "SENDGRID_API_KEY", present: !!process.env.SENDGRID_API_KEY, category: "email" },
        { key: "RESEND_API_KEY", present: !!process.env.RESEND_API_KEY, category: "email" },
        { key: "APP_URL", present: !!process.env.APP_URL, category: "production" },
        { key: "SESSION_SECRET", present: !!process.env.SESSION_SECRET, category: "production" },
      ];

      // Launch checklist items
      const checklist = [
        {
          id: "stripe_key",
          label: "Stripe API key configured",
          description: "Set STRIPE_SECRET_KEY to enable live billing",
          status: billingDiag.stripeKeyPresent ? (billingDiag.stripeKeyType === "live" ? "ready" : "partial") : "pending",
          category: "billing",
        },
        {
          id: "stripe_webhook",
          label: "Stripe webhook secret configured",
          description: "Set STRIPE_WEBHOOK_SECRET and configure webhook URL in Stripe Dashboard",
          status: billingDiag.webhookSecretPresent ? "ready" : "pending",
          category: "billing",
        },
        {
          id: "stripe_prices",
          label: "Stripe price IDs configured",
          description: "Update PLANS in schema.ts with real Stripe price IDs",
          status: billingDiag.missingPriceIds.length === 0 ? "ready" : "pending",
          category: "billing",
        },
        {
          id: "email_provider",
          label: "Email delivery provider configured",
          description: "Set SENDGRID_API_KEY or RESEND_API_KEY for live email delivery",
          status: notifDiag.ready ? "ready" : "pending",
          category: "email",
        },
        {
          id: "app_url",
          label: "Application URL set",
          description: "Set APP_URL for email links and Stripe redirects (e.g. https://app.pagewatch.ai)",
          status: billingDiag.appUrlPresent ? "ready" : "pending",
          category: "production",
        },
        {
          id: "session_store",
          label: "Production session store",
          description: "Replace in-memory session store with Redis or PostgreSQL for production",
          status: "pending" as const,
          category: "production",
        },
        {
          id: "hosting",
          label: "Backend hosting configured",
          description: "Deploy dist/index.cjs to Railway, Render, or Fly.io",
          status: "pending" as const,
          category: "production",
        },
        {
          id: "scheduler_worker",
          label: "Scheduler reliability",
          description: "For horizontal scaling, extract scheduler to a separate worker process",
          status: schedulerStatus.running ? "partial" : "pending",
          category: "production",
        },
      ];

      res.json({
        billing: billingDiag,
        notifications: notifDiag,
        scheduler: schedulerStatus,
        lastWebhookEvent: lastWebhook || null,
        recentWebhooks,
        envVars,
        checklist,
        serverTime: new Date().toISOString(),
        nodeEnv: process.env.NODE_ENV || "development",
      });
    } catch (e: any) {
      res.status(500).json({ error: e?.message || "Failed to fetch operations status" });
    }
  });

  app.get("/api/operations/webhook-events", requireAuth, async (req, res) => {
    try {
      const limit = req.query.limit ? parseInt(req.query.limit as string) : 50;
      const events = storage.getWebhookEvents(limit);
      res.json(events);
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch webhook events" });
    }
  });

  // ── Monitors ──────────────────────────────────────────────────────────────
  app.get("/api/monitors", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      const data = storage.getMonitors(userId);
      res.json(data);
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch monitors" });
    }
  });

  app.get("/api/monitors/:id", requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userId = (req.user as any).id;
      const data = storage.getMonitor(id);
      if (!data) return res.status(404).json({ error: "Monitor not found" });
      if (data.userId !== userId) return res.status(403).json({ error: "Forbidden" });

      const snapshotCount = storage.getSnapshotCount(id);
      const latestSnapshot = storage.getLatestSnapshot(id);

      res.json({
        ...data,
        hasBaseline: snapshotCount > 0,
        snapshotCount,
        latestSnapshotAt: latestSnapshot?.capturedAt || null,
        latestWordCount: latestSnapshot?.wordCount || null,
      });
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch monitor" });
    }
  });

  app.post("/api/monitors", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      const user = storage.getUserById(userId);
      if (!user) return res.status(404).json({ error: "User not found" });

      const existing = storage.getMonitors(userId);
      if (existing.length >= user.monitorLimit) {
        return res.status(403).json({
          error: "Monitor limit reached",
          limit: user.monitorLimit,
          plan: user.plan,
          upgrade: true,
        });
      }

      const planKey = user.plan as PlanKey;
      const allowedFreqs = PLAN_ALLOWED_FREQUENCIES[planKey] || PLAN_ALLOWED_FREQUENCIES.starter;
      const requestedFreq = req.body?.frequency || "daily";
      if (!allowedFreqs.includes(requestedFreq)) {
        return res.status(403).json({
          error: `${PLANS[planKey].name} plan only supports ${allowedFreqs.join(", ")} scans`,
          upgrade: true,
          plan: user.plan,
          allowedFrequencies: allowedFreqs,
        });
      }

      const parsed = insertMonitorSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid monitor data", details: parsed.error.flatten() });
      }

      const monitor = storage.createMonitor({ ...parsed.data, userId });
      await storage.createActivityLog({
        monitorId: monitor.id,
        action: "created",
        createdAt: new Date().toISOString(),
        details: "Monitor created",
        scanSource: "manual",
      });
      res.status(201).json(monitor);
    } catch (e) {
      res.status(500).json({ error: "Failed to create monitor" });
    }
  });

  app.patch("/api/monitors/:id", requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userId = (req.user as any).id;
      const monitor = storage.getMonitor(id);
      if (!monitor) return res.status(404).json({ error: "Monitor not found" });
      if (monitor.userId !== userId) return res.status(403).json({ error: "Forbidden" });

      if (req.body?.frequency) {
        const user = storage.getUserById(userId);
        if (user) {
          const planKey = user.plan as PlanKey;
          const allowedFreqs = PLAN_ALLOWED_FREQUENCIES[planKey] || PLAN_ALLOWED_FREQUENCIES.starter;
          if (!allowedFreqs.includes(req.body.frequency)) {
            return res.status(403).json({
              error: `${PLANS[planKey].name} plan only supports ${allowedFreqs.join(", ")} scans`,
              upgrade: true,
              plan: user.plan,
              allowedFrequencies: allowedFreqs,
            });
          }
        }
      }

      const parsed = insertMonitorSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid update data", details: parsed.error.flatten() });
      }

      const updateData: any = { ...parsed.data };
      if (parsed.data.frequency && parsed.data.frequency !== monitor.frequency) {
        updateData.nextScanAt = computeNextScan(parsed.data.frequency);
      }

      const updated = storage.updateMonitor(id, updateData);
      await storage.createActivityLog({
        monitorId: id,
        action: "updated",
        createdAt: new Date().toISOString(),
        details: "Monitor settings updated",
        scanSource: "manual",
      });
      res.json(updated);
    } catch (e) {
      res.status(500).json({ error: "Failed to update monitor" });
    }
  });

  app.delete("/api/monitors/:id", requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userId = (req.user as any).id;
      const monitor = storage.getMonitor(id);
      if (!monitor) return res.status(404).json({ error: "Monitor not found" });
      if (monitor.userId !== userId) return res.status(403).json({ error: "Forbidden" });

      storage.deleteMonitor(id);
      res.json({ ok: true });
    } catch (e) {
      res.status(500).json({ error: "Failed to delete monitor" });
    }
  });

  // ── Real page scanning ────────────────────────────────────────────────────
  app.post("/api/monitors/:id/scan", requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userId = (req.user as any).id;
      const monitor = storage.getMonitor(id);
      if (!monitor) return res.status(404).json({ error: "Monitor not found" });
      if (monitor.userId !== userId) return res.status(403).json({ error: "Forbidden" });
      if (monitor.status === "paused") {
        return res.status(400).json({ error: "Monitor is paused. Resume it before scanning." });
      }

      storage.updateMonitor(id, { status: "scanning" });

      const now = new Date().toISOString();
      storage.updateMonitor(id, { lastCheckedAt: now });

      const scanResult = await scanPage(monitor.url);

      const nextScan = computeNextScan(monitor.frequency);
      storage.updateMonitor(id, { nextScanAt: nextScan });

      if (scanResult.fetchError) {
        storage.updateMonitor(id, { status: "error" });
        await storage.createActivityLog({
          monitorId: id,
          action: "scan",
          createdAt: now,
          details: `Scan failed: ${scanResult.fetchError}`,
          scanSource: "manual",
        });
        const alert = storage.createAlert({
          userId,
          monitorId: id,
          changeEventId: null,
          type: "error",
          severity: "high",
          title: `${monitor.name}: scan failed`,
          message: scanResult.fetchError,
          read: 0,
          scanSource: "manual",
          createdAt: now,
        });
        // Trigger notification delivery pipeline
        processAlertDelivery(alert).catch(() => {});
        return res.json({
          changed: false,
          error: scanResult.fetchError,
          statusCode: scanResult.statusCode,
          monitorStatus: "error",
        });
      }

      storage.updateMonitor(id, { status: "active" });

      const prevSnapshot = storage.getLatestSnapshot(id);

      storage.createSnapshot({
        monitorId: id,
        capturedAt: now,
        contentHash: scanResult.contentHash,
        textContent: scanResult.textContent,
        wordCount: scanResult.wordCount,
        statusCode: scanResult.statusCode,
        fetchError: "",
      });

      if (!prevSnapshot) {
        await storage.createActivityLog({
          monitorId: id,
          action: "baseline",
          createdAt: now,
          details: `Baseline snapshot created. ${scanResult.wordCount} words captured.`,
          scanSource: "manual",
        });
        return res.json({
          changed: false,
          baseline: true,
          wordCount: scanResult.wordCount,
          message: `Baseline created. ${scanResult.wordCount} words captured from ${monitor.url}`,
        });
      }

      if (prevSnapshot.contentHash === scanResult.contentHash) {
        await storage.createActivityLog({
          monitorId: id,
          action: "scan",
          createdAt: now,
          details: "Scan complete — no changes detected",
          scanSource: "manual",
        });
        return res.json({
          changed: false,
          wordCount: scanResult.wordCount,
          message: "No changes detected",
        });
      }

      const diff = compareSnapshots(
        prevSnapshot.textContent,
        scanResult.textContent,
        monitor.name,
        monitor.type,
      );

      if (!diff.hasChanges) {
        await storage.createActivityLog({
          monitorId: id,
          action: "scan",
          createdAt: now,
          details: "Scan complete — minor changes ignored",
          scanSource: "manual",
        });
        return res.json({
          changed: false,
          message: "Minor whitespace or trivial changes detected — ignored",
        });
      }

      const event = storage.createChangeEvent({
        monitorId: id,
        detectedAt: now,
        severity: diff.severity,
        changeType: diff.changeType,
        beforeText: diff.beforeText,
        afterText: diff.afterText,
        aiSummary: diff.aiSummary,
        businessImpact: diff.businessImpact,
      });

      await storage.createActivityLog({
        monitorId: id,
        action: "scan",
        createdAt: now,
        details: `Change detected: ${diff.changeType} (${diff.severity})`,
        scanSource: "manual",
      });

      const alert = storage.createAlert({
        userId,
        monitorId: id,
        changeEventId: event.id,
        type: "change",
        severity: diff.severity,
        title: `${monitor.name}: ${diff.changeType} change detected`,
        message: diff.aiSummary,
        read: 0,
        scanSource: "manual",
        createdAt: now,
      });

      // Trigger notification delivery pipeline
      processAlertDelivery(alert).catch(() => {});

      return res.json({
        changed: true,
        event,
        changeType: diff.changeType,
        severity: diff.severity,
        diffLines: diff.diffLines,
      });
    } catch (e: any) {
      try { storage.updateMonitor(parseInt(req.params.id), { status: "active" }); } catch (_) {}
      console.error("Scan error:", e);
      res.status(500).json({ error: "Scan failed: " + (e?.message || "Unknown error") });
    }
  });

  app.post("/api/monitors/:id/toggle", requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userId = (req.user as any).id;
      const monitor = storage.getMonitor(id);
      if (!monitor) return res.status(404).json({ error: "Monitor not found" });
      if (monitor.userId !== userId) return res.status(403).json({ error: "Forbidden" });

      const newStatus = monitor.status === "paused" ? "active" : "paused";
      const updates: any = { status: newStatus };
      if (newStatus === "active") {
        updates.nextScanAt = computeNextScan(monitor.frequency);
      }
      const updated = storage.updateMonitor(id, updates);
      await storage.createActivityLog({
        monitorId: id,
        action: newStatus === "paused" ? "paused" : "resumed",
        createdAt: new Date().toISOString(),
        details: `Monitor ${newStatus === "paused" ? "paused" : "resumed"}`,
        scanSource: "manual",
      });
      res.json(updated);
    } catch (e) {
      res.status(500).json({ error: "Failed to toggle monitor" });
    }
  });

  // ── Change events ──────────────────────────────────────────────────────────
  app.get("/api/change-events", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      const monitorId = req.query.monitorId ? parseInt(req.query.monitorId as string) : undefined;

      if (monitorId) {
        const monitor = storage.getMonitor(monitorId);
        if (!monitor || monitor.userId !== userId) {
          return res.status(403).json({ error: "Forbidden" });
        }
      }

      const data = storage.getChangeEvents(monitorId);

      if (!monitorId) {
        const userMonitors = storage.getMonitors(userId).map((m) => m.id);
        return res.json(data.filter((e) => userMonitors.includes(e.monitorId)));
      }

      res.json(data);
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch change events" });
    }
  });

  app.get("/api/change-events/:id", requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const data = storage.getChangeEvent(id);
      if (!data) return res.status(404).json({ error: "Event not found" });
      res.json(data);
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch event" });
    }
  });

  // ── Activity logs ──────────────────────────────────────────────────────────
  app.get("/api/activity-logs", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      const monitorId = req.query.monitorId ? parseInt(req.query.monitorId as string) : undefined;

      if (monitorId) {
        const monitor = storage.getMonitor(monitorId);
        if (!monitor || monitor.userId !== userId) {
          return res.status(403).json({ error: "Forbidden" });
        }
        return res.json(storage.getActivityLogs(monitorId));
      }

      const userMonitors = storage.getMonitors(userId).map((m) => m.id);
      const logs = storage.getActivityLogs();
      res.json(logs.filter((l) => userMonitors.includes(l.monitorId)));
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch activity logs" });
    }
  });

  // ── Alerts ────────────────────────────────────────────────────────────────
  app.get("/api/alerts", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      const opts: any = {};
      if (req.query.read !== undefined) opts.read = parseInt(req.query.read as string);
      if (req.query.type) opts.type = req.query.type as string;
      if (req.query.severity) opts.severity = req.query.severity as string;
      res.json(storage.getAlerts(userId, opts));
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch alerts" });
    }
  });

  app.get("/api/alerts/unread-count", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      const count = storage.getUnreadAlertCount(userId);
      res.json({ count });
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch unread count" });
    }
  });

  app.patch("/api/alerts/:id/read", requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userId = (req.user as any).id;
      const alert = storage.getAlert(id);
      if (!alert) return res.status(404).json({ error: "Alert not found" });
      if (alert.userId !== userId) return res.status(403).json({ error: "Forbidden" });
      const updated = storage.markAlertRead(id);
      res.json(updated);
    } catch (e) {
      res.status(500).json({ error: "Failed to update alert" });
    }
  });

  app.post("/api/alerts/mark-all-read", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      storage.markAllAlertsRead(userId);
      res.json({ ok: true });
    } catch (e) {
      res.status(500).json({ error: "Failed to mark alerts read" });
    }
  });

  // ── Scheduler status ──────────────────────────────────────────────────────
  app.get("/api/scheduler/status", requireAuth, async (req, res) => {
    try {
      res.json(getSchedulerStatus());
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch scheduler status" });
    }
  });

  // ── Dashboard metrics ──────────────────────────────────────────────────────
  app.get("/api/dashboard/metrics", requireAuth, async (req, res) => {
    try {
      const userId = (req.user as any).id;
      const metrics = storage.getDashboardMetrics(userId);
      const unreadAlerts = storage.getUnreadAlertCount(userId);
      const sub = storage.getSubscription(userId);
      const user = storage.getUserById(userId);
      const planKey = (user?.plan || "starter") as PlanKey;
      res.json({
        ...metrics,
        unreadAlerts,
        plan: planKey,
        planName: PLANS[planKey]?.name || "Starter",
        capabilities: PLAN_CAPABILITIES[planKey],
        subscription: sub ? {
          status: sub.status,
          currentPeriodEnd: sub.currentPeriodEnd,
          cancelAtPeriodEnd: sub.cancelAtPeriodEnd === 1,
        } : null,
      });
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch metrics" });
    }
  });
}
