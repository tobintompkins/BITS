import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { ChurchFamilyFolderForm } from "./church-family-folder-form";

describe("church family folder form", () => {
  it("shows the create button and keeps the form closed until it is opened", () => {
    const html = renderToStaticMarkup(createElement(ChurchFamilyFolderForm));
    expect(html).toContain("Create New Folder");
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("Create Folder");
  });
});
