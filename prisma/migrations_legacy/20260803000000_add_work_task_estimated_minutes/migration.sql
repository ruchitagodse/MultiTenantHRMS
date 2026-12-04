ALTER TABLE "workspace_tasks"
ADD COLUMN IF NOT EXISTS "estimated_minutes" INTEGER;
