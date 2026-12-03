CREATE TABLE "church_family_albums" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "slug" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL,
  "coverPhotoId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "church_family_albums_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "church_family_albums_organizationId_slug_key" ON "church_family_albums"("organizationId", "slug");
CREATE INDEX "church_family_albums_organizationId_sortOrder_idx" ON "church_family_albums"("organizationId", "sortOrder");
CREATE UNIQUE INDEX "church_family_albums_coverPhotoId_key" ON "church_family_albums"("coverPhotoId");

ALTER TABLE "church_family_albums"
  ADD CONSTRAINT "church_family_albums_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "church_family_albums" ("id", "organizationId", "slug", "name", "description", "sortOrder", "createdAt", "updatedAt")
SELECT gen_random_uuid(), organization."id", album.slug, album.name, album.description, album.sort_order, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "organizations" AS organization
CROSS JOIN (
  VALUES
    ('our-church', 'Our Church', 'See our church building, sanctuary, and gathering spaces.', 0),
    ('our-church-family', 'Our Church Family!', 'Meet the people who make First UPC of Saco feel like home.', 1),
    ('our-church-events', 'Our Church Events', 'See special services, celebrations, and church activities.', 2)
) AS album(slug, name, description, sort_order);

ALTER TABLE "homepage_slideshow_photos" ADD COLUMN "albumId" UUID;

UPDATE "homepage_slideshow_photos" AS photo
SET "albumId" = album."id"
FROM "church_family_albums" AS album
WHERE album."organizationId" = photo."organizationId"
  AND album."slug" = 'our-church-family';

ALTER TABLE "homepage_slideshow_photos" ALTER COLUMN "albumId" SET NOT NULL;

ALTER TABLE "homepage_slideshow_photos"
  ADD CONSTRAINT "homepage_slideshow_photos_albumId_fkey"
  FOREIGN KEY ("albumId") REFERENCES "church_family_albums"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "homepage_slideshow_photos_albumId_idx" ON "homepage_slideshow_photos"("albumId");

ALTER TABLE "church_family_albums"
  ADD CONSTRAINT "church_family_albums_coverPhotoId_fkey"
  FOREIGN KEY ("coverPhotoId") REFERENCES "homepage_slideshow_photos"("id") ON DELETE SET NULL ON UPDATE CASCADE;
