import type { Prisma } from "@/app/generated/prisma/client";

import { prisma } from "@/lib/db/prisma";

export const STRIPE_ADJUSTMENT_EVENT_TYPES = new Set([
  "refund.created",
  "refund.updated",
  "charge.refunded",
  "charge.dispute.created",
  "charge.dispute.updated",
  "charge.dispute.closed",
]);

export class StripePaymentAdjustmentError extends Error {
  constructor(public readonly code: string) {
    super(code);
  }
}

type AdjustmentWriter = Prisma.TransactionClient | typeof prisma;

type RefundLike = {
  id?: unknown;
  object?: unknown;
  amount?: unknown;
  currency?: unknown;
  payment_intent?: unknown;
  status?: unknown;
};

type DisputeLike = {
  id?: unknown;
  object?: unknown;
  amount?: unknown;
  currency?: unknown;
  payment_intent?: unknown;
  status?: unknown;
};

type ChargeLike = {
  id?: unknown;
  payment_intent?: unknown;
  refunds?: { data?: unknown } | null;
};

function isMissingTableError(error: unknown) {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: string }).code === "P2021",
  );
}

function asString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function paymentIntentId(value: unknown) {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (value && typeof value === "object" && "id" in value) {
    return asString((value as { id?: unknown }).id);
  }
  return null;
}

function amountCents(value: unknown) {
  return typeof value === "number" && Number.isInteger(value) && value > 0
    ? value
    : null;
}

function refundStatus(status: unknown) {
  if (status === "succeeded") return "SUCCEEDED" as const;
  if (status === "pending" || status === "requires_action") return "PENDING" as const;
  if (status === "failed" || status === "canceled") return "FAILED" as const;
  return null;
}

function disputeStatus(status: unknown) {
  if (status === "won" || status === "warning_closed") return "WON" as const;
  if (status === "lost") return "LOST" as const;
  if (typeof status === "string" && status.trim()) return "OPEN" as const;
  return null;
}

async function findDonationForPaymentIntent(
  organizationId: string,
  stripePaymentIntentId: string,
  db: AdjustmentWriter,
) {
  return db.donation.findFirst({
    where: { organizationId, stripePaymentIntentId },
    select: {
      id: true,
      organizationId: true,
      isTest: true,
      stripePaymentIntentId: true,
    },
    orderBy: { createdAt: "asc" },
  });
}

async function upsertAdjustment(
  input: {
    organizationId: string;
    donationId: string;
    kind: "REFUND" | "DISPUTE";
    status: "PENDING" | "SUCCEEDED" | "FAILED" | "OPEN" | "WON" | "LOST";
    stripeObjectId: string;
    stripePaymentIntentId: string;
    amountCents: number;
    currency: string;
    livemode: boolean;
    isTest: boolean;
  },
  db: AdjustmentWriter,
) {
  const existing = await db.stripePaymentAdjustment.findUnique({
    where: { stripeObjectId: input.stripeObjectId },
    select: { id: true, donationId: true, organizationId: true },
  });
  if (existing && existing.organizationId !== input.organizationId) {
    throw new StripePaymentAdjustmentError("ADJUSTMENT_ORG_MISMATCH");
  }
  if (existing && existing.donationId !== input.donationId) {
    throw new StripePaymentAdjustmentError("ADJUSTMENT_DONATION_MISMATCH");
  }
  return db.stripePaymentAdjustment.upsert({
    where: { stripeObjectId: input.stripeObjectId },
    create: input,
    update: {
      status: input.status,
      amountCents: input.amountCents,
      currency: input.currency,
      livemode: input.livemode,
      isTest: input.isTest,
      stripePaymentIntentId: input.stripePaymentIntentId,
    },
  });
}

async function persistOneAdjustment(
  input: {
    organizationId: string;
    kind: "REFUND" | "DISPUTE";
    status: "PENDING" | "SUCCEEDED" | "FAILED" | "OPEN" | "WON" | "LOST";
    stripeObjectId: string;
    paymentIntent: string | null;
    amount: number | null;
    currency: string | null;
    livemode: boolean;
  },
  db: AdjustmentWriter,
) {
  if (!input.stripeObjectId) {
    throw new StripePaymentAdjustmentError("INVALID_ADJUSTMENT_ID");
  }
  if (!input.paymentIntent) {
    throw new StripePaymentAdjustmentError("MISSING_PAYMENT_INTENT");
  }
  if (input.amount == null) {
    throw new StripePaymentAdjustmentError("INVALID_AMOUNT");
  }
  if (input.currency !== "usd") {
    throw new StripePaymentAdjustmentError("INVALID_CURRENCY");
  }

  const donation = await findDonationForPaymentIntent(
    input.organizationId,
    input.paymentIntent,
    db,
  );
  if (!donation) {
    throw new StripePaymentAdjustmentError("DONATION_NOT_FOUND");
  }
  if (donation.isTest === input.livemode) {
    throw new StripePaymentAdjustmentError("MODE_MISMATCH");
  }

  try {
    await upsertAdjustment(
      {
        organizationId: input.organizationId,
        donationId: donation.id,
        kind: input.kind,
        status: input.status,
        stripeObjectId: input.stripeObjectId,
        stripePaymentIntentId: input.paymentIntent,
        amountCents: input.amount,
        currency: "usd",
        livemode: input.livemode,
        isTest: donation.isTest,
      },
      db,
    );
  } catch (error) {
    if (isMissingTableError(error)) {
      throw new StripePaymentAdjustmentError("ADJUSTMENT_TABLE_MISSING");
    }
    throw error;
  }

  return donation;
}

export async function persistStripeAdjustmentEvent(
  event: {
    type: string;
    livemode: boolean;
    data: { object: unknown };
  },
  organizationId: string,
  db: AdjustmentWriter = prisma,
) {
  const object = event.data.object;

  if (event.type === "refund.created" || event.type === "refund.updated") {
    const refund = object as RefundLike;
    const status = refundStatus(refund.status);
    if (!status) throw new StripePaymentAdjustmentError("INVALID_REFUND_STATUS");
    await persistOneAdjustment(
      {
        organizationId,
        kind: "REFUND",
        status,
        stripeObjectId: asString(refund.id) ?? "",
        paymentIntent: paymentIntentId(refund.payment_intent),
        amount: amountCents(refund.amount),
        currency: asString(refund.currency)?.toLowerCase() ?? null,
        livemode: event.livemode,
      },
      db,
    );
    return { recorded: 1 };
  }

  if (event.type === "charge.refunded") {
    const charge = object as ChargeLike;
    const refunds = Array.isArray(charge.refunds?.data)
      ? (charge.refunds?.data as RefundLike[])
      : [];
    if (!refunds.length) {
      return { recorded: 0, ignored: "CHARGE_REFUNDS_MISSING" as const };
    }
    for (const refund of refunds) {
      const status = refundStatus(refund.status) ?? "SUCCEEDED";
      await persistOneAdjustment(
        {
          organizationId,
          kind: "REFUND",
          status,
          stripeObjectId: asString(refund.id) ?? "",
          paymentIntent:
            paymentIntentId(refund.payment_intent) ??
            paymentIntentId(charge.payment_intent),
          amount: amountCents(refund.amount),
          currency: asString(refund.currency)?.toLowerCase() ?? "usd",
          livemode: event.livemode,
        },
        db,
      );
    }
    return { recorded: refunds.length };
  }

  if (
    event.type === "charge.dispute.created" ||
    event.type === "charge.dispute.updated" ||
    event.type === "charge.dispute.closed"
  ) {
    const dispute = object as DisputeLike;
    const status = disputeStatus(dispute.status);
    if (!status) throw new StripePaymentAdjustmentError("INVALID_DISPUTE_STATUS");
    await persistOneAdjustment(
      {
        organizationId,
        kind: "DISPUTE",
        status,
        stripeObjectId: asString(dispute.id) ?? "",
        paymentIntent: paymentIntentId(dispute.payment_intent),
        amount: amountCents(dispute.amount),
        currency: asString(dispute.currency)?.toLowerCase() ?? null,
        livemode: event.livemode,
      },
      db,
    );
    return { recorded: 1 };
  }

  throw new StripePaymentAdjustmentError("UNSUPPORTED_EVENT");
}
