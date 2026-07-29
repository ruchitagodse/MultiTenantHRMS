DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HireJoiningStatus') THEN
    CREATE TYPE "HireJoiningStatus" AS ENUM (
      'pending',
      'joined',
      'no_show',
      'deferred',
      'cancelled'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "hire_joinings" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "onboarding_case_id" TEXT NOT NULL,
  "employee_id" TEXT,
  "joining_date" TIMESTAMP(3) NOT NULL,
  "generated_letter_refs" JSONB NOT NULL DEFAULT '[]',
  "nda_acknowledged_at" TIMESTAMP(3),
  "policy_acknowledgements" JSONB NOT NULL DEFAULT '[]',
  "payroll_enrollment_triggered" BOOLEAN NOT NULL DEFAULT false,
  "client_issued_employee_id" TEXT,
  "client_issued_email" TEXT,
  "placement_fee_event_id" TEXT,
  "replacement_guarantee_start_date" TIMESTAMP(3),
  "no_show_grace_days" INTEGER NOT NULL DEFAULT 3,
  "status" "HireJoiningStatus" NOT NULL DEFAULT 'pending',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "hire_joinings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hire_joinings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_joinings_onboarding_case_id_fkey" FOREIGN KEY ("onboarding_case_id") REFERENCES "hire_onboarding_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_joinings_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "hire_joinings_onboarding_case_id_key"
  ON "hire_joinings"("onboarding_case_id");

CREATE UNIQUE INDEX IF NOT EXISTS "hire_joinings_tenant_id_onboarding_case_id_key"
  ON "hire_joinings"("tenant_id", "onboarding_case_id");

CREATE INDEX IF NOT EXISTS "hire_joinings_tenant_id_employee_id_idx"
  ON "hire_joinings"("tenant_id", "employee_id");

CREATE INDEX IF NOT EXISTS "hire_joinings_tenant_id_status_joining_date_idx"
  ON "hire_joinings"("tenant_id", "status", "joining_date");
