DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HireDocumentRequirementLevel') THEN
    CREATE TYPE "HireDocumentRequirementLevel" AS ENUM (
      'mandatory',
      'optional',
      'per_client',
      'n_a'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HireOnboardingDocumentVerificationStatus') THEN
    CREATE TYPE "HireOnboardingDocumentVerificationStatus" AS ENUM (
      'pending_upload',
      'submitted',
      'under_verification',
      'approved',
      'rejected'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "hire_onboarding_documents" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "onboarding_case_id" TEXT NOT NULL,
  "document_type_id" TEXT NOT NULL,
  "requirement_level" "HireDocumentRequirementLevel" NOT NULL,
  "document_ref" TEXT,
  "original_file_name" TEXT,
  "mime_type" TEXT,
  "file_size_bytes" INTEGER,
  "document_number" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1,
  "verification_status" "HireOnboardingDocumentVerificationStatus" NOT NULL DEFAULT 'pending_upload',
  "verified_by_membership_id" TEXT,
  "rejection_remark" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "hire_onboarding_documents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hire_onboarding_documents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_onboarding_documents_onboarding_case_id_fkey" FOREIGN KEY ("onboarding_case_id") REFERENCES "hire_onboarding_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hire_onboarding_documents_document_type_id_fkey" FOREIGN KEY ("document_type_id") REFERENCES "hire_document_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "hire_onboarding_documents_verified_by_membership_id_fkey" FOREIGN KEY ("verified_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "hire_onboarding_documents_tenant_id_onboarding_case_id_document_type_id_version_key"
  ON "hire_onboarding_documents"("tenant_id", "onboarding_case_id", "document_type_id", "version");

CREATE INDEX IF NOT EXISTS "hire_onboarding_documents_tenant_id_onboarding_case_id_verification_status_idx"
  ON "hire_onboarding_documents"("tenant_id", "onboarding_case_id", "verification_status");

CREATE INDEX IF NOT EXISTS "hire_onboarding_documents_tenant_id_document_type_id_verification_status_idx"
  ON "hire_onboarding_documents"("tenant_id", "document_type_id", "verification_status");

CREATE INDEX IF NOT EXISTS "hire_onboarding_documents_tenant_id_verified_by_membership_id_idx"
  ON "hire_onboarding_documents"("tenant_id", "verified_by_membership_id");
