DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HireOnboardingTrack') THEN
    CREATE TYPE "HireOnboardingTrack" AS ENUM ('full', 'light');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HireOnboardingCaseStatus') THEN
    CREATE TYPE "HireOnboardingCaseStatus" AS ENUM (
      'initiated',
      'pre_joining',
      'ready_to_join',
      'joined',
      'completed',
      'deferred',
      'withdrawn'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HirePrejoiningStatus') THEN
    CREATE TYPE "HirePrejoiningStatus" AS ENUM (
      'initiated',
      'bgv_in_progress',
      'ready_to_join',
      'deferred',
      'withdrawn'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HireBgvStatus') THEN
    CREATE TYPE "HireBgvStatus" AS ENUM (
      'not_required',
      'pending',
      'in_progress',
      'cleared',
      'failed'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "hire_onboarding_cases" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "candidate_requisition_id" TEXT NOT NULL,
  "offer_id" TEXT NOT NULL,
  "employee_category" TEXT NOT NULL,
  "track" "HireOnboardingTrack" NOT NULL,
  "overall_status" "HireOnboardingCaseStatus" NOT NULL DEFAULT 'initiated',
  "employee_id" TEXT,
  "placement_id" TEXT,
  "started_by_membership_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "hire_onboarding_cases_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hire_onboarding_cases_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_onboarding_cases_candidate_requisition_id_fkey" FOREIGN KEY ("candidate_requisition_id") REFERENCES "hire_candidate_requisitions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_onboarding_cases_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "hire_offers"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_onboarding_cases_started_by_membership_id_fkey" FOREIGN KEY ("started_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "hire_onboarding_cases_offer_id_key"
  ON "hire_onboarding_cases"("offer_id");

CREATE UNIQUE INDEX IF NOT EXISTS "hire_onboarding_cases_tenant_id_offer_id_key"
  ON "hire_onboarding_cases"("tenant_id", "offer_id");

CREATE INDEX IF NOT EXISTS "hire_onboarding_cases_tenant_id_candidate_requisition_id_overall_status_idx"
  ON "hire_onboarding_cases"("tenant_id", "candidate_requisition_id", "overall_status");

CREATE INDEX IF NOT EXISTS "hire_onboarding_cases_tenant_id_track_overall_status_idx"
  ON "hire_onboarding_cases"("tenant_id", "track", "overall_status");

CREATE TABLE IF NOT EXISTS "hire_prejoining" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "onboarding_case_id" TEXT NOT NULL,
  "confirmed_joining_date" TIMESTAMP(3),
  "checklist_ref" TEXT,
  "bgv_required" BOOLEAN NOT NULL DEFAULT false,
  "bgv_vendor" TEXT,
  "bgv_status" "HireBgvStatus" NOT NULL DEFAULT 'not_required',
  "bgv_tat_days" INTEGER,
  "reminder_schedule" JSONB NOT NULL DEFAULT '[]',
  "deferral_history" JSONB NOT NULL DEFAULT '[]',
  "withdrawn_reason_id" TEXT,
  "status" "HirePrejoiningStatus" NOT NULL DEFAULT 'initiated',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "hire_prejoining_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hire_prejoining_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_prejoining_onboarding_case_id_fkey" FOREIGN KEY ("onboarding_case_id") REFERENCES "hire_onboarding_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_prejoining_withdrawn_reason_id_fkey" FOREIGN KEY ("withdrawn_reason_id") REFERENCES "hire_reasons"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "hire_prejoining_onboarding_case_id_key"
  ON "hire_prejoining"("onboarding_case_id");

CREATE INDEX IF NOT EXISTS "hire_prejoining_tenant_id_onboarding_case_id_status_idx"
  ON "hire_prejoining"("tenant_id", "onboarding_case_id", "status");

CREATE INDEX IF NOT EXISTS "hire_prejoining_tenant_id_bgv_status_idx"
  ON "hire_prejoining"("tenant_id", "bgv_status");

CREATE INDEX IF NOT EXISTS "hire_prejoining_tenant_id_withdrawn_reason_id_idx"
  ON "hire_prejoining"("tenant_id", "withdrawn_reason_id");
