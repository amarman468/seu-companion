-- CreateIndex: composite and rating indexes for live bus sessions and CP leaderboard queries
CREATE INDEX IF NOT EXISTS "BusSession_isActive_createdAt_idx" ON "BusSession"("isActive", "createdAt");
CREATE INDEX IF NOT EXISTS "CpProfile_maxRating_createdAt_idx" ON "CpProfile"("maxRating", "createdAt");
CREATE INDEX IF NOT EXISTS "CpProfile_rating_idx" ON "CpProfile"("rating");
