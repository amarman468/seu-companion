-- Align PostVote index with forum vote counting (`WHERE "postId" = ? AND "type" = ?`),
-- drop redundant leftmost-prefix indexes covered by unique constraints,
-- and index CampusChatMessage("isDeleted", "createdAt") for UniChat active-user queries.
-- Note: Custom raw-SQL unique indexes `BusSession_routeId_active_key` and `User_email_lower_key`
-- are preserved untouched.

DROP INDEX IF EXISTS "PostVote_postId_idx";
DROP INDEX IF EXISTS "PostVote_postId_createdAt_idx";
DROP INDEX IF EXISTS "PostVote_userId_idx";
CREATE INDEX IF NOT EXISTS "PostVote_postId_type_idx" ON "PostVote"("postId", "type");

DROP INDEX IF EXISTS "ReviewFlag_reviewId_idx";

CREATE INDEX IF NOT EXISTS "CampusChatMessage_isDeleted_createdAt_idx" ON "CampusChatMessage"("isDeleted", "createdAt");
