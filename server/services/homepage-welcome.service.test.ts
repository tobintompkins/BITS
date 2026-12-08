import { beforeEach, describe, expect, it, vi } from "vitest";

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ADMIN = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const MEMBER = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
type Welcome = {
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

type Membership = {
  organizationId: string;
  userAccountId: string;
  active: boolean;
  churchAccess: string;
  roleCode: string;
};

const store = vi.hoisted(() => ({
  welcomes: [] as Welcome[],
  memberships: [] as Membership[],
  audits: [] as string[],
}));

const db = vi.hoisted(() => {
  function matchesWelcome(where: {
    organizationId?: string;
    id?: string;
    draftRevision?: number;
  }) {
    return (row: Welcome) =>
      (where.organizationId === undefined || row.organizationId === where.organizationId) &&
      (where.id === undefined || row.id === where.id) &&
      (where.draftRevision === undefined || row.draftRevision === where.draftRevision);
  }
  const database = {
    organizationMembership: {
      findFirst: async ({
        where,
      }: {
        where: {
          organizationId: string;
          userAccountId: string;
          active: boolean;
          churchAccess: string;
          roleType: { code: string };
        };
      }) =>
        store.memberships.find(
          (membership) =>
            membership.organizationId === where.organizationId &&
            membership.userAccountId === where.userAccountId &&
            membership.active === where.active &&
            membership.churchAccess === where.churchAccess &&
            membership.roleCode === where.roleType.code,
        ) ?? null,
    },
    userAccount: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === "cccccccc-cccc-4ccc-8ccc-cccccccccccc"
          ? { displayName: "Church Admin" }
          : { displayName: "Member" },
    },
    homepageWelcome: {
      findUnique: async ({ where }: { where: { organizationId: string } }) =>
        store.welcomes.find((row) => row.organizationId === where.organizationId) ?? null,
      create: async ({ data }: { data: Partial<Welcome> & { organizationId: string } }) => {
        const row: Welcome = {
          id: "11111111-1111-4111-8111-111111111111",
          draftHeading: "",
          draftWelcomeMessage: "",
          draftIntroduction: "",
          draftRevision: 1,
          draftUpdatedByUserAccountId: null,
          publishedHeading: null,
          publishedWelcomeMessage: null,
          publishedIntroduction: null,
          publishedAt: null,
          publishedByUserAccountId: null,
          previousHeading: null,
          previousWelcomeMessage: null,
          previousIntroduction: null,
          previousPublishedAt: null,
          previousPublishedByUserAccountId: null,
          ...data,
        };
        store.welcomes.push(row);
        return row;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string; organizationId: string; draftRevision: number };
        data: Partial<Welcome>;
      }) => {
        const row = store.welcomes.find(matchesWelcome(where));
        if (!row) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      },
    },
    auditEvent: {
      create: async ({ data }: { data: { action: string } }) => {
        store.audits.push(data.action);
        return data;
      },
    },
    $transaction: async <T,>(callback: (tx: unknown) => Promise<T>) => callback(database),
  };
  return database;
});

const mocks = vi.hoisted(() => ({
  getOrCreateUserAccount: vi.fn(),
  findPrimaryOrganization: vi.fn(),
  findPublicOrganization: vi.fn(),
}));

vi.mock("@/lib/auth/user-account", () => ({
  getOrCreateUserAccount: mocks.getOrCreateUserAccount,
}));

vi.mock("@/server/repositories/organization.repository", () => ({
  findPrimaryOrganization: mocks.findPrimaryOrganization,
}));

vi.mock("@/server/repositories/public-organization.repository", () => ({
  findPublicOrganization: mocks.findPublicOrganization,
}));

vi.mock("@/lib/db/prisma", () => ({ prisma: db }));

import { HOMEPAGE_WELCOME_DEFAULTS } from "@/lib/church/homepage-welcome";
import {
  getHomepageWelcomePreview,
  publicHomepageWelcome,
  publishHomepageWelcome,
  restorePreviousHomepageWelcome,
  saveHomepageWelcomeDraft,
} from "./homepage-welcome.service";

const replacement = {
  heading: "Welcome friends",
  welcomeMessage: "You belong here",
  introduction: "Come as you are.",
};

function asAdminOf(organizationId: string) {
  mocks.getOrCreateUserAccount.mockResolvedValue({ id: ADMIN });
  mocks.findPrimaryOrganization.mockResolvedValue({
    id: organizationId,
    name: organizationId === ORG_A ? "First Church" : "Second Church",
    displayName: organizationId === ORG_A ? "First Church" : "Second Church",
    slug: organizationId === ORG_A ? "first-church" : "second-church",
  });
}

describe("homepage welcome", () => {
  beforeEach(() => {
    store.welcomes = [];
    store.audits = [];
    store.memberships = [
      {
        organizationId: ORG_A,
        userAccountId: ADMIN,
        active: true,
        churchAccess: "ACTIVE",
        roleCode: "ORG_ADMIN",
      },
      {
        organizationId: ORG_B,
        userAccountId: ADMIN,
        active: true,
        churchAccess: "ACTIVE",
        roleCode: "ORG_ADMIN",
      },
      {
        organizationId: ORG_A,
        userAccountId: MEMBER,
        active: true,
        churchAccess: "ACTIVE",
        roleCode: "DONOR",
      },
    ];
    mocks.findPublicOrganization.mockResolvedValue({ id: ORG_A, slug: "first-church" });
    asAdminOf(ORG_A);
  });

  it("keeps a draft off the public homepage and out of another church", async () => {
    const saved = await saveHomepageWelcomeDraft({ ...replacement, expectedRevision: 0 });
    expect(saved).toMatchObject({ status: "SAVED", revision: 1 });
    expect(await publicHomepageWelcome()).toEqual(HOMEPAGE_WELCOME_DEFAULTS);

    asAdminOf(ORG_B);
    expect(await publicHomepageWelcome()).toEqual(HOMEPAGE_WELCOME_DEFAULTS);
    expect(store.welcomes.map((row) => row.organizationId)).toEqual([ORG_A]);
  });

  it("publishes only the selected church and keeps the original as the previous version", async () => {
    const published = await publishHomepageWelcome({ ...replacement, expectedRevision: 0 });
    expect(published).toMatchObject({ status: "PUBLISHED" });
    expect(await publicHomepageWelcome()).toEqual(replacement);
    expect(store.welcomes[0]?.previousHeading).toBe(HOMEPAGE_WELCOME_DEFAULTS.heading);
    expect(store.audits).toEqual(["PUBLISH_HOMEPAGE_WELCOME"]);

    asAdminOf(ORG_B);
    await publishHomepageWelcome({
      heading: "Second church",
      welcomeMessage: "Another welcome",
      introduction: "This is not the public church.",
      expectedRevision: 0,
    });
    expect(await publicHomepageWelcome()).toEqual(replacement);
    expect(store.welcomes.find((row) => row.organizationId === ORG_A)?.publishedHeading).toBe(
      "Welcome friends",
    );
  });

  it("refuses members, signed-out visitors, suspended administrators, and markup", async () => {
    mocks.getOrCreateUserAccount.mockResolvedValue({ id: MEMBER });
    expect(
      await saveHomepageWelcomeDraft({ ...replacement, expectedRevision: 0 }),
    ).toMatchObject({ status: "UNAUTHORIZED" });

    mocks.getOrCreateUserAccount.mockResolvedValue(null);
    expect(await getHomepageWelcomePreview()).toMatchObject({ status: "SIGNED_OUT" });

    asAdminOf(ORG_A);
    store.memberships[0]!.churchAccess = "SUSPENDED";
    expect(
      await publishHomepageWelcome({ ...replacement, expectedRevision: 0 }),
    ).toMatchObject({ status: "UNAUTHORIZED" });
    store.memberships[0]!.churchAccess = "ACTIVE";

    expect(
      await saveHomepageWelcomeDraft({
        ...replacement,
        heading: "<script>alert(1)</script>",
        expectedRevision: 0,
      }),
    ).toMatchObject({ status: "INVALID" });
    expect(store.welcomes).toEqual([]);
    expect(await publicHomepageWelcome()).toEqual(HOMEPAGE_WELCOME_DEFAULTS);
  });

  it("rejects a stale edit and restores the previous published welcome", async () => {
    await saveHomepageWelcomeDraft({ ...replacement, expectedRevision: 0 });
    const conflict = await saveHomepageWelcomeDraft({
      heading: "Too late",
      welcomeMessage: "Too late",
      introduction: "Too late",
      expectedRevision: 0,
    });
    expect(conflict).toMatchObject({ status: "CONFLICT" });
    expect(store.welcomes[0]?.draftHeading).toBe("Welcome friends");

    await publishHomepageWelcome({ ...replacement, expectedRevision: 1 });
    await publishHomepageWelcome({
      heading: "Newer welcome",
      welcomeMessage: "Still here",
      introduction: "The latest text.",
      expectedRevision: 2,
    });
    const restored = await restorePreviousHomepageWelcome(3);
    expect(restored).toMatchObject({ status: "RESTORED", revision: 4 });
    expect(await publicHomepageWelcome()).toEqual(replacement);
    expect(store.welcomes[0]?.previousHeading).toBe("Newer welcome");
    expect(store.audits).toContain("RESTORE_HOMEPAGE_WELCOME");
  });

  it("shows an administrator the saved draft and hides it from a member", async () => {
    await saveHomepageWelcomeDraft({ ...replacement, expectedRevision: 0 });
    const preview = await getHomepageWelcomePreview();
    expect(preview).toMatchObject({ status: "READY", hasDraft: true, draft: replacement });

    mocks.getOrCreateUserAccount.mockResolvedValue({ id: MEMBER });
    expect(await getHomepageWelcomePreview()).toMatchObject({ status: "UNAUTHORIZED" });
  });
});
