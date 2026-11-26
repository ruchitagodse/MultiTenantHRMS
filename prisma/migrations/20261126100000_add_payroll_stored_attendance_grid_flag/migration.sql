-- Older payroll months kept their own copy of the daily attendance grid. Remember that with a real flag
-- instead of searching the notes text each time.
ALTER TABLE "payroll_periods" ADD COLUMN "has_stored_attendance_grid" BOOLEAN NOT NULL DEFAULT false;

UPDATE "payroll_periods" AS period
SET "has_stored_attendance_grid" = true
WHERE EXISTS (
  SELECT 1
  FROM "payroll_inputs" AS input
  WHERE input."payroll_period_id" = period."id"
    AND input."input_type" = 'attendance_summary'
    AND input."notes" LIKE '%"reportSnapshot"%'
);
