ALTER TABLE "exit_cases"
  ADD COLUMN "client_involved" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "client_contact_name" TEXT,
  ADD COLUMN "client_contact_email" TEXT;
