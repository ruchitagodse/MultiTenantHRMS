DO $$
BEGIN
  CREATE TYPE "HirePlacementStatus" AS ENUM ('active', 'converted', 'offboarded', 'cancelled');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "HireContractStatus" AS ENUM (
    'active',
    'extended',
    'on_hold',
    'conversion_in_progress',
    'completed',
    'terminated'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "HireConversionStatus" AS ENUM (
    'notified',
    'fee_assessed_within_window',
    'fee_assessed_outside_window',
    'invoice_raised',
    'transitioned',
    'closed'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "hire_placements" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "candidate_requisition_id" TEXT NOT NULL,
  "offer_id" TEXT NOT NULL,
  "employee_id" TEXT NOT NULL,
  "client_id" TEXT NOT NULL,
  "placement_type" "HireCommercialModel" NOT NULL,
  "payroll_relationship" "HirePayrollRelationship" NOT NULL,
  "placement_date" TIMESTAMP(3) NOT NULL,
  "replacement_guarantee_start_date" TIMESTAMP(3),
  "replacement_guarantee_days" INTEGER,
  "recruiter_partner_commission_split" JSONB,
  "status" "HirePlacementStatus" NOT NULL DEFAULT 'active',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "hire_placements_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hire_placements_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_placements_candidate_requisition_id_fkey" FOREIGN KEY ("candidate_requisition_id") REFERENCES "hire_candidate_requisitions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_placements_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "hire_offers"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_placements_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "hire_placements_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "hire_clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "hire_placements_candidate_requisition_id_key"
  ON "hire_placements"("candidate_requisition_id");

CREATE UNIQUE INDEX IF NOT EXISTS "hire_placements_offer_id_key"
  ON "hire_placements"("offer_id");

CREATE UNIQUE INDEX IF NOT EXISTS "hire_placements_tenant_id_offer_id_key"
  ON "hire_placements"("tenant_id", "offer_id");

CREATE INDEX IF NOT EXISTS "hire_placements_tenant_id_client_id_status_idx"
  ON "hire_placements"("tenant_id", "client_id", "status");

CREATE INDEX IF NOT EXISTS "hire_placements_tenant_id_employee_id_status_idx"
  ON "hire_placements"("tenant_id", "employee_id", "status");

CREATE INDEX IF NOT EXISTS "hire_placements_tenant_id_candidate_requisition_id_idx"
  ON "hire_placements"("tenant_id", "candidate_requisition_id");

CREATE TABLE IF NOT EXISTS "hire_contracts" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "placement_id" TEXT NOT NULL,
  "employee_id" TEXT NOT NULL,
  "client_id" TEXT NOT NULL,
  "current_term_id" TEXT,
  "client_billing_rate_monthly_inr" DECIMAL(12,2),
  "candidate_cost_monthly_inr" DECIMAL(12,2),
  "overhead_percent" DECIMAL(5,2),
  "conversion_eligible" BOOLEAN NOT NULL DEFAULT false,
  "window_basis" TEXT,
  "window_days" INTEGER,
  "fee_basis" TEXT,
  "fee_value" DECIMAL(12,2),
  "billing_cycle_day" INTEGER,
  "last_working_day" TIMESTAMP(3),
  "status" "HireContractStatus" NOT NULL DEFAULT 'active',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "hire_contracts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hire_contracts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_contracts_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "hire_placements"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_contracts_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "hire_contracts_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "hire_clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "hire_contracts_placement_id_key"
  ON "hire_contracts"("placement_id");

CREATE UNIQUE INDEX IF NOT EXISTS "hire_contracts_current_term_id_key"
  ON "hire_contracts"("current_term_id");

CREATE INDEX IF NOT EXISTS "hire_contracts_tenant_id_client_id_status_idx"
  ON "hire_contracts"("tenant_id", "client_id", "status");

CREATE INDEX IF NOT EXISTS "hire_contracts_tenant_id_employee_id_status_idx"
  ON "hire_contracts"("tenant_id", "employee_id", "status");

CREATE INDEX IF NOT EXISTS "hire_contracts_tenant_id_billing_cycle_day_status_idx"
  ON "hire_contracts"("tenant_id", "billing_cycle_day", "status");

CREATE TABLE IF NOT EXISTS "hire_contract_terms" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "contract_id" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "start_date" TIMESTAMP(3) NOT NULL,
  "end_date" TIMESTAMP(3),
  "client_billing_rate_monthly_inr" DECIMAL(12,2),
  "candidate_cost_monthly_inr" DECIMAL(12,2),
  "is_current" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "hire_contract_terms_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hire_contract_terms_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_contract_terms_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "hire_contracts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "hire_contract_terms_tenant_id_contract_id_version_key"
  ON "hire_contract_terms"("tenant_id", "contract_id", "version");

CREATE INDEX IF NOT EXISTS "hire_contract_terms_tenant_id_contract_id_is_current_idx"
  ON "hire_contract_terms"("tenant_id", "contract_id", "is_current");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'hire_contracts_current_term_id_fkey'
  ) THEN
    ALTER TABLE "hire_contracts"
      ADD CONSTRAINT "hire_contracts_current_term_id_fkey"
      FOREIGN KEY ("current_term_id") REFERENCES "hire_contract_terms"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "hire_conversion_events" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "contract_id" TEXT NOT NULL,
  "notified_date" TIMESTAMP(3) NOT NULL,
  "window_end_date" TIMESTAMP(3),
  "within_window" BOOLEAN NOT NULL DEFAULT false,
  "fee_event_id" TEXT,
  "fee_basis" TEXT,
  "fee_value_computed_inr" DECIMAL(12,2),
  "transition_date" TIMESTAMP(3),
  "new_payroll_relationship" "HirePayrollRelationship" NOT NULL,
  "conversion_letter_ref" TEXT,
  "status" "HireConversionStatus" NOT NULL DEFAULT 'notified',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "hire_conversion_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hire_conversion_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_conversion_events_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "hire_contracts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "hire_conversion_events_tenant_id_contract_id_key"
  ON "hire_conversion_events"("tenant_id", "contract_id");

CREATE INDEX IF NOT EXISTS "hire_conversion_events_tenant_id_status_notified_date_idx"
  ON "hire_conversion_events"("tenant_id", "status", "notified_date");

CREATE UNIQUE INDEX IF NOT EXISTS "hire_onboarding_cases_placement_id_key"
  ON "hire_onboarding_cases"("placement_id");
