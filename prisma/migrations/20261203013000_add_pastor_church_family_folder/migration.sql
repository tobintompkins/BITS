CREATE UNIQUE INDEX "church_family_albums_organizationId_name_lower_key"
  ON "church_family_albums" ("organizationId", lower("name"));

UPDATE "church_family_albums" AS album
SET "sortOrder" = album."sortOrder" + 1
WHERE NOT EXISTS (
  SELECT 1
  FROM "church_family_albums" AS existing
  WHERE existing."organizationId" = album."organizationId"
    AND lower(existing."name") = lower('Meet Our Pastor and First Lady')
);

INSERT INTO "church_family_albums" (
  "id", "organizationId", "slug", "name", "description", "sortOrder", "createdAt", "updatedAt"
)
SELECT
  gen_random_uuid(),
  organization."id",
  'meet-our-pastor-and-first-lady',
  'Meet Our Pastor and First Lady',
  'See our pastor and first lady.',
  0,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "organizations" AS organization
WHERE NOT EXISTS (
  SELECT 1
  FROM "church_family_albums" AS existing
  WHERE existing."organizationId" = organization."id"
    AND (
      existing."slug" = 'meet-our-pastor-and-first-lady'
      OR lower(existing."name") = lower('Meet Our Pastor and First Lady')
    )
);

INSERT INTO "homepage_slideshow_photos" (
  "id", "organizationId", "albumId", "image", "alt", "sortOrder", "createdAt", "updatedAt"
)
SELECT
  gen_random_uuid(),
  photo."organizationId",
  album."id",
  photo."image",
  photo."alt",
  0,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "homepage_photos" AS photo
JOIN "church_family_albums" AS album
  ON album."organizationId" = photo."organizationId"
 AND lower(album."name") = lower('Meet Our Pastor and First Lady')
WHERE photo."alt" ILIKE '%pastor%'
  AND NOT EXISTS (
    SELECT 1
    FROM "homepage_slideshow_photos" AS existing
    WHERE existing."albumId" = album."id"
  );

UPDATE "church_family_albums" AS album
SET "coverPhotoId" = (
  SELECT photo."id"
  FROM "homepage_slideshow_photos" AS photo
  WHERE photo."albumId" = album."id"
  ORDER BY photo."sortOrder" ASC, photo."createdAt" ASC
  LIMIT 1
)
WHERE album."coverPhotoId" IS NULL
  AND lower(album."name") = lower('Meet Our Pastor and First Lady')
  AND EXISTS (
    SELECT 1 FROM "homepage_slideshow_photos" AS photo WHERE photo."albumId" = album."id"
  );

UPDATE "homepage_slideshow_photos" AS photo
SET "albumId" = album."id"
FROM "church_family_albums" AS album
WHERE photo."albumId" IS NULL
  AND album."organizationId" = photo."organizationId"
  AND lower(album."name") = lower('Our Church Family!');
