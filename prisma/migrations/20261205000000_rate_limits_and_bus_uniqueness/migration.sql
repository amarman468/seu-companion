-- Distributed request limits shared by all application instances.
CREATE TABLE "RateLimitBucket" (
  "key" TEXT NOT NULL,
  "count" INTEGER NOT NULL,
  "resetAt" TIMESTAMPTZ(3) NOT NULL,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RateLimitBucket_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "RateLimitBucket_resetAt_idx" ON "RateLimitBucket"("resetAt");

-- A partial index enforces the route invariant despite concurrent starts.
-- If legacy data already has duplicate active sessions, migration deploy stops
-- safely here so an operator can resolve those rows before retrying.
CREATE UNIQUE INDEX "BusSession_routeId_active_key"
  ON "BusSession"("routeId")
  WHERE "isActive" = true;
