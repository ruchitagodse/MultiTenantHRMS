import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { ConflictError } from '@/shared/errors';

const mocks = vi.hoisted(() => {
  const tx = {
    employee: {
      findFirst: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn()
    },
    employeePersonalDetails: {
      create: vi.fn()
    },
    hireJoining: {
      create: vi.fn(),
      update: vi.fn()
    },
    hireOffer: {
      update: vi.fn()
    },
    hireOnboardingCase: {
      update: vi.fn()
    },
    hirePlacement: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn()
    },
    hireContract: {
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn()
    },
    hireContractTerm: {
      create: vi.fn()
    },
    hireCandidateRequisition: {
      update: vi.fn()
    },
    hireFeeEvent: {
      updateMany: vi.fn()
    },
    hireRequisition: {
      findFirst: vi.fn(),
      update: vi.fn()
    },
    hirePrejoining: {
      update: vi.fn()
    },
    hireActivityEvent: {
      create: vi.fn()
    }
  };

  return {
    tx,
    prisma: {
      $transaction: vi.fn(),
      hireJoining: {
        update: vi.fn()
      },
      hireRequisition: {
        findFirst: vi.fn()
      },
      hireOnboardingCase: {
        findFirst: vi.fn(),
        findMany: vi.fn()
      },
      hireActivityEvent: {
        findMany: vi.fn()
      }
    },
    resolveHireCapabilities: vi.fn(),
    assertHireCapability: vi.fn(),
    ensureHireTenantScope: vi.fn(),
    recordHireActivity: vi.fn(),
    writeHireAudit: vi.fn(),
    countActiveAcceptedHirePaths: vi.fn(),
    raisePlacementFeeEvent: vi.fn(),
    recoverCommissionPlacementFeeEvent: vi.fn()
  };
});

vi.mock('@/shared/db/prisma', () => ({
  prisma: mocks.prisma
}));

vi.mock('@/modules/hire/hire-authorization.service', () => ({
  resolveHireCapabilities: mocks.resolveHireCapabilities,
  assertHireCapability: mocks.assertHireCapability
}));

vi.mock('@/modules/hire/hire-foundation.service', () => ({
  ensureHireTenantScope: mocks.ensureHireTenantScope,
  recordHireActivity: mocks.recordHireActivity,
  writeHireAudit: mocks.writeHireAudit,
  countActiveAcceptedHirePaths: mocks.countActiveAcceptedHirePaths,
  syncHireRequisitionPositionsFilled: vi.fn()
}));

vi.mock('@/modules/hire/hire-finance.service', () => ({
  raisePlacementFeeEvent: mocks.raisePlacementFeeEvent,
  recoverCommissionPlacementFeeEvent: mocks.recoverCommissionPlacementFeeEvent
}));

const {
  recordHireJoining,
  recordHireNoShow
} = await import('@/modules/hire/hire-onboarding.service');

const tenantContext: TenantScopedSession = {
  scope: 'tenant' as const,
  tenantId: 'tenant_1',
  membershipId: 'membership_1',
  role: 'employee' as const,
  userId: 'user_1',
  email: 'hr@example.com',
  displayName: 'HR Karuyaki',
  tenantStatus: 'active',
  onboardingCompleted: true,
  onboardingState: 'active',
  onboardingAccessAllowed: true
};

const buildOnboardingCase = (overrides: Record<string, unknown> = {}) => ({
  id: 'case_1',
  tenantId: 'tenant_1',
  candidateRequisitionId: 'candidate_req_1',
  offerId: 'offer_1',
  employeeId: null,
  employeeCategory: 'contractor',
  track: 'full',
  overallStatus: 'ready_to_join',
  createdAt: new Date('2026-07-13T00:00:00.000Z'),
  updatedAt: new Date('2026-07-13T00:00:00.000Z'),
  startedBy: null,
  prejoining: {
    id: 'pre_1',
    onboardingCaseId: 'case_1',
    confirmedJoiningDate: new Date('2026-07-15T00:00:00.000Z'),
    checklistRef: 'contractor:full:baseline',
    bgvRequired: true,
    bgvVendor: null,
    bgvStatus: 'cleared',
    bgvTatDays: null,
    reminderSchedule: [],
    deferralHistory: [],
    withdrawnReasonId: null,
    status: 'ready_to_join',
    withdrawnReason: null
  },
  documents: [
    {
      id: 'doc_1',
      documentTypeId: 'doc_type_1',
      requirementLevel: 'mandatory',
      documentRef: null,
      originalFileName: null,
      mimeType: null,
      fileSizeBytes: null,
      documentNumber: null,
      version: 1,
      verificationStatus: 'approved',
      rejectionRemark: null,
      verifiedBy: null,
      documentType: {
        id: 'doc_type_1',
        name: 'PAN',
        validationKind: 'pan',
        supportsVersions: true
      }
    }
  ],
  joining: null,
  inductions: [],
  assetAllocations: [],
  completion: null,
  offer: {
    id: 'offer_1',
    version: 1,
    status: 'accepted',
    joiningDate: new Date('2026-07-15T00:00:00.000Z'),
    respondedAt: new Date('2026-07-10T00:00:00.000Z'),
    candidateCompMonthlyInr: '80000',
    candidateAnnualCtcInr: '960000',
    clientBillingRateMonthlyInr: '120000'
  },
  candidateRequisition: {
    id: 'candidate_req_1',
    candidate: {
      id: 'candidate_1',
      fullName: 'Rahul Mehta',
      email: 'rahul@example.com',
      phone: '9000000003',
      positionTitle: 'Backend Developer',
      currentCity: {
        city: 'Chennai',
        state: 'Tamil Nadu'
      }
    },
    requisition: {
      id: 'req_1',
      requisitionCode: 'REQ-001',
      positionTitle: 'Backend Developer Contractor',
      payrollRelationship: 'agency_payroll_at_client',
      commercialModel: 'contract_margin',
      derivedEmployeeCategory: 'contractor',
      workModel: 'Hybrid',
      budgetOrRateMonthlyInr: '120000',
      replacementGuaranteeDays: null,
      overheadPercent: '8',
      conversionFeeEligible: false,
      conversionWindowBasis: null,
      conversionWindowDays: null,
      conversionFeeBasis: null,
      conversionFeeValue: null,
      contractTerm: '6 months',
      client: {
        id: 'client_1',
        name: 'Flow Contract Margin Client',
        code: 'FLOW-CM',
        isInternalOrg: false
      }
    }
  },
  ...overrides
});

describe('hireOnboardingService flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.resolveHireCapabilities.mockResolvedValue({
      canManageHireOnboarding: true,
      canManageHireRecruitment: false
    });
    mocks.prisma.$transaction.mockImplementation(async (callback: (tx: typeof mocks.tx) => unknown) =>
      callback(mocks.tx)
    );
    mocks.prisma.hireRequisition.findFirst.mockResolvedValue({
      id: 'req_1',
      numberOfPositions: 1
    });
    mocks.prisma.hireJoining.update.mockResolvedValue({
      id: 'joining_1',
      employeeId: 'employee_1',
      status: 'joined',
      placementFeeEventId: 'placement-fee:case_1'
    });
    mocks.countActiveAcceptedHirePaths.mockResolvedValue(0);
    mocks.raisePlacementFeeEvent.mockResolvedValue({ feeEvent: null, created: false });
    mocks.recoverCommissionPlacementFeeEvent.mockResolvedValue({
      feeEvent: null,
      created: false,
      recovered: false
    });
    mocks.tx.employee.findFirst.mockResolvedValue(null);
    mocks.tx.employee.create.mockResolvedValue({ id: 'employee_1' });
    mocks.tx.employee.updateMany.mockResolvedValue({ count: 1 });
    mocks.tx.hireJoining.create.mockResolvedValue({
      id: 'joining_1',
      employeeId: 'employee_1',
      status: 'joined'
    });
    mocks.tx.hireJoining.update.mockResolvedValue({
      id: 'joining_1',
      employeeId: 'employee_1',
      status: 'no_show'
    });
    mocks.tx.hireOnboardingCase.update.mockResolvedValue({
      id: 'case_1',
      employeeId: 'employee_1',
      overallStatus: 'joined'
    });
    mocks.tx.hireOffer.update.mockResolvedValue({
      id: 'offer_1',
      joiningDate: new Date('2026-07-15T00:00:00.000Z')
    });
    mocks.tx.hirePlacement.findFirst.mockResolvedValue(null);
    mocks.tx.hirePlacement.create.mockResolvedValue({
      id: 'placement_1'
    });
    mocks.tx.hirePlacement.update.mockResolvedValue({
      id: 'placement_1',
      status: 'cancelled'
    });
    mocks.tx.hireContract.create.mockResolvedValue({
      id: 'contract_1'
    });
    mocks.tx.hireContractTerm.create.mockResolvedValue({
      id: 'term_1'
    });
    mocks.tx.hireContract.update.mockResolvedValue({
      id: 'contract_1',
      currentTerm: {
        id: 'term_1'
      },
      terms: [
        {
          id: 'term_1',
          version: 1
        }
      ]
    });
    mocks.tx.hireContract.updateMany.mockResolvedValue({ count: 1 });
    mocks.tx.hireCandidateRequisition.update.mockResolvedValue({
      id: 'candidate_req_1',
      status: 'joined'
    });
    mocks.tx.hireFeeEvent.updateMany.mockResolvedValue({ count: 1 });
    mocks.tx.hireRequisition.update.mockResolvedValue({
      id: 'req_1',
      positionsFilled: 1
    });
    mocks.tx.hireActivityEvent.create.mockResolvedValue({
      id: 'event_1'
    });
    mocks.tx.hirePrejoining.update.mockResolvedValue({
      id: 'pre_1',
      status: 'deferred'
    });
  });

  it('does not trigger payroll for contractor joining even though the onboarding track is full', async () => {
    mocks.prisma.hireOnboardingCase.findFirst.mockResolvedValue(buildOnboardingCase());

    await recordHireJoining(
      'tenant_1',
      'case_1',
      {
        joiningDate: '2026-07-15',
        clientIssuedEmail: 'contractor@company.com',
        ndaAccepted: true,
        policyAcknowledgements: ['IT Policy']
      },
      tenantContext
    );

    expect(mocks.tx.hireJoining.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          payrollEnrollmentTriggered: false,
          status: 'joined'
        })
      })
    );
    expect(mocks.tx.hirePlacement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          placementType: 'contract_margin',
          payrollRelationship: 'agency_payroll_at_client'
        })
      })
    );
    expect(mocks.tx.hireContract.create).toHaveBeenCalled();
  });

  it('triggers payroll for managed on-roll joining', async () => {
    mocks.prisma.hireOnboardingCase.findFirst.mockResolvedValue(
      buildOnboardingCase({
        employeeCategory: 'managed_on_roll',
        candidateRequisition: {
          id: 'candidate_req_1',
          candidate: {
            id: 'candidate_1',
            fullName: 'Rahul Mehta',
            email: 'rahul@example.com',
            phone: '9000000003',
            positionTitle: 'Backend Developer',
            currentCity: {
              city: 'Chennai',
              state: 'Tamil Nadu'
            }
          },
          requisition: {
            id: 'req_1',
            requisitionCode: 'REQ-001',
            positionTitle: 'Managed Resource',
            payrollRelationship: 'internal',
            commercialModel: 'management_fee',
            derivedEmployeeCategory: 'managed_on_roll',
            workModel: 'Hybrid',
            budgetOrRateMonthlyInr: '150000',
            replacementGuaranteeDays: null,
            overheadPercent: null,
            conversionFeeEligible: false,
            conversionWindowBasis: null,
            conversionWindowDays: null,
            conversionFeeBasis: null,
            conversionFeeValue: null,
            contractTerm: null,
            client: {
              id: 'client_1',
              name: 'Managed Client',
              code: 'FLOW-MGMT',
              isInternalOrg: false
            }
          }
        }
      })
    );

    await recordHireJoining(
      'tenant_1',
      'case_1',
      {
        joiningDate: '2026-07-15',
        clientIssuedEmail: 'placement@company.com',
        ndaAccepted: false,
        policyAcknowledgements: []
      },
      tenantContext
    );

    expect(mocks.tx.hireJoining.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          payrollEnrollmentTriggered: true,
          status: 'joined'
        })
      })
    );
    expect(mocks.tx.hireContract.create).not.toHaveBeenCalled();
  });

  it('automatically recovers the commission placement fee event when the first raise attempt fails', async () => {
    mocks.prisma.hireOnboardingCase.findFirst.mockResolvedValue(
      buildOnboardingCase({
        employeeCategory: 'commission_placement',
        candidateRequisition: {
          id: 'candidate_req_1',
          candidate: {
            id: 'candidate_1',
            fullName: 'Ruchi Godse',
            email: 'ruchi@example.com',
            phone: '9000000011',
            positionTitle: 'Frontend Developer',
            currentCity: {
              city: 'Chennai',
              state: 'Tamil Nadu'
            }
          },
          requisition: {
            id: 'req_1',
            requisitionCode: 'FLOW-COMM-REQ-001',
            positionTitle: 'Frontend Developer Permanent',
            payrollRelationship: 'client_payroll',
            commercialModel: 'commission_placement',
            derivedEmployeeCategory: 'commission_placement',
            workModel: 'Hybrid',
            budgetOrRateMonthlyInr: '80000',
            replacementGuaranteeDays: 90,
            overheadPercent: null,
            conversionFeeEligible: false,
            conversionWindowBasis: null,
            conversionWindowDays: null,
            conversionFeeBasis: null,
            conversionFeeValue: null,
            contractTerm: null,
            client: {
              id: 'client_1',
              name: 'Flow Commission Client',
              code: 'FLOW-COMM',
              isInternalOrg: false
            }
          }
        }
      })
    );
    mocks.raisePlacementFeeEvent.mockRejectedValueOnce(new Error('Placement fee basis unavailable'));
    mocks.recoverCommissionPlacementFeeEvent.mockResolvedValueOnce({
      feeEvent: {
        id: 'placement-fee:case_1'
      },
      created: true,
      recovered: true
    });

    await recordHireJoining(
      'tenant_1',
      'case_1',
      {
        joiningDate: '2026-07-15',
        clientIssuedEmail: 'commission@company.com',
        ndaAccepted: false,
        policyAcknowledgements: []
      },
      tenantContext
    );

    expect(mocks.raisePlacementFeeEvent).toHaveBeenCalledWith(
      'tenant_1',
      'placement_1',
      tenantContext
    );
    expect(mocks.recoverCommissionPlacementFeeEvent).toHaveBeenCalledWith(
      'tenant_1',
      'placement_1'
    );
    expect(mocks.prisma.hireJoining.update).toHaveBeenCalledWith({
      where: { onboardingCaseId: 'case_1' },
      data: {
        placementFeeEventId: 'placement-fee:case_1'
      }
    });
  });

  it('voids downstream joining effects on no-show and routes the case back to deferred', async () => {
    mocks.prisma.hireOnboardingCase.findFirst.mockResolvedValue(
      buildOnboardingCase({
        employeeId: 'employee_1',
        overallStatus: 'joined',
        joining: {
          id: 'joining_1',
          onboardingCaseId: 'case_1',
          employeeId: 'employee_1',
          joiningDate: new Date('2026-07-15T00:00:00.000Z'),
          generatedLetterRefs: [],
          ndaAcknowledgedAt: new Date('2026-07-15T00:00:00.000Z'),
          policyAcknowledgements: ['IT Policy'],
          payrollEnrollmentTriggered: true,
          clientIssuedEmployeeId: null,
          clientIssuedEmail: null,
          placementFeeEventId: 'placement-fee:case_1',
          replacementGuaranteeStartDate: new Date('2026-07-15T00:00:00.000Z'),
          noShowGraceDays: 3,
          status: 'joined'
        }
      })
    );

    await recordHireNoShow(
      'tenant_1',
      'case_1',
      {
        remarks: 'Candidate did not report on joining date',
        eventDate: '2026-07-16'
      },
      tenantContext
    );

    expect(mocks.tx.hireJoining.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          payrollEnrollmentTriggered: false,
          placementFeeEventId: null,
          replacementGuaranteeStartDate: null,
          status: 'no_show'
        })
      })
    );
    expect(mocks.tx.hireOnboardingCase.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { overallStatus: 'deferred' }
      })
    );
    expect(mocks.tx.hirePrejoining.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { status: 'deferred' }
      })
    );
    expect(mocks.tx.employee.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'employee_1',
        employeeStatus: 'onboarding'
      },
      data: {
        employeeStatus: 'inactive',
        employmentStatus: 'inactive',
        joinDate: null
      }
    });
    expect(mocks.recordHireActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'hire_joining_no_show_recorded',
        metadata: expect.objectContaining({
          voidedPayrollEnrollmentTriggered: true,
          voidedPlacementFeeEventId: 'placement-fee:case_1',
          routedOverallStatus: 'deferred'
        })
      }),
      tenantContext
    );
  });

  it('rejects no-show outside the grace window', async () => {
    mocks.prisma.hireOnboardingCase.findFirst.mockResolvedValue(
      buildOnboardingCase({
        overallStatus: 'joined',
        joining: {
          id: 'joining_1',
          onboardingCaseId: 'case_1',
          employeeId: 'employee_1',
          joiningDate: new Date('2026-07-15T00:00:00.000Z'),
          generatedLetterRefs: [],
          ndaAcknowledgedAt: null,
          policyAcknowledgements: [],
          payrollEnrollmentTriggered: false,
          clientIssuedEmployeeId: null,
          clientIssuedEmail: null,
          placementFeeEventId: null,
          replacementGuaranteeStartDate: null,
          noShowGraceDays: 3,
          status: 'joined'
        }
      })
    );

    await expect(
      recordHireNoShow(
        'tenant_1',
        'case_1',
        {
          remarks: 'Candidate never reported',
          eventDate: '2026-07-20'
        },
        tenantContext
      )
    ).rejects.toBeInstanceOf(ConflictError);
  });
});
