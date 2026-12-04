DO $$
BEGIN
  CREATE TYPE "WorkCategoryType" AS ENUM ('presales', 'work');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "WorkspaceClientType" AS ENUM ('prospect', 'customer');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "workspace_categories"
  ADD COLUMN IF NOT EXISTS "category_type" "WorkCategoryType" NOT NULL DEFAULT 'work';

ALTER TABLE "workspace_clients"
  ADD COLUMN IF NOT EXISTS "client_type" "WorkspaceClientType" NOT NULL DEFAULT 'customer';

UPDATE "workspace_clients"
SET "client_type" = CASE WHEN "status" = 'prospect' THEN 'prospect'::"WorkspaceClientType" ELSE 'customer'::"WorkspaceClientType" END;

ALTER TABLE "workspace_project_members"
  ADD COLUMN IF NOT EXISTS "is_default_member" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "workspace_tasks"
  DROP COLUMN IF EXISTS "on_hold_at",
  DROP COLUMN IF EXISTS "on_hold_reason";

CREATE INDEX IF NOT EXISTS "workspace_clients_tenant_id_client_type_idx"
  ON "workspace_clients"("tenant_id", "client_type");
