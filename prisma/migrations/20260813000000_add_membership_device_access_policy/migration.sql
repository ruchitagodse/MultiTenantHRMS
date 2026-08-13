CREATE TYPE "DeviceAccessPolicy" AS ENUM ('any_device', 'computer_only');

ALTER TABLE "memberships"
ADD COLUMN "device_access_policy" "DeviceAccessPolicy" NOT NULL DEFAULT 'any_device';
