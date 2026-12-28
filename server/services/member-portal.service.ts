import { RoleCode } from "@/app/generated/prisma/client";
import { getOrCreateUserAccount } from "@/lib/auth/user-account";
import { isDatabaseUnavailableError } from "@/lib/db/database-unavailable";
import { prisma } from "@/lib/db/prisma";
import { findMemberPortalOrganization } from "@/server/repositories/organization.repository";
import {
  netGiftsAfterStripeAdjustments,
  officialGiftsOnly,
} from "@/server/services/stripe-gift-netting.service";
import {
  findAuthorizedHouseholdIdsForStatementRecipient,
  portalPublishedStatementAccessWhere,
} from "@/server/services/member-portal-statement-pdf.service";

const LEADERSHIP_ROLES: RoleCode[] = [
  RoleCode.ORG_ADMIN,
  RoleCode.TREASURER,
  RoleCode.DATA_ENTRY,
  RoleCode.REPORT_VIEWER,
];

export async function memberHasLeadershipPortalAccess() {
  try {
    const userAccount = await getOrCreateUserAccount();
    if (!userAccount) return false;
    const organization = await findMemberPortalOrganization();
    if (!organization) return false;
    const membership = await prisma.organizationMembership.findFirst({
      where: {
        organizationId: organization.id,
        userAccountId: userAccount.id,
        active: true,
        churchAccess: "ACTIVE",
      },
      include: { roleType: { select: { code: true } } },
    });
    return Boolean(membership && LEADERSHIP_ROLES.includes(membership.roleType.code));
  } catch (error) {
    if (isDatabaseUnavailableError(error)) return false;
    throw error;
  }
}

export async function getMemberPortalDashboard() {
  try {
    return await loadMemberPortalDashboard();
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return { status: "UNAVAILABLE" as const };
    }
    throw error;
  }
}

async function loadMemberPortalDashboard() {
  const userAccount = await getOrCreateUserAccount();
  if (!userAccount) {
    return { status: "SIGNED_OUT" as const };
  }

  const organization = await findMemberPortalOrganization();
  if (!organization) {
    return { status: "NO_ORGANIZATION" as const };
  }

  const [donor, membership] = await Promise.all([
    prisma.donor.findFirst({
      where: {
        organizationId: organization.id,
        userAccountId: userAccount.id,
        active: true,
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        preferredCommunicationMethod: true,
      },
    }),
    prisma.organizationMembership.findFirst({
      where: {
        organizationId: organization.id,
        userAccountId: userAccount.id,
        active: true,
        churchAccess: "ACTIVE",
      },
      include: { roleType: { select: { code: true } } },
    }),
  ]);

  const hasLeadershipAccess = Boolean(
    membership && LEADERSHIP_ROLES.includes(membership.roleType.code),
  );

  if (!donor) {
    return {
      status: "CONNECTION_PENDING" as const,
      organizationName: organization.displayName ?? organization.name,
      accountEmail: userAccount.primaryEmail,
      displayName: userAccount.displayName,
      hasLeadershipAccess,
    };
  }

  const now = new Date();
  const yearStart = new Date(now.getFullYear(), 0, 1);
  const [yearGiftRows, recentGiftRows, statements] = await Promise.all([
    prisma.donation.findMany({
      where: {
        organizationId: organization.id,
        donorId: donor.id,
        offeringDate: { gte: yearStart, lte: now },
        isTest: false,
      },
      select: {
        id: true,
        totalAmount: true,
        deductibleAmount: true,
      },
    }),
    prisma.donation.findMany({
      where: {
        organizationId: organization.id,
        donorId: donor.id,
      },
      orderBy: [{ offeringDate: "desc" }, { id: "desc" }],
      take: 5,
      select: {
        id: true,
        offeringDate: true,
        totalAmount: true,
        deductibleAmount: true,
        paymentMethod: true,
        isTest: true,
      },
    }),
    prisma.contributionStatement.findMany({
      where: {
        organizationId: organization.id,
        donorId: donor.id,
        status: "PUBLISHED",
      },
      orderBy: [{ periodEnd: "desc" }, { id: "desc" }],
      take: 5,
      select: {
        id: true,
        statementIdentifier: true,
        periodStart: true,
        periodEnd: true,
        deductibleTotal: true,
      },
    }),
  ]);

  const yearGiving = officialGiftsOnly(
    await netGiftsAfterStripeAdjustments(organization.id, yearGiftRows),
  );
  const recentGifts = await netGiftsAfterStripeAdjustments(
    organization.id,
    recentGiftRows,
  );

  return {
    status: "READY" as const,
    organizationName: organization.displayName ?? organization.name,
    hasLeadershipAccess,
    donor,
    year: now.getFullYear(),
    yearGiving: {
      giftCount: yearGiving.length,
      totalAmount: yearGiving
        .reduce((sum, gift) => sum + Number(gift.totalAmount), 0)
        .toFixed(2),
      deductibleAmount: yearGiving
        .reduce((sum, gift) => sum + Number(gift.deductibleAmount), 0)
        .toFixed(2),
    },
    recentGifts: recentGifts.map((gift) => ({
      ...gift,
      totalAmount: gift.totalAmount.toString(),
      statusLabel: gift.statusLabel,
    })),
    statements: statements.map((statement) => ({
      ...statement,
      deductibleTotal: statement.deductibleTotal.toString(),
    })),
  };
}

export async function getMemberPortalStatements(requestedYear?: number) {
  const userAccount = await getOrCreateUserAccount();
  if (!userAccount) return { status: "SIGNED_OUT" as const };

  const organization = await findMemberPortalOrganization();
  if (!organization) return { status: "NO_ORGANIZATION" as const };

  const donor = await prisma.donor.findFirst({
    where: {
      organizationId: organization.id,
      userAccountId: userAccount.id,
      active: true,
    },
    select: { id: true, firstName: true, lastName: true },
  });
  if (!donor) {
    return {
      status: "CONNECTION_PENDING" as const,
      accountEmail: userAccount.primaryEmail,
    };
  }

  const currentYear = new Date().getFullYear();
  const year =
    Number.isInteger(requestedYear) &&
    requestedYear! >= 2000 &&
    requestedYear! <= currentYear
      ? requestedYear!
      : currentYear;
  const yearStart = new Date(year, 0, 1);
  const yearEnd = new Date(year + 1, 0, 1);

  const authorizedHouseholds =
    await findAuthorizedHouseholdIdsForStatementRecipient({
      organizationId: organization.id,
      donorId: donor.id,
    });
  const householdNames = new Map(
    authorizedHouseholds.map((row) => [row.id, row.displayName]),
  );

  const [statements, gifts] = await Promise.all([
    prisma.contributionStatement.findMany({
      where: portalPublishedStatementAccessWhere({
        organizationId: organization.id,
        donorId: donor.id,
        authorizedHouseholdIds: authorizedHouseholds.map((row) => row.id),
      }),
      orderBy: [{ periodEnd: "desc" }, { id: "desc" }],
      select: {
        id: true,
        statementIdentifier: true,
        statementType: true,
        householdId: true,
        periodStart: true,
        periodEnd: true,
        taxYear: true,
        deductibleTotal: true,
        generatedAt: true,
        pdfStorageKey: true,
      },
    }),
    prisma.donation.findMany({
      where: {
        organizationId: organization.id,
        donorId: donor.id,
        offeringDate: { gte: yearStart, lt: yearEnd },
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
        stripeCheckoutSessionId: true,
        allocations: {
          select: {
            amount: true,
            offeringType: { select: { name: true } },
          },
        },
      },
    }),
  ]);

  const nettedGifts = await netGiftsAfterStripeAdjustments(
    organization.id,
    gifts,
  );
  const officialGifts = officialGiftsOnly(
    nettedGifts.filter((gift) => !gift.isTest),
  );
  const fundTotals = new Map<string, number>();
  for (const gift of officialGifts) {
    for (const allocation of gift.allocations) {
      const fund = allocation.offeringType.name;
      fundTotals.set(fund, (fundTotals.get(fund) ?? 0) + Number(allocation.amount));
    }
  }

  return {
    status: "READY" as const,
    donor,
    year,
    availableYears: Array.from({ length: 6 }, (_, index) => currentYear - index),
    annualGiving: {
      giftCount: officialGifts.length,
      totalAmount: officialGifts
        .reduce((total, gift) => total + Number(gift.totalAmount), 0)
        .toString(),
      deductibleAmount: officialGifts
        .reduce((total, gift) => total + Number(gift.deductibleAmount), 0)
        .toString(),
      funds: [...fundTotals.entries()]
        .map(([fund, amount]) => ({ fund, amount: amount.toString() }))
        .sort((a, b) => Number(b.amount) - Number(a.amount)),
    },
    statements: statements.map((statement) => ({
      id: statement.id,
      statementIdentifier: statement.statementIdentifier,
      statementType: statement.statementType,
      kindLabel:
        statement.statementType === "HOUSEHOLD"
          ? "Household statement"
          : "Individual statement",
      householdName:
        statement.statementType === "HOUSEHOLD" && statement.householdId
          ? (householdNames.get(statement.householdId) ?? null)
          : null,
      periodStart: statement.periodStart,
      periodEnd: statement.periodEnd,
      taxYear: statement.taxYear,
      deductibleTotal: statement.deductibleTotal.toString(),
      generatedAt: statement.generatedAt,
      hasPdf: Boolean(statement.pdfStorageKey),
    })),
    gifts: nettedGifts.map((gift) => ({
      ...gift,
      totalAmount: gift.totalAmount.toString(),
      deductibleAmount: gift.deductibleAmount.toString(),
      statusLabel: gift.statusLabel,
      allocations: gift.allocations.map((allocation) => ({
        amount: allocation.amount.toString(),
        fund: allocation.offeringType.name,
      })),
    })),
  };
}
