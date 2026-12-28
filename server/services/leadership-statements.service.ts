import { prisma } from "@/lib/db/prisma";
import { requireStatementViewAccess } from "@/lib/auth/giving-permissions";
import { findPrimaryOrganization } from "@/server/repositories/organization.repository";
import {
  netGiftsAfterStripeAdjustments,
  officialGiftsOnly,
} from "@/server/services/stripe-gift-netting.service";
import { sumMoneyAmounts } from "@/lib/money/decimal";

export async function getLeadershipStatementsDashboard() {
  const organization = await findPrimaryOrganization();
  if (!organization) throw new Error("Church organization not found.");
  const access = await requireStatementViewAccess(organization.id);

  const [officialGiftRows, testGiftRows, unmatchedOnline, unmatchedTest, unmatchedLive, onlineGifts, statements] =
    await Promise.all([
      prisma.donation.findMany({
        where: { organizationId: organization.id, isTest: false },
        select: { id: true, totalAmount: true, deductibleAmount: true },
      }),
      prisma.donation.findMany({
        where: { organizationId: organization.id, isTest: true },
        select: { id: true, totalAmount: true, deductibleAmount: true },
      }),
      prisma.donation.count({
        where: {
          organizationId: organization.id,
          stripeCheckoutSessionId: { not: null },
          donorId: null,
        },
      }),
      prisma.donation.count({
        where: {
          organizationId: organization.id,
          stripeCheckoutSessionId: { not: null },
          donorId: null,
          isTest: true,
        },
      }),
      prisma.donation.count({
        where: {
          organizationId: organization.id,
          stripeCheckoutSessionId: { not: null },
          donorId: null,
          isTest: false,
        },
      }),
      prisma.donation.findMany({
        where: {
          organizationId: organization.id,
          stripeCheckoutSessionId: { not: null },
        },
        orderBy: [{ offeringDate: "desc" }, { id: "desc" }],
        take: 100,
        select: {
          id: true,
          offeringDate: true,
          totalAmount: true,
          deductibleAmount: true,
          paymentMethod: true,
          isTest: true,
          stripePaymentIntentId: true,
          note: true,
          donor: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
          allocations: {
            select: {
              amount: true,
              offeringType: { select: { name: true } },
            },
          },
        },
      }),
      prisma.contributionStatement.findMany({
        where: { organizationId: organization.id },
        orderBy: [{ periodEnd: "desc" }, { id: "desc" }],
        take: 100,
        select: {
          id: true,
          statementIdentifier: true,
          statementType: true,
          periodStart: true,
          periodEnd: true,
          deductibleTotal: true,
          status: true,
          generatedAt: true,
          donor: { select: { firstName: true, lastName: true, email: true } },
          household: { select: { id: true, displayName: true } },
        },
      }),
    ]);

  const officialGifts = officialGiftsOnly(
    await netGiftsAfterStripeAdjustments(organization.id, officialGiftRows),
  );
  const nettedTestGifts = await netGiftsAfterStripeAdjustments(
    organization.id,
    testGiftRows,
  );
  const nettedOnlineGifts = await netGiftsAfterStripeAdjustments(
    organization.id,
    onlineGifts,
  );

  return {
    organizationName: organization.displayName ?? organization.name,
    access,
    totals: {
      recordedGiftCount: officialGifts.length,
      recordedAmount: sumMoneyAmounts(
        officialGifts.map((gift) => gift.totalAmount.toString()),
      ),
      testGiftCount: nettedTestGifts.length,
      testAmount: sumMoneyAmounts(
        nettedTestGifts.map((gift) => gift.totalAmount.toString()),
      ),
      unmatchedOnline,
      unmatchedTest,
      unmatchedLive,
      statementCount: statements.length,
    },
    onlineGifts: nettedOnlineGifts.map((gift) => ({
      ...gift,
      totalAmount: gift.totalAmount.toString(),
      statusLabel: gift.statusLabel,
      allocations: gift.allocations.map((allocation) => ({
        amount: allocation.amount.toString(),
        fund: allocation.offeringType.name,
      })),
    })),
    statements: statements.map((statement) => ({
      ...statement,
      deductibleTotal: statement.deductibleTotal.toString(),
    })),
  };
}
