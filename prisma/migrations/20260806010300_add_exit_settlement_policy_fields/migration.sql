ALTER TABLE "exit_settlements"
  ADD COLUMN "payment_mode" TEXT,
  ADD COLUMN "cheque_number" TEXT,
  ADD COLUMN "notice_leave_adjustment_days" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "leave_encashment_days" INTEGER NOT NULL DEFAULT 0;
