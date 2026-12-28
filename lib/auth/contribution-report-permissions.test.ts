import { describe, expect, it } from "vitest";

import { RoleCode } from "@/app/generated/prisma/client";

import {
  canExportContributionReports,
  canViewContributionReports,
} from "./contribution-report-permissions";

describe("contribution report permissions", () => {
  it("allows organization admin, treasurer, and report viewer", () => {
    expect(canViewContributionReports(RoleCode.ORG_ADMIN)).toBe(true);
    expect(canViewContributionReports(RoleCode.TREASURER)).toBe(true);
    expect(canViewContributionReports(RoleCode.REPORT_VIEWER)).toBe(true);
    expect(canExportContributionReports(RoleCode.ORG_ADMIN)).toBe(true);
  });

  it("blocks data entry, donor, and signed-out roles", () => {
    expect(canViewContributionReports(RoleCode.DATA_ENTRY)).toBe(false);
    expect(canViewContributionReports(RoleCode.DONOR)).toBe(false);
    expect(canViewContributionReports(null)).toBe(false);
    expect(canExportContributionReports(RoleCode.DONOR)).toBe(false);
  });
});
