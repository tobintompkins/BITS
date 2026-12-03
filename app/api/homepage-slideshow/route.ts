import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

import { isAllowedCheckoutRequestOrigin } from "@/lib/validation/member-stripe-giving";
import { MAX_HOMEPAGE_UPLOAD, prepareHomepagePhoto } from "@/lib/validation/homepage-photo";
import { homepagePhotoAdmin } from "@/server/services/homepage-photo.service";
import {
  addHomepageSlideshowPhoto,
  createChurchFamilyFolder,
  deleteChurchFamilyFolder,
  HomepageSlideshowError,
  moveHomepageSlideshowPhoto,
  publicHomepageSlideshow,
  reorderChurchFamilyFolders,
  reorderHomepageSlideshow,
  updateChurchFamilyAlbum,
  updateHomepageSlideshowPhotoDescription,
} from "@/server/services/homepage-slideshow.service";

export const runtime = "nodejs";

async function readPhoto(request: Request): Promise<{ bytes: Buffer } | { error: NextResponse }> {
  const reader = request.body?.getReader();
  if (!reader) return { error: NextResponse.json({ error: "Choose a photo." }, { status: 400 }) };
  let total = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.length;
      if (total > MAX_HOMEPAGE_UPLOAD) {
        await reader.cancel();
        return { error: NextResponse.json({ error: "Choose a photo smaller than 12 MB." }, { status: 413 }) };
      }
      chunks.push(part.value);
    }
    return { bytes: Buffer.concat(chunks) };
  } finally {
    reader.releaseLock();
  }
}

function denied(request: Request) {
  return !request.headers.get("origin") || !isAllowedCheckoutRequestOrigin(request);
}

export async function GET() {
  const photos = await publicHomepageSlideshow();
  return NextResponse.json({ photos });
}

export async function POST(request: Request) {
  if (denied(request)) return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
  if (!await homepagePhotoAdmin()) {
    return NextResponse.json({ error: "Only this church's administrator can change the slideshow." }, { status: 403 });
  }
  const action = request.headers.get("x-slideshow-action");
  try {
    if (action === "reorder") {
      const body = await request.json().catch(() => null) as { albumId?: unknown; ids?: unknown } | null;
      if (!body || typeof body.albumId !== "string" || !Array.isArray(body.ids) || body.ids.some((id) => typeof id !== "string")) {
        return NextResponse.json({ error: "Refresh the folder before reordering." }, { status: 400 });
      }
      await reorderHomepageSlideshow(body.albumId, body.ids);
      revalidatePath("/");
      revalidatePath("/church-family");
      return NextResponse.json({ ok: true });
    }
    if (action === "move") {
      const body = await request.json().catch(() => null) as { id?: unknown; albumId?: unknown } | null;
      if (!body || typeof body.id !== "string" || typeof body.albumId !== "string") {
        return NextResponse.json({ error: "Choose a photo and an album." }, { status: 400 });
      }
      await moveHomepageSlideshowPhoto(body.id, body.albumId);
      revalidatePath("/");
      revalidatePath("/church-family");
      return NextResponse.json({ ok: true });
    }
    if (action === "update-album") {
      const body = await request.json().catch(() => null) as { id?: unknown; name?: unknown; description?: unknown; coverPhotoId?: unknown } | null;
      if (!body || typeof body.id !== "string" || typeof body.name !== "string" || typeof body.description !== "string" || (body.coverPhotoId !== null && typeof body.coverPhotoId !== "string")) {
        return NextResponse.json({ error: "Enter an album name and description." }, { status: 400 });
      }
      await updateChurchFamilyAlbum({ id: body.id, name: body.name, description: body.description, coverPhotoId: body.coverPhotoId });
      revalidatePath("/");
      revalidatePath("/church-family");
      return NextResponse.json({ ok: true });
    }
    if (action === "create-folder") {
      const form = await request.formData();
      const name = String(form.get("name") ?? "");
      const description = String(form.get("description") ?? "");
      const cover = form.get("cover");
      let prepared = null;
      if (cover instanceof File && cover.size > 0) {
        try {
          prepared = await prepareHomepagePhoto(new Uint8Array(await cover.arrayBuffer()), name);
        } catch {
          return NextResponse.json({ error: "Choose a still JPEG, PNG, or WebP cover photo under 12 MB." }, { status: 400 });
        }
      }
      const saved = await createChurchFamilyFolder({ name, description, cover: prepared });
      revalidatePath("/");
      revalidatePath("/church-family");
      return NextResponse.json(saved);
    }
    if (action === "delete-folder") {
      const body = await request.json().catch(() => null) as { id?: unknown; deletePhotos?: unknown } | null;
      if (!body || typeof body.id !== "string" || typeof body.deletePhotos !== "boolean") {
        return NextResponse.json({ error: "That folder could not be deleted." }, { status: 400 });
      }
      await deleteChurchFamilyFolder(body.id, body.deletePhotos);
      revalidatePath("/");
      revalidatePath("/church-family");
      return NextResponse.json({ ok: true });
    }
    if (action === "reorder-folders") {
      const body = await request.json().catch(() => null) as { ids?: unknown } | null;
      if (!body || !Array.isArray(body.ids) || body.ids.some((id) => typeof id !== "string")) {
        return NextResponse.json({ error: "Refresh the folders before reordering." }, { status: 400 });
      }
      await reorderChurchFamilyFolders(body.ids);
      revalidatePath("/church-family");
      return NextResponse.json({ ok: true });
    }
    if (action === "update-photo") {
      const body = await request.json().catch(() => null) as { id?: unknown; description?: unknown } | null;
      if (!body || typeof body.id !== "string" || typeof body.description !== "string") {
        return NextResponse.json({ error: "Enter a photo description." }, { status: 400 });
      }
      await updateHomepageSlideshowPhotoDescription(body.id, body.description);
      revalidatePath("/");
      revalidatePath("/church-family");
      return NextResponse.json({ ok: true });
    }
    const photo = await readPhoto(request);
    if ("error" in photo) return photo.error;
    let prepared;
    try {
      prepared = await prepareHomepagePhoto(photo.bytes, decodeURIComponent(request.headers.get("x-photo-description") ?? ""));
    } catch {
      return NextResponse.json({ error: "Choose a still JPEG, PNG, or WebP under 12 MB, and add a description (1–200 characters)." }, { status: 400 });
    }
    const albumId = request.headers.get("x-photo-album") ?? "";
    const saved = await addHomepageSlideshowPhoto({ ...prepared, albumId });
    revalidatePath("/");
    revalidatePath("/church-family");
    return NextResponse.json(saved);
  } catch (error) {
    if (error instanceof HomepageSlideshowError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: "The slideshow photo could not be saved. Try again." }, { status: 503 });
  }
}
