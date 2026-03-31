import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// ── Environment variable checklist (Phase 5) ─────────────────────────────────
export const ENV_VAR_CHECKLIST = [
  { key: "STRIPE_SECRET_KEY", label: "Stripe secret key", description: "Enables live billing (must start with sk_)", required: "billing" },
  { key: "STRIPE_WEBHOOK_SECRET", label: "Stripe webhook secret", description: "Validates webhook signatures", required: "billing" },
  { key: "SENDGRID_API_KEY", label: "SendGrid API key", description: "Enables email delivery via SendGrid", required: "email" },
  { key: "RESEND_API_KEY", label: "Resend API key", description: "Alternative: email delivery via Resend", required: "email" },
  { key: "APP_URL", label: "Application URL", description: "Public URL for email links and redirects", required: "production" },
  { key: "SESSION_SECRET", label: "Session secret", description: "Secret key for session encryption", required: "production" },
] as const;

// ── Users ─────────────────────────────────────────────────────────────────────
export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull().default(""),
  plan: text("plan").notNull().default("starter"), // starter|pro|agency|enterprise
  monitorLimit: integer("monitor_limit").notNull().default(3),
  onboardingCompleted: integer("onboarding_completed").notNull().default(0), // 0|1
  stripeCustomerId: text("stripe_customer_id"), // Phase 4: Stripe customer ID
  createdAt: text("created_at").notNull(),
});

export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  plan: true,
  monitorLimit: true,
  onboardingCompleted: true,
  stripeCustomerId: true,
});

export const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export const registerSchema = loginSchema.extend({
  name: z.string().min(1, "Name is required"),
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// ── Subscriptions (Phase 4) ──────────────────────────────────────────────────
export const subscriptions = sqliteTable("subscriptions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  stripeSubscriptionId: text("stripe_subscription_id"), // null in dev/mock mode
  plan: text("plan").notNull().default("starter"), // starter|pro|agency|enterprise
  status: text("status").notNull().default("active"), // active|trialing|past_due|canceled|incomplete
  currentPeriodStart: text("current_period_start").notNull(),
  currentPeriodEnd: text("current_period_end").notNull(),
  cancelAtPeriodEnd: integer("cancel_at_period_end").notNull().default(0), // 0|1
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const insertSubscriptionSchema = createInsertSchema(subscriptions).omit({
  id: true,
});

export type InsertSubscription = z.infer<typeof insertSubscriptionSchema>;
export type Subscription = typeof subscriptions.$inferSelect;

// ── Billing Events (Phase 4) ─────────────────────────────────────────────────
export const billingEvents = sqliteTable("billing_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  type: text("type").notNull(), // checkout.completed|subscription.updated|subscription.canceled|payment.succeeded|payment.failed
  stripeEventId: text("stripe_event_id"), // null in dev mode
  data: text("data").notNull().default("{}"), // JSON payload
  createdAt: text("created_at").notNull(),
});

export const insertBillingEventSchema = createInsertSchema(billingEvents).omit({
  id: true,
});

export type InsertBillingEvent = z.infer<typeof insertBillingEventSchema>;
export type BillingEvent = typeof billingEvents.$inferSelect;

// ── Notification Destinations (Phase 4) ──────────────────────────────────────
export const notificationDestinations = sqliteTable("notification_destinations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  type: text("type").notNull(), // email|slack|webhook
  name: text("name").notNull(), // user-friendly name e.g. "Team Slack", "My email"
  config: text("config").notNull().default("{}"), // JSON: { email, webhookUrl, slackWebhookUrl, etc }
  enabled: integer("enabled").notNull().default(1), // 0|1
  verified: integer("verified").notNull().default(0), // 0|1 — for email verification
  lastTestedAt: text("last_tested_at"),
  createdAt: text("created_at").notNull(),
});

export const insertNotificationDestinationSchema = createInsertSchema(notificationDestinations).omit({
  id: true,
  lastTestedAt: true,
});

export type InsertNotificationDestination = z.infer<typeof insertNotificationDestinationSchema>;
export type NotificationDestination = typeof notificationDestinations.$inferSelect;

// ── Notification Preferences (Phase 4) ───────────────────────────────────────
export const notificationPreferences = sqliteTable("notification_preferences", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull().unique(),
  severityFilter: text("severity_filter").notNull().default("all"), // all|high_critical|critical_only
  includeErrors: integer("include_errors").notNull().default(1), // 0|1
  deliveryMode: text("delivery_mode").notNull().default("immediate"), // immediate|digest
  digestFrequency: text("digest_frequency").default("daily"), // hourly|daily|weekly (for digest mode)
  quietHoursEnabled: integer("quiet_hours_enabled").notNull().default(0), // 0|1
  quietHoursStart: text("quiet_hours_start").default("22:00"),
  quietHoursEnd: text("quiet_hours_end").default("08:00"),
  updatedAt: text("updated_at").notNull(),
});

export const insertNotificationPreferencesSchema = createInsertSchema(notificationPreferences).omit({
  id: true,
});

export type InsertNotificationPreferences = z.infer<typeof insertNotificationPreferencesSchema>;
export type NotificationPreferences = typeof notificationPreferences.$inferSelect;

// ── Delivery Attempts (Phase 4) ──────────────────────────────────────────────
export const deliveryAttempts = sqliteTable("delivery_attempts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  alertId: integer("alert_id").notNull(),
  destinationId: integer("destination_id").notNull(),
  userId: integer("user_id").notNull(),
  status: text("status").notNull().default("pending"), // pending|sent|failed|skipped
  statusMessage: text("status_message").default(""),
  attemptedAt: text("attempted_at"),
  createdAt: text("created_at").notNull(),
});

export const insertDeliveryAttemptSchema = createInsertSchema(deliveryAttempts).omit({
  id: true,
});

export type InsertDeliveryAttempt = z.infer<typeof insertDeliveryAttemptSchema>;
export type DeliveryAttempt = typeof deliveryAttempts.$inferSelect;

// ── Monitors ──────────────────────────────────────────────────────────────────
export const monitors = sqliteTable("monitors", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull().default(1),
  name: text("name").notNull(),
  url: text("url").notNull(),
  type: text("type").notNull(), // pricing|landing|product|legal|competitor
  frequency: text("frequency").notNull().default("daily"), // hourly|daily|weekly
  status: text("status").notNull().default("active"), // active|paused|error|scanning
  lastCheckedAt: text("last_checked_at"),
  nextScanAt: text("next_scan_at"), // Phase 3: computed next scan time
  tags: text("tags").notNull().default("[]"), // JSON string array
  notes: text("notes").default(""),
  createdAt: text("created_at").notNull(),
});

export const insertMonitorSchema = createInsertSchema(monitors).omit({
  id: true,
  createdAt: true,
  lastCheckedAt: true,
  nextScanAt: true,
  userId: true,
});

export type InsertMonitor = z.infer<typeof insertMonitorSchema>;
export type Monitor = typeof monitors.$inferSelect;

// ── Page Snapshots ────────────────────────────────────────────────────────────
export const pageSnapshots = sqliteTable("page_snapshots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  monitorId: integer("monitor_id").notNull(),
  capturedAt: text("captured_at").notNull(),
  contentHash: text("content_hash").notNull(),
  textContent: text("text_content").notNull().default(""),
  wordCount: integer("word_count").notNull().default(0),
  statusCode: integer("status_code").default(200),
  fetchError: text("fetch_error").default(""),
});

export const insertPageSnapshotSchema = createInsertSchema(pageSnapshots).omit({
  id: true,
});

export type InsertPageSnapshot = z.infer<typeof insertPageSnapshotSchema>;
export type PageSnapshot = typeof pageSnapshots.$inferSelect;

// ── Change Events ─────────────────────────────────────────────────────────────
export const changeEvents = sqliteTable("change_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  monitorId: integer("monitor_id").notNull(),
  detectedAt: text("detected_at").notNull(),
  severity: text("severity").notNull(), // low|medium|high|critical
  changeType: text("change_type").notNull(), // pricing|copy|cta|legal|layout|product|removal|addition|structure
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
  action: text("action").notNull(), // scan|created|updated|paused|resumed|deleted|baseline|auto_scan
  createdAt: text("created_at").notNull(),
  details: text("details").default(""),
  scanSource: text("scan_source").default("manual"), // manual|automatic
});

export const insertActivityLogSchema = createInsertSchema(activityLogs).omit({
  id: true,
});

export type InsertActivityLog = z.infer<typeof insertActivityLogSchema>;
export type ActivityLog = typeof activityLogs.$inferSelect;

// ── Alerts ────────────────────────────────────────────────────────────────────
export const alerts = sqliteTable("alerts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  monitorId: integer("monitor_id").notNull(),
  changeEventId: integer("change_event_id"), // null for scan-error alerts
  type: text("type").notNull(), // change|error
  severity: text("severity").notNull(), // low|medium|high|critical
  title: text("title").notNull(),
  message: text("message").notNull().default(""),
  read: integer("read").notNull().default(0), // 0|1
  scanSource: text("scan_source").default("manual"), // manual|automatic
  createdAt: text("created_at").notNull(),
});

export const insertAlertSchema = createInsertSchema(alerts).omit({
  id: true,
});

export type InsertAlert = z.infer<typeof insertAlertSchema>;
export type Alert = typeof alerts.$inferSelect;

// ── Webhook Events (Phase 5) ─────────────────────────────────────────────────
export const webhookEvents = sqliteTable("webhook_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  source: text("source").notNull(), // stripe|sendgrid|manual
  eventType: text("event_type").notNull(), // e.g. checkout.session.completed
  stripeEventId: text("stripe_event_id"), // null in mock mode
  status: text("status").notNull().default("received"), // received|processed|failed|ignored
  statusMessage: text("status_message").default(""),
  payload: text("payload").notNull().default("{}"), // JSON payload summary
  createdAt: text("created_at").notNull(),
});

export const insertWebhookEventSchema = createInsertSchema(webhookEvents).omit({
  id: true,
});

export type InsertWebhookEvent = z.infer<typeof insertWebhookEventSchema>;
export type WebhookEvent = typeof webhookEvents.$inferSelect;

// ── Plan Definitions (static) ─────────────────────────────────────────────────
export const PLANS = {
  starter: { name: "Starter", price: 0, monitorLimit: 3, scanFrequency: "daily", label: "Free", stripePriceId: null },
  pro: { name: "Pro", price: 49, monitorLimit: 25, scanFrequency: "hourly", label: "$49/mo", stripePriceId: "price_pro_monthly" },
  agency: { name: "Agency", price: 149, monitorLimit: 100, scanFrequency: "hourly", label: "$149/mo", stripePriceId: "price_agency_monthly" },
  enterprise: { name: "Enterprise", price: null, monitorLimit: -1, scanFrequency: "real-time", label: "Custom", stripePriceId: null },
} as const;

export type PlanKey = keyof typeof PLANS;

// ── Plan features for billing UI ─────────────────────────────────────────────
export const PLAN_FEATURES: Record<PlanKey, string[]> = {
  starter: ["3 monitors", "Daily scans", "7-day history", "In-app alerts only"],
  pro: ["25 monitors", "Hourly scans", "90-day history", "Email & Slack notifications", "API access"],
  agency: ["100 monitors", "Hourly scans", "Unlimited history", "All notification channels", "Team collaboration", "Priority support"],
  enterprise: ["Unlimited monitors", "Real-time scans", "Dedicated infra", "SSO / SAML", "SLA guarantee", "Custom integrations"],
};

// ── Feature gating by plan ──────────────────────────────────────────────────
export const PLAN_CAPABILITIES: Record<PlanKey, { notifications: boolean; webhooks: boolean; apiAccess: boolean }> = {
  starter: { notifications: false, webhooks: false, apiAccess: false },
  pro: { notifications: true, webhooks: true, apiAccess: true },
  agency: { notifications: true, webhooks: true, apiAccess: true },
  enterprise: { notifications: true, webhooks: true, apiAccess: true },
};

// ── Allowed frequencies per plan ──────────────────────────────────────────────
export const PLAN_ALLOWED_FREQUENCIES: Record<PlanKey, string[]> = {
  starter: ["daily"],
  pro: ["hourly", "daily"],
  agency: ["hourly", "daily"],
  enterprise: ["hourly", "daily"],
};
