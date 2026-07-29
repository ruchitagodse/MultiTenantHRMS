DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HireInductionType') THEN
    CREATE TYPE "HireInductionType" AS ENUM ('hr', 'functional', 'compliance');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HireInductionAttendanceStatus') THEN
    CREATE TYPE "HireInductionAttendanceStatus" AS ENUM ('pending', 'attended', 'missed');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HireInductionStatus') THEN
    CREATE TYPE "HireInductionStatus" AS ENUM ('pending', 'scheduled', 'in_progress', 'completed');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HireAssetProvidedBy') THEN
    CREATE TYPE "HireAssetProvidedBy" AS ENUM ('agency', 'client');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HireAssetAllocationStatus') THEN
    CREATE TYPE "HireAssetAllocationStatus" AS ENUM ('requested', 'approved', 'provisioned', 'allocated', 'acknowledged');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "hire_inductions" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "onboarding_case_id" TEXT NOT NULL,
  "induction_type" "HireInductionType" NOT NULL,
  "scheduled_at" TIMESTAMP(3),
  "attendance_status" "HireInductionAttendanceStatus" NOT NULL DEFAULT 'pending',
  "feedback" TEXT,
  "status" "HireInductionStatus" NOT NULL DEFAULT 'pending',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "hire_inductions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "hire_inductions_tenant_id_onboarding_case_id_induction_type_key"
  ON "hire_inductions"("tenant_id", "onboarding_case_id", "induction_type");

CREATE INDEX IF NOT EXISTS "hire_inductions_tenant_id_onboarding_case_id_status_idx"
  ON "hire_inductions"("tenant_id", "onboarding_case_id", "status");

CREATE INDEX IF NOT EXISTS "hire_inductions_tenant_id_induction_type_status_idx"
  ON "hire_inductions"("tenant_id", "induction_type", "status");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE constraint_name = 'hire_inductions_tenant_id_fkey'
      AND table_name = 'hire_inductions'
  ) THEN
    ALTER TABLE "hire_inductions"
      ADD CONSTRAINT "hire_inductions_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE constraint_name = 'hire_inductions_onboarding_case_id_fkey'
      AND table_name = 'hire_inductions'
  ) THEN
    ALTER TABLE "hire_inductions"
      ADD CONSTRAINT "hire_inductions_onboarding_case_id_fkey"
      FOREIGN KEY ("onboarding_case_id") REFERENCES "hire_onboarding_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "hire_asset_allocations" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "onboarding_case_id" TEXT NOT NULL,
  "asset_access_type_id" TEXT NOT NULL,
  "provided_by" "HireAssetProvidedBy" NOT NULL,
  "asset_ref" TEXT,
  "issued_at" TIMESTAMP(3),
  "acknowledged_at" TIMESTAMP(3),
  "status" "HireAssetAllocationStatus" NOT NULL DEFAULT 'requested',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "hire_asset_allocations_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "hire_asset_allocations_tenant_id_onboarding_case_id_provided_by_idx"
  ON "hire_asset_allocations"("tenant_id", "onboarding_case_id", "provided_by");

CREATE INDEX IF NOT EXISTS "hire_asset_allocations_tenant_id_onboarding_case_id_status_idx"
  ON "hire_asset_allocations"("tenant_id", "onboarding_case_id", "status");

CREATE INDEX IF NOT EXISTS "hire_asset_allocations_tenant_id_asset_access_type_id_idx"
  ON "hire_asset_allocations"("tenant_id", "asset_access_type_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE constraint_name = 'hire_asset_allocations_tenant_id_fkey'
      AND table_name = 'hire_asset_allocations'
  ) THEN
    ALTER TABLE "hire_asset_allocations"
      ADD CONSTRAINT "hire_asset_allocations_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE constraint_name = 'hire_asset_allocations_onboarding_case_id_fkey'
      AND table_name = 'hire_asset_allocations'
  ) THEN
    ALTER TABLE "hire_asset_allocations"
      ADD CONSTRAINT "hire_asset_allocations_onboarding_case_id_fkey"
      FOREIGN KEY ("onboarding_case_id") REFERENCES "hire_onboarding_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE constraint_name = 'hire_asset_allocations_asset_access_type_id_fkey'
      AND table_name = 'hire_asset_allocations'
  ) THEN
    ALTER TABLE "hire_asset_allocations"
      ADD CONSTRAINT "hire_asset_allocations_asset_access_type_id_fkey"
      FOREIGN KEY ("asset_access_type_id") REFERENCES "hire_asset_access_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
