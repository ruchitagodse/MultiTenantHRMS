-- CreateEnum
CREATE TYPE "AttendanceReportPeriodStatus" AS ENUM ('open', 'finalized');

-- CreateTable
CREATE TABLE "attendance_report_periods" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "period_year" INTEGER NOT NULL,
    "period_month" INTEGER NOT NULL,
    "status" "AttendanceReportPeriodStatus" NOT NULL DEFAULT 'open',
    "last_synced_at" TIMESTAMP(3),
    "last_synced_by_membership_id" TEXT,
    "finalized_at" TIMESTAMP(3),
    "finalized_by_membership_id" TEXT,
    "reopened_at" TIMESTAMP(3),
    "reopened_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_report_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_report_days" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "period_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "business_date" DATE NOT NULL,
    "business_date_key" TEXT NOT NULL,
    "timezone" TEXT,
    "calculated_code" TEXT NOT NULL,
    "calculated_payable" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "calculated_lop" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "calculated_attendance_payable" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "final_code" TEXT NOT NULL,
    "final_payable" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "final_lop" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "final_attendance_payable" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "final_paid_leave" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "final_unpaid_leave" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "is_adjusted" BOOLEAN NOT NULL DEFAULT false,
    "applied_adjustment_id" TEXT,
    "source_attendance_day_id" TEXT,
    "leave_request_id" TEXT,
    "leave_type" TEXT,
    "paid_leave_fraction" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "lop_leave_fraction" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "work_mode" "AttendanceWorkMode",
    "first_login_at" TIMESTAMP(3),
    "last_logout_at" TIMESTAMP(3),
    "has_active_session" BOOLEAN NOT NULL DEFAULT false,
    "worked_minutes" INTEGER NOT NULL DEFAULT 0,
    "break_minutes" INTEGER NOT NULL DEFAULT 0,
    "scheduled_minutes" INTEGER NOT NULL DEFAULT 0,
    "exceeded_minutes" INTEGER NOT NULL DEFAULT 0,
    "schedule_start_time" TEXT,
    "is_service_day" BOOLEAN NOT NULL DEFAULT true,
    "is_scheduled_working_day" BOOLEAN NOT NULL DEFAULT false,
    "is_holiday" BOOLEAN NOT NULL DEFAULT false,
    "is_late_mark" BOOLEAN NOT NULL DEFAULT false,
    "login_late_minutes" INTEGER,
    "late_mark_grace_minutes" INTEGER,
    "allowed_late_marks" INTEGER,
    "late_mark_sequence" INTEGER,
    "is_late_mark_penalty" BOOLEAN NOT NULL DEFAULT false,
    "late_mark_penalty_mode" TEXT,
    "calc_version" INTEGER NOT NULL DEFAULT 1,
    "computed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_report_days_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_report_adjustments" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "business_date" DATE NOT NULL,
    "business_date_key" TEXT NOT NULL,
    "adjustment_type" TEXT NOT NULL,
    "original_code" TEXT NOT NULL,
    "new_code" TEXT NOT NULL,
    "original_payable" DECIMAL(5,2) NOT NULL,
    "new_payable" DECIMAL(5,2) NOT NULL,
    "original_lop" DECIMAL(5,2) NOT NULL,
    "new_lop" DECIMAL(5,2) NOT NULL,
    "waive_late_mark" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT NOT NULL,
    "created_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMP(3),
    "revoked_by_membership_id" TEXT,
    "revoke_reason" TEXT,

    CONSTRAINT "attendance_report_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_report_day_history" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "period_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "business_date" DATE NOT NULL,
    "business_date_key" TEXT NOT NULL,
    "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "change_source" TEXT NOT NULL,
    "changed_by_membership_id" TEXT,
    "period_status_at_change" "AttendanceReportPeriodStatus" NOT NULL,
    "adjustment_id" TEXT,
    "old_code" TEXT,
    "new_code" TEXT NOT NULL,
    "old_payable" DECIMAL(5,2),
    "new_payable" DECIMAL(5,2) NOT NULL,
    "old_lop" DECIMAL(5,2),
    "new_lop" DECIMAL(5,2) NOT NULL,
    "note" TEXT,

    CONSTRAINT "attendance_report_day_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "attendance_report_periods_tenant_id_status_idx" ON "attendance_report_periods"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_report_periods_tenant_id_period_year_period_mont_key" ON "attendance_report_periods"("tenant_id", "period_year", "period_month");

-- CreateIndex
CREATE INDEX "attendance_report_days_period_id_employee_id_business_date_idx" ON "attendance_report_days"("period_id", "employee_id", "business_date");

-- CreateIndex
CREATE INDEX "attendance_report_days_tenant_id_business_date_idx" ON "attendance_report_days"("tenant_id", "business_date");

-- CreateIndex
CREATE INDEX "attendance_report_days_period_id_business_date_idx" ON "attendance_report_days"("period_id", "business_date");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_report_days_tenant_id_employee_id_business_date__key" ON "attendance_report_days"("tenant_id", "employee_id", "business_date_key");

-- CreateIndex
CREATE INDEX "attendance_report_adjustments_tenant_id_employee_id_busines_idx" ON "attendance_report_adjustments"("tenant_id", "employee_id", "business_date_key");

-- CreateIndex
CREATE INDEX "attendance_report_adjustments_tenant_id_business_date_idx" ON "attendance_report_adjustments"("tenant_id", "business_date");

-- CreateIndex
CREATE INDEX "attendance_report_day_history_tenant_id_employee_id_busines_idx" ON "attendance_report_day_history"("tenant_id", "employee_id", "business_date_key", "changed_at");

-- CreateIndex
CREATE INDEX "attendance_report_day_history_period_id_changed_at_idx" ON "attendance_report_day_history"("period_id", "changed_at");

-- AddForeignKey
ALTER TABLE "attendance_report_periods" ADD CONSTRAINT "attendance_report_periods_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_periods" ADD CONSTRAINT "attendance_report_periods_last_synced_by_membership_id_fkey" FOREIGN KEY ("last_synced_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_periods" ADD CONSTRAINT "attendance_report_periods_finalized_by_membership_id_fkey" FOREIGN KEY ("finalized_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_periods" ADD CONSTRAINT "attendance_report_periods_reopened_by_membership_id_fkey" FOREIGN KEY ("reopened_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_days" ADD CONSTRAINT "attendance_report_days_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_days" ADD CONSTRAINT "attendance_report_days_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES "attendance_report_periods"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_days" ADD CONSTRAINT "attendance_report_days_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_adjustments" ADD CONSTRAINT "attendance_report_adjustments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_adjustments" ADD CONSTRAINT "attendance_report_adjustments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_adjustments" ADD CONSTRAINT "attendance_report_adjustments_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_adjustments" ADD CONSTRAINT "attendance_report_adjustments_revoked_by_membership_id_fkey" FOREIGN KEY ("revoked_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_day_history" ADD CONSTRAINT "attendance_report_day_history_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_day_history" ADD CONSTRAINT "attendance_report_day_history_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES "attendance_report_periods"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_day_history" ADD CONSTRAINT "attendance_report_day_history_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_day_history" ADD CONSTRAINT "attendance_report_day_history_changed_by_membership_id_fkey" FOREIGN KEY ("changed_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Safeguards Prisma cannot express in schema.prisma.
-- Only one active (not revoked) adjustment may exist per employee and day.
CREATE UNIQUE INDEX "attendance_report_adjustments_one_active_per_day_key"
  ON "attendance_report_adjustments"("tenant_id", "employee_id", "business_date_key")
  WHERE "revoked_at" IS NULL;

ALTER TABLE "attendance_report_periods"
  ADD CONSTRAINT "attendance_report_periods_month_check" CHECK ("period_month" BETWEEN 1 AND 12);
