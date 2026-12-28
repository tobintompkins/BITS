import type { Prisma } from "@/app/generated/prisma/client";

import { prisma } from "@/lib/db/prisma";
import {
  netGiftAfterStripeAdjustments,
  type StripeAdjustmentLike,
} from "@/lib/giving/stripe-adjustment";

type AdjustmentReader = Prisma.TransactionClient | typeof prisma;

export type NettableGift = {
  id: string;
  totalAmount: { toString(): string } | string | number;
  deductibleAmount: { toString(): string } | string | number;
  allocations?: Array<{
    amount: { toString(): string } | string | number;
    offeringType?: { name: string };
    offeringTypeId?: string;
  }>;
};

function isMissingTableError(error: unknown) {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      ((error as { code?: string }).code === "P2021" ||
        (error as { code?: string }).code === "P2022"),
  );
}

export async function loadAdjustmentsByDonationId(
  organizationId: string,
  donationIds: string[],
  db: AdjustmentReader = prisma,
) {
  const map = new Map<string, StripeAdjustmentLike[]>();
  if (!donationIds.length) return map;
  const reader = db as AdjustmentReader & {
    stripePaymentAdjustment?: {
      findMany: (args: unknown) => Promise<
        Array<{
          donationId: string;
          kind: StripeAdjustmentLike["kind"];
          status: StripeAdjustmentLike["status"];
          amountCents: number;
        }>
      >;
    };
  };
  if (!reader.stripePaymentAdjustment?.findMany) return map;

  try {
    const rows = await reader.stripePaymentAdjustment.findMany({
      where: {
        organizationId,
        donationId: { in: donationIds },
      },
      select: {
        donationId: true,
        kind: true,
        status: true,
        amountCents: true,
      },
    });
    for (const row of rows) {
      const list = map.get(row.donationId) ?? [];
      list.push({
        kind: row.kind,
        status: row.status,
        amountCents: row.amountCents,
      });
      map.set(row.donationId, list);
    }
  } catch (error) {
    if (isMissingTableError(error)) return map;
    throw error;
  }
  return map;
}

export async function netGiftsAfterStripeAdjustments<T extends NettableGift>(
  organizationId: string,
  gifts: T[],
  db: AdjustmentReader = prisma,
) {
  const adjustments = await loadAdjustmentsByDonationId(
    organizationId,
    gifts.map((gift) => gift.id),
    db,
  );
  return gifts.map((gift) => {
    const netted = netGiftAfterStripeAdjustments(
      gift,
      adjustments.get(gift.id) ?? [],
    );
    return {
      ...gift,
      originalTotalAmount: gift.totalAmount.toString(),
      originalDeductibleAmount: gift.deductibleAmount.toString(),
      totalAmount: netted.giftTotal,
      deductibleAmount: netted.deductibleAmount,
      reversedAmount: netted.reversedAmount,
      statusLabel: netted.statusLabel,
      excludeFromOfficialTotals: netted.excludeFromOfficialTotals,
      allocations: (gift.allocations ?? []).map((allocation, index) => ({
        ...allocation,
        amount: netted.allocations[index]?.amount ?? allocation.amount.toString(),
      })),
    };
  });
}

export function officialGiftsOnly<
  T extends { excludeFromOfficialTotals: boolean },
>(gifts: T[]) {
  return gifts.filter((gift) => !gift.excludeFromOfficialTotals);
}
