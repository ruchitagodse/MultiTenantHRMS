DROP INDEX IF EXISTS "exit_cases_one_open_case_per_employee";

CREATE UNIQUE INDEX "exit_cases_one_open_case_per_employee"
  ON "exit_cases"("tenant_id", "employee_id")
  WHERE "status" NOT IN ('completed', 'cancelled');
