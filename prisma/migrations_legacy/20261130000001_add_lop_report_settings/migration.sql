CREATE TABLE "lop_report_settings" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "automatic_delivery_enabled" BOOLEAN NOT NULL DEFAULT true,
  "send_day_of_month" INTEGER NOT NULL DEFAULT 1,
  "updated_by_membership_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "lop_report_settings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "lop_report_settings_tenant_id_key" ON "lop_report_settings"("tenant_id");
CREATE INDEX "lop_report_settings_updated_by_membership_id_idx" ON "lop_report_settings"("updated_by_membership_id");
ALTER TABLE "lop_report_settings" ADD CONSTRAINT "lop_report_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lop_report_settings" ADD CONSTRAINT "lop_report_settings_updated_by_membership_id_fkey" FOREIGN KEY ("updated_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "lop_report_settings" ADD CONSTRAINT "lop_report_settings_send_day_of_month_check" CHECK ("send_day_of_month" BETWEEN 1 AND 31);
