import { PrismaClient, Prisma } from '@prisma/client';

const prisma = new PrismaClient();

const requiresContractForPlacementType = (placementType) =>
  placementType === 'contract_margin' || placementType === 'contract_plus_conversion';

const parseContractTermEndDate = (joiningDate, contractTerm) => {
  const normalized = contractTerm?.trim().toLowerCase();
  if (!normalized) {
    return null;
  }

  const match = normalized.match(/^(\d+)\s*(day|days|month|months|year|years)$/);
  if (!match) {
    return null;
  }

  const amount = Number(match[1]);
  const unit = match[2];
  const endDate = new Date(joiningDate);

  if (unit.startsWith('day')) {
    endDate.setDate(endDate.getDate() + amount);
    return endDate;
  }

  if (unit.startsWith('month')) {
    endDate.setMonth(endDate.getMonth() + amount);
    return endDate;
  }

  endDate.setFullYear(endDate.getFullYear() + amount);
  return endDate;
};

const toDecimalOrNull = (value) => {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  return new Prisma.Decimal(value);
};

const joinedCases = await prisma.hireOnboardingCase.findMany({
  where: {
    overallStatus: 'joined',
    placementId: null,
    employeeId: {
      not: null
    }
  },
  select: {
    id: true,
    tenantId: true,
    candidateRequisitionId: true,
    offerId: true,
    employeeId: true,
    offer: {
      select: {
        candidateCompMonthlyInr: true,
        clientBillingRateMonthlyInr: true
      }
    },
    joining: {
      select: {
        joiningDate: true
      }
    },
    candidateRequisition: {
      select: {
        requisition: {
          select: {
            clientId: true,
            commercialModel: true,
            payrollRelationship: true,
            budgetOrRateMonthlyInr: true,
            replacementGuaranteeDays: true,
            overheadPercent: true,
            conversionFeeEligible: true,
            conversionWindowBasis: true,
            conversionWindowDays: true,
            conversionFeeBasis: true,
            conversionFeeValue: true,
            contractTerm: true
          }
        }
      }
    }
  }
});

const results = [];

for (const onboardingCase of joinedCases) {
  const requisition = onboardingCase.candidateRequisition.requisition;
  const joiningDate = onboardingCase.joining?.joiningDate;

  if (!joiningDate) {
    results.push({
      onboardingCaseId: onboardingCase.id,
      status: 'skipped',
      reason: 'joining_date_missing'
    });
    continue;
  }

  const outcome = await prisma.$transaction(async (tx) => {
    const existingPlacement = await tx.hirePlacement.findFirst({
      where: {
        tenantId: onboardingCase.tenantId,
        offerId: onboardingCase.offerId
      },
      select: {
        id: true,
        contract: {
          select: {
            id: true
          }
        }
      }
    });

    if (existingPlacement) {
      await tx.hireOnboardingCase.update({
        where: { id: onboardingCase.id },
        data: {
          placementId: existingPlacement.id
        }
      });

      return {
        placementId: existingPlacement.id,
        contractId: existingPlacement.contract?.id ?? null,
        reused: true
      };
    }

    const placement = await tx.hirePlacement.create({
      data: {
        tenantId: onboardingCase.tenantId,
        candidateRequisitionId: onboardingCase.candidateRequisitionId,
        offerId: onboardingCase.offerId,
        employeeId: onboardingCase.employeeId,
        clientId: requisition.clientId,
        placementType: requisition.commercialModel,
        payrollRelationship: requisition.payrollRelationship,
        placementDate: joiningDate,
        replacementGuaranteeStartDate:
          requisition.replacementGuaranteeDays !== null ? joiningDate : null,
        replacementGuaranteeDays: requisition.replacementGuaranteeDays ?? null,
        recruiterPartnerCommissionSplit: Prisma.JsonNull,
        status: 'active'
      }
    });

    let contractId = null;

    if (requiresContractForPlacementType(requisition.commercialModel)) {
      const contract = await tx.hireContract.create({
        data: {
          tenantId: onboardingCase.tenantId,
          placementId: placement.id,
          employeeId: onboardingCase.employeeId,
          clientId: requisition.clientId,
          clientBillingRateMonthlyInr: toDecimalOrNull(
            onboardingCase.offer.clientBillingRateMonthlyInr ??
              requisition.budgetOrRateMonthlyInr
          ),
          candidateCostMonthlyInr: toDecimalOrNull(
            onboardingCase.offer.candidateCompMonthlyInr
          ),
          overheadPercent: toDecimalOrNull(requisition.overheadPercent),
          conversionEligible: requisition.conversionFeeEligible,
          windowBasis: requisition.conversionWindowBasis ?? null,
          windowDays: requisition.conversionWindowDays ?? null,
          feeBasis: requisition.conversionFeeBasis ?? null,
          feeValue: toDecimalOrNull(requisition.conversionFeeValue),
          billingCycleDay: joiningDate.getDate(),
          status: 'active'
        }
      });

      const term = await tx.hireContractTerm.create({
        data: {
          tenantId: onboardingCase.tenantId,
          contractId: contract.id,
          version: 1,
          startDate: joiningDate,
          endDate: parseContractTermEndDate(joiningDate, requisition.contractTerm),
          clientBillingRateMonthlyInr: toDecimalOrNull(
            onboardingCase.offer.clientBillingRateMonthlyInr ??
              requisition.budgetOrRateMonthlyInr
          ),
          candidateCostMonthlyInr: toDecimalOrNull(
            onboardingCase.offer.candidateCompMonthlyInr
          ),
          isCurrent: true
        }
      });

      await tx.hireContract.update({
        where: { id: contract.id },
        data: {
          currentTermId: term.id
        }
      });

      contractId = contract.id;
    }

    await tx.hireOnboardingCase.update({
      where: { id: onboardingCase.id },
      data: {
        placementId: placement.id
      }
    });

    return {
      placementId: placement.id,
      contractId,
      reused: false
    };
  });

  results.push({
    onboardingCaseId: onboardingCase.id,
    status: 'backfilled',
    ...outcome
  });
}

console.log(JSON.stringify({ processed: results.length, results }, null, 2));

await prisma.$disconnect();
