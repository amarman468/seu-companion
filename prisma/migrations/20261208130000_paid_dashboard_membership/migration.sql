-- CreateEnum: MembershipStatus, PaymentMethod, PaymentReviewStatus
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'MembershipStatus') THEN
    CREATE TYPE "MembershipStatus" AS ENUM ('UNPAID', 'PENDING', 'ACTIVE', 'EXPIRED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'PaymentMethod') THEN
    CREATE TYPE "PaymentMethod" AS ENUM ('BKASH_MANUAL', 'NAGAD_MANUAL', 'ACCESS_CODE', 'SSLCOMMERZ');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'PaymentReviewStatus') THEN
    CREATE TYPE "PaymentReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
  END IF;
END $$;

-- AlterTable: User (add membership status & expiry; grandfather all existing users as ACTIVE)
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "membershipStatus" "MembershipStatus" NOT NULL DEFAULT 'UNPAID',
  ADD COLUMN IF NOT EXISTS "membershipExpiresAt" TIMESTAMP(3);

UPDATE "User"
  SET "membershipStatus" = 'ACTIVE'
  WHERE "membershipStatus" = 'UNPAID';

-- CreateTable: MembershipPayment
CREATE TABLE IF NOT EXISTS "MembershipPayment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "senderPhone" TEXT,
    "trxId" TEXT NOT NULL,
    "amountBdt" INTEGER NOT NULL,
    "planCode" TEXT NOT NULL DEFAULT 'SEMESTER',
    "durationDays" INTEGER,
    "status" "PaymentReviewStatus" NOT NULL DEFAULT 'PENDING',
    "adminNote" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MembershipPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable: AccessCode
CREATE TABLE IF NOT EXISTS "AccessCode" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "planCode" TEXT NOT NULL DEFAULT 'SEMESTER',
    "durationDays" INTEGER,
    "maxUses" INTEGER NOT NULL DEFAULT 1,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccessCode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "User_membershipStatus_idx" ON "User"("membershipStatus");
CREATE UNIQUE INDEX IF NOT EXISTS "MembershipPayment_trxId_key" ON "MembershipPayment"("trxId");
CREATE INDEX IF NOT EXISTS "MembershipPayment_userId_createdAt_idx" ON "MembershipPayment"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "MembershipPayment_status_createdAt_idx" ON "MembershipPayment"("status", "createdAt");
CREATE UNIQUE INDEX IF NOT EXISTS "AccessCode_code_key" ON "AccessCode"("code");
CREATE INDEX IF NOT EXISTS "AccessCode_isActive_expiresAt_idx" ON "AccessCode"("isActive", "expiresAt");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'MembershipPayment_userId_fkey') THEN
    ALTER TABLE "MembershipPayment" ADD CONSTRAINT "MembershipPayment_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
