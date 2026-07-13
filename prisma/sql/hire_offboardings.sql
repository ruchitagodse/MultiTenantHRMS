DO $$
BEGIN
  CREATE TYPE "HireOffboardingStatus" AS ENUM (
    'initiated',
    'in_progress',
    'pending_clearance',
    'completed'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "hire_offboardings" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "placement_id" TEXT NOT NULL,
  "contract_id" TEXT,
  "employee_id" TEXT NOT NULL,
  "offboarding_reason_id" TEXT NOT NULL,
  "last_working_day" TIMESTAMP(3),
  "initiation_remarks" TEXT,
  "asset_return_checklist_ref" TEXT,
  "asset_return_complete" BOOLEAN NOT NULL DEFAULT false,
  "access_deprovision_complete" BOOLEAN NOT NULL DEFAULT false,
  "final_invoice_id" TEXT,
  "final_settlement_status" TEXT NOT NULL DEFAULT 'pending',
  "final_settlement_recorded_at" TIMESTAMP(3),
  "final_settlement_remarks" TEXT,
  "exit_interview_done" BOOLEAN NOT NULL DEFAULT false,
  "exit_interview_remarks" TEXT,
  "absconding_flag_set" BOOLEAN NOT NULL DEFAULT false,
  "replacement_guarantee_outcome" TEXT,
  "status" "HireOffboardingStatus" NOT NULL DEFAULT 'initiated',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "hire_offboardings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hire_offboardings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_offboardings_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "hire_placements"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_offboardings_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "hire_contracts"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "hire_offboardings_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "hire_offboardings_offboarding_reason_id_fkey" FOREIGN KEY ("offboarding_reason_id") REFERENCES "hire_reasons"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "hire_offboardings_placement_id_key"
  ON "hire_offboardings"("placement_id");

CREATE UNIQUE INDEX IF NOT EXISTS "hire_offboardings_contract_id_key"
  ON "hire_offboardings"("contract_id")
  WHERE "contract_id" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "hire_offboardings_tenant_id_status_last_working_day_idx"
  ON "hire_offboardings"("tenant_id", "status", "last_working_day");

CREATE INDEX IF NOT EXISTS "hire_offboardings_tenant_id_employee_id_status_idx"
  ON "hire_offboardings"("tenant_id", "employee_id", "status");

CREATE INDEX IF NOT EXISTS "hire_offboardings_tenant_id_offboarding_reason_id_idx"
  ON "hire_offboardings"("tenant_id", "offboarding_reason_id");
