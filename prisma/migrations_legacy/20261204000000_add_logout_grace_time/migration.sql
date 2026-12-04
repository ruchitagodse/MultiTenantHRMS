ALTER TABLE "work_schedules"
  ADD COLUMN IF NOT EXISTS "logout_grace_minutes" INTEGER NOT NULL DEFAULT 15;

ALTER TABLE "attendance_report_days"
  ADD COLUMN IF NOT EXISTS "schedule_end_time" TEXT,
  ADD COLUMN IF NOT EXISTS "logout_late_minutes" INTEGER,
  ADD COLUMN IF NOT EXISTS "logout_grace_minutes" INTEGER;
