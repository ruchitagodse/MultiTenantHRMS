-- Remembers which employees changed since the last sync, so a sync can recalculate only them.
ALTER TABLE "attendance_report_periods" ADD COLUMN "changed_employee_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "attendance_report_periods" ADD COLUMN "changed_all_employees" BOOLEAN NOT NULL DEFAULT false;

-- A month already flagged before this change does not know who changed, so it is recalculated in full.
UPDATE "attendance_report_periods" SET "changed_all_employees" = true WHERE "changed_since_sync_at" IS NOT NULL;
