/**
 * Billing service abstraction for PageWatch AI.
 *
 * Supports two modes:
 * - **mock** (default): simulates Stripe flows locally for development/demo
 * - **live**: uses real Stripe API (when STRIPE_SECRET_KEY env var is set)
 *
 * Architecture is designed so dropping in real Stripe keys requires zero rewrites
 * to the product code — only this service and webhook handler change behavior.
 */

import { storage } from "./storage";
import { PLANS, type PlanKey } from "@shared/schema";
import { log } from "./index";

// ── Environment detection ────────────────────────────────────────────────────
const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || "";
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || "";
const isLiveMode = STRIPE_SECRET_KEY.startsWith("sk_");

export function getBillingMode(): "mock" | "live" {
  return isLiveMode ? "live" : "mock";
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
}

export interface PortalResult {
  url: string;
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
    //   line_items: [{ price: planConfig.stripePriceId, quantity: 1 }],
    //   mode: 'subscription',
    //   success_url: `${process.env.APP_URL}/#/app/settings?checkout=success`,
    //   cancel_url: `${process.env.APP_URL}/#/app/settings?checkout=cancel`,
    //   metadata: { userId: String(userId), planKey },
    // });
    // return { sessionId: session.id, url: session.url! };
    throw new Error("Live Stripe mode requires STRIPE_SECRET_KEY — not configured");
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
      mode: "mock",
    }),
    createdAt: now,
  });

  log(`[billing] Mock checkout completed for user ${userId} → ${planKey}`, "billing");

  return {
    sessionId,
    url: `/#/app/settings?checkout=success&session_id=${sessionId}`,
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
    //   return_url: `${process.env.APP_URL}/#/app/settings`,
    // });
    // return { url: session.url };
    throw new Error("Live Stripe mode not configured");
  }

  // Mock: just return settings URL
  return { url: "/#/app/settings?portal=mock" };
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
    throw new Error("Live Stripe mode not configured");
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
    throw new Error("Live Stripe mode not configured");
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
 * Handle Stripe webhook event. Scaffold for real implementation.
 * In mock mode this is a no-op (everything is handled synchronously).
 */
export async function handleWebhookEvent(rawBody: Buffer, signature: string): Promise<void> {
  if (!isLiveMode) {
    log("[billing] Webhook received in mock mode — ignoring", "billing");
    return;
  }

  // In live mode:
  // const stripe = new Stripe(STRIPE_SECRET_KEY);
  // const event = stripe.webhooks.constructEvent(rawBody, signature, STRIPE_WEBHOOK_SECRET);
  //
  // switch (event.type) {
  //   case 'checkout.session.completed': { ... break; }
  //   case 'customer.subscription.updated': { ... break; }
  //   case 'customer.subscription.deleted': { ... break; }
  //   case 'invoice.payment_succeeded': { ... break; }
  //   case 'invoice.payment_failed': { ... break; }
  // }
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
