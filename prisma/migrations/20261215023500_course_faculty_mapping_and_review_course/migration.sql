-- Add optional courseCode column to FacultyReview
ALTER TABLE "FacultyReview" ADD COLUMN IF NOT EXISTS "courseCode" TEXT;

-- Create CourseFacultyMapping table for crowdsourced course-to-faculty data
CREATE TABLE IF NOT EXISTS "CourseFacultyMapping" (
    "id" TEXT NOT NULL,
    "courseCode" TEXT NOT NULL,
    "facultyId" TEXT NOT NULL,
    "programId" TEXT,
    "reportCount" INTEGER NOT NULL DEFAULT 1,
    "lastReportedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourseFacultyMapping_pkey" PRIMARY KEY ("id")
);

-- Indexes & unique constraints
CREATE UNIQUE INDEX IF NOT EXISTS "CourseFacultyMapping_courseCode_facultyId_key"
    ON "CourseFacultyMapping"("courseCode", "facultyId");

CREATE INDEX IF NOT EXISTS "CourseFacultyMapping_courseCode_reportCount_idx"
    ON "CourseFacultyMapping"("courseCode", "reportCount");

CREATE INDEX IF NOT EXISTS "CourseFacultyMapping_facultyId_idx"
    ON "CourseFacultyMapping"("facultyId");

CREATE INDEX IF NOT EXISTS "FacultyReview_courseCode_idx"
    ON "FacultyReview"("courseCode");

-- Foreign key (idempotent)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'CourseFacultyMapping_facultyId_fkey'
    ) THEN
        ALTER TABLE "CourseFacultyMapping"
            ADD CONSTRAINT "CourseFacultyMapping_facultyId_fkey"
            FOREIGN KEY ("facultyId") REFERENCES "Faculty"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
