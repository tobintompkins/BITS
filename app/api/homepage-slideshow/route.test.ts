import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  admin: vi.fn(),
  create: vi.fn(),
  origin: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/validation/member-stripe-giving", () => ({ isAllowedCheckoutRequestOrigin: mocks.origin }));
vi.mock("@/server/services/homepage-photo.service", () => ({ homepagePhotoAdmin: mocks.admin }));
vi.mock("@/server/services/homepage-slideshow.service", () => {
  class HomepageSlideshowError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  }
  return {
    HomepageSlideshowError,
    createChurchFamilyFolder: mocks.create,
    addHomepageSlideshowPhoto: vi.fn(),
    deleteChurchFamilyFolder: vi.fn(),
    moveHomepageSlideshowPhoto: vi.fn(),
    publicHomepageSlideshow: vi.fn(async () => []),
    reorderChurchFamilyFolders: vi.fn(),
    reorderHomepageSlideshow: vi.fn(),
    updateChurchFamilyAlbum: vi.fn(),
    updateHomepageSlideshowPhotoDescription: vi.fn(),
  };
});

import { POST } from "./route";

describe("church family folder API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.origin.mockReturnValue(true);
    mocks.admin.mockResolvedValue({ organizationId: "church-a", userAccountId: "admin-a" });
  });

  it("rejects a folder request from a disallowed origin before checking the administrator", async () => {
    mocks.origin.mockReturnValue(false);
    const response = await POST(new Request("http://localhost/api/homepage-slideshow", {
      method: "POST",
      headers: { origin: "https://example.invalid", "x-slideshow-action": "create-folder" },
    }));
    expect(response.status).toBe(403);
    expect(mocks.admin).not.toHaveBeenCalled();
  });

  it("rejects a visitor who is not this church's administrator", async () => {
    mocks.admin.mockResolvedValue(null);
    const form = new FormData();
    form.set("name", "Youth Ministry");
    const response = await POST(new Request("http://localhost/api/homepage-slideshow", {
      method: "POST",
      headers: { origin: "http://localhost:3000", "x-slideshow-action": "create-folder" },
      body: form,
    }));
    expect(response.status).toBe(403);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("returns the folder service error when the name already exists", async () => {
    const { HomepageSlideshowError } = await import("@/server/services/homepage-slideshow.service");
    mocks.create.mockRejectedValue(new HomepageSlideshowError("A folder with that name already exists.", 409));
    const form = new FormData();
    form.set("name", "Our Church");
    form.set("description", "");
    const response = await POST(new Request("http://localhost/api/homepage-slideshow", {
      method: "POST",
      headers: { origin: "http://localhost:3000", "x-slideshow-action": "create-folder" },
      body: form,
    }));
    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({ error: "A folder with that name already exists." });
  });
});
