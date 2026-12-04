ALTER TABLE "workspace_project_members"
ADD COLUMN IF NOT EXISTS "can_manage_categories" BOOLEAN NOT NULL DEFAULT false;
