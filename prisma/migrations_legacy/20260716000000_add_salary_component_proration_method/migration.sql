DO $$
BEGIN
  CREATE TYPE "SalaryProrationMethod" AS ENUM ('calendar_days', 'working_days', 'fixed_30_days');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "salary_structures"
  ADD COLUMN IF NOT EXISTS "proration_method" "SalaryProrationMethod" NOT NULL DEFAULT 'working_days';

UPDATE "salary_structures"
SET "proration_method" = 'working_days'
WHERE "proration_method" IS NULL;

ALTER TABLE "salary_components"
  DROP COLUMN IF EXISTS "proration_method";
