import { describe, expect, it } from "vitest";

import { netGiftAfterStripeAdjustments } from "./stripe-adjustment";

const gift = {
  totalAmount: "25.00",
  deductibleAmount: "25.00",
  allocations: [{ amount: "25.00", offeringType: { name: "Tithes" } }],
};

describe("netGiftAfterStripeAdjustments", () => {
  it("leaves an unadjusted gift unchanged", () => {
    expect(netGiftAfterStripeAdjustments(gift, [])).toMatchObject({
      giftTotal: "25.00",
      deductibleAmount: "25.00",
      excludeFromOfficialTotals: false,
      statusLabel: null,
    });
  });

  it("reduces a partial refund and excludes a full refund from official totals", () => {
    expect(
      netGiftAfterStripeAdjustments(gift, [
        { kind: "REFUND", status: "SUCCEEDED", amountCents: 1000 },
      ]),
    ).toMatchObject({
      giftTotal: "15.00",
      deductibleAmount: "15.00",
      statusLabel: "Partially refunded",
      excludeFromOfficialTotals: false,
    });
    expect(
      netGiftAfterStripeAdjustments(gift, [
        { kind: "REFUND", status: "SUCCEEDED", amountCents: 2500 },
      ]),
    ).toMatchObject({
      giftTotal: "0.00",
      statusLabel: "Refunded",
      excludeFromOfficialTotals: true,
    });
  });

  it("holds an open dispute out of official totals and restores a won dispute", () => {
    expect(
      netGiftAfterStripeAdjustments(gift, [
        { kind: "DISPUTE", status: "OPEN", amountCents: 2500 },
      ]),
    ).toMatchObject({
      giftTotal: "0.00",
      statusLabel: "Disputed",
      excludeFromOfficialTotals: true,
    });
    expect(
      netGiftAfterStripeAdjustments(gift, [
        { kind: "DISPUTE", status: "WON", amountCents: 2500 },
      ]),
    ).toMatchObject({
      giftTotal: "25.00",
      statusLabel: "Dispute won",
      excludeFromOfficialTotals: false,
    });
    expect(
      netGiftAfterStripeAdjustments(gift, [
        { kind: "DISPUTE", status: "LOST", amountCents: 2500 },
      ]),
    ).toMatchObject({
      giftTotal: "0.00",
      statusLabel: "Dispute lost",
      excludeFromOfficialTotals: true,
    });
  });
});
