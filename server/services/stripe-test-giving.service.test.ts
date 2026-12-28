import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findPrimaryOrganization: vi.fn(),
  donationFindUnique: vi.fn(),
  donationCreate: vi.fn(),
  donorFindFirst: vi.fn(),
  offeringTypeFindFirst: vi.fn(),
  offeringTypeCreate: vi.fn(),
  offeringTypeUpdate: vi.fn(),
}));

vi.mock("@/server/repositories/organization.repository", () => ({
  findPrimaryOrganization: mocks.findPrimaryOrganization,
}));

vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    donation: {
      findUnique: mocks.donationFindUnique,
      create: mocks.donationCreate,
    },
    donor: { findFirst: mocks.donorFindFirst },
    offeringType: {
      findFirst: mocks.offeringTypeFindFirst,
      create: mocks.offeringTypeCreate,
      update: mocks.offeringTypeUpdate,
    },
  },
}));

import {
  isStripeFundBlockedForNewCheckout,
  persistStripeTestDonation,
  StripeCheckoutOwnershipError,
  validateStripeTestCheckoutSession,
} from "./stripe-test-giving.service";

const ORG_ID = "00000000-0000-4000-8000-00000000a001";
const OTHER_ORG = "00000000-0000-4000-8000-00000000a002";

function paidCheckout() {
  return {
    id: "cs_test_abc123",
    livemode: false,
    created: 1_700_000_000,
    amount_total: 2500,
    currency: "usd",
    payment_status: "paid",
    payment_intent: "pi_test_1",
    customer_details: { email: "Donor@Example.com", name: "Test Donor" },
    metadata: { environment: "BITS_TEST", fund: "Tithes" },
  };
}

const originalMode = process.env.BITS_STRIPE_MODE;
const originalAllowLive = process.env.BITS_STRIPE_ALLOW_LIVE;
const originalSecret = process.env.STRIPE_SECRET_KEY;

afterEach(() => {
  process.env.BITS_STRIPE_MODE = originalMode;
  process.env.BITS_STRIPE_ALLOW_LIVE = originalAllowLive;
  process.env.STRIPE_SECRET_KEY = originalSecret;
});

describe("validateStripeTestCheckoutSession", () => {
  beforeEach(() => {
    process.env.BITS_STRIPE_MODE = "test";
    delete process.env.BITS_STRIPE_ALLOW_LIVE;
  });

  it("rejects unpaid, non-USD, zero, live, and non-test sessions", () => {
    expect(
      validateStripeTestCheckoutSession({
        ...paidCheckout(),
        payment_status: "unpaid",
      }).ok,
    ).toBe(false);
    expect(
      validateStripeTestCheckoutSession({
        ...paidCheckout(),
        currency: "eur",
      }),
    ).toEqual({ ok: false, errorCode: "INVALID_CURRENCY" });
    expect(
      validateStripeTestCheckoutSession({
        ...paidCheckout(),
        amount_total: 0,
      }),
    ).toEqual({ ok: false, errorCode: "INVALID_AMOUNT" });
    expect(
      validateStripeTestCheckoutSession({
        ...paidCheckout(),
        livemode: true,
      }),
    ).toEqual({ ok: false, errorCode: "LIVE_MODE_REJECTED" });
    expect(
      validateStripeTestCheckoutSession({
        ...paidCheckout(),
        metadata: { fund: "Tithes" },
      }),
    ).toEqual({ ok: false, errorCode: "MISSING_TEST_ENVIRONMENT" });
  });

  it("accepts a paid live session only in live mode", () => {
    process.env.BITS_STRIPE_MODE = "live";
    process.env.BITS_STRIPE_ALLOW_LIVE = "1";
    process.env.STRIPE_SECRET_KEY = "sk_live_12345678901234567890";
    expect(
      validateStripeTestCheckoutSession({
        ...paidCheckout(),
        id: "cs_live_abc123",
        livemode: true,
        metadata: { environment: "BITS_LIVE", fund: "Tithes" },
      }).ok,
    ).toBe(true);
    expect(
      validateStripeTestCheckoutSession(paidCheckout()),
    ).toEqual({ ok: false, errorCode: "INVALID_SESSION_ID" });
  });
});

describe("persistStripeTestDonation", () => {
  beforeEach(() => {
    process.env.BITS_STRIPE_MODE = "test";
    delete process.env.BITS_STRIPE_ALLOW_LIVE;
    vi.clearAllMocks();
    mocks.offeringTypeFindFirst.mockResolvedValue(null);
    mocks.offeringTypeCreate.mockResolvedValue({
      id: "fund-1",
      name: "Tithes",
      code: "STRIPE_TITHES",
      active: true,
      onlineGivingEnabled: true,
    });
    mocks.offeringTypeUpdate.mockRejectedValue(
      new Error("existing offering types must not be overwritten"),
    );
    mocks.donorFindFirst.mockResolvedValue(null);
    mocks.donationFindUnique.mockResolvedValue(null);
    mocks.donationCreate.mockResolvedValue({
      id: "don-1",
      organizationId: ORG_ID,
      stripeCheckoutSessionId: "cs_test_abc123",
      isTest: true,
      allocations: [],
    });
  });

  it("stores a test donation once and does not match a donor by email", async () => {
    const validated = validateStripeTestCheckoutSession(paidCheckout());
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    const first = await persistStripeTestDonation(validated.checkout, ORG_ID);
    expect(first.alreadyRecorded).toBe(false);
    expect(first.donation.isTest).toBe(true);
    expect(mocks.donorFindFirst).not.toHaveBeenCalled();
    expect(mocks.donationCreate.mock.calls[0]?.[0].data).toMatchObject({
      organizationId: ORG_ID,
      isTest: true,
      stripeCheckoutSessionId: "cs_test_abc123",
    });
    expect(JSON.stringify(mocks.donationCreate.mock.calls[0]?.[0])).not.toMatch(
      /whsec_|sk_test_|card number|raw payload|4242/i,
    );

    mocks.donationFindUnique.mockResolvedValue(first.donation);
    const second = await persistStripeTestDonation(validated.checkout, ORG_ID);
    expect(second.alreadyRecorded).toBe(true);
    expect(mocks.donationCreate).toHaveBeenCalledTimes(1);
    expect(mocks.offeringTypeCreate).toHaveBeenCalledTimes(1);
    expect(mocks.offeringTypeUpdate).not.toHaveBeenCalled();
  });

  it("uses the unique checkout session constraint when two writers race", async () => {
    const validated = validateStripeTestCheckoutSession(paidCheckout());
    if (!validated.ok) return;
    const existing = {
      id: "don-1",
      organizationId: ORG_ID,
      stripeCheckoutSessionId: "cs_test_abc123",
      isTest: true,
      allocations: [],
    };
    mocks.donationFindUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(existing);
    mocks.donationCreate.mockRejectedValueOnce({ code: "P2002" });

    const result = await persistStripeTestDonation(validated.checkout, ORG_ID);
    expect(result).toEqual({ donation: existing, alreadyRecorded: true });
  });

  it("settles an already-created checkout against an inactive fund without renaming or reactivating it", async () => {
    const validated = validateStripeTestCheckoutSession(paidCheckout());
    if (!validated.ok) return;
    mocks.offeringTypeFindFirst.mockResolvedValue({
      id: "fund-1",
      name: "Tithes",
      code: "STRIPE_TITHES",
      active: false,
      onlineGivingEnabled: false,
    });

    const recorded = await persistStripeTestDonation(validated.checkout, ORG_ID);
    expect(recorded.alreadyRecorded).toBe(false);
    expect(mocks.offeringTypeCreate).not.toHaveBeenCalled();
    expect(mocks.offeringTypeUpdate).not.toHaveBeenCalled();
    expect(mocks.donationCreate.mock.calls[0]?.[0].data.allocations.create).toMatchObject({
      offeringTypeId: "fund-1",
    });
    expect(mocks.donationCreate.mock.calls[0]?.[0].data.note).toContain(
      "staff review",
    );
  });

  it("does not record a paid session onto a different church", async () => {
    const validated = validateStripeTestCheckoutSession({
      ...paidCheckout(),
      metadata: {
        environment: "BITS_TEST",
        fund: "Tithes",
        bits_attribution_id: "00000000-0000-4000-8000-00000000e001",
      },
    });
    if (!validated.ok) return;
    const findFirst = vi.fn(async () => null);
    const db = {
      donation: {
        findUnique: mocks.donationFindUnique,
        create: mocks.donationCreate,
      },
      donor: { findFirst: mocks.donorFindFirst },
      offeringType: {
        findFirst: mocks.offeringTypeFindFirst,
        create: mocks.offeringTypeCreate,
      },
      checkoutAttribution: { findFirst },
    };

    await expect(
      persistStripeTestDonation(
        validated.checkout,
        OTHER_ORG,
        db as never,
      ),
    ).rejects.toBeInstanceOf(StripeCheckoutOwnershipError);
    expect(mocks.donationCreate).not.toHaveBeenCalled();
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        id: "00000000-0000-4000-8000-00000000e001",
        organizationId: OTHER_ORG,
      },
    });
  });

  it("blocks new checkout when the matching fund is inactive or online-disabled", async () => {
    mocks.offeringTypeFindFirst.mockResolvedValue({
      id: "fund-1",
      active: false,
      onlineGivingEnabled: true,
    });
    await expect(isStripeFundBlockedForNewCheckout(ORG_ID, "Tithes")).resolves.toBe(
      true,
    );
    mocks.offeringTypeFindFirst.mockResolvedValue({
      id: "fund-1",
      active: true,
      onlineGivingEnabled: false,
    });
    await expect(isStripeFundBlockedForNewCheckout(ORG_ID, "Tithes")).resolves.toBe(
      true,
    );
    mocks.offeringTypeFindFirst.mockResolvedValue(null);
    await expect(isStripeFundBlockedForNewCheckout(ORG_ID, "Tithes")).resolves.toBe(
      false,
    );
  });

  it("records a live Stripe gift as a real donation", async () => {
    process.env.BITS_STRIPE_MODE = "live";
    process.env.BITS_STRIPE_ALLOW_LIVE = "1";
    process.env.STRIPE_SECRET_KEY = "sk_live_12345678901234567890";
    mocks.donationCreate.mockResolvedValue({
      id: "don-live-1",
      organizationId: ORG_ID,
      stripeCheckoutSessionId: "cs_live_abc123",
      isTest: false,
      allocations: [],
    });
    const validated = validateStripeTestCheckoutSession({
      ...paidCheckout(),
      id: "cs_live_abc123",
      livemode: true,
      payment_intent: "pi_live_1",
      metadata: { environment: "BITS_LIVE", fund: "Tithes" },
    });
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    const recorded = await persistStripeTestDonation(validated.checkout, ORG_ID);
    expect(recorded.donation.isTest).toBe(false);
    expect(mocks.donationCreate.mock.calls[0]?.[0].data).toMatchObject({
      isTest: false,
      stripeCheckoutSessionId: "cs_live_abc123",
    });
    expect(mocks.donationCreate.mock.calls[0]?.[0].data.note).toContain(
      "Stripe gift",
    );
  });
});
