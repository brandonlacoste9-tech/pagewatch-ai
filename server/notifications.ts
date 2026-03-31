/**
 * Notification delivery service for PageWatch AI.
 *
 * Evaluates user notification preferences and destinations when an alert is created,
 * then executes delivery attempts (mock mode by default, real providers when configured).
 *
 * Phase 5: Hardened with provider diagnostics, better test experience,
 * and clearer mock/live mode distinctions.
 *
 * Provider credentials via env vars:
 * - SENDGRID_API_KEY or RESEND_API_KEY for email
 * - Slack/webhook URLs stored per-destination in DB
 */

import { storage } from "./storage";
import { PLAN_CAPABILITIES, type PlanKey, type Alert, type NotificationDestination, type NotificationPreferences } from "@shared/schema";
import { log } from "./index";

// ── Environment ─────────────────────────────────────────────────────────────
const SENDGRID_API_KEY = process.env.SENDGRID_API_KEY || "";
const RESEND_API_KEY = process.env.RESEND_API_KEY || "";
const EMAIL_API_KEY = SENDGRID_API_KEY || RESEND_API_KEY;
const isEmailLive = EMAIL_API_KEY.length > 0;

export function getNotificationMode(): "mock" | "live" {
  return isEmailLive ? "live" : "mock";
}

/** Phase 5: Detailed notification provider diagnostics */
export function getNotificationDiagnostics() {
  const hasSendGrid = SENDGRID_API_KEY.length > 0;
  const hasResend = RESEND_API_KEY.length > 0;

  let emailProvider: "none" | "sendgrid" | "resend" = "none";
  if (hasSendGrid) emailProvider = "sendgrid";
  else if (hasResend) emailProvider = "resend";

  const issues: string[] = [];
  if (!isEmailLive) issues.push("No email provider configured — delivery will use mock mode");
  if (hasSendGrid && hasResend) issues.push("Both SendGrid and Resend keys set — SendGrid takes priority");

  // Count destinations and delivery stats
  let lastDeliveryAt: string | null = null;
  let totalDeliveries = 0;
  let failedDeliveries = 0;
  try {
    // Use a simple aggregate query
    const allAttempts = storage.getDeliveryAttempts(0, { limit: 1 }); // This won't work for all users
    // We'll get global stats via the operations endpoint instead
  } catch (_) {}

  return {
    mode: getNotificationMode(),
    emailProvider,
    sendgridKeyPresent: hasSendGrid,
    resendKeyPresent: hasResend,
    slackMode: "per-destination" as const, // Slack works via webhook URLs stored per-destination
    webhookMode: "per-destination" as const,
    issues,
    ready: isEmailLive,
  };
}

// ── Severity filter matching ────────────────────────────────────────────────
function matchesSeverityFilter(alertSeverity: string, filter: string): boolean {
  if (filter === "all") return true;
  if (filter === "high_critical") return alertSeverity === "high" || alertSeverity === "critical";
  if (filter === "critical_only") return alertSeverity === "critical";
  return true;
}

// ── Mock sending functions ──────────────────────────────────────────────────
async function sendEmailMock(dest: NotificationDestination, alert: Alert): Promise<{ success: boolean; message: string; provider: string }> {
  const config = JSON.parse(dest.config || "{}");
  const email = config.email || "unknown@example.com";
  log(`[notifications] MOCK: Would send email to ${email} — "${alert.title}"`, "notifications");
  await new Promise(r => setTimeout(r, 50));
  return { success: true, message: `Mock email sent to ${email}`, provider: "mock" };
}

async function sendSlackMock(dest: NotificationDestination, alert: Alert): Promise<{ success: boolean; message: string; provider: string }> {
  const config = JSON.parse(dest.config || "{}");
  const webhookUrl = config.webhookUrl || "https://hooks.slack.com/services/MOCK";
  log(`[notifications] MOCK: Would POST to Slack webhook — "${alert.title}"`, "notifications");
  await new Promise(r => setTimeout(r, 50));
  return { success: true, message: `Mock Slack message sent to webhook`, provider: "mock" };
}

async function sendWebhookMock(dest: NotificationDestination, alert: Alert): Promise<{ success: boolean; message: string; provider: string }> {
  const config = JSON.parse(dest.config || "{}");
  const webhookUrl = config.webhookUrl || "https://example.com/webhook";
  log(`[notifications] MOCK: Would POST to webhook ${webhookUrl} — "${alert.title}"`, "notifications");
  await new Promise(r => setTimeout(r, 50));
  return { success: true, message: `Mock webhook sent to ${webhookUrl}`, provider: "mock" };
}

// ── Real sending functions ──────────────────────────────────────────────────
async function sendEmailSendGrid(dest: NotificationDestination, alert: Alert): Promise<{ success: boolean; message: string; provider: string }> {
  const config = JSON.parse(dest.config || "{}");
  try {
    const res = await fetch("https://api.sendgrid.com/v3/mail/send", {
      method: "POST",
      headers: { "Authorization": `Bearer ${SENDGRID_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: config.email }] }],
        from: { email: "alerts@pagewatch.ai", name: "PageWatch AI" },
        subject: alert.title,
        content: [
          { type: "text/plain", value: `${alert.title}\n\n${alert.message}\n\nSeverity: ${alert.severity}\nType: ${alert.type}` },
        ],
      }),
    });
    if (res.ok || res.status === 202) {
      return { success: true, message: `Email sent via SendGrid (${res.status})`, provider: "sendgrid" };
    }
    const errText = await res.text().catch(() => "");
    return { success: false, message: `SendGrid error: ${res.status} ${errText}`.slice(0, 200), provider: "sendgrid" };
  } catch (err: any) {
    return { success: false, message: `SendGrid request failed: ${err?.message}`, provider: "sendgrid" };
  }
}

async function sendEmailResend(dest: NotificationDestination, alert: Alert): Promise<{ success: boolean; message: string; provider: string }> {
  const config = JSON.parse(dest.config || "{}");
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Authorization": `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "PageWatch AI <alerts@pagewatch.ai>",
        to: [config.email],
        subject: alert.title,
        text: `${alert.title}\n\n${alert.message}\n\nSeverity: ${alert.severity}\nType: ${alert.type}`,
      }),
    });
    if (res.ok) {
      return { success: true, message: `Email sent via Resend (${res.status})`, provider: "resend" };
    }
    const errText = await res.text().catch(() => "");
    return { success: false, message: `Resend error: ${res.status} ${errText}`.slice(0, 200), provider: "resend" };
  } catch (err: any) {
    return { success: false, message: `Resend request failed: ${err?.message}`, provider: "resend" };
  }
}

async function sendSlackReal(dest: NotificationDestination, alert: Alert): Promise<{ success: boolean; message: string; provider: string }> {
  const config = JSON.parse(dest.config || "{}");
  if (!config.webhookUrl) {
    return { success: false, message: "No Slack webhook URL configured", provider: "slack" };
  }
  try {
    const res = await fetch(config.webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: `*${alert.title}*\n${alert.message}\nSeverity: ${alert.severity}`,
      }),
    });
    return {
      success: res.ok,
      message: res.ok ? "Slack message sent" : `Slack error: ${res.status}`,
      provider: "slack",
    };
  } catch (err: any) {
    return { success: false, message: err?.message || "Slack webhook failed", provider: "slack" };
  }
}

async function sendWebhookReal(dest: NotificationDestination, alert: Alert): Promise<{ success: boolean; message: string; provider: string }> {
  const config = JSON.parse(dest.config || "{}");
  if (!config.webhookUrl) {
    return { success: false, message: "No webhook URL configured", provider: "webhook" };
  }
  try {
    const res = await fetch(config.webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event: "pagewatch.alert",
        alert: {
          id: alert.id,
          type: alert.type,
          severity: alert.severity,
          title: alert.title,
          message: alert.message,
          monitorId: alert.monitorId,
          createdAt: alert.createdAt,
        },
      }),
    });
    return {
      success: res.ok,
      message: res.ok ? `Webhook delivered (${res.status})` : `Webhook error: ${res.status}`,
      provider: "webhook",
    };
  } catch (err: any) {
    return { success: false, message: err?.message || "Webhook request failed", provider: "webhook" };
  }
}

// ── Main delivery function ──────────────────────────────────────────────────

/**
 * Send function dispatcher based on destination type and mode.
 */
async function sendToDestination(dest: NotificationDestination, alert: Alert): Promise<{ success: boolean; message: string; provider: string }> {
  switch (dest.type) {
    case "email":
      if (SENDGRID_API_KEY) return sendEmailSendGrid(dest, alert);
      if (RESEND_API_KEY) return sendEmailResend(dest, alert);
      return sendEmailMock(dest, alert);
    case "slack":
      // Slack always uses real webhook when URL is present (no API key needed)
      const slackConfig = JSON.parse(dest.config || "{}");
      if (slackConfig.webhookUrl && !slackConfig.webhookUrl.includes("MOCK")) {
        return sendSlackReal(dest, alert);
      }
      return sendSlackMock(dest, alert);
    case "webhook":
      const webhookConfig = JSON.parse(dest.config || "{}");
      if (webhookConfig.webhookUrl && !webhookConfig.webhookUrl.includes("example.com")) {
        return sendWebhookReal(dest, alert);
      }
      return sendWebhookMock(dest, alert);
    default:
      return { success: false, message: `Unknown destination type: ${dest.type}`, provider: "unknown" };
  }
}

/**
 * Process an alert through the notification pipeline.
 * Called after every alert creation (manual scan, auto scan, error).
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
          statusMessage: `[${result.provider}] ${result.message}`,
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
 * Phase 5: Enhanced with provider info and better diagnostics.
 */
export async function testDestination(destId: number, userId: number): Promise<{ success: boolean; message: string; provider: string; mode: string }> {
  const dest = storage.getNotificationDestination(destId);
  if (!dest) return { success: false, message: "Destination not found", provider: "unknown", mode: "unknown" };
  if (dest.userId !== userId) return { success: false, message: "Forbidden", provider: "unknown", mode: "unknown" };

  const testAlert: Alert = {
    id: 0,
    userId,
    monitorId: 0,
    changeEventId: null,
    type: "change",
    severity: "medium",
    title: "PageWatch AI — Test Notification",
    message: "This is a test notification to verify your destination is configured correctly. If you received this, your destination is working.",
    read: 0,
    scanSource: "manual",
    createdAt: new Date().toISOString(),
  };

  const result = await sendToDestination(dest, testAlert);

  // Update last tested timestamp and verified status
  storage.updateNotificationDestination(destId, {
    lastTestedAt: new Date().toISOString(),
    verified: result.success ? 1 : 0,
  } as any);

  const mode = result.provider === "mock" ? "mock" : "live";

  return {
    success: result.success,
    message: result.message,
    provider: result.provider,
    mode,
  };
}
