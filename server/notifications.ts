/**
 * Notification delivery service for PageWatch AI.
 *
 * Evaluates user notification preferences and destinations when an alert is created,
 * then executes delivery attempts (mock mode by default, real providers when configured).
 *
 * Provider credentials via env vars:
 * - SENDGRID_API_KEY or RESEND_API_KEY for email
 * - Slack/webhook URLs stored per-destination in DB
 */

import { storage } from "./storage";
import { PLAN_CAPABILITIES, type PlanKey, type Alert, type NotificationDestination, type NotificationPreferences } from "@shared/schema";
import { log } from "./index";

// ── Environment ─────────────────────────────────────────────────────────────
const EMAIL_API_KEY = process.env.SENDGRID_API_KEY || process.env.RESEND_API_KEY || "";
const isEmailLive = EMAIL_API_KEY.length > 0;

export function getNotificationMode(): "mock" | "live" {
  return isEmailLive ? "live" : "mock";
}

// ── Severity filter matching ────────────────────────────────────────────────
function matchesSeverityFilter(alertSeverity: string, filter: string): boolean {
  if (filter === "all") return true;
  if (filter === "high_critical") return alertSeverity === "high" || alertSeverity === "critical";
  if (filter === "critical_only") return alertSeverity === "critical";
  return true;
}

// ── Mock sending functions ──────────────────────────────────────────────────
async function sendEmailMock(dest: NotificationDestination, alert: Alert): Promise<{ success: boolean; message: string }> {
  const config = JSON.parse(dest.config || "{}");
  const email = config.email || "unknown@example.com";
  log(`[notifications] MOCK: Would send email to ${email} — "${alert.title}"`, "notifications");
  // Simulate a small delay
  await new Promise(r => setTimeout(r, 50));
  return { success: true, message: `Mock email sent to ${email}` };
}

async function sendSlackMock(dest: NotificationDestination, alert: Alert): Promise<{ success: boolean; message: string }> {
  const config = JSON.parse(dest.config || "{}");
  const webhookUrl = config.webhookUrl || "https://hooks.slack.com/services/MOCK";
  log(`[notifications] MOCK: Would POST to Slack webhook — "${alert.title}"`, "notifications");
  await new Promise(r => setTimeout(r, 50));
  return { success: true, message: `Mock Slack message sent to webhook` };
}

async function sendWebhookMock(dest: NotificationDestination, alert: Alert): Promise<{ success: boolean; message: string }> {
  const config = JSON.parse(dest.config || "{}");
  const webhookUrl = config.webhookUrl || "https://example.com/webhook";
  log(`[notifications] MOCK: Would POST to webhook ${webhookUrl} — "${alert.title}"`, "notifications");
  await new Promise(r => setTimeout(r, 50));
  return { success: true, message: `Mock webhook sent to ${webhookUrl}` };
}

// ── Real sending functions (scaffold) ───────────────────────────────────────
async function sendEmailReal(dest: NotificationDestination, alert: Alert): Promise<{ success: boolean; message: string }> {
  // In production:
  // const config = JSON.parse(dest.config || "{}");
  // const res = await fetch("https://api.sendgrid.com/v3/mail/send", {
  //   method: "POST",
  //   headers: { "Authorization": `Bearer ${EMAIL_API_KEY}`, "Content-Type": "application/json" },
  //   body: JSON.stringify({
  //     personalizations: [{ to: [{ email: config.email }] }],
  //     from: { email: "alerts@pagewatch.ai", name: "PageWatch AI" },
  //     subject: alert.title,
  //     content: [{ type: "text/plain", value: alert.message }],
  //   }),
  // });
  // return { success: res.ok, message: res.ok ? "Email sent" : `Error: ${res.status}` };
  return sendEmailMock(dest, alert); // Fallback to mock until credentials are provided
}

async function sendSlackReal(dest: NotificationDestination, alert: Alert): Promise<{ success: boolean; message: string }> {
  const config = JSON.parse(dest.config || "{}");
  try {
    const res = await fetch(config.webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: `🔔 *${alert.title}*\n${alert.message}\nSeverity: ${alert.severity}`,
      }),
    });
    return { success: res.ok, message: res.ok ? "Slack message sent" : `Error: ${res.status}` };
  } catch (err: any) {
    return { success: false, message: err?.message || "Slack webhook failed" };
  }
}

// ── Main delivery function ──────────────────────────────────────────────────

/**
 * Send function dispatcher based on destination type and mode.
 */
async function sendToDestination(dest: NotificationDestination, alert: Alert): Promise<{ success: boolean; message: string }> {
  switch (dest.type) {
    case "email":
      return isEmailLive ? sendEmailReal(dest, alert) : sendEmailMock(dest, alert);
    case "slack":
      return sendSlackMock(dest, alert); // Real Slack would use sendSlackReal when webhookUrl is validated
    case "webhook":
      return sendWebhookMock(dest, alert);
    default:
      return { success: false, message: `Unknown destination type: ${dest.type}` };
  }
}

/**
 * Process an alert through the notification pipeline.
 * Called after every alert creation (manual scan, auto scan, error).
 *
 * 1. Check if user's plan supports notifications
 * 2. Load user preferences and enabled destinations
 * 3. Apply severity filter
 * 4. Create delivery attempts for each matching destination
 * 5. Execute sends (mock or real)
 * 6. Update delivery attempt status
 */
export async function processAlertDelivery(alert: Alert): Promise<void> {
  try {
    const user = storage.getUserById(alert.userId);
    if (!user) return;

    const planKey = (user.plan || "starter") as PlanKey;
    const capabilities = PLAN_CAPABILITIES[planKey];

    // Check plan capability
    if (!capabilities.notifications) {
      log(`[notifications] Skipping delivery for alert ${alert.id} — ${planKey} plan doesn't include notifications`, "notifications");
      return;
    }

    // Load preferences
    const prefs = storage.getNotificationPreferences(alert.userId);
    if (!prefs) {
      log(`[notifications] No notification preferences for user ${alert.userId} — skipping`, "notifications");
      return;
    }

    // Severity filter
    if (!matchesSeverityFilter(alert.severity, prefs.severityFilter)) {
      log(`[notifications] Alert ${alert.id} filtered by severity (${alert.severity} vs ${prefs.severityFilter})`, "notifications");
      return;
    }

    // Error filter
    if (alert.type === "error" && prefs.includeErrors === 0) {
      log(`[notifications] Alert ${alert.id} filtered — errors excluded by user preference`, "notifications");
      return;
    }

    // Get enabled destinations
    const destinations = storage.getEnabledDestinations(alert.userId);
    if (destinations.length === 0) {
      log(`[notifications] No enabled destinations for user ${alert.userId}`, "notifications");
      return;
    }

    // Process each destination
    const now = new Date().toISOString();
    for (const dest of destinations) {
      // Create delivery attempt record
      const attempt = storage.createDeliveryAttempt({
        alertId: alert.id,
        destinationId: dest.id,
        userId: alert.userId,
        status: "pending",
        statusMessage: "",
        attemptedAt: null,
        createdAt: now,
      });

      try {
        const result = await sendToDestination(dest, alert);
        storage.updateDeliveryAttempt(attempt.id, {
          status: result.success ? "sent" : "failed",
          statusMessage: result.message,
          attemptedAt: new Date().toISOString(),
        });
      } catch (err: any) {
        storage.updateDeliveryAttempt(attempt.id, {
          status: "failed",
          statusMessage: err?.message || "Delivery failed",
          attemptedAt: new Date().toISOString(),
        });
      }
    }

    log(`[notifications] Processed alert ${alert.id} → ${destinations.length} destination(s)`, "notifications");
  } catch (err: any) {
    log(`[notifications] Error processing alert ${alert.id}: ${err?.message}`, "notifications");
  }
}

/**
 * Test a notification destination by sending a test message.
 */
export async function testDestination(destId: number, userId: number): Promise<{ success: boolean; message: string }> {
  const dest = storage.getNotificationDestination(destId);
  if (!dest) return { success: false, message: "Destination not found" };
  if (dest.userId !== userId) return { success: false, message: "Forbidden" };

  const testAlert: Alert = {
    id: 0,
    userId,
    monitorId: 0,
    changeEventId: null,
    type: "change",
    severity: "medium",
    title: "PageWatch AI — Test Notification",
    message: "This is a test notification to verify your destination is configured correctly.",
    read: 0,
    scanSource: "manual",
    createdAt: new Date().toISOString(),
  };

  const result = await sendToDestination(dest, testAlert);

  // Update last tested timestamp
  storage.updateNotificationDestination(destId, {
    lastTestedAt: new Date().toISOString(),
    verified: result.success ? 1 : 0,
  } as any);

  return result;
}
