-- CreateTable
CREATE TABLE "UmsSyncToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'extension',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UmsSyncToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentTuitionSnapshot" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "semesterLabel" TEXT,
    "totalPayableBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalPaidBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalDueBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "waiverPercent" DOUBLE PRECISION,
    "installments" JSONB,
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentTuitionSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UmsSyncLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "sections" JSONB NOT NULL,
    "counts" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UmsSyncLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UmsSyncToken_tokenHash_key" ON "UmsSyncToken"("tokenHash");

-- CreateIndex
CREATE INDEX "UmsSyncToken_userId_createdAt_idx" ON "UmsSyncToken"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "UmsSyncToken_expiresAt_idx" ON "UmsSyncToken"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "StudentTuitionSnapshot_userId_key" ON "StudentTuitionSnapshot"("userId");

-- CreateIndex
CREATE INDEX "UmsSyncLog_userId_createdAt_idx" ON "UmsSyncLog"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "UmsSyncToken" ADD CONSTRAINT "UmsSyncToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentTuitionSnapshot" ADD CONSTRAINT "StudentTuitionSnapshot_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UmsSyncLog" ADD CONSTRAINT "UmsSyncLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
