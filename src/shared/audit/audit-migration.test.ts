import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const schema = readFileSync(new URL('../../../prisma/schema.prisma', import.meta.url), 'utf8');

describe('audit schema', () => {
  it('declares the audit event model in Prisma so db push can create it', () => {
    expect(schema).toContain('model AuditEvent {');
    expect(schema).toContain('@@map("audit_events")');
    expect(schema).toContain('@@index([tenantId, createdAt], map: "audit_events_tenant_created_at_idx")');
    expect(schema).toContain('@@index([tenantId, entityType, entityId, createdAt], map: "audit_events_tenant_entity_created_at_idx")');
    expect(schema).toContain('@@index([tenantId, action, createdAt], map: "audit_events_tenant_action_created_at_idx")');
  });
});
