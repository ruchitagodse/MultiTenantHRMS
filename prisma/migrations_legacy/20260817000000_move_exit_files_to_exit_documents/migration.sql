-- Exit documents own their file metadata. Legacy tenant-document rows are retained
-- only as archived audit history and are no longer used by the Exit workflow.
ALTER TABLE "exit_documents"
  ADD COLUMN IF NOT EXISTS "file_name" TEXT,
  ADD COLUMN IF NOT EXISTS "file_url" TEXT,
  ADD COLUMN IF NOT EXISTS "storage_path" TEXT,
  ADD COLUMN IF NOT EXISTS "mime_type" TEXT,
  ADD COLUMN IF NOT EXISTS "file_size_bytes" INTEGER;

UPDATE "exit_documents" AS exit_document
SET
  "file_name" = tenant_document."file_name",
  "file_url" = tenant_document."file_url",
  "storage_path" = tenant_document."storage_path",
  "mime_type" = tenant_document."mime_type",
  "file_size_bytes" = tenant_document."file_size_bytes"
FROM "tenant_documents" AS tenant_document
WHERE exit_document."document_id" = tenant_document."id"
  AND exit_document."file_url" IS NULL;

UPDATE "tenant_documents" AS tenant_document
SET "archived_at" = COALESCE(tenant_document."archived_at", NOW())
FROM "exit_documents" AS exit_document
WHERE exit_document."document_id" = tenant_document."id";

ALTER TABLE "exit_documents" DROP CONSTRAINT IF EXISTS "exit_documents_document_id_fkey";
ALTER TABLE "exit_documents" DROP COLUMN IF EXISTS "document_id";
