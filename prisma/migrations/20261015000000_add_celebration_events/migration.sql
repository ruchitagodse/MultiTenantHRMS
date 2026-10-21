CREATE TYPE "CelebrationEventType" AS ENUM ('town_hall', 'festival', 'team_celebration', 'awards', 'offsite', 'other');
CREATE TYPE "CelebrationEventAudienceScope" AS ENUM ('company', 'office', 'department');

CREATE TABLE "celebration_events" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "event_type" "CelebrationEventType" NOT NULL DEFAULT 'other',
  "description" TEXT,
  "starts_at" TIMESTAMP(3) NOT NULL,
  "ends_at" TIMESTAMP(3),
  "audience_scope" "CelebrationEventAudienceScope" NOT NULL DEFAULT 'company',
  "department_id" TEXT,
  "office_id" TEXT,
  "created_by_membership_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "celebration_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "celebration_events_tenant_id_starts_at_idx" ON "celebration_events"("tenant_id", "starts_at");
CREATE INDEX "celebration_events_tenant_id_audience_scope_starts_at_idx" ON "celebration_events"("tenant_id", "audience_scope", "starts_at");
CREATE INDEX "celebration_events_department_id_idx" ON "celebration_events"("department_id");
CREATE INDEX "celebration_events_office_id_idx" ON "celebration_events"("office_id");

ALTER TABLE "celebration_events" ADD CONSTRAINT "celebration_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "celebration_events" ADD CONSTRAINT "celebration_events_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "celebration_events" ADD CONSTRAINT "celebration_events_office_id_fkey" FOREIGN KEY ("office_id") REFERENCES "offices"("id") ON DELETE SET NULL ON UPDATE CASCADE;
