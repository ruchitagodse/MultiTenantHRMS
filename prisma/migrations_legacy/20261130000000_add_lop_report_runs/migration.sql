CREATE TABLE "lop_report_runs" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "period_year" INTEGER NOT NULL,
  "period_month" INTEGER NOT NULL,
  "trigger_type" TEXT NOT NULL,
  "recipient_mode" TEXT NOT NULL,
  "requested_by_membership_id" TEXT,
  "schedule_key" TEXT,
  "status" TEXT NOT NULL,
  "freshness" TEXT,
  "recipients_total" INTEGER NOT NULL DEFAULT 0,
  "recipients_sent" INTEGER NOT NULL DEFAULT 0,
  "recipients_failed" INTEGER NOT NULL DEFAULT 0,
  "recipients_skipped" INTEGER NOT NULL DEFAULT 0,
  "error_message" TEXT,
  "lease_expires_at" TIMESTAMP(3),
  "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finished_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "lop_report_runs_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "lop_report_deliveries"
  ADD COLUMN "run_id" TEXT,
  ADD COLUMN "attempt_count" INTEGER;

CREATE UNIQUE INDEX "lop_report_runs_schedule_key_key" ON "lop_report_runs"("schedule_key");
CREATE INDEX "lop_report_runs_tenant_id_period_year_period_month_status_idx" ON "lop_report_runs"("tenant_id", "period_year", "period_month", "status");
CREATE INDEX "lop_report_runs_tenant_id_status_started_at_idx" ON "lop_report_runs"("tenant_id", "status", "started_at");
CREATE INDEX "lop_report_runs_lease_expires_at_idx" ON "lop_report_runs"("lease_expires_at");
CREATE INDEX "lop_report_deliveries_tenant_id_run_id_idx" ON "lop_report_deliveries"("tenant_id", "run_id");

ALTER TABLE "lop_report_runs" ADD CONSTRAINT "lop_report_runs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lop_report_runs" ADD CONSTRAINT "lop_report_runs_requested_by_membership_id_fkey" FOREIGN KEY ("requested_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "lop_report_deliveries" ADD CONSTRAINT "lop_report_deliveries_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "lop_report_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "lop_report_runs" ADD CONSTRAINT "lop_report_runs_period_month_check" CHECK ("period_month" BETWEEN 1 AND 12);
