-- Drop unused Assignment.reminderSent column
ALTER TABLE "Assignment" DROP COLUMN IF EXISTS "reminderSent";

-- Drop unused Program and PushSubscription tables
DROP TABLE IF EXISTS "Program";
DROP TABLE IF EXISTS "PushSubscription";
