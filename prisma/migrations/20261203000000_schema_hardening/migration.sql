-- DropUnusedColumn & UpdateDefault
ALTER TABLE "BusSession" DROP COLUMN IF EXISTS "driverPin";
ALTER TABLE "BusSession" ALTER COLUMN "isActive" SET DEFAULT false;

-- DropReplacedSingleColumnIndexes
DROP INDEX IF EXISTS "ClassSchedule_userId_idx";
DROP INDEX IF EXISTS "SemesterRecord_userId_idx";
DROP INDEX IF EXISTS "BusLocation_sessionId_idx";
DROP INDEX IF EXISTS "Assignment_userId_idx";
DROP INDEX IF EXISTS "FacultyReview_facultyId_idx";

-- CreateIndexes
CREATE INDEX "Account_userId_idx" ON "Account"("userId");
CREATE INDEX "Session_userId_idx" ON "Session"("userId");
CREATE INDEX "Program_departmentId_idx" ON "Program"("departmentId");
CREATE INDEX "Course_departmentId_idx" ON "Course"("departmentId");
CREATE INDEX "ClassSchedule_userId_dayOfWeek_startTime_idx" ON "ClassSchedule"("userId", "dayOfWeek", "startTime");
CREATE INDEX "SemesterRecord_userId_semesterNumber_idx" ON "SemesterRecord"("userId", "semesterNumber");
CREATE INDEX "Post_isApproved_createdAt_idx" ON "Post"("isApproved", "createdAt");
CREATE INDEX "Resource_isApproved_createdAt_idx" ON "Resource"("isApproved", "createdAt");
CREATE INDEX "BusUpdate_expiresAt_idx" ON "BusUpdate"("expiresAt");
CREATE INDEX "BusSession_routeId_isActive_idx" ON "BusSession"("routeId", "isActive");
CREATE INDEX "BusLocation_sessionId_timestamp_idx" ON "BusLocation"("sessionId", "timestamp");
CREATE INDEX "Assignment_userId_status_dueDate_idx" ON "Assignment"("userId", "status", "dueDate");
CREATE INDEX "Announcement_adminId_idx" ON "Announcement"("adminId");
CREATE INDEX "Announcement_createdAt_idx" ON "Announcement"("createdAt");
CREATE UNIQUE INDEX "Faculty_email_key" ON "Faculty"("email");
CREATE INDEX "Faculty_overallRating_idx" ON "Faculty"("overallRating");
CREATE INDEX "FacultyReview_facultyId_isApproved_idx" ON "FacultyReview"("facultyId", "isApproved");
CREATE UNIQUE INDEX "PushSubscription_endpoint_key" ON "PushSubscription"("endpoint");
CREATE INDEX "PushSubscription_userId_idx" ON "PushSubscription"("userId");

-- AddForeignKey
ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
