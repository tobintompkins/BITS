export type StripeAdjustmentLike = {
  kind: "REFUND" | "DISPUTE";
  status: "PENDING" | "SUCCEEDED" | "FAILED" | "OPEN" | "WON" | "LOST";
  amountCents: number;
};

export type AdjustableGift = {
  totalAmount: { toString(): string } | string | number;
  deductibleAmount: { toString(): string } | string | number;
  allocations?: Array<{
    amount: { toString(): string } | string | number;
    offeringType?: { name: string };
    offeringTypeId?: string;
  }>;
};

export type NettedGift = {
  giftTotal: string;
  deductibleAmount: string;
  reversedAmount: string;
  statusLabel: string | null;
  excludeFromOfficialTotals: boolean;
  allocations: Array<{
    amount: string;
    offeringType?: { name: string };
    offeringTypeId?: string;
  }>;
};

function cents(value: { toString(): string } | string | number) {
  return Math.round(Number(value.toString()) * 100);
}

function money(centsValue: number) {
  return (Math.max(0, centsValue) / 100).toFixed(2);
}

export function netGiftAfterStripeAdjustments(
  gift: AdjustableGift,
  adjustments: StripeAdjustmentLike[],
): NettedGift {
  const originalCents = cents(gift.totalAmount);
  const deductibleCents = cents(gift.deductibleAmount);
  const refundedCents = adjustments
    .filter((row) => row.kind === "REFUND" && row.status === "SUCCEEDED")
    .reduce((sum, row) => sum + row.amountCents, 0);
  const lostDisputeCents = adjustments
    .filter((row) => row.kind === "DISPUTE" && row.status === "LOST")
    .reduce((sum, row) => sum + row.amountCents, 0);
  const openDispute = adjustments.some(
    (row) => row.kind === "DISPUTE" && row.status === "OPEN",
  );
  const reversedCents = Math.min(originalCents, refundedCents + lostDisputeCents);
  const netCents = openDispute ? 0 : Math.max(0, originalCents - reversedCents);
  const ratio = originalCents === 0 ? 0 : netCents / originalCents;
  const netDeductible = Math.round(deductibleCents * ratio);
  const allocations = (gift.allocations ?? []).map((allocation) => ({
    ...allocation,
    amount: money(Math.round(cents(allocation.amount) * ratio)),
  }));

  let statusLabel: string | null = null;
  if (openDispute) statusLabel = "Disputed";
  else if (lostDisputeCents > 0 && netCents === 0) statusLabel = "Dispute lost";
  else if (refundedCents > 0 && netCents === 0) statusLabel = "Refunded";
  else if (refundedCents > 0) statusLabel = "Partially refunded";
  else if (adjustments.some((row) => row.kind === "DISPUTE" && row.status === "WON")) {
    statusLabel = "Dispute won";
  }

  return {
    giftTotal: money(netCents),
    deductibleAmount: money(netDeductible),
    reversedAmount: money(openDispute ? originalCents : reversedCents),
    statusLabel,
    excludeFromOfficialTotals: netCents === 0,
    allocations,
  };
}
