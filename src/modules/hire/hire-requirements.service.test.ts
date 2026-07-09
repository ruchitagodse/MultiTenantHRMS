import { describe, expect, it } from 'vitest';
import { hireRequirementUtils } from '@/modules/hire/hire-requirements.service';

describe('hireRequirementUtils', () => {
  it('parses internal department need intake', () => {
    const payload = hireRequirementUtils.requirementInputSchema.parse({
      kind: 'internal_department_need',
      title: 'Backend engineer for product team',
      clientId: 'internal_client',
      departmentId: 'engineering',
      requestPayload: {
        positionTitle: 'Backend Engineer',
        hiringStream: 'internal',
        payrollRelationship: 'internal',
        commercialModel: 'none'
      }
    });

    expect(payload.kind).toBe('internal_department_need');
    expect(payload.departmentId).toBe('engineering');
    expect(payload.approvalChain).toEqual([]);
  });

  it('parses external client requirement intake', () => {
    const payload = hireRequirementUtils.requirementInputSchema.parse({
      kind: 'external_client_requirement',
      title: 'Client Java requirement',
      clientId: 'client_1',
      requestPayload: {
        positionTitle: 'Java Developer',
        hiringStream: 'external',
        payrollRelationship: 'client_payroll',
        commercialModel: 'commission_placement'
      }
    });

    expect(payload.kind).toBe('external_client_requirement');
    expect(payload.clientId).toBe('client_1');
  });
});
