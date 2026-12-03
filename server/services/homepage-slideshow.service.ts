import type { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { lockOrganizationForLedger } from "@/lib/batches/ledger-locks";
import { findPublicOrganization } from "@/server/repositories/public-organization.repository";
import { createAuditEvent } from "@/server/repositories/audit-event.repository";
import { folderDescription, folderName, folderSlug } from "@/lib/validation/church-family-folder";
import { homepagePhotoAdmin } from "@/server/services/homepage-photo.service";

export const MAX_HOMEPAGE_SLIDESHOW_PHOTOS = 12;
const PHOTO_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const CHURCH_FAMILY_ALBUM_DEFAULTS = [
  { slug: "meet-our-pastor-and-first-lady", name: "Meet Our Pastor and First Lady", description: "See our pastor and first lady.", sortOrder: 0 },
  { slug: "our-church", name: "Our Church", description: "See our church building, sanctuary, and gathering spaces.", sortOrder: 1 },
  { slug: "our-church-family", name: "Our Church Family!", description: "Meet the people who make First UPC of Saco feel like home.", sortOrder: 2 },
  { slug: "our-church-events", name: "Our Church Events", description: "See special services, celebrations, and church activities.", sortOrder: 3 },
] as const;

export type ChurchFamilyAlbumRecord = {
  id: string;
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
  coverPhotoId: string | null;
  photoCount: number;
};

export class HomepageSlideshowError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

function isSlideshowStorageMissing(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error ? String(error.code) : "";
  const message = "message" in error && error.message != null ? String(error.message) : "";
  return code === "P2021" || /homepage_slideshow_photos|church_family_albums/i.test(message);
}

export async function publicHomepageSlideshow() {
  try {
    const organization = await findPublicOrganization();
    if (!organization) return [];
    return await prisma.homepageSlideshowPhoto.findMany({
      where: { organizationId: organization.id },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, alt: true, sortOrder: true, albumId: true },
    });
  } catch {
    return [];
  }
}

export async function publicHomepageSlideshowImage(id: string) {
  if (!PHOTO_ID.test(id)) return null;
  try {
    const organization = await findPublicOrganization();
    if (!organization) return null;
    const photo = await prisma.homepageSlideshowPhoto.findFirst({
      where: { id, organizationId: organization.id },
      select: { image: true },
    });
    return photo?.image ?? null;
  } catch {
    return null;
  }
}

async function requireSlideshowAdmin(db: Prisma.TransactionClient = prisma) {
  const access = await homepagePhotoAdmin(db);
  if (!access) throw new HomepageSlideshowError("Only this church's administrator can change the slideshow.", 403);
  return access;
}

function fallbackAlbums(): ChurchFamilyAlbumRecord[] {
  return CHURCH_FAMILY_ALBUM_DEFAULTS.map((album) => ({
    ...album,
    id: "",
    coverPhotoId: null,
    photoCount: 0,
  }));
}

async function ensureChurchFamilyAlbums(organizationId: string, db: Prisma.TransactionClient | typeof prisma = prisma) {
  const count = await db.churchFamilyAlbum.count({ where: { organizationId } });
  if (count > 0) return;
  await db.churchFamilyAlbum.createMany({
    data: CHURCH_FAMILY_ALBUM_DEFAULTS.map((album) => ({ organizationId, ...album })),
  });
}

export async function publicChurchFamilyAlbums() {
  try {
    const organization = await findPublicOrganization();
    if (!organization) return [];
    await ensureChurchFamilyAlbums(organization.id);
    const albums = await prisma.churchFamilyAlbum.findMany({
      where: { organizationId: organization.id },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        sortOrder: true,
        coverPhotoId: true,
        _count: { select: { photos: true } },
      },
    });
    return albums.map((album) => ({
      id: album.id,
      slug: album.slug,
      name: album.name,
      description: album.description,
      sortOrder: album.sortOrder,
      coverPhotoId: album.coverPhotoId,
      photoCount: album._count.photos,
    }));
  } catch {
    return fallbackAlbums();
  }
}

export async function addHomepageSlideshowPhoto(input: { image: Uint8Array; alt: string; albumId: string }) {
  const access = await requireSlideshowAdmin();
  try {
    return await prisma.$transaction(async (tx) => {
      if (!await lockOrganizationForLedger(tx, access.organizationId)) throw new HomepageSlideshowError("Church unavailable.", 403);
      const currentAccess = await requireSlideshowAdmin(tx);
      if (currentAccess.organizationId !== access.organizationId || currentAccess.userAccountId !== access.userAccountId) {
        throw new HomepageSlideshowError("Administrator access changed. Refresh the page.", 403);
      }
      if (!PHOTO_ID.test(input.albumId)) throw new HomepageSlideshowError("Choose an album for this photo.", 400);
      const album = await tx.churchFamilyAlbum.findFirst({
        where: { id: input.albumId, organizationId: access.organizationId },
        select: { id: true, name: true },
      });
      if (!album) throw new HomepageSlideshowError("Choose an album for this photo.", 400);
      const count = await tx.homepageSlideshowPhoto.count({ where: { organizationId: access.organizationId } });
      if (count >= MAX_HOMEPAGE_SLIDESHOW_PHOTOS) {
        throw new HomepageSlideshowError("The slideshow can hold 12 photos. Remove one before adding another.", 400);
      }
      const last = await tx.homepageSlideshowPhoto.findFirst({
        where: { organizationId: access.organizationId },
        orderBy: { sortOrder: "desc" },
        select: { sortOrder: true },
      });
      const saved = await tx.homepageSlideshowPhoto.create({
        data: {
          organizationId: access.organizationId,
          albumId: album.id,
          image: new Uint8Array(input.image),
          alt: input.alt,
          sortOrder: (last?.sortOrder ?? -1) + 1,
        },
        select: { id: true, alt: true, sortOrder: true, albumId: true },
      });
      await createAuditEvent({
        organizationId: access.organizationId,
        actorUserAccountId: access.userAccountId,
        action: "ADD_HOMEPAGE_SLIDESHOW_PHOTO",
        entityType: "HomepageSlideshowPhoto",
        entityId: saved.id,
        changes: [
          { field: "alt", oldValue: null, newValue: saved.alt },
          { field: "album", oldValue: null, newValue: album.name },
        ],
      }, tx);
      return saved;
    });
  } catch (error) {
    if (error instanceof HomepageSlideshowError) throw error;
    if (isSlideshowStorageMissing(error)) {
      throw new HomepageSlideshowError("Slideshow storage is not ready yet. Apply the slideshow migration, then try again.", 503);
    }
    throw error;
  }
}

export async function removeHomepageSlideshowPhoto(id: string) {
  if (!PHOTO_ID.test(id)) throw new HomepageSlideshowError("That slideshow photo was not found.", 404);
  const access = await requireSlideshowAdmin();
  try {
    return await prisma.$transaction(async (tx) => {
      if (!await lockOrganizationForLedger(tx, access.organizationId)) throw new HomepageSlideshowError("Church unavailable.", 403);
      await requireSlideshowAdmin(tx);
      const existing = await tx.homepageSlideshowPhoto.findFirst({
        where: { id, organizationId: access.organizationId },
        select: { id: true, alt: true },
      });
      if (!existing) throw new HomepageSlideshowError("That slideshow photo was not found.", 404);
      await tx.homepageSlideshowPhoto.delete({ where: { id: existing.id } });
      await createAuditEvent({
        organizationId: access.organizationId,
        actorUserAccountId: access.userAccountId,
        action: "REMOVE_HOMEPAGE_SLIDESHOW_PHOTO",
        entityType: "HomepageSlideshowPhoto",
        entityId: existing.id,
        changes: [{ field: "alt", oldValue: existing.alt, newValue: null }],
      }, tx);
    });
  } catch (error) {
    if (error instanceof HomepageSlideshowError) throw error;
    if (isSlideshowStorageMissing(error)) {
      throw new HomepageSlideshowError("Slideshow storage is not ready yet. Apply the slideshow migration, then try again.", 503);
    }
    throw error;
  }
}

export async function reorderHomepageSlideshow(albumId: string, ids: string[]) {
  if (!PHOTO_ID.test(albumId) || !ids.every((id) => PHOTO_ID.test(id))) throw new HomepageSlideshowError("Refresh the folder before reordering.", 409);
  const access = await requireSlideshowAdmin();
  try {
    return await prisma.$transaction(async (tx) => {
      if (!await lockOrganizationForLedger(tx, access.organizationId)) throw new HomepageSlideshowError("Church unavailable.", 403);
      await requireSlideshowAdmin(tx);
      const album = await tx.churchFamilyAlbum.findFirst({
        where: { id: albumId, organizationId: access.organizationId },
        select: { id: true },
      });
      if (!album) throw new HomepageSlideshowError("That folder was not found.", 404);
      const photos = await tx.homepageSlideshowPhoto.findMany({
        where: { organizationId: access.organizationId, albumId: album.id },
        select: { id: true },
      });
      const current = new Set(photos.map((photo) => photo.id));
      if (ids.length !== current.size || new Set(ids).size !== ids.length || ids.some((id) => !current.has(id))) {
        throw new HomepageSlideshowError("Refresh the folder before reordering.", 409);
      }
      for (const [index, id] of ids.entries()) {
        await tx.homepageSlideshowPhoto.update({ where: { id }, data: { sortOrder: index } });
      }
      await createAuditEvent({
        organizationId: access.organizationId,
        actorUserAccountId: access.userAccountId,
        action: "REORDER_HOMEPAGE_SLIDESHOW_PHOTOS",
        entityType: "HomepageSlideshowPhoto",
        entityId: access.organizationId,
        changes: [{ field: "order", oldValue: photos.map((photo) => photo.id).join(","), newValue: ids.join(",") }],
      }, tx);
    });
  } catch (error) {
    if (error instanceof HomepageSlideshowError) throw error;
    if (isSlideshowStorageMissing(error)) {
      throw new HomepageSlideshowError("Slideshow storage is not ready yet. Apply the slideshow migration, then try again.", 503);
    }
    throw error;
  }
}

export async function moveHomepageSlideshowPhoto(id: string, albumId: string) {
  if (!PHOTO_ID.test(id) || !PHOTO_ID.test(albumId)) throw new HomepageSlideshowError("Choose a photo and an album.", 400);
  const access = await requireSlideshowAdmin();
  try {
    return await prisma.$transaction(async (tx) => {
      if (!await lockOrganizationForLedger(tx, access.organizationId)) throw new HomepageSlideshowError("Church unavailable.", 403);
      await requireSlideshowAdmin(tx);
      const existing = await tx.homepageSlideshowPhoto.findFirst({
        where: { id, organizationId: access.organizationId },
        select: { id: true, albumId: true },
      });
      if (!existing) throw new HomepageSlideshowError("That slideshow photo was not found.", 404);
      const album = await tx.churchFamilyAlbum.findFirst({
        where: { id: albumId, organizationId: access.organizationId },
        select: { id: true, name: true },
      });
      if (!album) throw new HomepageSlideshowError("Choose an album for this photo.", 400);
      if (existing.albumId === album.id) return;
      await tx.churchFamilyAlbum.updateMany({
        where: { organizationId: access.organizationId, coverPhotoId: existing.id },
        data: { coverPhotoId: null },
      });
      await tx.homepageSlideshowPhoto.update({ where: { id: existing.id }, data: { albumId: album.id } });
      await createAuditEvent({
        organizationId: access.organizationId,
        actorUserAccountId: access.userAccountId,
        action: "MOVE_HOMEPAGE_SLIDESHOW_PHOTO",
        entityType: "HomepageSlideshowPhoto",
        entityId: existing.id,
        changes: [{ field: "album", oldValue: existing.albumId, newValue: album.name }],
      }, tx);
    });
  } catch (error) {
    if (error instanceof HomepageSlideshowError) throw error;
    if (isSlideshowStorageMissing(error)) {
      throw new HomepageSlideshowError("Slideshow storage is not ready yet. Apply the slideshow migration, then try again.", 503);
    }
    throw error;
  }
}

export async function updateChurchFamilyAlbum(input: { id: string; name: string; description: string; coverPhotoId: string | null }) {
  if (!PHOTO_ID.test(input.id)) throw new HomepageSlideshowError("That folder was not found.", 404);
  const name = folderName(input.name);
  const description = folderDescription(input.description);
  if (!name || description === null) throw new HomepageSlideshowError("Enter a folder name without markup.", 400);
  if (input.coverPhotoId && !PHOTO_ID.test(input.coverPhotoId)) throw new HomepageSlideshowError("Choose a cover photo from this album.", 400);
  const access = await requireSlideshowAdmin();
  try {
    return await prisma.$transaction(async (tx) => {
      if (!await lockOrganizationForLedger(tx, access.organizationId)) throw new HomepageSlideshowError("Church unavailable.", 403);
      await requireSlideshowAdmin(tx);
      const album = await tx.churchFamilyAlbum.findFirst({
        where: { id: input.id, organizationId: access.organizationId },
        select: { id: true, name: true, description: true, coverPhotoId: true },
      });
      if (!album) throw new HomepageSlideshowError("That folder was not found.", 404);
      const duplicate = await tx.churchFamilyAlbum.findFirst({
        where: {
          organizationId: access.organizationId,
          id: { not: album.id },
          name: { equals: name, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (duplicate) throw new HomepageSlideshowError("A folder with that name already exists.", 409);
      if (input.coverPhotoId) {
        const cover = await tx.homepageSlideshowPhoto.findFirst({
          where: { id: input.coverPhotoId, albumId: album.id, organizationId: access.organizationId },
          select: { id: true },
        });
        if (!cover) throw new HomepageSlideshowError("Choose a cover photo from this album.", 400);
      }
      await tx.churchFamilyAlbum.update({
        where: { id: album.id },
        data: { name, description, coverPhotoId: input.coverPhotoId },
      });
      await createAuditEvent({
        organizationId: access.organizationId,
        actorUserAccountId: access.userAccountId,
        action: "UPDATE_CHURCH_FAMILY_ALBUM",
        entityType: "ChurchFamilyAlbum",
        entityId: album.id,
        changes: [
          { field: "name", oldValue: album.name, newValue: name },
          { field: "description", oldValue: album.description, newValue: description },
        ],
      }, tx);
    });
  } catch (error) {
    if (error instanceof HomepageSlideshowError) throw error;
    if (isSlideshowStorageMissing(error)) {
      throw new HomepageSlideshowError("Slideshow storage is not ready yet. Apply the slideshow migration, then try again.", 503);
    }
    throw error;
  }
}

async function unusedFolderSlug(organizationId: string, name: string, db: Prisma.TransactionClient) {
  const base = folderSlug(name);
  for (let suffix = 0; suffix < 50; suffix += 1) {
    const slug = suffix === 0 ? base : `${base}-${suffix + 1}`;
    const existing = await db.churchFamilyAlbum.findFirst({
      where: { organizationId, slug },
      select: { id: true },
    });
    if (!existing) return slug;
  }
  throw new HomepageSlideshowError("Choose a different folder name.", 409);
}

export async function createChurchFamilyFolder(input: { name: string; description: string; cover: { image: Uint8Array; alt: string } | null }) {
  const name = folderName(input.name);
  const description = folderDescription(input.description);
  if (!name || description === null) throw new HomepageSlideshowError("Enter a folder name without markup.", 400);
  const access = await requireSlideshowAdmin();
  try {
    return await prisma.$transaction(async (tx) => {
      if (!await lockOrganizationForLedger(tx, access.organizationId)) throw new HomepageSlideshowError("Church unavailable.", 403);
      await requireSlideshowAdmin(tx);
      const duplicate = await tx.churchFamilyAlbum.findFirst({
        where: { organizationId: access.organizationId, name: { equals: name, mode: "insensitive" } },
        select: { id: true },
      });
      if (duplicate) throw new HomepageSlideshowError("A folder with that name already exists.", 409);
      const last = await tx.churchFamilyAlbum.findFirst({
        where: { organizationId: access.organizationId },
        orderBy: { sortOrder: "desc" },
        select: { sortOrder: true },
      });
      const created = await tx.churchFamilyAlbum.create({
        data: {
          organizationId: access.organizationId,
          slug: await unusedFolderSlug(access.organizationId, name, tx),
          name,
          description,
          sortOrder: (last?.sortOrder ?? -1) + 1,
        },
        select: { id: true, name: true, slug: true },
      });
      if (input.cover) {
        const count = await tx.homepageSlideshowPhoto.count({ where: { organizationId: access.organizationId } });
        if (count >= MAX_HOMEPAGE_SLIDESHOW_PHOTOS) {
          throw new HomepageSlideshowError("The gallery can hold 12 photos. Remove one before adding a cover photo.", 400);
        }
        const photo = await tx.homepageSlideshowPhoto.create({
          data: {
            organizationId: access.organizationId,
            albumId: created.id,
            image: new Uint8Array(input.cover.image),
            alt: input.cover.alt,
            sortOrder: 0,
          },
          select: { id: true },
        });
        await tx.churchFamilyAlbum.update({ where: { id: created.id }, data: { coverPhotoId: photo.id } });
      }
      await createAuditEvent({
        organizationId: access.organizationId,
        actorUserAccountId: access.userAccountId,
        action: "CREATE_CHURCH_FAMILY_FOLDER",
        entityType: "ChurchFamilyAlbum",
        entityId: created.id,
        changes: [{ field: "name", oldValue: null, newValue: created.name }],
      }, tx);
      return created;
    });
  } catch (error) {
    if (error instanceof HomepageSlideshowError) throw error;
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      throw new HomepageSlideshowError("A folder with that name already exists.", 409);
    }
    if (isSlideshowStorageMissing(error)) {
      throw new HomepageSlideshowError("Slideshow storage is not ready yet. Apply the slideshow migration, then try again.", 503);
    }
    throw error;
  }
}

export async function deleteChurchFamilyFolder(id: string, deletePhotos: boolean) {
  if (!PHOTO_ID.test(id)) throw new HomepageSlideshowError("That folder was not found.", 404);
  const access = await requireSlideshowAdmin();
  try {
    return await prisma.$transaction(async (tx) => {
      if (!await lockOrganizationForLedger(tx, access.organizationId)) throw new HomepageSlideshowError("Church unavailable.", 403);
      await requireSlideshowAdmin(tx);
      const album = await tx.churchFamilyAlbum.findFirst({
        where: { id, organizationId: access.organizationId },
        select: { id: true, name: true, _count: { select: { photos: true } } },
      });
      if (!album) throw new HomepageSlideshowError("That folder was not found.", 404);
      if (album._count.photos > 0 && !deletePhotos) {
        throw new HomepageSlideshowError("Move the photos to another folder first, or confirm that this folder and its photos should be deleted.", 409);
      }
      await tx.churchFamilyAlbum.update({ where: { id: album.id }, data: { coverPhotoId: null } });
      if (deletePhotos) {
        await tx.homepageSlideshowPhoto.deleteMany({ where: { albumId: album.id, organizationId: access.organizationId } });
      }
      await tx.churchFamilyAlbum.delete({ where: { id: album.id } });
      await createAuditEvent({
        organizationId: access.organizationId,
        actorUserAccountId: access.userAccountId,
        action: "DELETE_CHURCH_FAMILY_FOLDER",
        entityType: "ChurchFamilyAlbum",
        entityId: album.id,
        changes: [{ field: "name", oldValue: album.name, newValue: null }],
      }, tx);
    });
  } catch (error) {
    if (error instanceof HomepageSlideshowError) throw error;
    if (isSlideshowStorageMissing(error)) {
      throw new HomepageSlideshowError("Slideshow storage is not ready yet. Apply the slideshow migration, then try again.", 503);
    }
    throw error;
  }
}

export async function reorderChurchFamilyFolders(ids: string[]) {
  if (!ids.every((id) => PHOTO_ID.test(id))) throw new HomepageSlideshowError("Refresh the folders before reordering.", 409);
  const access = await requireSlideshowAdmin();
  try {
    return await prisma.$transaction(async (tx) => {
      if (!await lockOrganizationForLedger(tx, access.organizationId)) throw new HomepageSlideshowError("Church unavailable.", 403);
      await requireSlideshowAdmin(tx);
      const albums = await tx.churchFamilyAlbum.findMany({
        where: { organizationId: access.organizationId },
        select: { id: true },
      });
      const current = new Set(albums.map((album) => album.id));
      if (ids.length !== current.size || new Set(ids).size !== ids.length || ids.some((id) => !current.has(id))) {
        throw new HomepageSlideshowError("Refresh the folders before reordering.", 409);
      }
      for (const [index, id] of ids.entries()) {
        await tx.churchFamilyAlbum.update({ where: { id }, data: { sortOrder: index } });
      }
      await createAuditEvent({
        organizationId: access.organizationId,
        actorUserAccountId: access.userAccountId,
        action: "REORDER_CHURCH_FAMILY_FOLDERS",
        entityType: "ChurchFamilyAlbum",
        entityId: access.organizationId,
        changes: [{ field: "order", oldValue: albums.map((album) => album.id).join(","), newValue: ids.join(",") }],
      }, tx);
    });
  } catch (error) {
    if (error instanceof HomepageSlideshowError) throw error;
    if (isSlideshowStorageMissing(error)) {
      throw new HomepageSlideshowError("Slideshow storage is not ready yet. Apply the slideshow migration, then try again.", 503);
    }
    throw error;
  }
}

export async function updateHomepageSlideshowPhotoDescription(id: string, description: string) {
  if (!PHOTO_ID.test(id)) throw new HomepageSlideshowError("That photo was not found.", 404);
  const alt = description.trim().replace(/\s+/g, " ");
  if (!alt || alt.length > 200 || /[<>]/.test(alt)) throw new HomepageSlideshowError("Enter a photo description of 1–200 characters without markup.", 400);
  const access = await requireSlideshowAdmin();
  try {
    return await prisma.$transaction(async (tx) => {
      if (!await lockOrganizationForLedger(tx, access.organizationId)) throw new HomepageSlideshowError("Church unavailable.", 403);
      await requireSlideshowAdmin(tx);
      const existing = await tx.homepageSlideshowPhoto.findFirst({
        where: { id, organizationId: access.organizationId },
        select: { id: true, alt: true },
      });
      if (!existing) throw new HomepageSlideshowError("That photo was not found.", 404);
      await tx.homepageSlideshowPhoto.update({ where: { id: existing.id }, data: { alt } });
      await createAuditEvent({
        organizationId: access.organizationId,
        actorUserAccountId: access.userAccountId,
        action: "UPDATE_HOMEPAGE_SLIDESHOW_PHOTO",
        entityType: "HomepageSlideshowPhoto",
        entityId: existing.id,
        changes: [{ field: "alt", oldValue: existing.alt, newValue: alt }],
      }, tx);
    });
  } catch (error) {
    if (error instanceof HomepageSlideshowError) throw error;
    if (isSlideshowStorageMissing(error)) {
      throw new HomepageSlideshowError("Slideshow storage is not ready yet. Apply the slideshow migration, then try again.", 503);
    }
    throw error;
  }
}
