ALTER TABLE "performance_review_template_cells"
ADD COLUMN "attachment_id" TEXT;

ALTER TABLE "employee_performance_review_cells"
ADD COLUMN "attachment_id" TEXT;

CREATE INDEX "performance_review_template_cells_attachment_idx"
ON "performance_review_template_cells"("tenant_id", "attachment_id");

CREATE INDEX "employee_performance_review_cells_attachment_idx"
ON "employee_performance_review_cells"("tenant_id", "attachment_id");

ALTER TABLE "performance_review_template_cells"
ADD CONSTRAINT "performance_review_template_cells_attachment_id_fkey"
FOREIGN KEY ("attachment_id") REFERENCES "tenant_documents"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "employee_performance_review_cells"
ADD CONSTRAINT "employee_performance_review_cells_attachment_id_fkey"
FOREIGN KEY ("attachment_id") REFERENCES "tenant_documents"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "performance_review_template_cells"
ADD CONSTRAINT "performance_review_template_cells_one_typed_value_check"
CHECK (num_nonnulls("value_text", "value_number", "value_date", "attachment_id") <= 1);

ALTER TABLE "employee_performance_review_cells"
ADD CONSTRAINT "employee_performance_review_cells_one_typed_value_check"
CHECK (num_nonnulls("value_text", "value_number", "value_date", "attachment_id") <= 1);
