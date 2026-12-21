-- Offload QuestionPaperFile binaries from Postgres BYTEA to private object storage
-- (Vercel Blob in production, local .uploads in development) while keeping legacy BYTEA
-- rows fully readable until backfilled.
ALTER TABLE "QuestionPaperFile"
  ADD COLUMN IF NOT EXISTS "storageKey" TEXT,
  ALTER COLUMN "data" DROP NOT NULL;
