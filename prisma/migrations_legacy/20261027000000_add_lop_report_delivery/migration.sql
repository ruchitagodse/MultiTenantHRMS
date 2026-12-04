ALTER TYPE "EmailTemplateCategory" ADD VALUE 'attendance';

CREATE TABLE "lop_report_deliveries" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "manager_employee_id" TEXT NOT NULL,
  "requested_by_membership_id" TEXT,
  "period_year" INTEGER NOT NULL,
  "period_month" INTEGER NOT NULL,
  "trigger_type" TEXT NOT NULL,
  "report_source" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "manager_email" TEXT NOT NULL,
  "team_name" TEXT NOT NULL,
  "total_team_members" INTEGER NOT NULL,
  "lop_employee_count" INTEGER NOT NULL,
  "total_lop_days" DECIMAL(8,2) NOT NULL,
  "error_message" TEXT,
  "sent_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "lop_report_deliveries_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "lop_report_deliveries_idempotency_key_key" ON "lop_report_deliveries"("idempotency_key");
CREATE INDEX "lop_report_deliveries_tenant_id_period_year_period_month_created_at_idx" ON "lop_report_deliveries"("tenant_id", "period_year", "period_month", "created_at");
CREATE INDEX "lop_report_deliveries_tenant_id_manager_employee_id_created_at_idx" ON "lop_report_deliveries"("tenant_id", "manager_employee_id", "created_at");
CREATE INDEX "lop_report_deliveries_status_created_at_idx" ON "lop_report_deliveries"("status", "created_at");

ALTER TABLE "lop_report_deliveries" ADD CONSTRAINT "lop_report_deliveries_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lop_report_deliveries" ADD CONSTRAINT "lop_report_deliveries_manager_employee_id_fkey" FOREIGN KEY ("manager_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lop_report_deliveries" ADD CONSTRAINT "lop_report_deliveries_requested_by_membership_id_fkey" FOREIGN KEY ("requested_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;
