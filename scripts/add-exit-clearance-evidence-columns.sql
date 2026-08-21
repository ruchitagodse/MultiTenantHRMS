-- Transitional, additive-only schema update for Exit Clearance evidence.
-- This intentionally avoids `prisma db push`, which currently includes unrelated
-- Hire Client Location changes in this database.
ALTER TABLE "exit_clearance_evidence"
  ADD COLUMN IF NOT EXISTS "file_name" TEXT,
  ADD COLUMN IF NOT EXISTS "file_url" TEXT,
  ADD COLUMN IF NOT EXISTS "storage_path" TEXT,
  ADD COLUMN IF NOT EXISTS "mime_type" TEXT,
  ADD COLUMN IF NOT EXISTS "file_size_bytes" INTEGER;

ALTER TABLE "exit_clearance_evidence"
  ALTER COLUMN "document_id" DROP NOT NULL;
