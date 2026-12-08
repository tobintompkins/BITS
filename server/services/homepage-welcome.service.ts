import { RoleCode } from "@/app/generated/prisma/client";
import {
  HOMEPAGE_WELCOME_DEFAULTS,
  publishedHomepageWelcome,
  type HomepageWelcomeText,
} from "@/lib/church/homepage-welcome";
import { prisma } from "@/lib/db/prisma";
import { getOrCreateUserAccount } from "@/lib/auth/user-account";
import { homepageWelcomeSchema } from "@/lib/validation/homepage-welcome";
import { createAuditEvent } from "@/server/repositories/audit-event.repository";
import { findPrimaryOrganization } from "@/server/repositories/organization.repository";
import { findPublicOrganization } from "@/server/repositories/public-organization.repository";

type WelcomeRow = {
  id: string;
  organizationId: string;
  draftHeading: string;
  draftWelcomeMessage: string;
  draftIntroduction: string;
  draftRevision: number;
  draftUpdatedByUserAccountId: string | null;
  publishedHeading: string | null;
  publishedWelcomeMessage: string | null;
  publishedIntroduction: string | null;
  publishedAt: Date | null;
  publishedByUserAccountId: string | null;
  previousHeading: string | null;
  previousWelcomeMessage: string | null;
  previousIntroduction: string | null;
  previousPublishedAt: Date | null;
  previousPublishedByUserAccountId: string | null;
};

export type HomepageWelcomeEditor =
  | { status: "SIGNED_OUT" }
  | { status: "NO_ORGANIZATION" }
  | { status: "UNAUTHORIZED" }
  | { status: "UNAVAILABLE" }
  | {
      status: "READY";
      organizationName: string;
      isPublicChurch: boolean;
      draft: HomepageWelcomeText;
      published: HomepageWelcomeText;
      hasPublishedRecord: boolean;
      previous: HomepageWelcomeText | null;
      publishedAt: Date | null;
      publishedByName: string | null;
      previousPublishedAt: Date | null;
      previousPublishedByName: string | null;
      draftRevision: number;
    };

export type HomepageWelcomeWriteResult =
  | { status: "SAVED" | "PUBLISHED" | "RESTORED"; revision: number }
  | { status: "SIGNED_OUT" | "NO_ORGANIZATION" | "UNAUTHORIZED" | "CONFLICT" | "NOTHING_TO_RESTORE" | "UNAVAILABLE" }
  | { status: "INVALID"; message: string };

function isMissingTable(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2021"
  );
}

async function requireEditor() {
  const actor = await getOrCreateUserAccount();
  if (!actor) return { status: "SIGNED_OUT" as const };
  const organization = await findPrimaryOrganization();
  if (!organization) return { status: "NO_ORGANIZATION" as const };
  const membership = await prisma.organizationMembership.findFirst({
    where: {
      organizationId: organization.id,
      userAccountId: actor.id,
      active: true,
      churchAccess: "ACTIVE",
      roleType: { code: RoleCode.ORG_ADMIN },
    },
    select: { id: true },
  });
  if (!membership) return { status: "UNAUTHORIZED" as const };
  return { status: "READY" as const, actor, organization };
}

async function displayName(userAccountId: string | null) {
  if (!userAccountId) return null;
  const account = await prisma.userAccount.findUnique({
    where: { id: userAccountId },
    select: { displayName: true },
  });
  return account?.displayName ?? null;
}

function previousText(row: WelcomeRow): HomepageWelcomeText | null {
  if (!row.previousHeading || !row.previousWelcomeMessage || !row.previousIntroduction) {
    return null;
  }
  return {
    heading: row.previousHeading,
    welcomeMessage: row.previousWelcomeMessage,
    introduction: row.previousIntroduction,
  };
}

export async function publicHomepageWelcome(): Promise<HomepageWelcomeText> {
  try {
    const organization = await findPublicOrganization();
    if (!organization) return HOMEPAGE_WELCOME_DEFAULTS;
    const row = await prisma.homepageWelcome.findUnique({
      where: { organizationId: organization.id },
      select: {
        publishedHeading: true,
        publishedWelcomeMessage: true,
        publishedIntroduction: true,
      },
    });
    return publishedHomepageWelcome(row);
  } catch (error) {
    if (isMissingTable(error)) return HOMEPAGE_WELCOME_DEFAULTS;
    return HOMEPAGE_WELCOME_DEFAULTS;
  }
}

export async function getHomepageWelcomeEditor(): Promise<HomepageWelcomeEditor> {
  const access = await requireEditor();
  if (access.status !== "READY") return access;
  try {
    const row = await prisma.homepageWelcome.findUnique({
      where: { organizationId: access.organization.id },
    });
    const publicOrganization = await findPublicOrganization();
    const published = publishedHomepageWelcome(row);
    const draft = row
      ? {
          heading: row.draftHeading,
          welcomeMessage: row.draftWelcomeMessage,
          introduction: row.draftIntroduction,
        }
      : published;
    return {
      status: "READY",
      organizationName: access.organization.displayName ?? access.organization.name,
      isPublicChurch: publicOrganization?.id === access.organization.id,
      draft,
      published,
      hasPublishedRecord: Boolean(row?.publishedHeading),
      previous: row ? previousText(row) : null,
      publishedAt: row?.publishedAt ?? null,
      publishedByName: await displayName(row?.publishedByUserAccountId ?? null),
      previousPublishedAt: row?.previousPublishedAt ?? null,
      previousPublishedByName: await displayName(row?.previousPublishedByUserAccountId ?? null),
      draftRevision: row?.draftRevision ?? 0,
    };
  } catch (error) {
    if (isMissingTable(error)) return { status: "UNAVAILABLE" };
    throw error;
  }
}

export async function getHomepageWelcomePreview(): Promise<
  | { status: "SIGNED_OUT" | "NO_ORGANIZATION" | "UNAUTHORIZED" | "UNAVAILABLE" }
  | { status: "READY"; organizationName: string; draft: HomepageWelcomeText; hasDraft: boolean }
> {
  const access = await requireEditor();
  if (access.status !== "READY") return access;
  try {
    const row = await prisma.homepageWelcome.findUnique({
      where: { organizationId: access.organization.id },
    });
    if (!row) {
      return {
        status: "READY",
        organizationName: access.organization.displayName ?? access.organization.name,
        draft: HOMEPAGE_WELCOME_DEFAULTS,
        hasDraft: false,
      };
    }
    return {
      status: "READY",
      organizationName: access.organization.displayName ?? access.organization.name,
      draft: {
        heading: row.draftHeading,
        welcomeMessage: row.draftWelcomeMessage,
        introduction: row.draftIntroduction,
      },
      hasDraft: true,
    };
  } catch (error) {
    if (isMissingTable(error)) return { status: "UNAVAILABLE" };
    throw error;
  }
}

function parsedWelcome(input: {
  heading: string;
  welcomeMessage: string;
  introduction: string;
  expectedRevision: number;
}) {
  const parsed = homepageWelcomeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false as const,
      message: parsed.error.issues[0]?.message ?? "Use plain text only.",
    };
  }
  return { ok: true as const, data: parsed.data };
}

export async function saveHomepageWelcomeDraft(input: {
  heading: string;
  welcomeMessage: string;
  introduction: string;
  expectedRevision: number;
}): Promise<HomepageWelcomeWriteResult> {
  const parsed = parsedWelcome(input);
  if (!parsed.ok) return { status: "INVALID", message: parsed.message };
  return writeWelcome("draft", parsed.data);
}

export async function publishHomepageWelcome(input: {
  heading: string;
  welcomeMessage: string;
  introduction: string;
  expectedRevision: number;
}): Promise<HomepageWelcomeWriteResult> {
  const parsed = parsedWelcome(input);
  if (!parsed.ok) return { status: "INVALID", message: parsed.message };
  return writeWelcome("publish", parsed.data);
}

async function writeWelcome(
  mode: "draft" | "publish",
  input: HomepageWelcomeText & { expectedRevision: number },
): Promise<HomepageWelcomeWriteResult> {
  const access = await requireEditor();
  if (access.status !== "READY") return access;
  try {
    return await prisma.$transaction(async (tx) => {
      const current = await tx.homepageWelcome.findUnique({
        where: { organizationId: access.organization.id },
      });
      const revision = current?.draftRevision ?? 0;
      if (revision !== input.expectedRevision) return { status: "CONFLICT" as const };
      const now = new Date();
      if (!current) {
        const created = await tx.homepageWelcome.create({
          data: {
            organizationId: access.organization.id,
            draftHeading: input.heading,
            draftWelcomeMessage: input.welcomeMessage,
            draftIntroduction: input.introduction,
            draftRevision: 1,
            draftUpdatedAt: now,
            draftUpdatedByUserAccountId: access.actor.id,
            ...(mode === "publish"
              ? {
                  publishedHeading: input.heading,
                  publishedWelcomeMessage: input.welcomeMessage,
                  publishedIntroduction: input.introduction,
                  publishedAt: now,
                  publishedByUserAccountId: access.actor.id,
                  previousHeading: HOMEPAGE_WELCOME_DEFAULTS.heading,
                  previousWelcomeMessage: HOMEPAGE_WELCOME_DEFAULTS.welcomeMessage,
                  previousIntroduction: HOMEPAGE_WELCOME_DEFAULTS.introduction,
                }
              : {}),
          },
        });
        if (mode === "publish") {
          await createAuditEvent(
            {
              organizationId: access.organization.id,
              actorUserAccountId: access.actor.id,
              action: "PUBLISH_HOMEPAGE_WELCOME",
              entityType: "HomepageWelcome",
              entityId: created.id,
              changes: [{ field: "publication", oldValue: "built-in", newValue: "published" }],
            },
            tx,
          );
        }
        return { status: mode === "publish" ? "PUBLISHED" as const : "SAVED" as const, revision: 1 };
      }
      const hadPublished = Boolean(
        current.publishedHeading &&
          current.publishedWelcomeMessage &&
          current.publishedIntroduction,
      );
      const publishedData =
        mode === "publish"
          ? {
              previousHeading: hadPublished
                ? current.publishedHeading
                : HOMEPAGE_WELCOME_DEFAULTS.heading,
              previousWelcomeMessage: hadPublished
                ? current.publishedWelcomeMessage
                : HOMEPAGE_WELCOME_DEFAULTS.welcomeMessage,
              previousIntroduction: hadPublished
                ? current.publishedIntroduction
                : HOMEPAGE_WELCOME_DEFAULTS.introduction,
              previousPublishedAt: hadPublished ? current.publishedAt : null,
              previousPublishedByUserAccountId: hadPublished
                ? current.publishedByUserAccountId
                : null,
              publishedHeading: input.heading,
              publishedWelcomeMessage: input.welcomeMessage,
              publishedIntroduction: input.introduction,
              publishedAt: now,
              publishedByUserAccountId: access.actor.id,
            }
          : {};
      const updated = await tx.homepageWelcome.updateMany({
        where: {
          id: current.id,
          organizationId: access.organization.id,
          draftRevision: input.expectedRevision,
        },
        data: {
          draftHeading: input.heading,
          draftWelcomeMessage: input.welcomeMessage,
          draftIntroduction: input.introduction,
          draftRevision: input.expectedRevision + 1,
          draftUpdatedAt: now,
          draftUpdatedByUserAccountId: access.actor.id,
          ...publishedData,
        },
      });
      if (updated.count !== 1) return { status: "CONFLICT" as const };
      if (mode === "publish") {
        await createAuditEvent(
          {
            organizationId: access.organization.id,
            actorUserAccountId: access.actor.id,
            action: "PUBLISH_HOMEPAGE_WELCOME",
            entityType: "HomepageWelcome",
            entityId: current.id,
            changes: [{ field: "publication", oldValue: "previous-version", newValue: "published" }],
          },
          tx,
        );
      }
      return {
        status: mode === "publish" ? "PUBLISHED" as const : "SAVED" as const,
        revision: input.expectedRevision + 1,
      };
    });
  } catch (error) {
    if (isMissingTable(error)) return { status: "UNAVAILABLE" };
    throw error;
  }
}

export async function restorePreviousHomepageWelcome(
  expectedRevision: number,
): Promise<HomepageWelcomeWriteResult> {
  const access = await requireEditor();
  if (access.status !== "READY") return access;
  try {
    return await prisma.$transaction(async (tx) => {
      const current = await tx.homepageWelcome.findUnique({
        where: { organizationId: access.organization.id },
      });
      if (!current || current.draftRevision !== expectedRevision) {
        return { status: "CONFLICT" as const };
      }
      const previous = previousText(current);
      if (!previous || !current.publishedHeading) return { status: "NOTHING_TO_RESTORE" as const };
      const now = new Date();
      const updated = await tx.homepageWelcome.updateMany({
        where: {
          id: current.id,
          organizationId: access.organization.id,
          draftRevision: expectedRevision,
        },
        data: {
          draftHeading: previous.heading,
          draftWelcomeMessage: previous.welcomeMessage,
          draftIntroduction: previous.introduction,
          draftRevision: expectedRevision + 1,
          draftUpdatedAt: now,
          draftUpdatedByUserAccountId: access.actor.id,
          previousHeading: current.publishedHeading,
          previousWelcomeMessage: current.publishedWelcomeMessage,
          previousIntroduction: current.publishedIntroduction,
          previousPublishedAt: current.publishedAt,
          previousPublishedByUserAccountId: current.publishedByUserAccountId,
          publishedHeading: previous.heading,
          publishedWelcomeMessage: previous.welcomeMessage,
          publishedIntroduction: previous.introduction,
          publishedAt: now,
          publishedByUserAccountId: access.actor.id,
        },
      });
      if (updated.count !== 1) return { status: "CONFLICT" as const };
      await createAuditEvent(
        {
          organizationId: access.organization.id,
          actorUserAccountId: access.actor.id,
          action: "RESTORE_HOMEPAGE_WELCOME",
          entityType: "HomepageWelcome",
          entityId: current.id,
          changes: [{ field: "publication", oldValue: "published", newValue: "restored-previous" }],
        },
        tx,
      );
      return { status: "RESTORED" as const, revision: expectedRevision + 1 };
    });
  } catch (error) {
    if (isMissingTable(error)) return { status: "UNAVAILABLE" };
    throw error;
  }
}
