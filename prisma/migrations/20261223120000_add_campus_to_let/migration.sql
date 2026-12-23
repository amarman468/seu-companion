-- CreateTable
CREATE TABLE "ToLetListing" (
    "id" TEXT NOT NULL,
    "posterId" TEXT NOT NULL,
    "listingMode" TEXT NOT NULL DEFAULT 'OFFERING',
    "propertyType" TEXT NOT NULL DEFAULT 'Seat',
    "genderPreference" TEXT NOT NULL DEFAULT 'Male',
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "addressHint" TEXT,
    "distanceToCampus" TEXT,
    "rentBdt" INTEGER NOT NULL,
    "advanceBdt" INTEGER,
    "utilitiesIncluded" BOOLEAN NOT NULL DEFAULT false,
    "availableFrom" TEXT NOT NULL,
    "seatsCount" INTEGER NOT NULL DEFAULT 1,
    "amenities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "contactInfo" TEXT NOT NULL,
    "isBooked" BOOLEAN NOT NULL DEFAULT false,
    "isApproved" BOOLEAN NOT NULL DEFAULT true,
    "isFlagged" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ToLetListing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ToLetPhoto" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storageKey" TEXT,
    "data" BYTEA,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ToLetPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ToLetFlag" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ToLetFlag_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ToLetListing_isApproved_isBooked_createdAt_idx" ON "ToLetListing"("isApproved", "isBooked", "createdAt");

-- CreateIndex
CREATE INDEX "ToLetListing_listingMode_area_isApproved_idx" ON "ToLetListing"("listingMode", "area", "isApproved");

-- CreateIndex
CREATE INDEX "ToLetListing_genderPreference_isApproved_idx" ON "ToLetListing"("genderPreference", "isApproved");

-- CreateIndex
CREATE INDEX "ToLetListing_posterId_isBooked_idx" ON "ToLetListing"("posterId", "isBooked");

-- CreateIndex
CREATE INDEX "ToLetListing_isFlagged_isApproved_idx" ON "ToLetListing"("isFlagged", "isApproved");

-- CreateIndex
CREATE INDEX "ToLetPhoto_listingId_sortOrder_idx" ON "ToLetPhoto"("listingId", "sortOrder");

-- CreateIndex
CREATE INDEX "ToLetPhoto_storageKey_idx" ON "ToLetPhoto"("storageKey");

-- CreateIndex
CREATE UNIQUE INDEX "ToLetFlag_listingId_userId_key" ON "ToLetFlag"("listingId", "userId");

-- CreateIndex
CREATE INDEX "ToLetFlag_listingId_idx" ON "ToLetFlag"("listingId");

-- AddForeignKey
ALTER TABLE "ToLetListing" ADD CONSTRAINT "ToLetListing_posterId_fkey" FOREIGN KEY ("posterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ToLetPhoto" ADD CONSTRAINT "ToLetPhoto_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "ToLetListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ToLetFlag" ADD CONSTRAINT "ToLetFlag_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "ToLetListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ToLetFlag" ADD CONSTRAINT "ToLetFlag_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
