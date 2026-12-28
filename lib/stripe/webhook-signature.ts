import Stripe from "stripe";

import {
  expectedStripeLivemode,
  getStripeSecret,
  getStripeWebhookSecret,
} from "@/lib/stripe/test-mode";

/**
 * Official Stripe SDK verification. The API key is unused for constructEvent.
 * A dummy key matching the configured mode is used only when checkout is not
 * configured, so signature checks cannot silently switch modes.
 */
export function createStripeSdk() {
  const fallback = expectedStripeLivemode()
    ? "sk_live_unused_for_webhook_verification"
    : "sk_test_unused_for_webhook_verification";
  return new Stripe(getStripeSecret() ?? fallback);
}

export function verifyStripeWebhookSignature(rawBody: string, signature: string) {
  const webhookSecret = getStripeWebhookSecret();
  if (!webhookSecret) {
    return { ok: false as const, errorCode: "WEBHOOK_SECRET_MISSING" };
  }
  if (!signature.trim()) {
    return { ok: false as const, errorCode: "INVALID_SIGNATURE" };
  }

  try {
    const stripe = createStripeSdk();
    const event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    return { ok: true as const, event };
  } catch {
    return { ok: false as const, errorCode: "INVALID_SIGNATURE" };
  }
}
