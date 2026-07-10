import { describe, expect, it } from 'vitest';
import {
  AUDIT_DRAWER_SECTIONS,
  AUDIT_MODULE_LABELS,
  AUDIT_REQUEST_CONTEXT_KEYS,
  AUDIT_SAFE_METADATA_KEYS,
  AUDIT_SECURITY_LABELS,
  AUDIT_TABLE_COLUMNS
} from './audit-contract';

describe('audit contract', () => {
  it('keeps the HR table and drawer structure in one place', () => {
    expect(AUDIT_TABLE_COLUMNS.map((column) => column.key)).toEqual([
      'occurredAt',
      'module',
      'action',
      'subject',
      'actor',
      'summary'
    ]);

    expect(AUDIT_DRAWER_SECTIONS.map((section) => section.key)).toEqual([
      'summary',
      'businessContext',
      'requestContext',
      'before',
      'after',
      'metadata'
    ]);
  });

  it('keeps safe metadata and request context labels aligned', () => {
    expect(AUDIT_SAFE_METADATA_KEYS).toContain('ipAddress');
    expect(AUDIT_SAFE_METADATA_KEYS).toContain('userAgent');
    expect(AUDIT_REQUEST_CONTEXT_KEYS).toEqual([
      'correlationId',
      'requestMethod',
      'requestPath',
      'ipAddress',
      'userAgent'
    ]);
    expect(AUDIT_SECURITY_LABELS.userAgent).toBe('Device / browser');
  });

  it('exposes module labels for the unified audit hub', () => {
    expect(AUDIT_MODULE_LABELS.attendance).toBe('Attendance');
    expect(AUDIT_MODULE_LABELS.scrum).toBe('Scrum');
  });
});
