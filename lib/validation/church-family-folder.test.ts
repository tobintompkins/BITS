import { describe, expect, it } from "vitest";

import { folderDescription, folderName, folderSlug } from "./church-family-folder";

describe("church family folder text", () => {
  it("requires a trimmed folder name", () => {
    expect(folderName("  ")).toBeNull();
    expect(folderName("  Youth Ministry  ")).toBe("Youth Ministry");
  });

  it("rejects markup in a folder name or description", () => {
    expect(folderName("<script>")).toBeNull();
    expect(folderDescription("Hello <b>friends</b>")).toBeNull();
  });

  it("allows an empty description and keeps a written one", () => {
    expect(folderDescription("   ")).toBe("");
    expect(folderDescription("  See our church family. ")).toBe("See our church family.");
  });

  it("builds a stable slug from the folder name", () => {
    expect(folderSlug("Meet Our Pastor and First Lady")).toBe("meet-our-pastor-and-first-lady");
    expect(folderSlug("!!!")).toBe("folder");
  });
});
