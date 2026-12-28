import { afterEach, describe, expect, it } from "vitest";

import {
  getConfiguredStripeMode,
  getStripeSecret,
  getStripeTestSecret,
  getStripeWebhookSecret,
  isLiveStripeRuntimeReady,
  isStripeCheckoutConfigured,
  stripeCheckoutEnvironment,
} from "./test-mode";

const originalSecret = process.env.STRIPE_SECRET_KEY;
const originalWebhook = process.env.STRIPE_WEBHOOK_SECRET;
const originalMode = process.env.BITS_STRIPE_MODE;
const originalAllowLive = process.env.BITS_STRIPE_ALLOW_LIVE;

afterEach(() => {
  process.env.STRIPE_SECRET_KEY = originalSecret;
  process.env.STRIPE_WEBHOOK_SECRET = originalWebhook;
  process.env.BITS_STRIPE_MODE = originalMode;
  process.env.BITS_STRIPE_ALLOW_LIVE = originalAllowLive;
});

describe("Stripe runtime configuration", () => {
  it("defaults to sandbox and rejects live and placeholder secret keys", () => {
    delete process.env.BITS_STRIPE_MODE;
    process.env.STRIPE_SECRET_KEY = "sk_live_example_live_secret_key";
    expect(getConfiguredStripeMode()).toBe("test");
    expect(getStripeTestSecret()).toBeNull();
    expect(getStripeSecret()).toBeNull();
    process.env.STRIPE_SECRET_KEY = "sk_test_...";
    expect(getStripeTestSecret()).toBeNull();
  });

  it("accepts a matching sandbox key and keeps live mode closed", () => {
    process.env.BITS_STRIPE_MODE = "test";
    process.env.BITS_STRIPE_ALLOW_LIVE = "1";
    process.env.STRIPE_SECRET_KEY = "sk_test_12345678901234567890";
    expect(getStripeSecret()).toBe("sk_test_12345678901234567890");
    expect(isStripeCheckoutConfigured()).toBe(true);
    expect(isLiveStripeRuntimeReady()).toBe(false);
    expect(stripeCheckoutEnvironment()).toBe("BITS_TEST");
  });

  it("refuses mixed credentials and live mode without the allow flag", () => {
    process.env.BITS_STRIPE_MODE = "live";
    process.env.STRIPE_SECRET_KEY = "sk_live_12345678901234567890";
    delete process.env.BITS_STRIPE_ALLOW_LIVE;
    expect(getStripeSecret()).toBeNull();
    expect(isLiveStripeRuntimeReady()).toBe(false);

    process.env.BITS_STRIPE_ALLOW_LIVE = "1";
    process.env.STRIPE_SECRET_KEY = "sk_test_12345678901234567890";
    expect(getStripeSecret()).toBeNull();

    process.env.STRIPE_SECRET_KEY = "sk_live_12345678901234567890";
    expect(getStripeSecret()).toBe("sk_live_12345678901234567890");
    expect(isLiveStripeRuntimeReady()).toBe(true);
    expect(stripeCheckoutEnvironment()).toBe("BITS_LIVE");
    expect(getStripeTestSecret()).toBeNull();
  });

  it("accepts only a non-placeholder whsec_ webhook secret", () => {
    process.env.STRIPE_WEBHOOK_SECRET = "";
    expect(getStripeWebhookSecret()).toBeNull();
    process.env.STRIPE_WEBHOOK_SECRET = "not-a-secret";
    expect(getStripeWebhookSecret()).toBeNull();
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_placeholder";
    expect(getStripeWebhookSecret()).toBeNull();
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_...";
    expect(getStripeWebhookSecret()).toBeNull();
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_bits_local_webhook_secret";
    expect(getStripeWebhookSecret()).toBe(
      "whsec_test_bits_local_webhook_secret",
    );
  });
});
