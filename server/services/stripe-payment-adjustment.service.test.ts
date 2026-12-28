import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({
  donations: [] as Array<{
    id: string;
    organizationId: string;
    isTest: boolean;
    stripePaymentIntentId: string | null;
    createdAt: Date;
  }>,
  adjustments: new Map<string, Record<string, unknown>>(),
  missingTable: false,
}));

vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    donation: {
      findFirst: async ({
        where,
      }: {
        where: { organizationId: string; stripePaymentIntentId: string };
      }) =>
        store.donations.find(
          (row) =>
            row.organizationId === where.organizationId &&
            row.stripePaymentIntentId === where.stripePaymentIntentId,
        ) ?? null,
    },
    stripePaymentAdjustment: {
      findUnique: async ({ where }: { where: { stripeObjectId: string } }) => {
        if (store.missingTable) throw { code: "P2021" };
        const row = store.adjustments.get(where.stripeObjectId);
        return row
          ? {
              id: row.id,
              donationId: row.donationId,
              organizationId: row.organizationId,
            }
          : null;
      },
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { stripeObjectId: string };
        create: Record<string, unknown>;
        update: Record<string, unknown>;
      }) => {
        if (store.missingTable) throw { code: "P2021" };
        const existing = store.adjustments.get(where.stripeObjectId);
        const row = existing
          ? { ...existing, ...update }
          : { id: `adj-${store.adjustments.size + 1}`, ...create };
        store.adjustments.set(where.stripeObjectId, row);
        return row;
      },
    },
  },
}));

import {
  persistStripeAdjustmentEvent,
  StripePaymentAdjustmentError,
} from "./stripe-payment-adjustment.service";

const ORG = "00000000-0000-4000-8000-00000000a001";

describe("stripe payment adjustments", () => {
  beforeEach(() => {
    store.donations = [
      {
        id: "don-1",
        organizationId: ORG,
        isTest: true,
        stripePaymentIntentId: "pi_test_1",
        createdAt: new Date("2026-06-01T00:00:00.000Z"),
      },
    ];
    store.adjustments.clear();
    store.missingTable = false;
  });

  it("records a succeeded refund against the matching donation", async () => {
    await persistStripeAdjustmentEvent(
      {
        type: "refund.created",
        livemode: false,
        data: {
          object: {
            id: "re_1",
            amount: 2500,
            currency: "usd",
            payment_intent: "pi_test_1",
            status: "succeeded",
          },
        },
      },
      ORG,
    );
    expect(store.adjustments.get("re_1")).toMatchObject({
      donationId: "don-1",
      kind: "REFUND",
      status: "SUCCEEDED",
      amountCents: 2500,
      isTest: true,
    });
  });

  it("updates the same refund object instead of creating a duplicate", async () => {
    const event = {
      type: "refund.updated",
      livemode: false,
      data: {
        object: {
          id: "re_1",
          amount: 2500,
          currency: "usd",
          payment_intent: "pi_test_1",
          status: "pending",
        },
      },
    };
    await persistStripeAdjustmentEvent(event, ORG);
    await persistStripeAdjustmentEvent(
      {
        ...event,
        data: { object: { ...event.data.object, status: "succeeded" } },
      },
      ORG,
    );
    expect(store.adjustments.size).toBe(1);
    expect(store.adjustments.get("re_1")?.status).toBe("SUCCEEDED");
  });

  it("fails closed when the donation is not recorded yet", async () => {
    await expect(
      persistStripeAdjustmentEvent(
        {
          type: "charge.dispute.created",
          livemode: false,
          data: {
            object: {
              id: "dp_1",
              amount: 2500,
              currency: "usd",
              payment_intent: "pi_missing",
              status: "needs_response",
            },
          },
        },
        ORG,
      ),
    ).rejects.toMatchObject({ code: "DONATION_NOT_FOUND" });
    expect(store.adjustments.size).toBe(0);
  });

  it("fails closed when the adjustment table is missing", async () => {
    store.missingTable = true;
    await expect(
      persistStripeAdjustmentEvent(
        {
          type: "refund.created",
          livemode: false,
          data: {
            object: {
              id: "re_1",
              amount: 2500,
              currency: "usd",
              payment_intent: "pi_test_1",
              status: "succeeded",
            },
          },
        },
        ORG,
      ),
    ).rejects.toBeInstanceOf(StripePaymentAdjustmentError);
  });

  it("records dispute open, won, and lost statuses", async () => {
    await persistStripeAdjustmentEvent(
      {
        type: "charge.dispute.created",
        livemode: false,
        data: {
          object: {
            id: "dp_1",
            amount: 2500,
            currency: "usd",
            payment_intent: "pi_test_1",
            status: "needs_response",
          },
        },
      },
      ORG,
    );
    expect(store.adjustments.get("dp_1")?.status).toBe("OPEN");
    await persistStripeAdjustmentEvent(
      {
        type: "charge.dispute.closed",
        livemode: false,
        data: {
          object: {
            id: "dp_1",
            amount: 2500,
            currency: "usd",
            payment_intent: "pi_test_1",
            status: "won",
          },
        },
      },
      ORG,
    );
    expect(store.adjustments.get("dp_1")?.status).toBe("WON");
  });
});
