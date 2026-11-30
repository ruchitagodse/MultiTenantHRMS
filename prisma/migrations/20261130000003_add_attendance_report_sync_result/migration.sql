ALTER TABLE "attendance_report_periods"
  ADD COLUMN "sync_result_at" TIMESTAMP(3),
  ADD COLUMN "sync_result_status" TEXT,
  ADD COLUMN "sync_result_message" TEXT,
  ADD COLUMN "sync_result_source" TEXT;
