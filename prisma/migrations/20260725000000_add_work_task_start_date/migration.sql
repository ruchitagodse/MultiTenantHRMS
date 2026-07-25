ALTER TABLE "workspace_tasks"
ADD COLUMN IF NOT EXISTS "start_date" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "workspace_tasks_tenant_id_start_date_idx"
ON "workspace_tasks"("tenant_id", "start_date");
