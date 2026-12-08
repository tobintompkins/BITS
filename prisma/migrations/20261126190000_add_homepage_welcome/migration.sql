CREATE TABLE "homepage_welcomes" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "draftHeading" TEXT NOT NULL,
    "draftWelcomeMessage" TEXT NOT NULL,
    "draftIntroduction" TEXT NOT NULL,
    "draftRevision" INTEGER NOT NULL DEFAULT 1,
    "draftUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "draftUpdatedByUserAccountId" UUID,
    "publishedHeading" TEXT,
    "publishedWelcomeMessage" TEXT,
    "publishedIntroduction" TEXT,
    "publishedAt" TIMESTAMP(3),
    "publishedByUserAccountId" UUID,
    "previousHeading" TEXT,
    "previousWelcomeMessage" TEXT,
    "previousIntroduction" TEXT,
    "previousPublishedAt" TIMESTAMP(3),
    "previousPublishedByUserAccountId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "homepage_welcomes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "homepage_welcomes_organizationId_key" ON "homepage_welcomes"("organizationId");

ALTER TABLE "homepage_welcomes" ADD CONSTRAINT "homepage_welcomes_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
