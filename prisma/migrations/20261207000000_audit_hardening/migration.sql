-- Add driver ownership to BusSession
ALTER TABLE "BusSession" ADD COLUMN "driverId" TEXT;
CREATE INDEX "BusSession_driverId_idx" ON "BusSession"("driverId");
ALTER TABLE "BusSession"
  ADD CONSTRAINT "BusSession_driverId_fkey"
  FOREIGN KEY ("driverId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Add missing query indexes
CREATE INDEX "User_departmentId_idx" ON "User"("departmentId");
CREATE INDEX "FacultyReview_isFlagged_idx" ON "FacultyReview"("isFlagged");

-- Track per-user faculty review flags to prevent repeated flagging spam
CREATE TABLE "ReviewFlag" (
  "id" TEXT NOT NULL,
  "reviewId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ReviewFlag_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ReviewFlag_reviewId_userId_key" ON "ReviewFlag"("reviewId", "userId");
CREATE INDEX "ReviewFlag_reviewId_idx" ON "ReviewFlag"("reviewId");
CREATE INDEX "ReviewFlag_userId_idx" ON "ReviewFlag"("userId");

ALTER TABLE "ReviewFlag"
  ADD CONSTRAINT "ReviewFlag_reviewId_fkey"
  FOREIGN KEY ("reviewId") REFERENCES "FacultyReview"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ReviewFlag"
  ADD CONSTRAINT "ReviewFlag_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Align existing CourseGrade points and SemesterRecord GPAs with SEU's official UGC grading scale
UPDATE "CourseGrade"
SET "gradePoint" = CASE "grade"
  WHEN 'A+' THEN 4.00
  WHEN 'A'  THEN 3.75
  WHEN 'A-' THEN 3.50
  WHEN 'B+' THEN 3.25
  WHEN 'B'  THEN 3.00
  WHEN 'B-' THEN 2.75
  WHEN 'C+' THEN 2.50
  WHEN 'C'  THEN 2.25
  WHEN 'D'  THEN 2.00
  WHEN 'F'  THEN 0.00
  ELSE "gradePoint"
END
WHERE "grade" IN ('A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'D', 'F');

UPDATE "SemesterRecord" sr
SET
  "totalCredits" = COALESCE(agg."totalCredits", 0),
  "gpa" = agg."gpa"
FROM (
  SELECT
    "semesterId",
    SUM(CASE WHEN "grade" IN ('W', 'I', 'S', 'U') THEN 0 ELSE "credits" END) AS "totalCredits",
    CASE
      WHEN SUM(CASE WHEN "grade" IN ('W', 'I', 'S', 'U') THEN 0 ELSE "credits" END) > 0
      THEN ROUND(
        (SUM(CASE WHEN "grade" IN ('W', 'I', 'S', 'U') THEN 0 ELSE "credits" * "gradePoint" END)
         / SUM(CASE WHEN "grade" IN ('W', 'I', 'S', 'U') THEN 0 ELSE "credits" END))::numeric,
        2
      )::double precision
      ELSE 0
    END AS "gpa"
  FROM "CourseGrade"
  GROUP BY "semesterId"
) agg
WHERE sr."id" = agg."semesterId";
