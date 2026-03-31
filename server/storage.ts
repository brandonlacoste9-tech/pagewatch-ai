import {
  type Monitor, type InsertMonitor, monitors,
  type ChangeEvent, type InsertChangeEvent, changeEvents,
  type ActivityLog, type InsertActivityLog, activityLogs,
} from "@shared/schema";
import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import { eq, desc, and } from "drizzle-orm";

const sqlite = new Database("data.db");
sqlite.pragma("journal_mode = WAL");

export const db = drizzle(sqlite);

// ── Schema init ───────────────────────────────────────────────────────────────
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS monitors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    url TEXT NOT NULL,
    type TEXT NOT NULL,
    frequency TEXT NOT NULL DEFAULT 'daily',
    status TEXT NOT NULL DEFAULT 'active',
    last_checked_at TEXT,
    tags TEXT NOT NULL DEFAULT '[]',
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL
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
    details TEXT DEFAULT ''
  );
`);

// ── Seed data ─────────────────────────────────────────────────────────────────
function isoAgo(daysAgo: number, hoursAgo = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(d.getHours() - hoursAgo);
  return d.toISOString();
}

function seedIfEmpty() {
  const count = db.select().from(monitors).all().length;
  if (count > 0) return;

  const now = new Date().toISOString();

  // ── Insert monitors ────────────────────────────────────────────────────────
  const m1 = db.insert(monitors).values({
    name: "Stripe Pricing Page",
    url: "https://stripe.com/pricing",
    type: "pricing",
    frequency: "hourly",
    status: "active",
    lastCheckedAt: isoAgo(0, 1),
    tags: JSON.stringify(["competitor", "payments"]),
    notes: "Watch for plan restructuring or price changes",
    createdAt: isoAgo(30),
  }).returning().get();

  const m2 = db.insert(monitors).values({
    name: "Linear Landing Page",
    url: "https://linear.app",
    type: "landing",
    frequency: "daily",
    status: "active",
    lastCheckedAt: isoAgo(0, 3),
    tags: JSON.stringify(["competitor", "SaaS"]),
    notes: "Track messaging and positioning changes",
    createdAt: isoAgo(25),
  }).returning().get();

  const m3 = db.insert(monitors).values({
    name: "Vercel Terms of Service",
    url: "https://vercel.com/legal/terms",
    type: "legal",
    frequency: "daily",
    status: "active",
    lastCheckedAt: isoAgo(1),
    tags: JSON.stringify(["legal", "platform"]),
    notes: "Alert on any liability or data clause changes",
    createdAt: isoAgo(20),
  }).returning().get();

  const m4 = db.insert(monitors).values({
    name: "Notion Features Page",
    url: "https://www.notion.so/product",
    type: "product",
    frequency: "daily",
    status: "active",
    lastCheckedAt: isoAgo(0, 6),
    tags: JSON.stringify(["competitor", "productivity"]),
    notes: "",
    createdAt: isoAgo(18),
  }).returning().get();

  const m5 = db.insert(monitors).values({
    name: "Figma Pricing",
    url: "https://www.figma.com/pricing",
    type: "pricing",
    frequency: "hourly",
    status: "paused",
    lastCheckedAt: isoAgo(3),
    tags: JSON.stringify(["competitor", "design"]),
    notes: "Paused — post-Adobe merger stabilized",
    createdAt: isoAgo(15),
  }).returning().get();

  const m6 = db.insert(monitors).values({
    name: "Intercom Sales Page",
    url: "https://www.intercom.com/pricing",
    type: "competitor",
    frequency: "daily",
    status: "active",
    lastCheckedAt: isoAgo(0, 2),
    tags: JSON.stringify(["competitor", "support"]),
    notes: "",
    createdAt: isoAgo(12),
  }).returning().get();

  // ── Insert change events ───────────────────────────────────────────────────
  // Stripe — critical pricing change
  db.insert(changeEvents).values({
    monitorId: m1.id,
    detectedAt: isoAgo(0, 2),
    severity: "critical",
    changeType: "pricing",
    beforeText: "Stripe charges 2.9% + 30¢ per successful card charge.",
    afterText: "Stripe charges 2.9% + 30¢ per successful card charge. International cards: 1.5% additional fee now applies to all EU cards.",
    aiSummary: "Stripe quietly added a 1.5% surcharge on all EU-issued cards. This was buried in a tooltip update — not a banner announcement. The base rate is unchanged but European merchants will see meaningful cost increases.",
    businessImpact: "If you process >$10k/mo from EU customers, this is a ~$150/mo cost increase per $10k EU volume. Worth flagging to finance and evaluating Stripe alternatives for EU transactions.",
    screenshotBefore: "",
    screenshotAfter: "",
  }).run();

  // Stripe — CTA change
  db.insert(changeEvents).values({
    monitorId: m1.id,
    detectedAt: isoAgo(2),
    severity: "medium",
    changeType: "cta",
    beforeText: "Start now",
    afterText: "Start for free",
    aiSummary: "Stripe updated their primary CTA from 'Start now' to 'Start for free' — a classic conversion optimization test. The change emphasizes the free tier more aggressively.",
    businessImpact: "Signals Stripe is doubling down on self-serve acquisition. Likely A/B testing this change. Watch for follow-up pricing restructuring to offset free-tier expansion.",
    screenshotBefore: "",
    screenshotAfter: "",
  }).run();

  // Linear — hero copy change
  db.insert(changeEvents).values({
    monitorId: m2.id,
    detectedAt: isoAgo(1),
    severity: "high",
    changeType: "copy",
    beforeText: "Linear is a better way to build products.",
    afterText: "The issue tracker built for high-performance teams.",
    aiSummary: "Linear rewrote their hero headline. The old line was abstract and brand-led ('better way'). The new line is ICP-specific, targeting 'high-performance teams' — a clear enterprise positioning signal.",
    businessImpact: "Linear is moving upmarket. Expect pricing changes, SSO expansion, and increased enterprise sales motion within 60–90 days. Review your positioning vs their new ICP framing.",
    screenshotBefore: "",
    screenshotAfter: "",
  }).run();

  // Vercel ToS — legal change
  db.insert(changeEvents).values({
    monitorId: m3.id,
    detectedAt: isoAgo(3),
    severity: "high",
    changeType: "legal",
    beforeText: "Vercel may terminate accounts with 30 days notice.",
    afterText: "Vercel may terminate accounts with 14 days notice. For free accounts, termination may occur immediately.",
    aiSummary: "Vercel shortened termination notice from 30 to 14 days for paid accounts, and removed any notice period for free accounts. This is a significant change to data protection posture.",
    businessImpact: "Any project on Vercel's free tier is now at risk of immediate shutdown. Ensure production workloads are on paid plans and have migration runbooks ready. Review your SLA with Vercel.",
    screenshotBefore: "",
    screenshotAfter: "",
  }).run();

  // Notion — product addition
  db.insert(changeEvents).values({
    monitorId: m4.id,
    detectedAt: isoAgo(4),
    severity: "medium",
    changeType: "addition",
    beforeText: "",
    afterText: "Notion AI is now included in all paid plans at no additional cost.",
    aiSummary: "Notion folded their AI add-on into all paid plans, removing the $10/user/mo AI surcharge. This is a major competitive pricing move, bringing AI features to ~4M paid users immediately.",
    businessImpact: "If you compete with Notion in any productivity adjacent space, their AI-inclusive pricing just raised the baseline expectation. Users will now expect AI features as table stakes, not premium.",
    screenshotBefore: "",
    screenshotAfter: "",
  }).run();

  // Intercom — pricing removal
  db.insert(changeEvents).values({
    monitorId: m6.id,
    detectedAt: isoAgo(5),
    severity: "low",
    changeType: "removal",
    beforeText: "Intercom Starter — $74/month",
    afterText: "",
    aiSummary: "Intercom removed their Starter plan from the public pricing page. This plan was their entry-level offering at $74/month. The removal forces prospects into higher-tier plans or custom quotes.",
    businessImpact: "Intercom is moving away from self-serve SMB. This opens a gap in the market for support tools targeting small teams. Consider positioning against their abandoned segment.",
    screenshotBefore: "",
    screenshotAfter: "",
  }).run();

  // ── Activity logs ──────────────────────────────────────────────────────────
  const logEntries = [
    { monitorId: m1.id, action: "scan", createdAt: isoAgo(0, 2), details: "Change detected: pricing — critical" },
    { monitorId: m1.id, action: "scan", createdAt: isoAgo(2), details: "Change detected: cta — medium" },
    { monitorId: m1.id, action: "scan", createdAt: isoAgo(4), details: "No changes detected" },
    { monitorId: m1.id, action: "created", createdAt: isoAgo(30), details: "Monitor created" },
    { monitorId: m2.id, action: "scan", createdAt: isoAgo(1), details: "Change detected: copy — high" },
    { monitorId: m2.id, action: "scan", createdAt: isoAgo(3), details: "No changes detected" },
    { monitorId: m2.id, action: "created", createdAt: isoAgo(25), details: "Monitor created" },
    { monitorId: m3.id, action: "scan", createdAt: isoAgo(3), details: "Change detected: legal — high" },
    { monitorId: m3.id, action: "created", createdAt: isoAgo(20), details: "Monitor created" },
    { monitorId: m4.id, action: "scan", createdAt: isoAgo(4), details: "Change detected: addition — medium" },
    { monitorId: m4.id, action: "created", createdAt: isoAgo(18), details: "Monitor created" },
    { monitorId: m5.id, action: "paused", createdAt: isoAgo(3), details: "Monitor paused by user" },
    { monitorId: m5.id, action: "created", createdAt: isoAgo(15), details: "Monitor created" },
    { monitorId: m6.id, action: "scan", createdAt: isoAgo(5), details: "Change detected: removal — low" },
    { monitorId: m6.id, action: "created", createdAt: isoAgo(12), details: "Monitor created" },
  ];

  for (const entry of logEntries) {
    db.insert(activityLogs).values(entry).run();
  }
}

seedIfEmpty();

// ── Storage interface ─────────────────────────────────────────────────────────
export interface IStorage {
  // Monitors
  getMonitors(): Promise<Monitor[]>;
  getMonitor(id: number): Promise<Monitor | undefined>;
  createMonitor(data: InsertMonitor): Promise<Monitor>;
  updateMonitor(id: number, data: Partial<InsertMonitor & { lastCheckedAt: string; status: string }>): Promise<Monitor | undefined>;
  deleteMonitor(id: number): Promise<boolean>;

  // Change Events
  getChangeEvents(monitorId?: number): Promise<ChangeEvent[]>;
  getChangeEvent(id: number): Promise<ChangeEvent | undefined>;
  createChangeEvent(data: InsertChangeEvent): Promise<ChangeEvent>;

  // Activity Logs
  getActivityLogs(monitorId?: number): Promise<ActivityLog[]>;
  createActivityLog(data: InsertActivityLog): Promise<ActivityLog>;

  // Dashboard metrics
  getDashboardMetrics(): Promise<{
    totalMonitors: number;
    activeMonitors: number;
    changesLast7Days: number;
    criticalChanges: number;
  }>;
}

export class DatabaseStorage implements IStorage {
  // ── Monitors ────────────────────────────────────────────────────────────────
  async getMonitors(): Promise<Monitor[]> {
    return db.select().from(monitors).orderBy(desc(monitors.createdAt)).all();
  }

  async getMonitor(id: number): Promise<Monitor | undefined> {
    return db.select().from(monitors).where(eq(monitors.id, id)).get();
  }

  async createMonitor(data: InsertMonitor): Promise<Monitor> {
    const now = new Date().toISOString();
    return db.insert(monitors).values({ ...data, createdAt: now }).returning().get();
  }

  async updateMonitor(id: number, data: Partial<InsertMonitor & { lastCheckedAt: string; status: string }>): Promise<Monitor | undefined> {
    const result = db.update(monitors).set(data).where(eq(monitors.id, id)).returning().get();
    return result;
  }

  async deleteMonitor(id: number): Promise<boolean> {
    // Cascade delete change events and activity logs
    db.delete(changeEvents).where(eq(changeEvents.monitorId, id)).run();
    db.delete(activityLogs).where(eq(activityLogs.monitorId, id)).run();
    const result = db.delete(monitors).where(eq(monitors.id, id)).run();
    return result.changes > 0;
  }

  // ── Change Events ───────────────────────────────────────────────────────────
  async getChangeEvents(monitorId?: number): Promise<ChangeEvent[]> {
    if (monitorId !== undefined) {
      return db.select().from(changeEvents).where(eq(changeEvents.monitorId, monitorId)).orderBy(desc(changeEvents.detectedAt)).all();
    }
    return db.select().from(changeEvents).orderBy(desc(changeEvents.detectedAt)).all();
  }

  async getChangeEvent(id: number): Promise<ChangeEvent | undefined> {
    return db.select().from(changeEvents).where(eq(changeEvents.id, id)).get();
  }

  async createChangeEvent(data: InsertChangeEvent): Promise<ChangeEvent> {
    return db.insert(changeEvents).values(data).returning().get();
  }

  // ── Activity Logs ───────────────────────────────────────────────────────────
  async getActivityLogs(monitorId?: number): Promise<ActivityLog[]> {
    if (monitorId !== undefined) {
      return db.select().from(activityLogs).where(eq(activityLogs.monitorId, monitorId)).orderBy(desc(activityLogs.createdAt)).all();
    }
    return db.select().from(activityLogs).orderBy(desc(activityLogs.createdAt)).all();
  }

  async createActivityLog(data: InsertActivityLog): Promise<ActivityLog> {
    return db.insert(activityLogs).values(data).returning().get();
  }

  // ── Dashboard metrics ───────────────────────────────────────────────────────
  async getDashboardMetrics() {
    const allMonitors = db.select().from(monitors).all();
    const totalMonitors = allMonitors.length;
    const activeMonitors = allMonitors.filter((m) => m.status === "active").length;

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const sevenDaysAgoIso = sevenDaysAgo.toISOString();

    const allEvents = db.select().from(changeEvents).all();
    const changesLast7Days = allEvents.filter((e) => e.detectedAt >= sevenDaysAgoIso).length;
    const criticalChanges = allEvents.filter((e) => e.severity === "critical" && e.detectedAt >= sevenDaysAgoIso).length;

    return { totalMonitors, activeMonitors, changesLast7Days, criticalChanges };
  }
}

export const storage = new DatabaseStorage();
