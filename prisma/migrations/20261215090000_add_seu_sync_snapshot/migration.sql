-- CreateTable
CREATE TABLE IF NOT EXISTS "SeuSyncSnapshot" (
    "key" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "sourceUrl" TEXT,
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeuSyncSnapshot_pkey" PRIMARY KEY ("key")
);
