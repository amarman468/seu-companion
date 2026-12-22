-- Zero-downtime security, privacy, and performance hardening migration (2026-12-23)

-- 1. User session revocation version (invalidates stale JWTs on password reset / role change)
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "sessionVersion" INTEGER NOT NULL DEFAULT 0;

-- 2. FacultyReview persistent anonymity flag (prevents retroactive de-anonymization of historical reviews)
ALTER TABLE "FacultyReview" ADD COLUMN IF NOT EXISTS "isAnonymous" BOOLEAN NOT NULL DEFAULT true;

-- 3. Align Course.departmentId ON DELETE to SET NULL (safe, avoids cascading courses if department deleted)
ALTER TABLE "Course" DROP CONSTRAINT IF EXISTS "Course_departmentId_fkey";
ALTER TABLE "Course" ADD CONSTRAINT "Course_departmentId_fkey"
  FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 4. Add FK constraint on MembershipPayment.reviewedById -> User(id) ON DELETE SET NULL
UPDATE "MembershipPayment"
SET "reviewedById" = NULL
WHERE "reviewedById" IS NOT NULL
  AND "reviewedById" NOT IN (SELECT "id" FROM "User");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'MembershipPayment_reviewedById_fkey'
  ) THEN
    ALTER TABLE "MembershipPayment"
      ADD CONSTRAINT "MembershipPayment_reviewedById_fkey"
      FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 5. Performance & FK indexes
CREATE INDEX IF NOT EXISTS "CampusChatMessage_replyToId_idx" ON "CampusChatMessage"("replyToId");
CREATE INDEX IF NOT EXISTS "FacultyReview_facultyId_isApproved_createdAt_idx" ON "FacultyReview"("facultyId", "isApproved", "createdAt");
DROP INDEX IF EXISTS "FacultyReview_facultyId_isApproved_idx";
CREATE INDEX IF NOT EXISTS "MarketplaceItem_sellerId_isSold_idx" ON "MarketplaceItem"("sellerId", "isSold");
DROP INDEX IF EXISTS "MarketplaceItem_sellerId_idx";
CREATE INDEX IF NOT EXISTS "MembershipPayment_userId_status_idx" ON "MembershipPayment"("userId", "status");
CREATE INDEX IF NOT EXISTS "BusUpdate_reportedAt_idx" ON "BusUpdate"("reportedAt");
CREATE INDEX IF NOT EXISTS "QuestionPaperFile_storageKey_idx" ON "QuestionPaperFile"("storageKey");
