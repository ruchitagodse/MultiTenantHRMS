DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HireOfferStatus') THEN
    CREATE TYPE "HireOfferStatus" AS ENUM (
      'draft',
      'pending_approval',
      'approved',
      'released',
      'accepted',
      'declined',
      'expired',
      'superseded'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "hire_offers" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "candidate_requisition_id" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "status" "HireOfferStatus" NOT NULL DEFAULT 'draft',
  "candidate_comp_monthly_inr" DECIMAL(12, 2),
  "candidate_annual_ctc_inr" DECIMAL(14, 2),
  "client_billing_rate_monthly_inr" DECIMAL(12, 2),
  "joining_date" TIMESTAMP(3),
  "expiry_at" TIMESTAMP(3),
  "release_remarks" TEXT,
  "approval_remarks" TEXT,
  "response_remarks" TEXT,
  "revision_reason" TEXT,
  "decline_reason_id" TEXT,
  "created_by_membership_id" TEXT,
  "approved_by_membership_id" TEXT,
  "released_by_membership_id" TEXT,
  "responded_by_membership_id" TEXT,
  "approved_at" TIMESTAMP(3),
  "released_at" TIMESTAMP(3),
  "responded_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "hire_offers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hire_offers_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_offers_candidate_requisition_id_fkey" FOREIGN KEY ("candidate_requisition_id") REFERENCES "hire_candidate_requisitions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_offers_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "hire_offers_approved_by_membership_id_fkey" FOREIGN KEY ("approved_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "hire_offers_released_by_membership_id_fkey" FOREIGN KEY ("released_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "hire_offers_responded_by_membership_id_fkey" FOREIGN KEY ("responded_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "hire_offers_tenant_id_candidate_requisition_id_version_key"
  ON "hire_offers"("tenant_id", "candidate_requisition_id", "version");

CREATE INDEX IF NOT EXISTS "hire_offers_tenant_id_candidate_requisition_id_status_idx"
  ON "hire_offers"("tenant_id", "candidate_requisition_id", "status");

CREATE INDEX IF NOT EXISTS "hire_offers_tenant_id_status_expiry_at_idx"
  ON "hire_offers"("tenant_id", "status", "expiry_at");

CREATE INDEX IF NOT EXISTS "hire_offers_tenant_id_created_by_membership_id_idx"
  ON "hire_offers"("tenant_id", "created_by_membership_id");

CREATE INDEX IF NOT EXISTS "hire_offers_tenant_id_approved_by_membership_id_idx"
  ON "hire_offers"("tenant_id", "approved_by_membership_id");
