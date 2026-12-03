import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL("../../prisma/migrations/20261203013000_add_pastor_church_family_folder/migration.sql", import.meta.url),
  "utf8",
);

describe("pastor church family folder migration", () => {
  it("creates Meet Our Pastor and First Lady without duplicating an existing folder", () => {
    expect(migration).toContain("'Meet Our Pastor and First Lady'");
    expect(migration).toContain("lower(existing.\"name\") = lower('Meet Our Pastor and First Lady')");
    expect(migration).toContain("NOT EXISTS");
  });

  it("keeps the homepage pastor photo and only copies it into the gallery when appropriate", () => {
    expect(migration).not.toMatch(/UPDATE\s+"homepage_photos"/i);
    expect(migration).not.toMatch(/DELETE\s+FROM\s+"homepage_photos"/i);
    expect(migration).toContain('FROM "homepage_photos" AS photo');
    expect(migration).toContain('photo."alt" ILIKE \'%pastor%\'');
    expect(migration).toContain("NOT EXISTS");
  });

  it("leaves existing gallery photos in place and files photos without a folder under Our Church Family!", () => {
    expect(migration).not.toMatch(/DELETE\s+FROM\s+"homepage_slideshow_photos"/i);
    expect(migration).toContain("photo.\"albumId\" IS NULL");
    expect(migration).toContain("lower('Our Church Family!')");
  });

  it("prevents two folders in one church from sharing a name regardless of case", () => {
    expect(migration).toContain("church_family_albums_organizationId_name_lower_key");
    expect(migration).toContain('lower("name")');
  });
});
