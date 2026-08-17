ALTER TABLE "hire_client_locations"
  ADD COLUMN IF NOT EXISTS "system_key" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "hire_client_locations_tenant_id_client_id_system_key_key"
  ON "hire_client_locations"("tenant_id", "client_id", "system_key");
