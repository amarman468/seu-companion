-- AlterTable: cache live Codeforces ratings & 3-month solved counts on CpProfile
ALTER TABLE "CpProfile"
  ADD COLUMN IF NOT EXISTS "rating" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "maxRating" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "cfRank" TEXT NOT NULL DEFAULT 'unrated',
  ADD COLUMN IF NOT EXISTS "avatar" TEXT,
  ADD COLUMN IF NOT EXISTS "recentSolved" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "lastOnlineAt" INTEGER,
  ADD COLUMN IF NOT EXISTS "lastSyncedAt" TIMESTAMP(3);

-- DropIndex (replaced by composite index)
DROP INDEX IF EXISTS "Comment_postId_idx";

-- CreateIndex: performance indexes for common queries
CREATE INDEX IF NOT EXISTS "User_createdAt_idx" ON "User"("createdAt");
CREATE INDEX IF NOT EXISTS "Comment_postId_createdAt_idx" ON "Comment"("postId", "createdAt");
CREATE INDEX IF NOT EXISTS "FacultyReview_isApproved_createdAt_idx" ON "FacultyReview"("isApproved", "createdAt");
CREATE INDEX IF NOT EXISTS "BloodDonor_isAvailable_updatedAt_idx" ON "BloodDonor"("isAvailable", "updatedAt");
CREATE UNIQUE INDEX IF NOT EXISTS "User_email_lower_key" ON "User" (LOWER("email"));
