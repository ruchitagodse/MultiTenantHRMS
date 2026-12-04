DO $$
BEGIN
  CREATE TYPE "WorkScheduleLateMarkPenaltyMode" AS ENUM ('lop');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TYPE "WorkScheduleLateMarkPenaltyMode"
  ADD VALUE IF NOT EXISTS 'lop_half_day';
