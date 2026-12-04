DO $$
BEGIN
  CREATE TYPE "AttendanceWorkMode" AS ENUM ('wfo', 'wfh');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "attendance_days"
ADD COLUMN IF NOT EXISTS "work_mode" "AttendanceWorkMode",
ADD COLUMN IF NOT EXISTS "work_mode_changed_at" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "work_mode_changed_by_membership_id" TEXT;

CREATE INDEX IF NOT EXISTS "attendance_days_tenant_work_mode_idx"
ON "attendance_days"("tenant_id", "work_mode");
