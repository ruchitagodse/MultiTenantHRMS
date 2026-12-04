CREATE TABLE IF NOT EXISTS "hire_roles" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "role_family_id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "status" "HireMasterStatus" NOT NULL DEFAULT 'active',
  "system_seeded" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "hire_roles_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "hire_roles_tenant_id_code_key" ON "hire_roles"("tenant_id", "code");
CREATE INDEX IF NOT EXISTS "hire_roles_tenant_id_role_family_id_status_idx" ON "hire_roles"("tenant_id", "role_family_id", "status");
ALTER TABLE "hire_requisitions" ADD COLUMN IF NOT EXISTS "role_id" TEXT;
CREATE INDEX IF NOT EXISTS "hire_requisitions_role_id_idx" ON "hire_requisitions"("role_id");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'hire_roles_tenant_id_fkey') THEN
    ALTER TABLE "hire_roles" ADD CONSTRAINT "hire_roles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'hire_roles_role_family_id_fkey') THEN
    ALTER TABLE "hire_roles" ADD CONSTRAINT "hire_roles_role_family_id_fkey" FOREIGN KEY ("role_family_id") REFERENCES "hire_designations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'hire_requisitions_role_id_fkey') THEN
    ALTER TABLE "hire_requisitions" ADD CONSTRAINT "hire_requisitions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "hire_roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
