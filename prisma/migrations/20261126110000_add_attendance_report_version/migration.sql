-- Version number of a month's saved report, used to detect that it changed during a long calculation.
ALTER TABLE "attendance_report_periods" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 0;
