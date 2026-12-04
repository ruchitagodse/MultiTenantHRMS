ALTER TABLE "exit_cases"
  ADD COLUMN "retention_outcome" TEXT,
  ADD COLUMN "retention_notes" TEXT,
  ADD COLUMN "retention_acknowledged_at" TIMESTAMP(3),
  ADD COLUMN "resignation_acceptance_sent_at" TIMESTAMP(3),
  ADD COLUMN "client_notified_at" TIMESTAMP(3),
  ADD COLUMN "asset_handover_at" TIMESTAMP(3),
  ADD COLUMN "exit_interview_at" TIMESTAMP(3),
  ADD COLUMN "exit_interview_completed_at" TIMESTAMP(3),
  ADD COLUMN "exit_interview_notes" TEXT,
  ADD COLUMN "exit_process_location" TEXT;
