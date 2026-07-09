import { describe, expect, it } from 'vitest';
import { hireCandidateUtils } from '@/modules/hire/hire-candidates.service';
import { ValidationError } from '@/shared/errors';

describe('hireCandidateUtils', () => {
  it('normalizes Indian phone numbers to 10 digits', () => {
    expect(hireCandidateUtils.normalizeCandidatePhone('+91 98765 43210')).toBe('9876543210');
    expect(hireCandidateUtils.normalizeCandidatePhone('98765-43210')).toBe('9876543210');
    expect(hireCandidateUtils.normalizeCandidatePhone('')).toBeNull();
  });

  it('rejects non-10-digit candidate phone numbers', () => {
    expect(() => hireCandidateUtils.normalizeCandidatePhone('12345')).toThrow(ValidationError);
  });

  it('parses candidate input with nullable internal-source contact details', () => {
    const payload = hireCandidateUtils.candidateInputSchema.parse({
      fullName: 'Asha Iyer',
      phone: '',
      email: '',
      totalExperienceYears: '4.5',
      relevantExperienceYears: '3'
    });

    expect(payload.phone).toBeNull();
    expect(payload.email).toBeNull();
    expect(payload.totalExperienceYears).toBe(4.5);
    expect(payload.relevantExperienceYears).toBe(3);
    expect(payload.allowDuplicate).toBe(false);
    expect(payload.skillIds).toEqual([]);
  });

  it('lowercases email and keeps duplicate override fields explicit', () => {
    const payload = hireCandidateUtils.candidateInputSchema.parse({
      fullName: 'Ravi Shah',
      phone: '+91 99887 76655',
      email: 'RAVI@EXAMPLE.COM',
      allowDuplicate: true,
      duplicateOverrideJustification: 'Same phone, different profile from referral.'
    });

    expect(payload.email).toBe('ravi@example.com');
    expect(payload.phone).toBe('9988776655');
    expect(payload.allowDuplicate).toBe(true);
    expect(payload.duplicateOverrideJustification).toBe(
      'Same phone, different profile from referral.'
    );
  });

  it('parses candidate skill ids for tagging candidates', () => {
    const payload = hireCandidateUtils.candidateInputSchema.parse({
      fullName: 'Meera Nair',
      phone: '9876543210',
      skillIds: ['skill_react', 'skill_node']
    });

    expect(payload.skillIds).toEqual(['skill_react', 'skill_node']);
  });

  it('parses candidate-to-requisition link input', () => {
    const payload = hireCandidateUtils.linkCandidateInputSchema.parse({
      requisitionId: 'req_1',
      sourceChannelId: '',
      sourceSubValue: 'LinkedIn search'
    });

    expect(payload.requisitionId).toBe('req_1');
    expect(payload.sourceChannelId).toBeNull();
    expect(payload.sourceSubValue).toBe('LinkedIn search');
  });
});
