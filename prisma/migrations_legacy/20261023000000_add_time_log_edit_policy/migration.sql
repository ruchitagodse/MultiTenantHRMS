ALTER TABLE "tenant_settings"
  ADD COLUMN "time_log_edit_restriction_enabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "time_log_edit_window_days" INTEGER NOT NULL DEFAULT 1,
  ADD CONSTRAINT "tenant_settings_time_log_edit_window_days_check"
  CHECK ("time_log_edit_window_days" BETWEEN 0 AND 365);

ALTER TABLE "workspace_time_logs"
  ADD COLUMN "edit_window_days" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "workspace_time_logs"
  ADD CONSTRAINT "workspace_time_logs_edit_window_days_check"
  CHECK ("edit_window_days" BETWEEN 0 AND 365);
