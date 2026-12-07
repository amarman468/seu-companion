-- Add BloodDonor, CpProfile, and SmartQuizAttempt tables
CREATE TABLE IF NOT EXISTS "BloodDonor" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "bloodGroup" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "department" TEXT,
    "batch" TEXT,
    "lastDonateDate" TIMESTAMP(3),
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BloodDonor_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "BloodDonor_userId_key" ON "BloodDonor"("userId");
CREATE INDEX IF NOT EXISTS "BloodDonor_bloodGroup_isAvailable_idx" ON "BloodDonor"("bloodGroup", "isAvailable");

ALTER TABLE "BloodDonor" DROP CONSTRAINT IF EXISTS "BloodDonor_userId_fkey";
ALTER TABLE "BloodDonor" ADD CONSTRAINT "BloodDonor_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "CpProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "handle" TEXT NOT NULL,
    "displayName" TEXT,
    "batch" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CpProfile_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CpProfile_userId_key" ON "CpProfile"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "CpProfile_handle_key" ON "CpProfile"("handle");

ALTER TABLE "CpProfile" DROP CONSTRAINT IF EXISTS "CpProfile_userId_fkey";
ALTER TABLE "CpProfile" ADD CONSTRAINT "CpProfile_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "SmartQuizAttempt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "courseCode" TEXT,
    "topic" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "totalQuestions" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SmartQuizAttempt_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SmartQuizAttempt_userId_createdAt_idx" ON "SmartQuizAttempt"("userId", "createdAt");

ALTER TABLE "SmartQuizAttempt" DROP CONSTRAINT IF EXISTS "SmartQuizAttempt_userId_fkey";
ALTER TABLE "SmartQuizAttempt" ADD CONSTRAINT "SmartQuizAttempt_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
