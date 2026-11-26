-- Marks a saved attendance report as out of date when the data it is built from changes.
ALTER TABLE "attendance_report_periods" ADD COLUMN "changed_since_sync_at" TIMESTAMP(3);
