ALTER TABLE "hire_screenings"
  ADD COLUMN IF NOT EXISTS "confirmed_availability_end_date" TIMESTAMP(3);
