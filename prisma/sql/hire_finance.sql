DO $$
BEGIN
  CREATE TYPE "HireFeeEventStatus" AS ENUM ('pending', 'invoiced', 'credited', 'void');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "HireFeeSourceTrigger" AS ENUM ('joining', 'billing_cycle', 'conversion', 'exit');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "HireFeeBasis" AS ENUM ('flat', 'percent_annual_ctc', 'margin', 'fixed_per_resource');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "HireInvoiceStatus" AS ENUM (
    'draft',
    'approved',
    'dispatched',
    'partially_paid',
    'paid',
    'overdue',
    'disputed',
    'credit_note_issued'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "HireGstSplitKind" AS ENUM ('cgst_sgst', 'igst');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "hire_fee_events" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "fee_type_id" TEXT NOT NULL,
  "client_id" TEXT NOT NULL,
  "placement_id" TEXT NOT NULL,
  "contract_id" TEXT,
  "conversion_event_id" TEXT,
  "source_trigger" "HireFeeSourceTrigger" NOT NULL,
  "period_start" TIMESTAMP(3),
  "period_end" TIMESTAMP(3),
  "basis" "HireFeeBasis" NOT NULL,
  "computed_amount_inr" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "status" "HireFeeEventStatus" NOT NULL DEFAULT 'pending',
  "idempotency_key" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "hire_fee_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hire_fee_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_fee_events_fee_type_id_fkey" FOREIGN KEY ("fee_type_id") REFERENCES "hire_fee_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "hire_fee_events_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "hire_clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "hire_fee_events_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "hire_placements"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_fee_events_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "hire_contracts"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "hire_fee_events_conversion_event_id_fkey" FOREIGN KEY ("conversion_event_id") REFERENCES "hire_conversion_events"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "hire_fee_events_tenant_id_idempotency_key_key"
  ON "hire_fee_events"("tenant_id", "idempotency_key");

CREATE INDEX IF NOT EXISTS "hire_fee_events_tenant_id_status_client_id_idx"
  ON "hire_fee_events"("tenant_id", "status", "client_id");

CREATE INDEX IF NOT EXISTS "hire_fee_events_tenant_id_contract_id_source_trigger_idx"
  ON "hire_fee_events"("tenant_id", "contract_id", "source_trigger");

CREATE INDEX IF NOT EXISTS "hire_fee_events_tenant_id_conversion_event_id_idx"
  ON "hire_fee_events"("tenant_id", "conversion_event_id");

CREATE TABLE IF NOT EXISTS "hire_invoices" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "client_id" TEXT NOT NULL,
  "invoice_number" TEXT NOT NULL,
  "invoice_date" TIMESTAMP(3) NOT NULL,
  "due_date" TIMESTAMP(3) NOT NULL,
  "subtotal_inr" DECIMAL(12,2) NOT NULL,
  "gst_split_kind" "HireGstSplitKind" NOT NULL,
  "cgst_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "sgst_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "igst_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "tds_section" TEXT,
  "tds_amount_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "total_inr" DECIMAL(12,2) NOT NULL,
  "balance_inr" DECIMAL(12,2) NOT NULL,
  "status" "HireInvoiceStatus" NOT NULL DEFAULT 'draft',
  "created_by_membership_id" TEXT,
  "approved_by_membership_id" TEXT,
  "dispatched_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "hire_invoices_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hire_invoices_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_invoices_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "hire_clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "hire_invoices_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "hire_invoices_approved_by_membership_id_fkey" FOREIGN KEY ("approved_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "hire_invoices_tenant_id_invoice_number_key"
  ON "hire_invoices"("tenant_id", "invoice_number");

CREATE INDEX IF NOT EXISTS "hire_invoices_tenant_id_status_due_date_idx"
  ON "hire_invoices"("tenant_id", "status", "due_date");

CREATE INDEX IF NOT EXISTS "hire_invoices_tenant_id_client_id_invoice_date_idx"
  ON "hire_invoices"("tenant_id", "client_id", "invoice_date");

CREATE TABLE IF NOT EXISTS "hire_invoice_lines" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "invoice_id" TEXT NOT NULL,
  "fee_event_id" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "amount_inr" DECIMAL(12,2) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "hire_invoice_lines_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hire_invoice_lines_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_invoice_lines_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "hire_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_invoice_lines_fee_event_id_fkey" FOREIGN KEY ("fee_event_id") REFERENCES "hire_fee_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "hire_invoice_lines_tenant_id_invoice_id_fee_event_id_key"
  ON "hire_invoice_lines"("tenant_id", "invoice_id", "fee_event_id");

CREATE INDEX IF NOT EXISTS "hire_invoice_lines_tenant_id_fee_event_id_idx"
  ON "hire_invoice_lines"("tenant_id", "fee_event_id");
