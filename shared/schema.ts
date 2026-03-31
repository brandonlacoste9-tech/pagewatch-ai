import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// ── Monitors ──────────────────────────────────────────────────────────────────
export const monitors = sqliteTable("monitors", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  url: text("url").notNull(),
  type: text("type").notNull(), // pricing|landing|product|legal|competitor
  frequency: text("frequency").notNull().default("daily"), // hourly|daily|weekly
  status: text("status").notNull().default("active"), // active|paused|error
  lastCheckedAt: text("last_checked_at"),
  tags: text("tags").notNull().default("[]"), // JSON string array
  notes: text("notes").default(""),
  createdAt: text("created_at").notNull(),
});

export const insertMonitorSchema = createInsertSchema(monitors).omit({
  id: true,
  createdAt: true,
  lastCheckedAt: true,
});

export type InsertMonitor = z.infer<typeof insertMonitorSchema>;
export type Monitor = typeof monitors.$inferSelect;

// ── Change Events ─────────────────────────────────────────────────────────────
export const changeEvents = sqliteTable("change_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  monitorId: integer("monitor_id").notNull(),
  detectedAt: text("detected_at").notNull(),
  severity: text("severity").notNull(), // low|medium|high|critical
  changeType: text("change_type").notNull(), // pricing|copy|cta|legal|layout|product|removal|addition
  beforeText: text("before_text").notNull().default(""),
  afterText: text("after_text").notNull().default(""),
  aiSummary: text("ai_summary").notNull().default(""),
  businessImpact: text("business_impact").notNull().default(""),
  screenshotBefore: text("screenshot_before").default(""),
  screenshotAfter: text("screenshot_after").default(""),
});

export const insertChangeEventSchema = createInsertSchema(changeEvents).omit({
  id: true,
});

export type InsertChangeEvent = z.infer<typeof insertChangeEventSchema>;
export type ChangeEvent = typeof changeEvents.$inferSelect;

// ── Activity Logs ─────────────────────────────────────────────────────────────
export const activityLogs = sqliteTable("activity_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  monitorId: integer("monitor_id").notNull(),
  action: text("action").notNull(), // scan|created|updated|paused|resumed|deleted
  createdAt: text("created_at").notNull(),
  details: text("details").default(""),
});

export const insertActivityLogSchema = createInsertSchema(activityLogs).omit({
  id: true,
});

export type InsertActivityLog = z.infer<typeof insertActivityLogSchema>;
export type ActivityLog = typeof activityLogs.$inferSelect;
