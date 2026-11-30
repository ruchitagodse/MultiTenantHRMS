ALTER TABLE "lop_report_settings"
  ADD COLUMN "send_on_month_end" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "lop_report_settings"
  DROP CONSTRAINT "lop_report_settings_send_day_of_month_check";

UPDATE "lop_report_settings"
SET "send_day_of_month" = NULL,
    "send_on_month_end" = true
WHERE "send_day_of_month" > 27;

ALTER TABLE "lop_report_settings"
  ALTER COLUMN "send_day_of_month" DROP DEFAULT,
  ALTER COLUMN "send_day_of_month" DROP NOT NULL,
  ALTER COLUMN "automatic_delivery_enabled" DROP DEFAULT;

ALTER TABLE "lop_report_settings"
  ADD CONSTRAINT "lop_report_settings_send_day_of_month_check"
  CHECK (
    ("send_on_month_end" = true AND "send_day_of_month" IS NULL)
    OR
    ("send_on_month_end" = false AND "send_day_of_month" BETWEEN 1 AND 27)
  );
