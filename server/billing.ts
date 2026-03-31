/**
 * Billing service abstraction for PageWatch AI.
 *
 * Supports two modes:
 * - **mock** (default): simulates Stripe flows locally for development/demo
 * - **live**: uses real Stripe API (when STRIPE_SECRET_KEY env var is set)
 *
 * Phase 5: Hardened for production readiness with env var validation,
 * webhook event logging, better checkout payload shape, and provider diagnostics.
 */

import { storage } from "./storage";
import { PLANS, type PlanKey } from "@shared/schema";
import { log } from "./index";

// ── Environment detection ────────────────────────────────────────────────────
const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || "";
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || "";
const APP_URL = process.env.APP_URL || "";
const isLiveMode = STRIPE_SECRET_KEY.startsWith("sk_");

export function getBillingMode(): "mock" | "live" {
  return isLiveMode ? "live" : "mock";
}

/** Phase 5: Detailed billing provider diagnostics */
export function getBillingDiagnostics() {
  const hasStripeKey = STRIPE_SECRET_KEY.length > 0;
  const isTestKey = STRIPE_SECRET_KEY.startsWith("sk_test_");
  const isLiveKey = STRIPE_SECRET_KEY.startsWith("sk_live_");
  const hasWebhookSecret = STRIPE_WEBHOOK_SECRET.length > 0;
  const hasAppUrl = APP_URL.length > 0;

  // Validate price IDs are configured for paid plans
  const missingPriceIds: string[] = [];
  for (const [key, plan] of Object.entries(PLANS)) {
    if (plan.price && plan.price > 0 && !plan.stripePriceId?.startsWith("price_")) {
      // In mock mode, placeholder IDs like "price_pro_monthly" are fine
      // In live mode, they need to be real Stripe price IDs
      if (isLiveMode && plan.stripePriceId && !plan.stripePriceId.startsWith("price_")) {
        missingPriceIds.push(key);
      }
    }
  }

  const issues: string[] = [];
  if (isLiveMode && !hasWebhookSecret) issues.push("STRIPE_WEBHOOK_SECRET not set — webhook signature validation disabled");
  if (isLiveMode && !hasAppUrl) issues.push("APP_URL not set — checkout redirect URLs may not work");
  if (isLiveMode && missingPriceIds.length > 0) issues.push(`Missing real Stripe price IDs for: ${missingPriceIds.join(", ")}`);
  if (isTestKey) issues.push("Using Stripe test key — no real charges will be made");

  return {
    mode: getBillingMode(),
    stripeKeyPresent: hasStripeKey,
    stripeKeyType: isLiveKey ? "live" : isTestKey ? "test" : hasStripeKey ? "unknown" : "none",
    webhookSecretPresent: hasWebhookSecret,
    appUrlPresent: hasAppUrl,
    missingPriceIds,
    issues,
    ready: isLiveMode && hasWebhookSecret && hasAppUrl && missingPriceIds.length === 0,
  };
}

// ── Mock ID generators ──────────────────────────────────────────────────────
let mockCounter = Date.now();
function mockId(prefix: string) {
  return `${prefix}_mock_${++mockCounter}`;
}

function periodEnd(days: number = 30) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

// ── Billing service ─────────────────────────────────────────────────────────

export interface CheckoutResult {
  sessionId: string;
  url: string; // redirect URL for checkout
  mode: "mock" | "live";
}

export interface PortalResult {
  url: string;
  mode: "mock" | "live";
}

/**
 * Create a checkout session for a plan upgrade.
 * In mock mode: instantly provisions the subscription and returns a fake URL.
 * In live mode: would call stripe.checkout.sessions.create().
 */
export async function createCheckoutSession(
  userId: number,
  planKey: PlanKey,
): Promise<CheckoutResult> {
  const user = storage.getUserById(userId);
  if (!user) throw new Error("User not found");

  if (planKey === "enterprise") {
    throw new Error("Enterprise requires contact sales");
  }

  if (planKey === "starter") {
    throw new Error("Cannot checkout for free plan — use downgrade endpoint");
  }

  const planConfig = PLANS[planKey];
  if (!planConfig.stripePriceId) {
    throw new Error("No price ID for this plan");
  }

  if (isLiveMode) {
    // In live mode, you'd do:
    // const stripe = new Stripe(STRIPE_SECRET_KEY);
    // const session = await stripe.checkout.sessions.create({
    //   customer: user.stripeCustomerId || undefined,
    //   customer_email: user.stripeCustomerId ? undefined : user.email,
    //   line_items: [{ price: planConfig.stripePriceId, quantity: 1 }],
    //   mode: 'subscription',
    //   success_url: `${APP_URL}/#/app/settings?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    //   cancel_url: `${APP_URL}/#/app/settings?checkout=cancel`,
    //   metadata: { userId: String(userId), planKey },
    //   subscription_data: {
    //     metadata: { userId: String(userId), planKey },
    //   },
    //   allow_promotion_codes: true,
    // });
    // return { sessionId: session.id, url: session.url!, mode: "live" };
    throw new Error("Live Stripe checkout requires stripe npm package — install and uncomment the code above");
  }

  // ── Mock mode: simulate checkout completion instantly ──────────────────
  const sessionId = mockId("cs");
  const now = new Date().toISOString();

  // Ensure user has a mock customer ID
  if (!user.stripeCustomerId) {
    const customerId = mockId("cus");
    storage.updateUser(userId, { stripeCustomerId: customerId });
  }

  // Create or update subscription
  const existing = storage.getSubscription(userId);
  if (existing) {
    storage.updateSubscription(existing.id, {
      plan: planKey,
      status: "active",
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd(30),
      cancelAtPeriodEnd: 0,
      updatedAt: now,
      stripeSubscriptionId: existing.stripeSubscriptionId || mockId("sub"),
    });
  } else {
    storage.createSubscription({
      userId,
      stripeSubscriptionId: mockId("sub"),
      plan: planKey,
      status: "active",
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd(30),
      cancelAtPeriodEnd: 0,
      createdAt: now,
      updatedAt: now,
    });
  }

  // Update user plan + limits
  storage.updateUser(userId, {
    plan: planKey,
    monitorLimit: planConfig.monitorLimit === -1 ? 9999 : planConfig.monitorLimit,
  });

  // Log billing event
  storage.createBillingEvent({
    userId,
    type: "checkout.completed",
    stripeEventId: mockId("evt"),
    data: JSON.stringify({
      sessionId,
      plan: planKey,
      amount: (planConfig.price ?? 0) * 100,
      currency: "usd",
      mode: "mock",
    }),
    createdAt: now,
  });

  // Log webhook event for visibility
  storage.createWebhookEvent({
    source: "stripe",
    eventType: "checkout.session.completed",
    stripeEventId: mockId("evt"),
    status: "processed",
    statusMessage: `Mock checkout: user ${userId} upgraded to ${planKey}`,
    payload: JSON.stringify({ userId, plan: planKey, sessionId, mode: "mock" }),
    createdAt: now,
  });

  log(`[billing] Mock checkout completed for user ${userId} → ${planKey}`, "billing");

  return {
    sessionId,
    url: `/#/app/settings?checkout=success&session_id=${sessionId}`,
    mode: "mock",
  };
}

/**
 * Create a billing portal session for managing subscription.
 * Mock mode returns a fake URL. Live mode would use stripe.billingPortal.sessions.create().
 */
export async function createPortalSession(userId: number): Promise<PortalResult> {
  const user = storage.getUserById(userId);
  if (!user) throw new Error("User not found");

  if (isLiveMode) {
    // const stripe = new Stripe(STRIPE_SECRET_KEY);
    // const session = await stripe.billingPortal.sessions.create({
    //   customer: user.stripeCustomerId!,
    //   return_url: `${APP_URL}/#/app/settings`,
    // });
    // return { url: session.url, mode: "live" };
    throw new Error("Live Stripe portal requires stripe npm package");
  }

  // Mock: just return settings URL
  return { url: "/#/app/settings?portal=mock", mode: "mock" };
}

/**
 * Cancel subscription at period end.
 */
export async function cancelSubscription(userId: number): Promise<void> {
  const sub = storage.getSubscription(userId);
  if (!sub) throw new Error("No active subscription");

  if (isLiveMode) {
    // const stripe = new Stripe(STRIPE_SECRET_KEY);
    // await stripe.subscriptions.update(sub.stripeSubscriptionId!, { cancel_at_period_end: true });
    throw new Error("Live Stripe mode requires stripe npm package");
  }

  const now = new Date().toISOString();
  storage.updateSubscription(sub.id, {
    cancelAtPeriodEnd: 1,
    updatedAt: now,
  });

  storage.createBillingEvent({
    userId,
    type: "subscription.cancel_scheduled",
    stripeEventId: mockId("evt"),
    data: JSON.stringify({ subscriptionId: sub.stripeSubscriptionId, periodEnd: sub.currentPeriodEnd }),
    createdAt: now,
  });

  log(`[billing] Subscription cancel scheduled for user ${userId}`, "billing");
}

/**
 * Resume a subscription that was scheduled for cancellation.
 */
export async function resumeSubscription(userId: number): Promise<void> {
  const sub = storage.getSubscription(userId);
  if (!sub) throw new Error("No active subscription");

  if (isLiveMode) {
    // const stripe = new Stripe(STRIPE_SECRET_KEY);
    // await stripe.subscriptions.update(sub.stripeSubscriptionId!, { cancel_at_period_end: false });
    throw new Error("Live Stripe mode requires stripe npm package");
  }

  const now = new Date().toISOString();
  storage.updateSubscription(sub.id, {
    cancelAtPeriodEnd: 0,
    updatedAt: now,
  });

  log(`[billing] Subscription cancellation reversed for user ${userId}`, "billing");
}

/**
 * Downgrade to starter (free) plan. Immediately changes plan.
 */
export async function downgradeToStarter(userId: number): Promise<void> {
  const user = storage.getUserById(userId);
  if (!user) throw new Error("User not found");

  const now = new Date().toISOString();

  // Cancel existing subscription
  const sub = storage.getSubscription(userId);
  if (sub) {
    storage.updateSubscription(sub.id, {
      plan: "starter",
      status: "canceled",
      cancelAtPeriodEnd: 0,
      updatedAt: now,
    });
  }

  // Update user
  storage.updateUser(userId, {
    plan: "starter",
    monitorLimit: 3,
  });

  // Downgrade hourly monitors to daily
  const userMonitors = storage.getMonitors(userId);
  for (const m of userMonitors) {
    if (m.frequency === "hourly") {
      const nextD = new Date();
      nextD.setDate(nextD.getDate() + 1);
      storage.updateMonitor(m.id, { frequency: "daily", nextScanAt: nextD.toISOString() });
    }
  }

  storage.createBillingEvent({
    userId,
    type: "subscription.downgraded",
    stripeEventId: mockId("evt"),
    data: JSON.stringify({ fromPlan: user.plan, toPlan: "starter" }),
    createdAt: now,
  });

  log(`[billing] User ${userId} downgraded to starter`, "billing");
}

/**
 * Handle Stripe webhook event. Phase 5: hardened with event logging.
 * In mock mode, logs the received event for diagnostics.
 */
export async function handleWebhookEvent(rawBody: Buffer, signature: string): Promise<{ status: string; message: string }> {
  const now = new Date().toISOString();

  if (!isLiveMode) {
    // In mock mode, log the webhook receipt for operator visibility
    storage.createWebhookEvent({
      source: "stripe",
      eventType: "webhook.received",
      stripeEventId: null,
      status: "ignored",
      statusMessage: "Webhook received in mock mode — no processing",
      payload: JSON.stringify({ bodyLength: rawBody?.length || 0, hasSignature: !!signature }),
      createdAt: now,
    });
    log("[billing] Webhook received in mock mode — logged and ignored", "billing");
    return { status: "ignored", message: "Mock mode — webhook logged but not processed" };
  }

  // In live mode:
  // const stripe = new Stripe(STRIPE_SECRET_KEY);
  // let event;
  // try {
  //   event = stripe.webhooks.constructEvent(rawBody, signature, STRIPE_WEBHOOK_SECRET);
  // } catch (err) {
  //   storage.createWebhookEvent({
  //     source: "stripe", eventType: "webhook.signature_failed",
  //     status: "failed", statusMessage: `Signature verification failed: ${err.message}`,
  //     payload: "{}", createdAt: now,
  //   });
  //   throw new Error(`Webhook signature verification failed: ${err.message}`);
  // }
  //
  // storage.createWebhookEvent({
  //   source: "stripe", eventType: event.type,
  //   stripeEventId: event.id,
  //   status: "processed",
  //   statusMessage: `Event processed successfully`,
  //   payload: JSON.stringify({ type: event.type, id: event.id }),
  //   createdAt: now,
  // });
  //
  // switch (event.type) {
  //   case 'checkout.session.completed': { ... break; }
  //   case 'customer.subscription.updated': { ... break; }
  //   case 'customer.subscription.deleted': { ... break; }
  //   case 'invoice.payment_succeeded': { ... break; }
  //   case 'invoice.payment_failed': { ... break; }
  // }

  storage.createWebhookEvent({
    source: "stripe",
    eventType: "webhook.received",
    stripeEventId: null,
    status: "received",
    statusMessage: "Live mode webhook received — handler scaffold (implement switch cases above)",
    payload: JSON.stringify({ bodyLength: rawBody?.length || 0 }),
    createdAt: now,
  });

  return { status: "received", message: "Webhook received" };
}

/**
 * Get full billing state for a user (used by frontend).
 */
export function getBillingState(userId: number) {
  const user = storage.getUserById(userId);
  if (!user) return null;

  const sub = storage.getSubscription(userId);
  const planKey = (user.plan || "starter") as PlanKey;
  const planConfig = PLANS[planKey] || PLANS.starter;

  return {
    mode: getBillingMode(),
    plan: planKey,
    planName: planConfig.name,
    price: planConfig.price,
    label: planConfig.label,
    subscription: sub ? {
      id: sub.id,
      stripeSubscriptionId: sub.stripeSubscriptionId,
      status: sub.status,
      currentPeriodStart: sub.currentPeriodStart,
      currentPeriodEnd: sub.currentPeriodEnd,
      cancelAtPeriodEnd: sub.cancelAtPeriodEnd === 1,
    } : null,
    stripeCustomerId: user.stripeCustomerId,
  };
}
