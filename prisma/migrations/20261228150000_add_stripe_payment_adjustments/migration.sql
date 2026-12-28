-- CreateEnum
CREATE TYPE "StripePaymentAdjustmentKind" AS ENUM ('REFUND', 'DISPUTE');

-- CreateEnum
CREATE TYPE "StripePaymentAdjustmentStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED', 'OPEN', 'WON', 'LOST');

-- CreateTable
CREATE TABLE "stripe_payment_adjustments" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "donationId" UUID NOT NULL,
    "kind" "StripePaymentAdjustmentKind" NOT NULL,
    "status" "StripePaymentAdjustmentStatus" NOT NULL,
    "stripeObjectId" TEXT NOT NULL,
    "stripePaymentIntentId" TEXT,
    "amountCents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "livemode" BOOLEAN NOT NULL,
    "isTest" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stripe_payment_adjustments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "stripe_payment_adjustments_stripeObjectId_key" ON "stripe_payment_adjustments"("stripeObjectId");

CREATE INDEX "stripe_payment_adjustments_organizationId_idx" ON "stripe_payment_adjustments"("organizationId");

CREATE INDEX "stripe_payment_adjustments_donationId_idx" ON "stripe_payment_adjustments"("donationId");

CREATE INDEX "stripe_payment_adjustments_organizationId_kind_status_idx" ON "stripe_payment_adjustments"("organizationId", "kind", "status");

CREATE INDEX "stripe_payment_adjustments_organizationId_isTest_idx" ON "stripe_payment_adjustments"("organizationId", "isTest");

CREATE INDEX "donations_organizationId_stripePaymentIntentId_idx" ON "donations"("organizationId", "stripePaymentIntentId");

ALTER TABLE "stripe_payment_adjustments" ADD CONSTRAINT "stripe_payment_adjustments_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "stripe_payment_adjustments" ADD CONSTRAINT "stripe_payment_adjustments_donationId_fkey" FOREIGN KEY ("donationId") REFERENCES "donations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
