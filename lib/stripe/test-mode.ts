export type StripeRuntimeMode = "test" | "live";

type EnvMap = Record<string, string | undefined>;

function read(env: EnvMap, name: string) {
  return env[name]?.trim() ?? "";
}

function isPlaceholderSecret(value: string) {
  return (
    value.length <= 20 ||
    value.includes("...") ||
    value.includes("…") ||
    /placeholder|changeme|your_secret|xxxx/i.test(value)
  );
}

/**
 * Default is sandbox. Live mode is opt-in and still requires
 * BITS_STRIPE_ALLOW_LIVE=1 plus a matching sk_live_ secret.
 */
export function getConfiguredStripeMode(
  env: EnvMap = process.env,
): StripeRuntimeMode {
  return read(env, "BITS_STRIPE_MODE").toLowerCase() === "live" ? "live" : "test";
}

export function isLiveStripeAllowed(env: EnvMap = process.env) {
  return read(env, "BITS_STRIPE_ALLOW_LIVE") === "1";
}

export function stripeCheckoutEnvironment(env: EnvMap = process.env) {
  return getConfiguredStripeMode(env) === "live" ? "BITS_LIVE" : "BITS_TEST";
}

export function stripeCheckoutSessionIdPattern(env: EnvMap = process.env) {
  return getConfiguredStripeMode(env) === "live"
    ? /^cs_live_[A-Za-z0-9_]+$/
    : /^cs_test_[A-Za-z0-9_]+$/;
}

export function expectedStripeLivemode(env: EnvMap = process.env) {
  return getConfiguredStripeMode(env) === "live";
}

function secretMatchesMode(key: string, mode: StripeRuntimeMode) {
  if (isPlaceholderSecret(key)) return false;
  return mode === "live" ? key.startsWith("sk_live_") : key.startsWith("sk_test_");
}

/**
 * Returns the Stripe secret only when mode, allow-live flag, and key prefix
 * all agree. Mixed test/live credentials fail closed.
 */
export function getStripeSecret(env: EnvMap = process.env) {
  const mode = getConfiguredStripeMode(env);
  const key = read(env, "STRIPE_SECRET_KEY");
  if (!secretMatchesMode(key, mode)) return null;
  if (mode === "live" && !isLiveStripeAllowed(env)) return null;
  return key;
}

/** Sandbox-only helper kept for existing callers. Live keys return null. */
export function getStripeTestSecret(env: EnvMap = process.env) {
  if (getConfiguredStripeMode(env) !== "test") return null;
  return getStripeSecret(env);
}

export function isStripeCheckoutConfigured(env: EnvMap = process.env) {
  return Boolean(getStripeSecret(env));
}

export function isStripeTestModeConfigured(env: EnvMap = process.env) {
  return getConfiguredStripeMode(env) === "test" && isStripeCheckoutConfigured(env);
}

export function isLiveStripeRuntimeReady(env: EnvMap = process.env) {
  return getConfiguredStripeMode(env) === "live" && isStripeCheckoutConfigured(env);
}

/**
 * Dashboard endpoint secrets and Stripe CLI secrets are different values.
 * Both must start with whsec_ and must not be placeholders.
 */
export function getStripeWebhookSecret(env: EnvMap = process.env) {
  const secret = read(env, "STRIPE_WEBHOOK_SECRET");
  if (!secret.startsWith("whsec_") || isPlaceholderSecret(secret)) {
    return null;
  }
  return secret;
}
