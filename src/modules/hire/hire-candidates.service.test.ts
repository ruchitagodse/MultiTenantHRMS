import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ValidationError, ForbiddenError } from '@/shared/errors';

const mocks = vi.hoisted(() => {
  return {
    prisma: {
      hireCandidate: {
        findMany: vi.fn(),
        findFirst: vi.fn()
      },
      employee: {
        findUnique: vi.fn(),
        findMany: vi.fn()
      },
      hireCandidateRequisition: {
        findMany: vi.fn()
      },
      hireRequisition: {
        findFirst: vi.fn()
      },
      hireActivityEvent: {
        findMany: vi.fn()
      }
    },
    resolveHireCapabilities: vi.fn(),
    assertHireCapability: vi.fn(),
    ensureHireTenantScope: vi.fn(),
    getCandidateVisibilityScope: vi.fn()
  };
});

vi.mock('@/shared/db/prisma', () => ({
  prisma: mocks.prisma
}));

vi.mock('@/modules/hire/hire-authorization.service', () => ({
  resolveHireCapabilities: mocks.resolveHireCapabilities,
  assertHireCapability: mocks.assertHireCapability,
  getCandidateVisibilityScope: mocks.getCandidateVisibilityScope
}));

vi.mock('@/modules/hire/hire-foundation.service', () => ({
  ensureHireTenantScope: mocks.ensureHireTenantScope
}));

const {
  hireCandidateUtils,
  listHireCandidates,
  getHireCandidate,
  listRequisitionCandidates
} = await import('@/modules/hire/hire-candidates.service');

const { prisma } = await import('@/shared/db/prisma');

describe('hireCandidateUtils', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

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

describe('Candidate Visibility Scoping in ESS Portal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows tenant_admin unrestricted access to all candidates', async () => {
    const ctx = { scope: 'tenant' as const, role: 'tenant_admin' as const, tenantId: 't1', membershipId: 'admin_mem' };
    vi.mocked(mocks.getCandidateVisibilityScope).mockResolvedValue(null);
    vi.mocked(prisma.hireCandidate.findMany).mockResolvedValue([]);

    await listHireCandidates('t1', ctx as any);

    expect(prisma.hireCandidate.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.not.objectContaining({
          ownerMembershipId: expect.anything()
        })
      })
    );
  });

  it('restricts regular recruiter/user to only their own candidates', async () => {
    const ctx = { scope: 'tenant' as const, role: 'employee' as const, tenantId: 't1', membershipId: 'recruiter_mem' };
    
    vi.mocked(mocks.getCandidateVisibilityScope).mockResolvedValue(['recruiter_mem']);
    vi.mocked(prisma.hireCandidate.findMany).mockResolvedValue([]);

    await listHireCandidates('t1', ctx as any);

    expect(prisma.hireCandidate.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          ownerMembershipId: { in: ['recruiter_mem'] }
        })
      })
    );
  });

  it('allows reporting manager to see their own plus direct reports and teammates candidates', async () => {
    const ctx = { scope: 'tenant' as const, role: 'employee' as const, tenantId: 't1', membershipId: 'manager_mem' };

    vi.mocked(mocks.getCandidateVisibilityScope).mockResolvedValue([
      'manager_mem',
      'report_mem_1',
      'report_mem_2',
      'peer_mem_1'
    ]);
    vi.mocked(prisma.hireCandidate.findMany).mockResolvedValue([]);

    await listHireCandidates('t1', ctx as any);

    expect(prisma.hireCandidate.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          ownerMembershipId: {
            in: expect.arrayContaining([
              'manager_mem',
              'report_mem_1',
              'report_mem_2',
              'peer_mem_1'
            ])
          }
        })
      })
    );
  });

  it('throws ForbiddenError when regular recruiter tries to get candidate owned by someone else', async () => {
    const ctx = { scope: 'tenant' as const, role: 'employee' as const, tenantId: 't1', membershipId: 'recruiter_mem' };

    vi.mocked(mocks.getCandidateVisibilityScope).mockResolvedValue(['recruiter_mem']);

    // Mock candidate owned by a different membership
    vi.mocked(prisma.hireCandidate.findFirst).mockResolvedValue({
      id: 'cand_1',
      ownerMembershipId: 'other_mem',
      skills: [],
      requisitionLinks: []
    } as any);

    vi.mocked(prisma.hireActivityEvent.findMany).mockResolvedValue([]);

    await expect(getHireCandidate('t1', 'cand_1', ctx as any)).rejects.toThrow(ForbiddenError);
  });

  it('filters requisition candidates by user visibility scope', async () => {
    const ctx = { scope: 'tenant' as const, role: 'employee' as const, tenantId: 't1', membershipId: 'recruiter_mem' };

    vi.mocked(mocks.getCandidateVisibilityScope).mockResolvedValue(['recruiter_mem']);
    vi.mocked(prisma.hireRequisition.findFirst).mockResolvedValue({ id: 'req_1' } as any);
    vi.mocked(prisma.hireCandidateRequisition.findMany).mockResolvedValue([]);

    await listRequisitionCandidates('t1', 'req_1', ctx as any);

    expect(prisma.hireCandidateRequisition.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          candidate: {
            ownerMembershipId: { in: ['recruiter_mem'] }
          }
        })
      })
    );
  });
});
