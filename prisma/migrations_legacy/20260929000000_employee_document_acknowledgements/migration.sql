ALTER TYPE "EmployeeDocumentEventType" ADD VALUE IF NOT EXISTS 'acknowledgement_required';
ALTER TYPE "EmployeeDocumentEventType" ADD VALUE IF NOT EXISTS 'acknowledgement_requirement_removed';
ALTER TYPE "EmployeeDocumentEventType" ADD VALUE IF NOT EXISTS 'version_shared';
ALTER TYPE "EmployeeDocumentEventType" ADD VALUE IF NOT EXISTS 'version_acknowledged';
ALTER TYPE "EmployeeDocumentEventType" ADD VALUE IF NOT EXISTS 'acknowledgement_superseded';

ALTER TABLE "employee_documents"
ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "acknowledgement_required" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "employee_document_acknowledgements" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "document_id" TEXT NOT NULL,
    "document_version" INTEGER NOT NULL,
    "acknowledged_by_membership_id" TEXT NOT NULL,
    "statement_snapshot" TEXT NOT NULL,
    "acknowledged_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "employee_document_acknowledgements_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "employee_document_acknowledgements_document_id_document_version_key"
ON "employee_document_acknowledgements"("document_id", "document_version");
CREATE INDEX "employee_document_acknowledgements_tenant_id_employee_id_acknowledged_at_idx"
ON "employee_document_acknowledgements"("tenant_id", "employee_id", "acknowledged_at");
CREATE INDEX "employee_document_acknowledgements_tenant_id_document_id_document_version_idx"
ON "employee_document_acknowledgements"("tenant_id", "document_id", "document_version");

ALTER TABLE "employee_document_acknowledgements"
ADD CONSTRAINT "employee_document_acknowledgements_tenant_id_fkey"
FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "employee_document_acknowledgements"
ADD CONSTRAINT "employee_document_acknowledgements_employee_id_fkey"
FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "employee_document_acknowledgements"
ADD CONSTRAINT "employee_document_acknowledgements_document_id_fkey"
FOREIGN KEY ("document_id") REFERENCES "employee_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "employee_document_acknowledgements"
ADD CONSTRAINT "employee_document_acknowledgements_acknowledged_by_membership_id_fkey"
FOREIGN KEY ("acknowledged_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
