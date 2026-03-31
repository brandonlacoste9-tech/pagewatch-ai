import {
  type Monitor, type InsertMonitor, monitors,
  type ChangeEvent, type InsertChangeEvent, changeEvents,
  type ActivityLog, type InsertActivityLog, activityLogs,
  type User, type InsertUser, users,
  type PageSnapshot, type InsertPageSnapshot, pageSnapshots,
  type Alert, type InsertAlert, alerts,
  type Subscription, type InsertSubscription, subscriptions,
  type BillingEvent, type InsertBillingEvent, billingEvents,
  type NotificationDestination, type InsertNotificationDestination, notificationDestinations,
  type NotificationPreferences, type InsertNotificationPreferences, notificationPreferences,
  type DeliveryAttempt, type InsertDeliveryAttempt, deliveryAttempts,
  type WebhookEvent, type InsertWebhookEvent, webhookEvents,
  PLANS, type PlanKey,
} from "@shared/schema";
import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import { eq, desc, and, lte, sql } from "drizzle-orm";
// Note: .limit() is a method on query builder, not an import
import bcrypt from "bcryptjs";

const sqlite = new Database("data.db");
sqlite.pragma("journal_mode = WAL");

export const db = drizzle(sqlite);

// ── Schema init ───────────────────────────────────────────────────────────────
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL DEFAULT '',
    plan TEXT NOT NULL DEFAULT 'starter',
    monitor_limit INTEGER NOT NULL DEFAULT 3,
    onboarding_completed INTEGER NOT NULL DEFAULT 0,
    stripe_customer_id TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    stripe_subscription_id TEXT,
    plan TEXT NOT NULL DEFAULT 'starter',
    status TEXT NOT NULL DEFAULT 'active',
    current_period_start TEXT NOT NULL,
    current_period_end TEXT NOT NULL,
    cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS billing_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    type TEXT NOT NULL,
    stripe_event_id TEXT,
    data TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notification_destinations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    type TEXT NOT NULL,
    name TEXT NOT NULL,
    config TEXT NOT NULL DEFAULT '{}',
    enabled INTEGER NOT NULL DEFAULT 1,
    verified INTEGER NOT NULL DEFAULT 0,
    last_tested_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notification_preferences (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL UNIQUE,
    severity_filter TEXT NOT NULL DEFAULT 'all',
    include_errors INTEGER NOT NULL DEFAULT 1,
    delivery_mode TEXT NOT NULL DEFAULT 'immediate',
    digest_frequency TEXT DEFAULT 'daily',
    quiet_hours_enabled INTEGER NOT NULL DEFAULT 0,
    quiet_hours_start TEXT DEFAULT '22:00',
    quiet_hours_end TEXT DEFAULT '08:00',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS delivery_attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    alert_id INTEGER NOT NULL,
    destination_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    status_message TEXT DEFAULT '',
    attempted_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS monitors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL DEFAULT 1,
    name TEXT NOT NULL,
    url TEXT NOT NULL,
    type TEXT NOT NULL,
    frequency TEXT NOT NULL DEFAULT 'daily',
    status TEXT NOT NULL DEFAULT 'active',
    last_checked_at TEXT,
    next_scan_at TEXT,
    tags TEXT NOT NULL DEFAULT '[]',
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS page_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    monitor_id INTEGER NOT NULL,
    captured_at TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    text_content TEXT NOT NULL DEFAULT '',
    word_count INTEGER NOT NULL DEFAULT 0,
    status_code INTEGER DEFAULT 200,
    fetch_error TEXT DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS change_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    monitor_id INTEGER NOT NULL,
    detected_at TEXT NOT NULL,
    severity TEXT NOT NULL,
    change_type TEXT NOT NULL,
    before_text TEXT NOT NULL DEFAULT '',
    after_text TEXT NOT NULL DEFAULT '',
    ai_summary TEXT NOT NULL DEFAULT '',
    business_impact TEXT NOT NULL DEFAULT '',
    screenshot_before TEXT DEFAULT '',
    screenshot_after TEXT DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    monitor_id INTEGER NOT NULL,
    action TEXT NOT NULL,
    created_at TEXT NOT NULL,
    details TEXT DEFAULT '',
    scan_source TEXT DEFAULT 'manual'
  );

  CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    monitor_id INTEGER NOT NULL,
    change_event_id INTEGER,
    type TEXT NOT NULL,
    severity TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL DEFAULT '',
    read INTEGER NOT NULL DEFAULT 0,
    scan_source TEXT DEFAULT 'manual',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS webhook_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT NOT NULL,
    event_type TEXT NOT NULL,
    stripe_event_id TEXT,
    status TEXT NOT NULL DEFAULT 'received',
    status_message TEXT DEFAULT '',
    payload TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  );
`);

// ── Migrations for existing DB (add columns if missing) ───────────────────────
const safeAlter = (sql: string) => { try { sqlite.exec(sql); } catch (_) { /* column already exists */ } };
safeAlter(`ALTER TABLE monitors ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1;`);
safeAlter(`ALTER TABLE monitors ADD COLUMN next_scan_at TEXT;`);
safeAlter(`ALTER TABLE activity_logs ADD COLUMN scan_source TEXT DEFAULT 'manual';`);
safeAlter(`ALTER TABLE users ADD COLUMN stripe_customer_id TEXT;`);

// ── Seed data ─────────────────────────────────────────────────────────────────
function isoAgo(daysAgo: number, hoursAgo = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(d.getHours() - hoursAgo);
  return d.toISOString();
}

function computeNextScan(frequency: string, lastChecked: string | null): string {
  const base = lastChecked ? new Date(lastChecked) : new Date();
  if (frequency === "hourly") base.setHours(base.getHours() + 1);
  else if (frequency === "daily") base.setDate(base.getDate() + 1);
  else base.setDate(base.getDate() + 7);
  return base.toISOString();
}

async function seedIfEmpty() {
  const userCount = db.select().from(users).all().length;
  if (userCount === 0) {
    // Create demo user
    const hash = await bcrypt.hash("demo1234", 10);
    db.insert(users).values({
      email: "demo@pagewatch.ai",
      passwordHash: hash,
      name: "Demo User",
      plan: "pro",
      monitorLimit: 25,
      onboardingCompleted: 1,
      stripeCustomerId: "cus_demo_mock_123",
      createdAt: isoAgo(30),
    }).run();
  }

  const demoUser = db.select().from(users).all()[0];
  const uid = demoUser?.id ?? 1;

  // Seed subscription for demo user if none exists
  const subCount = db.select().from(subscriptions).all().length;
  if (subCount === 0 && demoUser) {
    const now = new Date();
    const periodEnd = new Date();
    periodEnd.setDate(periodEnd.getDate() + 25); // ~25 days left in period

    db.insert(subscriptions).values({
      userId: uid,
      stripeSubscriptionId: "sub_mock_demo_456",
      plan: "pro",
      status: "active",
      currentPeriodStart: isoAgo(5),
      currentPeriodEnd: periodEnd.toISOString(),
      cancelAtPeriodEnd: 0,
      createdAt: isoAgo(30),
      updatedAt: now.toISOString(),
    }).run();

    // Seed a billing event
    db.insert(billingEvents).values({
      userId: uid,
      type: "checkout.completed",
      stripeEventId: "evt_mock_001",
      data: JSON.stringify({ plan: "pro", amount: 4900 }),
      createdAt: isoAgo(30),
    }).run();
  }

  // Seed notification preferences for demo user
  const prefCount = db.select().from(notificationPreferences).all().length;
  if (prefCount === 0) {
    db.insert(notificationPreferences).values({
      userId: uid,
      severityFilter: "all",
      includeErrors: 1,
      deliveryMode: "immediate",
      digestFrequency: "daily",
      quietHoursEnabled: 0,
      quietHoursStart: "22:00",
      quietHoursEnd: "08:00",
      updatedAt: new Date().toISOString(),
    }).run();
  }

  // Seed notification destinations for demo user
  const destCount = db.select().from(notificationDestinations).all().length;
  if (destCount === 0) {
    db.insert(notificationDestinations).values({
      userId: uid,
      type: "email",
      name: "Primary Email",
      config: JSON.stringify({ email: "demo@pagewatch.ai" }),
      enabled: 1,
      verified: 1,
      createdAt: isoAgo(28),
    }).run();

    db.insert(notificationDestinations).values({
      userId: uid,
      type: "slack",
      name: "Team Alerts Channel",
      config: JSON.stringify({ webhookUrl: "https://hooks.slack.com/services/T00/B00/xxxxx" }),
      enabled: 1,
      verified: 1,
      createdAt: isoAgo(20),
    }).run();
  }

  const count = db.select().from(monitors).all().length;
  if (count > 0) return;

  // ── Insert monitors ────────────────────────────────────────────────────────
  const m1 = db.insert(monitors).values({
    userId: uid,
    name: "Stripe Pricing Page",
    url: "https://stripe.com/pricing",
    type: "pricing",
    frequency: "hourly",
    status: "active",
    lastCheckedAt: isoAgo(0, 1),
    nextScanAt: computeNextScan("hourly", isoAgo(0, 1)),
    tags: JSON.stringify(["competitor", "payments"]),
    notes: "Watch for plan restructuring or price changes",
    createdAt: isoAgo(30),
  }).returning().get();

  const m2 = db.insert(monitors).values({
    userId: uid,
    name: "Linear Landing Page",
    url: "https://linear.app",
    type: "landing",
    frequency: "daily",
    status: "active",
    lastCheckedAt: isoAgo(0, 3),
    nextScanAt: computeNextScan("daily", isoAgo(0, 3)),
    tags: JSON.stringify(["competitor", "SaaS"]),
    notes: "Track messaging and positioning changes",
    createdAt: isoAgo(25),
  }).returning().get();

  const m3 = db.insert(monitors).values({
    userId: uid,
    name: "Vercel Terms of Service",
    url: "https://vercel.com/legal/terms",
    type: "legal",
    frequency: "daily",
    status: "active",
    lastCheckedAt: isoAgo(1),
    nextScanAt: computeNextScan("daily", isoAgo(1)),
    tags: JSON.stringify(["legal", "platform"]),
    notes: "Alert on any liability or data clause changes",
    createdAt: isoAgo(20),
  }).returning().get();

  const m4 = db.insert(monitors).values({
    userId: uid,
    name: "Notion Features Page",
    url: "https://www.notion.so/product",
    type: "product",
    frequency: "daily",
    status: "active",
    lastCheckedAt: isoAgo(0, 6),
    nextScanAt: computeNextScan("daily", isoAgo(0, 6)),
    tags: JSON.stringify(["competitor", "productivity"]),
    notes: "",
    createdAt: isoAgo(18),
  }).returning().get();

  const m5 = db.insert(monitors).values({
    userId: uid,
    name: "Figma Pricing",
    url: "https://www.figma.com/pricing",
    type: "pricing",
    frequency: "hourly",
    status: "active",
    lastCheckedAt: isoAgo(0, 2),
    nextScanAt: computeNextScan("hourly", isoAgo(0, 2)),
    tags: JSON.stringify(["competitor", "design"]),
    notes: "",
    createdAt: isoAgo(15),
  }).returning().get();

  const m6 = db.insert(monitors).values({
    userId: uid,
    name: "Intercom Homepage",
    url: "https://www.intercom.com",
    type: "landing",
    frequency: "daily",
    status: "paused",
    lastCheckedAt: isoAgo(3),
    tags: JSON.stringify(["competitor", "support"]),
    notes: "Paused during Q4 review",
    createdAt: isoAgo(10),
  }).returning().get();

  // ── Seed change events ─────────────────────────────────────────────────────
  if (m1) {
    db.insert(changeEvents).values({
      monitorId: m1.id,
      detectedAt: isoAgo(2),
      severity: "critical",
      changeType: "pricing",
      beforeText: "Standard plan: $29/month",
      afterText: "Standard plan: $39/month (+$10). Annual billing now required for lowest rate.",
      aiSummary: "Stripe raised their Standard plan price by 34% and shifted the discount structure to require annual commitment.",
      businessImpact: "Customers on monthly billing will see an immediate cost increase.",
    }).run();
  }

  if (m2) {
    db.insert(changeEvents).values({
      monitorId: m2.id,
      detectedAt: isoAgo(5),
      severity: "high",
      changeType: "copy",
      beforeText: "The best tool for your team.",
      afterText: "Built for teams who ship fast. Trusted by 50,000+ companies.",
      aiSummary: "Linear replaced a generic tagline with a social-proof headline.",
      businessImpact: "Social proof messaging shift suggests they're entering a growth phase.",
    }).run();
  }

  if (m3) {
    db.insert(changeEvents).values({
      monitorId: m3.id,
      detectedAt: isoAgo(7),
      severity: "high",
      changeType: "legal",
      beforeText: "Data is stored in the United States.",
      afterText: "Data may be stored in the United States, European Union, or other jurisdictions.",
      aiSummary: "Vercel updated their data residency language to include multi-region storage.",
      businessImpact: "May affect vendor risk assessments for data residency requirements.",
    }).run();
  }

  if (m4) {
    db.insert(changeEvents).values({
      monitorId: m4.id,
      detectedAt: isoAgo(3),
      severity: "medium",
      changeType: "addition",
      beforeText: "(section not present)",
      afterText: "New: API access now available on all paid plans.",
      aiSummary: "Notion added API access as a core feature across paid tiers.",
      businessImpact: "API availability at the Pro tier dramatically expands their addressable market.",
    }).run();
  }

  if (m5) {
    db.insert(changeEvents).values({
      monitorId: m5.id,
      detectedAt: isoAgo(1),
      severity: "medium",
      changeType: "cta",
      beforeText: "Get started",
      afterText: "Start free trial — no card required",
      aiSummary: "Figma added friction-reducing language to their primary CTA.",
      businessImpact: "Standard conversion optimization move.",
    }).run();
  }

  if (m1) {
    db.insert(changeEvents).values({
      monitorId: m1.id,
      detectedAt: isoAgo(14),
      severity: "low",
      changeType: "layout",
      beforeText: "3-column plan layout",
      afterText: "2-column layout. Basic plan moved to a secondary page.",
      aiSummary: "Stripe restructured their pricing page to de-emphasize the entry-level plan.",
      businessImpact: "Mid-market positioning signal.",
    }).run();
  }

  // ── Seed activity logs ─────────────────────────────────────────────────────
  const allMonitors = [m1, m2, m3, m4, m5, m6].filter(Boolean) as Monitor[];
  for (const m of allMonitors) {
    db.insert(activityLogs).values({
      monitorId: m.id,
      action: "created",
      createdAt: m.createdAt,
      details: "Monitor created",
      scanSource: "manual",
    }).run();
  }

  if (m1) {
    db.insert(activityLogs).values({ monitorId: m1.id, action: "scan", createdAt: isoAgo(2), details: "Change detected: pricing", scanSource: "automatic" }).run();
    db.insert(activityLogs).values({ monitorId: m1.id, action: "scan", createdAt: isoAgo(14), details: "Change detected: layout", scanSource: "automatic" }).run();
  }
  if (m2) {
    db.insert(activityLogs).values({ monitorId: m2.id, action: "scan", createdAt: isoAgo(5), details: "Change detected: copy", scanSource: "automatic" }).run();
  }
  if (m3) {
    db.insert(activityLogs).values({ monitorId: m3.id, action: "scan", createdAt: isoAgo(7), details: "Change detected: legal", scanSource: "manual" }).run();
  }
  if (m4) {
    db.insert(activityLogs).values({ monitorId: m4.id, action: "scan", createdAt: isoAgo(3), details: "Change detected: addition", scanSource: "automatic" }).run();
  }
  if (m5) {
    db.insert(activityLogs).values({ monitorId: m5.id, action: "scan", createdAt: isoAgo(1), details: "Change detected: cta", scanSource: "manual" }).run();
  }
  if (m6) {
    db.insert(activityLogs).values({ monitorId: m6.id, action: "paused", createdAt: isoAgo(3), details: "Monitor paused during Q4 review", scanSource: "manual" }).run();
  }

  // ── Seed alerts for demo ─────────────────────────────────────────────────
  const demoAlerts: Omit<InsertAlert, "id">[] = [];
  const allEvents = db.select().from(changeEvents).orderBy(desc(changeEvents.detectedAt)).all();
  for (const evt of allEvents) {
    const mon = allMonitors.find(m => m.id === evt.monitorId);
    if (mon) {
      demoAlerts.push({
        userId: uid,
        monitorId: evt.monitorId,
        changeEventId: evt.id,
        type: "change",
        severity: evt.severity,
        title: `${mon.name}: ${evt.changeType} change detected`,
        message: evt.aiSummary,
        read: evt.severity === "low" ? 1 : 0,
        scanSource: "automatic",
        createdAt: evt.detectedAt,
      });
    }
  }
  for (const a of demoAlerts) {
    db.insert(alerts).values(a).run();
  }

  // ── Seed delivery attempts for demo alerts ────────────────────────────────
  const allAlerts = db.select().from(alerts).all();
  const allDests = db.select().from(notificationDestinations).all();
  if (allAlerts.length > 0 && allDests.length > 0) {
    for (const alert of allAlerts.slice(0, 4)) {
      for (const dest of allDests) {
        db.insert(deliveryAttempts).values({
          alertId: alert.id,
          destinationId: dest.id,
          userId: uid,
          status: "sent",
          statusMessage: `Mock delivery to ${dest.type}: ${dest.name}`,
          attemptedAt: alert.createdAt,
          createdAt: alert.createdAt,
        }).run();
      }
    }
  }
}

// Run seed
seedIfEmpty().catch(console.error);

// ── Storage interface ─────────────────────────────────────────────────────────
export interface IStorage {
  // Auth
  getUserById(id: number): User | undefined;
  getUserByEmail(email: string): User | undefined;
  createUser(data: { email: string; passwordHash: string; name: string }): User;
  updateUser(id: number, data: Partial<Pick<User, "name" | "plan" | "monitorLimit" | "onboardingCompleted" | "stripeCustomerId">>): User | undefined;

  // Monitors
  getMonitors(userId?: number): Monitor[];
  getMonitor(id: number): Monitor | undefined;
  createMonitor(data: InsertMonitor & { userId: number }): Monitor;
  updateMonitor(id: number, data: Partial<InsertMonitor> & { lastCheckedAt?: string | null; nextScanAt?: string | null; status?: string }): Monitor | undefined;
  deleteMonitor(id: number): void;
  getMonitorsDueForScan(now: string): (Monitor & { userPlan: string })[];

  // Snapshots
  getLatestSnapshot(monitorId: number): PageSnapshot | undefined;
  createSnapshot(data: InsertPageSnapshot): PageSnapshot;
  getSnapshotCount(monitorId: number): number;

  // Change events
  getChangeEvents(monitorId?: number): ChangeEvent[];
  getChangeEvent(id: number): ChangeEvent | undefined;
  createChangeEvent(data: InsertChangeEvent): ChangeEvent;

  // Activity logs
  getActivityLogs(monitorId?: number): ActivityLog[];
  createActivityLog(data: InsertActivityLog): ActivityLog;

  // Alerts
  getAlerts(userId: number, opts?: { read?: number; type?: string; severity?: string }): Alert[];
  getAlert(id: number): Alert | undefined;
  createAlert(data: InsertAlert): Alert;
  markAlertRead(id: number): Alert | undefined;
  markAllAlertsRead(userId: number): void;
  getUnreadAlertCount(userId: number): number;

  // Subscriptions (Phase 4)
  getSubscription(userId: number): Subscription | undefined;
  getSubscriptionByStripeId(stripeSubId: string): Subscription | undefined;
  createSubscription(data: InsertSubscription): Subscription;
  updateSubscription(id: number, data: Partial<InsertSubscription>): Subscription | undefined;

  // Billing events (Phase 4)
  createBillingEvent(data: InsertBillingEvent): BillingEvent;
  getBillingEvents(userId: number): BillingEvent[];

  // Notification destinations (Phase 4)
  getNotificationDestinations(userId: number): NotificationDestination[];
  getNotificationDestination(id: number): NotificationDestination | undefined;
  createNotificationDestination(data: InsertNotificationDestination): NotificationDestination;
  updateNotificationDestination(id: number, data: Partial<InsertNotificationDestination>): NotificationDestination | undefined;
  deleteNotificationDestination(id: number): void;
  getEnabledDestinations(userId: number): NotificationDestination[];

  // Notification preferences (Phase 4)
  getNotificationPreferences(userId: number): NotificationPreferences | undefined;
  upsertNotificationPreferences(data: InsertNotificationPreferences): NotificationPreferences;

  // Delivery attempts (Phase 4)
  createDeliveryAttempt(data: InsertDeliveryAttempt): DeliveryAttempt;
  updateDeliveryAttempt(id: number, data: Partial<InsertDeliveryAttempt>): DeliveryAttempt | undefined;
  getDeliveryAttempts(userId: number, opts?: { alertId?: number; destinationId?: number; limit?: number }): DeliveryAttempt[];
  getDeliveryAttemptsForAlert(alertId: number): DeliveryAttempt[];

  // Webhook events (Phase 5)
  createWebhookEvent(data: InsertWebhookEvent): WebhookEvent;
  getWebhookEvents(limit?: number): WebhookEvent[];
  getLatestWebhookEvent(): WebhookEvent | undefined;

  // Dashboard
  getDashboardMetrics(userId?: number): {
    totalMonitors: number;
    activeMonitors: number;
    changesLast7Days: number;
    criticalChanges: number;
  };
}

class SqliteStorage implements IStorage {
  // ── Auth ───────────────────────────────────────────────────────────────────
  getUserById(id: number) {
    return db.select().from(users).where(eq(users.id, id)).get();
  }

  getUserByEmail(email: string) {
    return db.select().from(users).where(eq(users.email, email.toLowerCase())).get();
  }

  createUser(data: { email: string; passwordHash: string; name: string }): User {
    return db.insert(users).values({
      email: data.email.toLowerCase(),
      passwordHash: data.passwordHash,
      name: data.name,
      plan: "starter",
      monitorLimit: 3,
      onboardingCompleted: 0,
      createdAt: new Date().toISOString(),
    }).returning().get();
  }

  updateUser(id: number, data: Partial<Pick<User, "name" | "plan" | "monitorLimit" | "onboardingCompleted" | "stripeCustomerId">>) {
    return db.update(users).set(data).where(eq(users.id, id)).returning().get();
  }

  // ── Monitors ───────────────────────────────────────────────────────────────
  getMonitors(userId?: number) {
    if (userId !== undefined) {
      return db.select().from(monitors).where(eq(monitors.userId, userId)).orderBy(desc(monitors.createdAt)).all();
    }
    return db.select().from(monitors).orderBy(desc(monitors.createdAt)).all();
  }

  getMonitor(id: number) {
    return db.select().from(monitors).where(eq(monitors.id, id)).get();
  }

  createMonitor(data: InsertMonitor & { userId: number }): Monitor {
    const now = new Date().toISOString();
    const nextScan = computeNextScanFromNow(data.frequency || "daily");
    return db.insert(monitors).values({
      ...data,
      nextScanAt: nextScan,
      createdAt: now,
    }).returning().get();
  }

  updateMonitor(id: number, data: Partial<InsertMonitor> & { lastCheckedAt?: string | null; nextScanAt?: string | null; status?: string }) {
    return db.update(monitors).set(data).where(eq(monitors.id, id)).returning().get();
  }

  deleteMonitor(id: number) {
    db.delete(deliveryAttempts).where(
      sql`${deliveryAttempts.alertId} IN (SELECT id FROM alerts WHERE monitor_id = ${id})`
    ).run();
    db.delete(alerts).where(eq(alerts.monitorId, id)).run();
    db.delete(changeEvents).where(eq(changeEvents.monitorId, id)).run();
    db.delete(activityLogs).where(eq(activityLogs.monitorId, id)).run();
    db.delete(pageSnapshots).where(eq(pageSnapshots.monitorId, id)).run();
    db.delete(monitors).where(eq(monitors.id, id)).run();
  }

  getMonitorsDueForScan(now: string): (Monitor & { userPlan: string })[] {
    const rows = sqlite.prepare(`
      SELECT m.*, u.plan as user_plan
      FROM monitors m
      JOIN users u ON u.id = m.user_id
      WHERE m.status = 'active'
        AND (m.next_scan_at IS NULL OR m.next_scan_at <= ?)
    `).all(now) as any[];

    return rows.map((r: any) => ({
      id: r.id,
      userId: r.user_id,
      name: r.name,
      url: r.url,
      type: r.type,
      frequency: r.frequency,
      status: r.status,
      lastCheckedAt: r.last_checked_at,
      nextScanAt: r.next_scan_at,
      tags: r.tags,
      notes: r.notes,
      createdAt: r.created_at,
      userPlan: r.user_plan,
    }));
  }

  // ── Snapshots ──────────────────────────────────────────────────────────────
  getLatestSnapshot(monitorId: number) {
    return db.select().from(pageSnapshots)
      .where(eq(pageSnapshots.monitorId, monitorId))
      .orderBy(desc(pageSnapshots.capturedAt))
      .get();
  }

  createSnapshot(data: InsertPageSnapshot): PageSnapshot {
    return db.insert(pageSnapshots).values(data).returning().get();
  }

  getSnapshotCount(monitorId: number): number {
    const result = sqlite.prepare(`SELECT COUNT(*) as cnt FROM page_snapshots WHERE monitor_id = ?`).get(monitorId) as any;
    return result?.cnt ?? 0;
  }

  // ── Change events ──────────────────────────────────────────────────────────
  getChangeEvents(monitorId?: number) {
    if (monitorId !== undefined) {
      return db.select().from(changeEvents).where(eq(changeEvents.monitorId, monitorId)).orderBy(desc(changeEvents.detectedAt)).all();
    }
    return db.select().from(changeEvents).orderBy(desc(changeEvents.detectedAt)).all();
  }

  getChangeEvent(id: number) {
    return db.select().from(changeEvents).where(eq(changeEvents.id, id)).get();
  }

  createChangeEvent(data: InsertChangeEvent): ChangeEvent {
    return db.insert(changeEvents).values(data).returning().get();
  }

  // ── Activity logs ──────────────────────────────────────────────────────────
  getActivityLogs(monitorId?: number) {
    if (monitorId !== undefined) {
      return db.select().from(activityLogs).where(eq(activityLogs.monitorId, monitorId)).orderBy(desc(activityLogs.createdAt)).all();
    }
    return db.select().from(activityLogs).orderBy(desc(activityLogs.createdAt)).all();
  }

  createActivityLog(data: InsertActivityLog): ActivityLog {
    return db.insert(activityLogs).values(data).returning().get();
  }

  // ── Alerts ─────────────────────────────────────────────────────────────────
  getAlerts(userId: number, opts?: { read?: number; type?: string; severity?: string }): Alert[] {
    let q = db.select().from(alerts).where(eq(alerts.userId, userId)).orderBy(desc(alerts.createdAt));
    const results = q.all();

    return results.filter(a => {
      if (opts?.read !== undefined && a.read !== opts.read) return false;
      if (opts?.type && a.type !== opts.type) return false;
      if (opts?.severity && a.severity !== opts.severity) return false;
      return true;
    });
  }

  getAlert(id: number) {
    return db.select().from(alerts).where(eq(alerts.id, id)).get();
  }

  createAlert(data: InsertAlert): Alert {
    return db.insert(alerts).values(data).returning().get();
  }

  markAlertRead(id: number) {
    return db.update(alerts).set({ read: 1 }).where(eq(alerts.id, id)).returning().get();
  }

  markAllAlertsRead(userId: number) {
    db.update(alerts).set({ read: 1 }).where(eq(alerts.userId, userId)).run();
  }

  getUnreadAlertCount(userId: number): number {
    const result = sqlite.prepare(`SELECT COUNT(*) as cnt FROM alerts WHERE user_id = ? AND read = 0`).get(userId) as any;
    return result?.cnt ?? 0;
  }

  // ── Subscriptions (Phase 4) ───────────────────────────────────────────────
  getSubscription(userId: number) {
    return db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).orderBy(desc(subscriptions.createdAt)).get();
  }

  getSubscriptionByStripeId(stripeSubId: string) {
    return db.select().from(subscriptions).where(eq(subscriptions.stripeSubscriptionId, stripeSubId)).get();
  }

  createSubscription(data: InsertSubscription): Subscription {
    return db.insert(subscriptions).values(data).returning().get();
  }

  updateSubscription(id: number, data: Partial<InsertSubscription>) {
    return db.update(subscriptions).set(data).where(eq(subscriptions.id, id)).returning().get();
  }

  // ── Billing events (Phase 4) ──────────────────────────────────────────────
  createBillingEvent(data: InsertBillingEvent): BillingEvent {
    return db.insert(billingEvents).values(data).returning().get();
  }

  getBillingEvents(userId: number): BillingEvent[] {
    return db.select().from(billingEvents).where(eq(billingEvents.userId, userId)).orderBy(desc(billingEvents.createdAt)).all();
  }

  // ── Notification destinations (Phase 4) ───────────────────────────────────
  getNotificationDestinations(userId: number) {
    return db.select().from(notificationDestinations).where(eq(notificationDestinations.userId, userId)).orderBy(desc(notificationDestinations.createdAt)).all();
  }

  getNotificationDestination(id: number) {
    return db.select().from(notificationDestinations).where(eq(notificationDestinations.id, id)).get();
  }

  createNotificationDestination(data: InsertNotificationDestination): NotificationDestination {
    return db.insert(notificationDestinations).values(data).returning().get();
  }

  updateNotificationDestination(id: number, data: Partial<InsertNotificationDestination>) {
    return db.update(notificationDestinations).set(data).where(eq(notificationDestinations.id, id)).returning().get();
  }

  deleteNotificationDestination(id: number) {
    db.delete(deliveryAttempts).where(eq(deliveryAttempts.destinationId, id)).run();
    db.delete(notificationDestinations).where(eq(notificationDestinations.id, id)).run();
  }

  getEnabledDestinations(userId: number) {
    return db.select().from(notificationDestinations)
      .where(and(eq(notificationDestinations.userId, userId), eq(notificationDestinations.enabled, 1)))
      .all();
  }

  // ── Notification preferences (Phase 4) ────────────────────────────────────
  getNotificationPreferences(userId: number) {
    return db.select().from(notificationPreferences).where(eq(notificationPreferences.userId, userId)).get();
  }

  upsertNotificationPreferences(data: InsertNotificationPreferences): NotificationPreferences {
    const existing = this.getNotificationPreferences(data.userId);
    if (existing) {
      return db.update(notificationPreferences).set(data).where(eq(notificationPreferences.userId, data.userId)).returning().get();
    }
    return db.insert(notificationPreferences).values(data).returning().get();
  }

  // ── Delivery attempts (Phase 4) ───────────────────────────────────────────
  createDeliveryAttempt(data: InsertDeliveryAttempt): DeliveryAttempt {
    return db.insert(deliveryAttempts).values(data).returning().get();
  }

  updateDeliveryAttempt(id: number, data: Partial<InsertDeliveryAttempt>) {
    return db.update(deliveryAttempts).set(data).where(eq(deliveryAttempts.id, id)).returning().get();
  }

  getDeliveryAttempts(userId: number, opts?: { alertId?: number; destinationId?: number; limit?: number }): DeliveryAttempt[] {
    const results = db.select().from(deliveryAttempts)
      .where(eq(deliveryAttempts.userId, userId))
      .orderBy(desc(deliveryAttempts.createdAt))
      .all();

    let filtered = results;
    if (opts?.alertId) filtered = filtered.filter(d => d.alertId === opts.alertId);
    if (opts?.destinationId) filtered = filtered.filter(d => d.destinationId === opts.destinationId);
    if (opts?.limit) filtered = filtered.slice(0, opts.limit);
    return filtered;
  }

  getDeliveryAttemptsForAlert(alertId: number) {
    return db.select().from(deliveryAttempts).where(eq(deliveryAttempts.alertId, alertId)).orderBy(desc(deliveryAttempts.createdAt)).all();
  }

  // ── Webhook events (Phase 5) ──────────────────────────────────────────────
  createWebhookEvent(data: InsertWebhookEvent): WebhookEvent {
    return db.insert(webhookEvents).values(data).returning().get();
  }

  getWebhookEvents(limit: number = 50): WebhookEvent[] {
    return db.select().from(webhookEvents).orderBy(desc(webhookEvents.createdAt)).limit(limit).all();
  }

  getLatestWebhookEvent(): WebhookEvent | undefined {
    return db.select().from(webhookEvents).orderBy(desc(webhookEvents.createdAt)).get();
  }

  // ── Dashboard metrics ──────────────────────────────────────────────────────
  getDashboardMetrics(userId?: number) {
    const allMonitors = this.getMonitors(userId);
    const activeMonitors = allMonitors.filter((m) => m.status === "active").length;

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const sevenDaysAgoStr = sevenDaysAgo.toISOString();

    const monitorIds = allMonitors.map((m) => m.id);
    const allEvents = db.select().from(changeEvents).orderBy(desc(changeEvents.detectedAt)).all();
    const relevantEvents = allEvents.filter((e) => monitorIds.includes(e.monitorId));
    const recentEvents = relevantEvents.filter((e) => e.detectedAt >= sevenDaysAgoStr);
    const criticalEvents = recentEvents.filter((e) => e.severity === "critical");

    return {
      totalMonitors: allMonitors.length,
      activeMonitors,
      changesLast7Days: recentEvents.length,
      criticalChanges: criticalEvents.length,
    };
  }
}

function computeNextScanFromNow(frequency: string): string {
  const d = new Date();
  if (frequency === "hourly") d.setHours(d.getHours() + 1);
  else if (frequency === "daily") d.setDate(d.getDate() + 1);
  else d.setDate(d.getDate() + 7);
  return d.toISOString();
}

export const storage = new SqliteStorage();
