ALTER TABLE "exit_clearance_access"
  ADD COLUMN "is_mandatory" BOOLEAN NOT NULL DEFAULT true;

-- Existing VPN rows remain available for tracking, but must not hold up an exit.
UPDATE "exit_clearance_access"
SET "is_mandatory" = false
WHERE "system_key" IN ('vpn', 'hrms', 'attendance');
