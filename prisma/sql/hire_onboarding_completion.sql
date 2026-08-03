DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HireOnboardingCompletionStatus') THEN
    CREATE TYPE "HireOnboardingCompletionStatus" AS ENUM ('in_progress', 'pending_activities', 'completed', 'closed');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "hire_onboarding_completions" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "onboarding_case_id" TEXT NOT NULL,
  "mandatory_docs_complete" BOOLEAN NOT NULL DEFAULT FALSE,
  "joined_complete" BOOLEAN NOT NULL DEFAULT FALSE,
  "induction_complete" BOOLEAN NOT NULL DEFAULT FALSE,
  "assets_acknowledged" BOOLEAN NOT NULL DEFAULT FALSE,
  "manager_or_spoc_confirmed" BOOLEAN NOT NULL DEFAULT FALSE,
  "hr_closed" BOOLEAN NOT NULL DEFAULT FALSE,
  "status" "HireOnboardingCompletionStatus" NOT NULL DEFAULT 'in_progress',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "hire_onboarding_completions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "hire_onboarding_completions_onboarding_case_id_key"
  ON "hire_onboarding_completions"("onboarding_case_id");

CREATE UNIQUE INDEX IF NOT EXISTS "hire_onboarding_completions_tenant_id_onboarding_case_id_key"
  ON "hire_onboarding_completions"("tenant_id", "onboarding_case_id");

CREATE INDEX IF NOT EXISTS "hire_onboarding_completions_tenant_id_status_idx"
  ON "hire_onboarding_completions"("tenant_id", "status");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE constraint_name = 'hire_onboarding_completions_tenant_id_fkey'
      AND table_name = 'hire_onboarding_completions'
  ) THEN
    ALTER TABLE "hire_onboarding_completions"
      ADD CONSTRAINT "hire_onboarding_completions_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE constraint_name = 'hire_onboarding_completions_onboarding_case_id_fkey'
      AND table_name = 'hire_onboarding_completions'
  ) THEN
    ALTER TABLE "hire_onboarding_completions"
      ADD CONSTRAINT "hire_onboarding_completions_onboarding_case_id_fkey"
      FOREIGN KEY ("onboarding_case_id") REFERENCES "hire_onboarding_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
