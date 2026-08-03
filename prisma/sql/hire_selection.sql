DO $$
BEGIN
  CREATE TYPE "HireSelectionDecision" AS ENUM ('recommended', 'approved', 'not_approved');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "HireSelectionClientConfirmationStatus" AS ENUM ('not_required', 'pending', 'confirmed', 'rejected');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "hire_selections" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "candidate_requisition_id" TEXT NOT NULL,
  "decision" "HireSelectionDecision" NOT NULL DEFAULT 'recommended',
  "client_confirmation_status" "HireSelectionClientConfirmationStatus" NOT NULL DEFAULT 'not_required',
  "recommended_comp_monthly_inr" DECIMAL(12,2),
  "recommendation_remarks" TEXT,
  "recommended_by_membership_id" TEXT,
  "recommended_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "approved_by_membership_id" TEXT,
  "approved_at" TIMESTAMP(3),
  "not_approved_at" TIMESTAMP(3),
  "decision_remarks" TEXT,
  "client_confirmed_at" TIMESTAMP(3),
  "client_confirmation_remarks" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "hire_selections_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hire_selections_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_selections_candidate_requisition_id_fkey" FOREIGN KEY ("candidate_requisition_id") REFERENCES "hire_candidate_requisitions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_selections_recommended_by_membership_id_fkey" FOREIGN KEY ("recommended_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "hire_selections_approved_by_membership_id_fkey" FOREIGN KEY ("approved_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "hire_selections_candidate_requisition_id_key"
  ON "hire_selections"("candidate_requisition_id");

CREATE INDEX IF NOT EXISTS "hire_selections_tenant_id_decision_recommended_at_idx"
  ON "hire_selections"("tenant_id", "decision", "recommended_at");

CREATE INDEX IF NOT EXISTS "hire_selections_tenant_id_client_confirmation_status_idx"
  ON "hire_selections"("tenant_id", "client_confirmation_status");

CREATE INDEX IF NOT EXISTS "hire_selections_tenant_id_approved_by_membership_id_idx"
  ON "hire_selections"("tenant_id", "approved_by_membership_id");
