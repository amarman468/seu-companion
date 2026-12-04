-- Run against the target PostgreSQL database before `prisma migrate deploy`.
-- Each result set must be empty before applying the uniqueness / foreign-key migrations.

SELECT "email", COUNT(*) AS duplicate_count
FROM "Faculty"
WHERE "email" IS NOT NULL
GROUP BY "email"
HAVING COUNT(*) > 1;

SELECT "endpoint", COUNT(*) AS duplicate_count
FROM "PushSubscription"
GROUP BY "endpoint"
HAVING COUNT(*) > 1;

SELECT a."id", a."adminId"
FROM "Announcement" a
LEFT JOIN "User" u ON u."id" = a."adminId"
WHERE a."adminId" IS NOT NULL AND u."id" IS NULL;

SELECT "routeId", COUNT(*) AS active_session_count
FROM "BusSession"
WHERE "isActive" = TRUE
GROUP BY "routeId"
HAVING COUNT(*) > 1;
