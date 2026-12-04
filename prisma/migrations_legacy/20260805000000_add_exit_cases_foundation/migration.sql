CREATE TYPE "ExitCaseStatus" AS ENUM (
  'initiated', 'in_progress', 'pending_clearance', 'pending_settlement', 'pending_documents', 'completed'
);

CREATE TABLE "exit_cases" (
  "id" TEXT NOT NULL, "tenant_id" TEXT NOT NULL, "employee_id" TEXT NOT NULL,
  "exit_reason" TEXT NOT NULL, "resignation_date" TIMESTAMP(3), "notice_period_days" INTEGER,
  "proposed_last_working_day" TIMESTAMP(3), "confirmed_last_working_day" TIMESTAMP(3),
  "case_owner_membership_id" TEXT, "status" "ExitCaseStatus" NOT NULL DEFAULT 'initiated',
  "remarks" TEXT, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "exit_cases_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "exit_cases_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "exit_cases_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "exit_cases_case_owner_membership_id_fkey" FOREIGN KEY ("case_owner_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "exit_case_notes" (
  "id" TEXT NOT NULL, "tenant_id" TEXT NOT NULL, "exit_case_id" TEXT NOT NULL,
  "body" TEXT NOT NULL, "author_membership_id" TEXT, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "exit_case_notes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "exit_case_notes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "exit_case_notes_exit_case_id_fkey" FOREIGN KEY ("exit_case_id") REFERENCES "exit_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "exit_case_notes_author_membership_id_fkey" FOREIGN KEY ("author_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "exit_cases_one_open_case_per_employee" ON "exit_cases"("tenant_id", "employee_id") WHERE "status" <> 'completed';
CREATE INDEX "exit_cases_tenant_id_employee_id_status_idx" ON "exit_cases"("tenant_id", "employee_id", "status");
CREATE INDEX "exit_cases_tenant_id_status_confirmed_last_working_day_idx" ON "exit_cases"("tenant_id", "status", "confirmed_last_working_day");
CREATE INDEX "exit_cases_tenant_id_case_owner_membership_id_idx" ON "exit_cases"("tenant_id", "case_owner_membership_id");
CREATE INDEX "exit_case_notes_tenant_id_exit_case_id_created_at_idx" ON "exit_case_notes"("tenant_id", "exit_case_id", "created_at");
