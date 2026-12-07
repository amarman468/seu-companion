-- CreateTable: ExamSchedule (cloud-synced personal exam schedule with AI OCR import support)
CREATE TABLE IF NOT EXISTS "ExamSchedule" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "courseCode" TEXT NOT NULL,
    "courseTitle" TEXT NOT NULL,
    "examType" TEXT NOT NULL DEFAULT 'Final',
    "date" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "room" TEXT NOT NULL DEFAULT 'TBA',
    "seatNumber" TEXT,
    "faculty" TEXT NOT NULL DEFAULT 'TBA',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExamSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable: StudentResume (cloud-synced ATS resume builder)
CREATE TABLE IF NOT EXISTS "StudentResume" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "template" TEXT NOT NULL DEFAULT 'classic',
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentResume_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ExamSchedule_userId_date_idx" ON "ExamSchedule"("userId", "date");
CREATE UNIQUE INDEX IF NOT EXISTS "StudentResume_userId_key" ON "StudentResume"("userId");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ExamSchedule_userId_fkey') THEN
    ALTER TABLE "ExamSchedule" ADD CONSTRAINT "ExamSchedule_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StudentResume_userId_fkey') THEN
    ALTER TABLE "StudentResume" ADD CONSTRAINT "StudentResume_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
