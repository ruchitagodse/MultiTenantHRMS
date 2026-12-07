-- AlterTable
ALTER TABLE "attendance_report_days" ADD COLUMN     "logout_grace_minutes" INTEGER,
ADD COLUMN     "logout_late_minutes" INTEGER,
ADD COLUMN     "schedule_end_time" TEXT;

-- AlterTable
ALTER TABLE "attendance_sessions" DROP COLUMN "late_login_reason";

-- AlterTable
ALTER TABLE "work_schedules" ADD COLUMN     "logout_grace_minutes" INTEGER NOT NULL DEFAULT 15;
