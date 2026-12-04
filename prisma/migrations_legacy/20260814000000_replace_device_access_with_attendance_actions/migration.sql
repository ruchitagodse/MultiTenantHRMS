CREATE TYPE "AttendanceDeviceAction" AS ENUM (
  'check_in',
  'check_out',
  'break_start',
  'break_end'
);

ALTER TABLE "memberships"
ADD COLUMN "desktop_only_attendance_actions" "AttendanceDeviceAction"[]
NOT NULL
DEFAULT ARRAY[]::"AttendanceDeviceAction"[];

UPDATE "memberships"
SET "desktop_only_attendance_actions" = ARRAY[
  'check_in'::"AttendanceDeviceAction",
  'check_out'::"AttendanceDeviceAction",
  'break_start'::"AttendanceDeviceAction",
  'break_end'::"AttendanceDeviceAction"
]
WHERE "device_access_policy" = 'computer_only';

ALTER TABLE "memberships" DROP COLUMN "device_access_policy";
DROP TYPE "DeviceAccessPolicy";
