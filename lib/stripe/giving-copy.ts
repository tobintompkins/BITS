import {
  getConfiguredStripeMode,
  isStripeCheckoutConfigured,
} from "@/lib/stripe/test-mode";

export function stripeGivingIsLive() {
  return getConfiguredStripeMode() === "live" && isStripeCheckoutConfigured();
}

export function stripeGivingBanner() {
  if (stripeGivingIsLive()) {
    return {
      title: "Secure online giving",
      body: "Gifts are processed by Stripe. BITS does not store card or bank account numbers. Completed gifts are recorded on the church giving record.",
    };
  }
  return {
    title: "Stripe sandbox test mode",
    body: "This page is for testing only. No real donation will be charged or deposited. A guest gift is not connected to an earlier donor record, and a Stripe receipt does not add it to an account.",
  };
}

export function stripeCheckoutPausedCopy() {
  if (getConfiguredStripeMode() === "live") {
    return "The giving form is ready, but live Stripe checkout is not fully configured. The rest of BITS continues to work normally.";
  }
  return "The giving form is ready, but a complete Stripe sandbox secret key has not been saved. The rest of BITS continues to work normally.";
}

export function stripeCheckoutButtonLabel() {
  return stripeGivingIsLive()
    ? "Continue to Stripe Checkout"
    : "Continue to Stripe Test Checkout";
}

export function stripeCheckoutCancelledCopy() {
  return stripeGivingIsLive()
    ? "Checkout was cancelled. No payment was made."
    : "Test checkout was cancelled. No payment was made.";
}
