import { Prisma } from '@prisma/client';
import { notifyEvent } from '@/modules/notifications';
import {
  type HireNotificationSettings,
  resolveHireNotificationSettingsForTenant
} from '@/modules/tenant-settings';
import { prisma } from '@/shared/db/prisma';
import { logger } from '@/shared/logging/logger';

type HireActivityRow = {
  id: string;
  tenantId: string;
  entityType: string;
  entityId: string;
  actorMembershipId: string | null;
  eventType: string;
  metadata: Prisma.JsonValue | null;
  createdAt: Date;
};

const uniqueValues = (values: Array<string | null | undefined>) =>
  Array.from(new Set(values.filter((value): value is string => Boolean(value))));

const startOfDay = (value: Date) => {
  const next = new Date(value);
  next.setHours(0, 0, 0, 0);
  return next;
};

const addDays = (value: Date, days: number) => {
  const next = new Date(value);
  next.setDate(next.getDate() + days);
  return next;
};

const toDateOrNull = (value: Date | string | null | undefined) => {
  if (!value) {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const getBusinessDate = (value: Date) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Calcutta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(value);

const getDaysRemaining = (targetDate: Date, today = new Date()) =>
  Math.ceil((startOfDay(targetDate).getTime() - startOfDay(today).getTime()) / (1000 * 60 * 60 * 24));

const toTitleCase = (value: string) =>
  value
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

const asRecord = (value: Prisma.JsonValue | null | undefined) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const getStringValue = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);

const listTenantAdminMembershipIds = async (tenantId: string) => {
  const rows = await prisma.membership.findMany({
    where: {
      tenantId,
      role: 'tenant_admin',
      status: 'active'
    },
    select: {
      id: true
    }
  });

  return rows.map((row) => row.id);
};

const listModuleRoleMembershipIds = async (tenantId: string, roleKeys: string[]) => {
  if (roleKeys.length === 0) {
    return [];
  }

  const rows = await prisma.moduleRoleAssignment.findMany({
    where: {
      tenantId,
      moduleKey: 'hire',
      status: 'active',
      roleKey: {
        in: roleKeys
      }
    },
    select: {
      membershipId: true
    }
  });

  return rows.map((row) => row.membershipId);
};

const loadEntityMembershipIds = async (
  tenantId: string,
  entityType: string,
  entityId: string
) => {
  switch (entityType) {
    case 'hire_requirement': {
      const requirement = await prisma.hireRequirement.findFirst({
        where: { tenantId, id: entityId },
        select: {
          createdByMembershipId: true,
          reviewedByMembershipId: true,
          requisition: {
            select: {
              createdByMembershipId: true,
              accountOwnerMembershipId: true
            }
          }
        }
      });

      return uniqueValues([
        requirement?.createdByMembershipId,
        requirement?.reviewedByMembershipId,
        requirement?.requisition?.createdByMembershipId,
        requirement?.requisition?.accountOwnerMembershipId
      ]);
    }
    case 'hire_requisition': {
      const requisition = await prisma.hireRequisition.findFirst({
        where: { tenantId, id: entityId },
        select: {
          createdByMembershipId: true,
          accountOwnerMembershipId: true
        }
      });

      return uniqueValues([
        requisition?.createdByMembershipId,
        requisition?.accountOwnerMembershipId
      ]);
    }
    case 'hire_candidate': {
      const candidate = await prisma.hireCandidate.findFirst({
        where: { tenantId, id: entityId },
        select: {
          ownerMembershipId: true,
          createdByMembershipId: true,
          updatedByMembershipId: true
        }
      });

      return uniqueValues([
        candidate?.ownerMembershipId,
        candidate?.createdByMembershipId,
        candidate?.updatedByMembershipId
      ]);
    }
    case 'hire_candidate_requisition': {
      const link = await prisma.hireCandidateRequisition.findFirst({
        where: { tenantId, id: entityId },
        select: {
          ownerMembershipId: true,
          candidate: {
            select: {
              ownerMembershipId: true,
              createdByMembershipId: true
            }
          },
          requisition: {
            select: {
              createdByMembershipId: true,
              accountOwnerMembershipId: true
            }
          }
        }
      });

      return uniqueValues([
        link?.ownerMembershipId,
        link?.candidate?.ownerMembershipId,
        link?.candidate?.createdByMembershipId,
        link?.requisition?.createdByMembershipId,
        link?.requisition?.accountOwnerMembershipId
      ]);
    }
    case 'hire_interview_round': {
      const round = await prisma.hireInterviewRound.findFirst({
        where: { tenantId, id: entityId },
        select: {
          scheduledByMembershipId: true,
          candidateRequisition: {
            select: {
              ownerMembershipId: true,
              candidate: {
                select: {
                  ownerMembershipId: true,
                  createdByMembershipId: true
                }
              },
              requisition: {
                select: {
                  createdByMembershipId: true,
                  accountOwnerMembershipId: true
                }
              }
            }
          }
        }
      });

      return uniqueValues([
        round?.scheduledByMembershipId,
        round?.candidateRequisition?.ownerMembershipId,
        round?.candidateRequisition?.candidate?.ownerMembershipId,
        round?.candidateRequisition?.candidate?.createdByMembershipId,
        round?.candidateRequisition?.requisition?.createdByMembershipId,
        round?.candidateRequisition?.requisition?.accountOwnerMembershipId
      ]);
    }
    case 'hire_offer': {
      const offer = await prisma.hireOffer.findFirst({
        where: { tenantId, id: entityId },
        select: {
          createdByMembershipId: true,
          approvedByMembershipId: true,
          releasedByMembershipId: true,
          candidateRequisition: {
            select: {
              ownerMembershipId: true,
              candidate: {
                select: {
                  ownerMembershipId: true,
                  createdByMembershipId: true
                }
              },
              requisition: {
                select: {
                  createdByMembershipId: true,
                  accountOwnerMembershipId: true
                }
              }
            }
          }
        }
      });

      return uniqueValues([
        offer?.createdByMembershipId,
        offer?.approvedByMembershipId,
        offer?.releasedByMembershipId,
        offer?.candidateRequisition?.ownerMembershipId,
        offer?.candidateRequisition?.candidate?.ownerMembershipId,
        offer?.candidateRequisition?.candidate?.createdByMembershipId,
        offer?.candidateRequisition?.requisition?.createdByMembershipId,
        offer?.candidateRequisition?.requisition?.accountOwnerMembershipId
      ]);
    }
    case 'hire_onboarding_case': {
      const onboardingCase = await prisma.hireOnboardingCase.findFirst({
        where: { tenantId, id: entityId },
        select: {
          startedByMembershipId: true,
          candidateRequisition: {
            select: {
              ownerMembershipId: true,
              candidate: {
                select: {
                  ownerMembershipId: true,
                  createdByMembershipId: true
                }
              },
              requisition: {
                select: {
                  createdByMembershipId: true,
                  accountOwnerMembershipId: true
                }
              }
            }
          }
        }
      });

      return uniqueValues([
        onboardingCase?.startedByMembershipId,
        onboardingCase?.candidateRequisition?.ownerMembershipId,
        onboardingCase?.candidateRequisition?.candidate?.ownerMembershipId,
        onboardingCase?.candidateRequisition?.candidate?.createdByMembershipId,
        onboardingCase?.candidateRequisition?.requisition?.createdByMembershipId,
        onboardingCase?.candidateRequisition?.requisition?.accountOwnerMembershipId
      ]);
    }
    case 'hire_contract': {
      const contract = await prisma.hireContract.findFirst({
        where: { tenantId, id: entityId },
        select: {
          placement: {
            select: {
              candidateRequisition: {
                select: {
                  ownerMembershipId: true,
                  candidate: {
                    select: {
                      ownerMembershipId: true,
                      createdByMembershipId: true
                    }
                  },
                  requisition: {
                    select: {
                      createdByMembershipId: true,
                      accountOwnerMembershipId: true
                    }
                  }
                }
              }
            }
          }
        }
      });

      return uniqueValues([
        contract?.placement?.candidateRequisition?.ownerMembershipId,
        contract?.placement?.candidateRequisition?.candidate?.ownerMembershipId,
        contract?.placement?.candidateRequisition?.candidate?.createdByMembershipId,
        contract?.placement?.candidateRequisition?.requisition?.createdByMembershipId,
        contract?.placement?.candidateRequisition?.requisition?.accountOwnerMembershipId
      ]);
    }
    case 'hire_conversion': {
      const conversion = await prisma.hireConversionEvent.findFirst({
        where: { tenantId, id: entityId },
        select: {
          contract: {
            select: {
              id: true,
              placement: {
                select: {
                  candidateRequisition: {
                    select: {
                      ownerMembershipId: true,
                      candidate: {
                        select: {
                          ownerMembershipId: true,
                          createdByMembershipId: true
                        }
                      },
                      requisition: {
                        select: {
                          createdByMembershipId: true,
                          accountOwnerMembershipId: true
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      });

      return uniqueValues([
        conversion?.contract?.placement?.candidateRequisition?.ownerMembershipId,
        conversion?.contract?.placement?.candidateRequisition?.candidate?.ownerMembershipId,
        conversion?.contract?.placement?.candidateRequisition?.candidate?.createdByMembershipId,
        conversion?.contract?.placement?.candidateRequisition?.requisition?.createdByMembershipId,
        conversion?.contract?.placement?.candidateRequisition?.requisition?.accountOwnerMembershipId
      ]);
    }
    case 'hire_offboarding': {
      const offboarding = await prisma.hireOffboarding.findFirst({
        where: { tenantId, id: entityId },
        select: {
          placement: {
            select: {
              candidateRequisition: {
                select: {
                  ownerMembershipId: true,
                  candidate: {
                    select: {
                      ownerMembershipId: true,
                      createdByMembershipId: true
                    }
                  },
                  requisition: {
                    select: {
                      createdByMembershipId: true,
                      accountOwnerMembershipId: true
                    }
                  }
                }
              }
            }
          }
        }
      });

      return uniqueValues([
        offboarding?.placement?.candidateRequisition?.ownerMembershipId,
        offboarding?.placement?.candidateRequisition?.candidate?.ownerMembershipId,
        offboarding?.placement?.candidateRequisition?.candidate?.createdByMembershipId,
        offboarding?.placement?.candidateRequisition?.requisition?.createdByMembershipId,
        offboarding?.placement?.candidateRequisition?.requisition?.accountOwnerMembershipId
      ]);
    }
    default:
      return [];
  }
};

const getRoleRecipientsForEvent = (eventType: string) => {
  if (
    eventType.startsWith('hire_requirement_') ||
    eventType.startsWith('hire_department_need_') ||
    eventType.startsWith('hire_client_requirement_') ||
    eventType.startsWith('hire_requisition_') ||
    eventType.startsWith('hire_screening_') ||
    eventType.startsWith('hire_candidate_submitted_') ||
    eventType.startsWith('hire_interview_') ||
    eventType.startsWith('hire_selection_') ||
    eventType.startsWith('hire_offer_')
  ) {
    return ['recruiter'];
  }

  if (
    eventType.startsWith('hire_onboarding_') ||
    eventType.startsWith('hire_joining_')
  ) {
    return ['hr_manager'];
  }

  if (
    eventType.startsWith('hire_contract_') ||
    eventType.startsWith('hire_conversion_') ||
    eventType.startsWith('hire_offboarding_')
  ) {
    return ['finance'];
  }

  return [];
};

const HIRE_ACTIVITY_EMAIL_EVENT_TYPES = new Set([
  'hire_department_need_approved',
  'hire_client_requirement_accepted',
  'hire_requirement_rejected',
  'hire_requisition_open',
  'hire_requisition_reopen',
  'hire_requisition_close',
  'hire_requisition_cancel',
  'hire_offer_released',
  'hire_offer_accepted',
  'hire_offer_declined',
  'hire_onboarding_deferred',
  'hire_onboarding_withdrawn',
  'hire_joining_recorded',
  'hire_joining_no_show_recorded',
  'hire_contract_terminated',
  'hire_conversion_initiated',
  'hire_conversion_transitioned',
  'hire_offboarding_completed'
]);

const shouldSendHireActivityEmail = (eventType: string) =>
  HIRE_ACTIVITY_EMAIL_EVENT_TYPES.has(eventType);

export const buildActivityNotification = async (activity: HireActivityRow) => {
  const metadata = asRecord(activity.metadata);
  const notificationType = `hire.${activity.eventType.replace(/^hire_/, '')}`;

  let details = '';

  try {
    if (activity.entityType === 'hire_requisition') {
      const req = await prisma.hireRequisition.findFirst({
        where: { id: activity.entityId, tenantId: activity.tenantId },
        include: { client: true }
      });
      if (req) {
        details = `\n\n--- Requisition Details ---\nRequisition Code: ${req.requisitionCode}\nPosition Title: ${req.positionTitle}\nClient: ${req.client.name}\nPayroll: ${req.payrollRelationship.replaceAll('_', ' ')}\nPositions: ${req.numberOfPositions}\nTarget Joining: ${req.targetJoiningDate ? getBusinessDate(req.targetJoiningDate) : 'Not specified'}`;
      }
    } else if (activity.entityType === 'hire_candidate_submission' && (prisma as unknown as Record<string, unknown>).hireCandidateSubmission) {
      const sub = await ((prisma as unknown as Record<string, unknown>).hireCandidateSubmission as {
        findFirst: (args: unknown) => Promise<{
          status: string;
          remarks: string | null;
          candidateRequisition?: {
            candidate: { fullName: string };
            requisition: { positionTitle: string; requisitionCode: string; client: { name: string } };
          };
        } | null>;
      }).findFirst({
        where: { id: activity.entityId, tenantId: activity.tenantId },
        include: {
          candidateRequisition: {
            include: {
              candidate: true,
              requisition: { include: { client: true } }
            }
          }
        }
      });
      if (sub?.candidateRequisition) {
        const { candidate, requisition } = sub.candidateRequisition;
        details = `\n\n--- Candidate Submission Details ---\nCandidate Name: ${candidate.fullName}\nPosition: ${requisition.positionTitle} (${requisition.requisitionCode})\nClient: ${requisition.client.name}\nStatus: ${sub.status}\nRemarks: ${sub.remarks || 'None'}`;
      }
    } else if (activity.entityType === 'hire_interview_round') {
      const round = await prisma.hireInterviewRound.findFirst({
        where: { id: activity.entityId, tenantId: activity.tenantId },
        include: {
          roundType: true,
          candidateRequisition: {
            include: {
              candidate: true,
              requisition: { include: { client: true } }
            }
          }
        }
      });
      if (round?.candidateRequisition) {
        const { candidate, requisition } = round.candidateRequisition;
        details = `\n\n--- Interview Details ---\nCandidate Name: ${candidate.fullName}\nPosition: ${requisition.positionTitle} (${requisition.requisitionCode})\nClient: ${requisition.client.name}\nRound Name: ${round.roundType.name} (Seq ${round.sequence})\nConductor: ${round.conductor}\nStatus: ${round.status}`;
      }
    } else if (activity.entityType === 'hire_selection' && (prisma as unknown as Record<string, unknown>).hireSelection) {
      const sel = await ((prisma as unknown as Record<string, unknown>).hireSelection as {
        findFirst: (args: unknown) => Promise<{
          decision: string;
          remarks: string | null;
          candidateRequisition?: {
            candidate: { fullName: string };
            requisition: { positionTitle: string; requisitionCode: string; client: { name: string } };
          };
        } | null>;
      }).findFirst({
        where: { id: activity.entityId, tenantId: activity.tenantId },
        include: {
          candidateRequisition: {
            include: {
              candidate: true,
              requisition: { include: { client: true } }
            }
          }
        }
      });
      if (sel?.candidateRequisition) {
        const { candidate, requisition } = sel.candidateRequisition;
        details = `\n\n--- Selection Details ---\nCandidate Name: ${candidate.fullName}\nPosition: ${requisition.positionTitle} (${requisition.requisitionCode})\nClient: ${requisition.client.name}\nDecision: ${sel.decision.replaceAll('_', ' ')}\nRemarks: ${sel.remarks || 'None'}`;
      }
    } else if (activity.entityType === 'hire_offer') {
      const offer = await prisma.hireOffer.findFirst({
        where: { id: activity.entityId, tenantId: activity.tenantId },
        include: {
          candidateRequisition: {
            include: {
              candidate: true,
              requisition: { include: { client: true } }
            }
          }
        }
      });
      if (offer?.candidateRequisition) {
        const { candidate, requisition } = offer.candidateRequisition;
        details = `\n\n--- Offer Details ---\nCandidate Name: ${candidate.fullName}\nPosition: ${requisition.positionTitle} (${requisition.requisitionCode})\nClient: ${requisition.client.name}\nOffer Version: v${offer.version}\nCompensation: INR ${Number(offer.candidateCompMonthlyInr).toLocaleString()}/month\nTarget Joining: ${offer.joiningDate ? getBusinessDate(offer.joiningDate) : 'N/A'}\nOffer Status: ${offer.status}`;
      }
    } else if (activity.entityType === 'hire_onboarding_case') {
      const ob = await prisma.hireOnboardingCase.findFirst({
        where: { id: activity.entityId, tenantId: activity.tenantId },
        include: {
          prejoining: true,
          candidateRequisition: {
            include: {
              candidate: true,
              requisition: { include: { client: true } }
            }
          }
        }
      });
      if (ob?.candidateRequisition) {
        const { candidate, requisition } = ob.candidateRequisition;
        details = `\n\n--- Onboarding Details ---\nCandidate Name: ${candidate.fullName}\nPosition: ${requisition.positionTitle} (${requisition.requisitionCode})\nClient: ${requisition.client.name}\nTrack: ${ob.track.toUpperCase()}\nConfirmed Joining: ${ob.prejoining?.confirmedJoiningDate ? getBusinessDate(ob.prejoining.confirmedJoiningDate) : 'Not confirmed'}\nCase Status: ${ob.overallStatus}`;
      }
    } else if (activity.entityType === 'hire_contract') {
      const contract = await prisma.hireContract.findFirst({
        where: { id: activity.entityId, tenantId: activity.tenantId },
        include: {
          client: true,
          employee: { select: { displayName: true } }
        }
      });
      if (contract) {
        details = `\n\n--- Contract Details ---\nContractor Name: ${contract.employee?.displayName || 'N/A'}\nClient: ${contract.client.name}\nBilling Rate: INR ${Number(contract.clientBillingRateMonthlyInr).toLocaleString()}/month\nCandidate Cost: INR ${Number(contract.candidateCostMonthlyInr).toLocaleString()}/month\nContract Status: ${contract.status}`;
      }
    } else if (activity.entityType === 'hire_conversion') {
      const conv = await prisma.hireConversionEvent.findFirst({
        where: { id: activity.entityId, tenantId: activity.tenantId },
        include: {
          contract: {
            include: {
              client: true,
              employee: { select: { displayName: true } }
            }
          }
        }
      });
      if (conv?.contract) {
        const contract = conv.contract;
        details = `\n\n--- Conversion Details ---\nContractor Name: ${contract.employee?.displayName || 'N/A'}\nClient: ${contract.client.name}\nWithin Window: ${conv.withinWindow ? 'Yes' : 'No'}\nAssessed Fee: INR ${Number(conv.feeValueComputedInr || 0).toLocaleString()}\nTransition Date: ${conv.transitionDate ? getBusinessDate(conv.transitionDate) : 'N/A'}\nConversion Status: ${conv.status}`;
      }
    } else if (activity.entityType === 'hire_offboarding') {
      const off = await prisma.hireOffboarding.findFirst({
        where: { id: activity.entityId, tenantId: activity.tenantId },
        include: {
          offboardingReason: true,
          placement: {
            include: {
              client: true,
              employee: { select: { displayName: true } }
            }
          }
        }
      });
      if (off?.placement) {
        details = `\n\n--- Offboarding Details ---\nEmployee Name: ${off.placement.employee?.displayName || 'N/A'}\nClient: ${off.placement.client.name}\nReason: ${off.offboardingReason?.value || 'N/A'}\nLast Working Day: ${off.lastWorkingDay ? getBusinessDate(off.lastWorkingDay) : 'N/A'}\nOffboarding Status: ${off.status}`;
      }
    }
  } catch (error) {
    logger.warn({
      service: 'hire-notifications',
      message: 'Failed to retrieve detailed entity data for notification',
      entityType: activity.entityType,
      entityId: activity.entityId,
      error: error instanceof Error ? error.message : String(error)
    });
  }

  const result = await (async () => {
    switch (activity.eventType) {
    case 'hire_department_need_approved':
      return {
        notificationType,
        title: 'Department need approved',
        message: 'An internal hiring need was approved and converted into a requisition.',
        actionUrl: '/app/hire/requisitions',
        metadata
      };
    case 'hire_client_requirement_accepted':
      return {
        notificationType,
        title: 'Client requirement accepted',
        message: 'A client requirement was accepted and opened as a live requisition.',
        actionUrl: '/app/hire/requisitions',
        metadata
      };
    case 'hire_requirement_rejected':
      return {
        notificationType,
        title: 'Requirement rejected',
        message: getStringValue(metadata.reason)
          ? `A requirement was rejected. Reason: ${String(metadata.reason)}`
          : 'A requirement was rejected.',
        actionUrl: '/app/hire/requisitions',
        metadata
      };
    case 'hire_requisition_open':
    case 'hire_requisition_reopen':
      return {
        notificationType,
        title: 'Requisition open',
        message: 'A requisition is now open for sourcing and pipeline work.',
        actionUrl: '/app/hire/requisitions',
        metadata
      };
    case 'hire_requisition_hold':
      return {
        notificationType,
        title: 'Requisition on hold',
        message: getStringValue(metadata.reason)
          ? `A requisition was put on hold. Reason: ${String(metadata.reason)}`
          : 'A requisition was put on hold.',
        actionUrl: '/app/hire/requisitions',
        metadata
      };
    case 'hire_requisition_close':
    case 'hire_requisition_cancel':
      return {
        notificationType,
        title: activity.eventType === 'hire_requisition_close' ? 'Requisition closed' : 'Requisition cancelled',
        message: activity.eventType === 'hire_requisition_close'
          ? 'A requisition was closed.'
          : 'A requisition was cancelled.',
        actionUrl: '/app/hire/requisitions',
        metadata
      };
    case 'hire_candidate_submitted_to_client':
      return {
        notificationType,
        title: 'Candidate submitted',
        message: 'A candidate profile was submitted to the client.',
        actionUrl: '/app/hire/candidates',
        metadata
      };
    case 'hire_interview_round_scheduled':
      return {
        notificationType,
        title: 'Interview scheduled',
        message: `Interview round ${String(metadata.sequence as string | number ?? '')} is scheduled.`,
        actionUrl: '/app/hire/candidates',
        metadata
      };
    case 'hire_interview_round_rescheduled':
      return {
        notificationType,
        title: 'Interview rescheduled',
        message: 'An interview round was rescheduled.',
        actionUrl: '/app/hire/candidates',
        metadata
      };
    case 'hire_interview_outcome_recorded':
      return {
        notificationType,
        title: 'Interview outcome recorded',
        message: getStringValue(metadata.to)
          ? `Interview outcome updated to ${String(metadata.to).replaceAll('_', ' ')}.`
          : 'An interview outcome was recorded.',
        actionUrl: '/app/hire/candidates',
        metadata
      };
    case 'hire_selection_recommended':
    case 'hire_selection_approved':
    case 'hire_selection_not_approved':
      return {
        notificationType,
        title:
          activity.eventType === 'hire_selection_recommended'
            ? 'Selection recommended'
            : activity.eventType === 'hire_selection_approved'
              ? 'Selection approved'
              : 'Selection not approved',
        message: `Candidate selection is now ${(metadata.decision as string ?? '').replaceAll('_', ' ') || 'updated'}.`,
        actionUrl: '/app/hire/candidates',
        metadata
      };
    case 'hire_offer_submitted':
    case 'hire_offer_approved':
    case 'hire_offer_released':
    case 'hire_offer_revised':
    case 'hire_offer_accepted':
    case 'hire_offer_declined':
      return {
        notificationType,
        title: toTitleCase(activity.eventType.replace(/^hire_/, '')),
        message: `Offer workflow updated to ${activity.eventType.replace(/^hire_offer_/, '').replaceAll('_', ' ')}.`,
        actionUrl: '/app/hire/candidates',
        metadata
      };
    case 'hire_onboarding_joining_date_confirmed':
      return {
        notificationType,
        title: 'Joining date confirmed',
        message: 'A candidate joining date was confirmed.',
        actionUrl: '/app/hire/onboarding',
        metadata
      };
    case 'hire_onboarding_deferred':
      return {
        notificationType,
        title: 'Joining deferred',
        message: 'An onboarding case was deferred to a new joining date.',
        actionUrl: '/app/hire/onboarding',
        metadata
      };
    case 'hire_onboarding_withdrawn':
      return {
        notificationType,
        title: 'Onboarding withdrawn',
        message: 'An onboarding case was withdrawn.',
        actionUrl: '/app/hire/onboarding',
        metadata
      };
    case 'hire_joining_recorded':
      return {
        notificationType,
        title: 'Joining recorded',
        message: 'Candidate joining has been recorded and downstream placement is active.',
        actionUrl: '/app/hire/onboarding',
        metadata
      };
    case 'hire_joining_no_show_recorded':
      return {
        notificationType,
        title: 'Joining no-show recorded',
        message: 'Candidate did not report on the joining date and the case was deferred.',
        actionUrl: '/app/hire/onboarding',
        metadata
      };
    case 'hire_contract_hold':
    case 'hire_contract_resumed':
    case 'hire_contract_extended':
    case 'hire_contract_terminated':
      return {
        notificationType,
        title: toTitleCase(activity.eventType.replace(/^hire_/, '')),
        message: `Contract status changed through ${activity.eventType.replace(/^hire_contract_/, '').replaceAll('_', ' ')} action.`,
        actionUrl: '/app/hire/contracts',
        metadata
      };
    case 'hire_conversion_initiated':
    case 'hire_conversion_fee_assessed':
    case 'hire_conversion_transitioned':
    case 'hire_conversion_letter_generated':
      return {
        notificationType,
        title: toTitleCase(activity.eventType.replace(/^hire_/, '')),
        message: `Contract conversion was ${activity.eventType.replace(/^hire_conversion_/, '').replaceAll('_', ' ')}.`,
        actionUrl: '/app/hire/contracts',
        metadata
      };
    case 'hire_offboarding_initiated':
    case 'hire_offboarding_completed':
    case 'hire_offboarding_updated':
      return {
        notificationType,
        title: toTitleCase(activity.eventType.replace(/^hire_/, '')),
        message: 'Contract offboarding progress was updated.',
        actionUrl: '/app/hire/contracts',
        metadata
      };
    default:
      return null;
  }
  })();

  if (result && details) {
    result.message = `${result.message}${details}`;
  }

  return result;
};

const sendHireNotificationIfMissing = async (input: {
  tenantId: string;
  notificationType: string;
  entityType: string;
  entityId: string;
  actorMembershipId?: string | null;
  recipientMembershipIds: string[];
  title: string;
  message: string;
  actionUrl: string;
  metadata?: Record<string, unknown>;
  sendEmail?: boolean;
}) => {
  if (input.recipientMembershipIds.length === 0) {
    return null;
  }

  const existing = await prisma.notification.findFirst({
    where: {
      tenantId: input.tenantId,
      type: input.notificationType,
      entityType: input.entityType,
      entityId: input.entityId
    },
    select: {
      id: true
    }
  });

  if (existing) {
    return null;
  }

  return notifyEvent({
    tenantId: input.tenantId,
    eventType: input.notificationType,
    actorMembershipId: input.actorMembershipId ?? null,
    recipientMembershipIds: input.recipientMembershipIds,
    entityType: input.entityType,
    entityId: input.entityId,
    title: input.title,
    message: input.message,
    actionUrl: input.actionUrl,
    metadata: input.metadata ?? {},
    channelOverrides: {
      email: input.sendEmail ?? false
    }
  });
};

const resolveActivityRecipients = async (activity: HireActivityRow) => {
  const [entityRecipients, roleRecipients] = await Promise.all([
    loadEntityMembershipIds(activity.tenantId, activity.entityType, activity.entityId),
    listModuleRoleMembershipIds(activity.tenantId, getRoleRecipientsForEvent(activity.eventType))
  ]);

  return uniqueValues([
    ...entityRecipients,
    ...roleRecipients
  ]).filter((membershipId) => membershipId !== activity.actorMembershipId);
};

export const dispatchHireActivityNotification = async (activity: HireActivityRow) => {
  if (activity.eventType.startsWith('hire_invoice_') || activity.eventType.startsWith('hire_payment_')) {
    return null;
  }

  const notification = await buildActivityNotification(activity);
  if (!notification) {
    return null;
  }

  const recipientMembershipIds = await resolveActivityRecipients(activity);

  try {
    return await sendHireNotificationIfMissing({
      tenantId: activity.tenantId,
      notificationType: notification.notificationType,
      entityType: activity.entityType,
      entityId: activity.entityId,
      actorMembershipId: activity.actorMembershipId,
      recipientMembershipIds,
      title: notification.title,
      message: notification.message,
      actionUrl: notification.actionUrl,
      sendEmail: shouldSendHireActivityEmail(activity.eventType),
      metadata: {
        activityEventId: activity.id,
        ...notification.metadata
      }
    });
  } catch (error) {
    logger.warn({
      service: 'hire-notifications',
      message: 'Hire activity notification dispatch failed',
      tenantId: activity.tenantId,
      eventType: activity.eventType,
      entityType: activity.entityType,
      entityId: activity.entityId,
      error: error instanceof Error ? error.message : 'Unknown notification error'
    });
    return null;
  }
};

const computeConversionWindow = (input: {
  conversionEligible: boolean;
  windowBasis: string | null;
  windowDays: number | null;
  currentTermStartDate: Date | null;
  currentTermEndDate: Date | null;
  placementDate: Date | null;
  offerRespondedAt: Date | null;
}) => {
  if (!input.conversionEligible || !input.currentTermStartDate) {
    return null;
  }

  if (input.windowBasis === 'contract_term') {
    return input.currentTermEndDate;
  }

  if (!input.windowDays || input.windowDays <= 0) {
    return null;
  }

  if (input.windowBasis === 'fixed_days' || input.windowBasis === 'contract_start') {
    return addDays(input.currentTermStartDate, input.windowDays);
  }

  if (input.windowBasis === 'joining_date' && input.placementDate) {
    return addDays(input.placementDate, input.windowDays);
  }

  if (input.windowBasis === 'offer_acceptance' && input.offerRespondedAt) {
    return addDays(input.offerRespondedAt, input.windowDays);
  }

  return null;
};

const listRequisitionOpsRecipients = async (tenantId: string, requisitionId: string) => {
  const requisition = await prisma.hireRequisition.findFirst({
    where: { tenantId, id: requisitionId },
    select: {
      createdByMembershipId: true,
      accountOwnerMembershipId: true
    }
  });

  const roleRecipients = await listModuleRoleMembershipIds(tenantId, [
    'recruiter',
    'ta_lead',
    'account_manager',
    'hiring_manager',
    'management'
  ]);

  return uniqueValues([
    requisition?.createdByMembershipId,
    requisition?.accountOwnerMembershipId,
    ...roleRecipients,
    ...(await listTenantAdminMembershipIds(tenantId))
  ]);
};

const listOnboardingRecipients = async (tenantId: string, onboardingCaseId: string) => {
  const base = await loadEntityMembershipIds(tenantId, 'hire_onboarding_case', onboardingCaseId);
  const roleRecipients = await listModuleRoleMembershipIds(tenantId, [
    'hr_manager',
    'account_manager',
    'management'
  ]);

  return uniqueValues([
    ...base,
    ...roleRecipients,
    ...(await listTenantAdminMembershipIds(tenantId))
  ]);
};

const listContractRecipients = async (tenantId: string, contractId: string) => {
  const base = await loadEntityMembershipIds(tenantId, 'hire_contract', contractId);
  const roleRecipients = await listModuleRoleMembershipIds(tenantId, [
    'account_manager',
    'hr_manager',
    'management',
    'finance'
  ]);

  return uniqueValues([
    ...base,
    ...roleRecipients,
    ...(await listTenantAdminMembershipIds(tenantId))
  ]);
};

const runFirstSubmissionAlertsForTenant = async (
  tenantId: string,
  settings: HireNotificationSettings,
  today = new Date()
) => {
  const requisitions = await prisma.hireRequisition.findMany({
    where: {
      tenantId,
      status: 'open',
      candidateLinks: {
        none: {
          submissions: {
            some: {}
          }
        }
      }
    },
    select: {
      id: true,
      requisitionCode: true,
      positionTitle: true,
      createdAt: true
    }
  });

  let dispatched = 0;
  for (const requisition of requisitions) {
    const ageDays = Math.floor(
      (startOfDay(today).getTime() - startOfDay(requisition.createdAt).getTime()) /
        (1000 * 60 * 60 * 24)
    );
    const thresholds = [
      {
        days: settings.firstSubmissionSlaDays,
        type: 'hire.first_submission_sla_due',
        title: 'First-submission SLA due',
        message: `No candidate profile has been submitted for requisition ${requisition.requisitionCode} within ${String(settings.firstSubmissionSlaDays)} days.`
      },
      {
        days: settings.firstSubmissionEscalationDays,
        type: 'hire.first_submission_sla_escalated',
        title: 'First-submission SLA escalated',
        message: `No candidate profile has been submitted for requisition ${requisition.requisitionCode} within ${String(settings.firstSubmissionEscalationDays)} days.`
      }
    ];

    for (const threshold of thresholds) {
      if (ageDays < threshold.days) {
        continue;
      }

      const recipients = await listRequisitionOpsRecipients(tenantId, requisition.id);
      const notification = await sendHireNotificationIfMissing({
        tenantId,
        notificationType: threshold.type,
        entityType: 'hire_requisition',
        entityId: `${requisition.id}:${String(threshold.days)}`,
        recipientMembershipIds: recipients,
        title: threshold.title,
        message: threshold.message,
        actionUrl: '/app/hire/requisitions',
        metadata: {
          requisitionId: requisition.id,
          requisitionCode: requisition.requisitionCode,
          thresholdDays: threshold.days
        }
      });

      if (notification) {
        dispatched += 1;
      }
    }
  }

  return dispatched;
};

const runInterviewHoldFollowUpAlertsForTenant = async (tenantId: string, today = new Date()) => {
  const rounds = await prisma.hireInterviewRound.findMany({
    where: {
      tenantId,
      status: 'hold',
      followUpDate: {
        lte: today
      }
    },
    select: {
      id: true,
      sequence: true,
      followUpDate: true,
      candidateRequisition: {
        select: {
          candidate: {
            select: {
              fullName: true
            }
          },
          requisition: {
            select: {
              requisitionCode: true
            }
          }
        }
      }
    }
  });

  let dispatched = 0;
  for (const round of rounds) {
    if (!round.followUpDate) {
      continue;
    }

    const recipients = await loadEntityMembershipIds(tenantId, 'hire_interview_round', round.id);
    const notification = await sendHireNotificationIfMissing({
      tenantId,
      notificationType: 'hire.interview_hold_followup_due',
      entityType: 'hire_interview_round',
      entityId: `${round.id}:${getBusinessDate(round.followUpDate)}`,
      recipientMembershipIds: recipients,
      title: 'Interview hold follow-up due',
      message: `Follow up on held interview round ${String(round.sequence)} for ${round.candidateRequisition.candidate.fullName}.`,
      actionUrl: '/app/hire/candidates',
      metadata: {
        interviewRoundId: round.id,
        followUpDate: round.followUpDate.toISOString(),
        requisitionCode: round.candidateRequisition.requisition.requisitionCode
      }
    });

    if (notification) {
      dispatched += 1;
    }
  }

  return dispatched;
};

const runOfferExpiryAlertsForTenant = async (
  tenantId: string,
  settings: HireNotificationSettings,
  today = new Date()
) => {
  const offers = await prisma.hireOffer.findMany({
    where: {
      tenantId,
      status: 'released',
      expiryAt: {
        not: null
      }
    },
    select: {
      id: true,
      expiryAt: true,
      candidateRequisition: {
        select: {
          candidate: {
            select: {
              fullName: true
            }
          },
          requisition: {
            select: {
              requisitionCode: true
            }
          }
        }
      }
    }
  });

  let dispatched = 0;
  for (const offer of offers) {
    if (!offer.expiryAt) {
      continue;
    }

    const daysRemaining = getDaysRemaining(offer.expiryAt, today);
    if (!settings.offerExpiryReminderDays.includes(daysRemaining)) {
      continue;
    }

    const recipients = await loadEntityMembershipIds(tenantId, 'hire_offer', offer.id);
    const notification = await sendHireNotificationIfMissing({
      tenantId,
      notificationType: `hire.offer_expiry_d${String(daysRemaining)}`,
      entityType: 'hire_offer',
      entityId: `${offer.id}:D-${String(daysRemaining)}:${getBusinessDate(offer.expiryAt)}`,
      recipientMembershipIds: recipients,
      title: `Offer expiry reminder D-${String(daysRemaining)}`,
      message: `Offer for ${offer.candidateRequisition.candidate.fullName} is due to expire in ${String(daysRemaining)} day(s).`,
      actionUrl: '/app/hire/candidates',
      metadata: {
        offerId: offer.id,
        expiryAt: offer.expiryAt.toISOString(),
        requisitionCode: offer.candidateRequisition.requisition.requisitionCode,
        reminderDays: daysRemaining
      }
    });

    if (notification) {
      dispatched += 1;
    }
  }

  return dispatched;
};

const runJoiningReminderAlertsForTenant = async (
  tenantId: string,
  settings: HireNotificationSettings,
  today = new Date()
) => {
  const prejoinings = await prisma.hirePrejoining.findMany({
    where: {
      tenantId,
      confirmedJoiningDate: {
        not: null
      },
      onboardingCase: {
        overallStatus: {
          in: ['pre_joining', 'ready_to_join', 'deferred']
        }
      }
    },
    select: {
      onboardingCaseId: true,
      confirmedJoiningDate: true,
      onboardingCase: {
        select: {
          candidateRequisition: {
            select: {
              candidate: {
                select: {
                  fullName: true
                }
              },
              requisition: {
                select: {
                  requisitionCode: true
                }
              }
            }
          }
        }
      }
    }
  });

  let dispatched = 0;
  for (const prejoining of prejoinings) {
    if (!prejoining.confirmedJoiningDate) {
      continue;
    }

    const daysRemaining = getDaysRemaining(prejoining.confirmedJoiningDate, today);
    if (!settings.joiningReminderDays.includes(daysRemaining)) {
      continue;
    }

    const recipients = await listOnboardingRecipients(tenantId, prejoining.onboardingCaseId);
    const notification = await sendHireNotificationIfMissing({
      tenantId,
      notificationType: `hire.joining_reminder_d${String(daysRemaining)}`,
      entityType: 'hire_onboarding_case',
      entityId: `${prejoining.onboardingCaseId}:D-${String(daysRemaining)}:${getBusinessDate(prejoining.confirmedJoiningDate)}`,
      recipientMembershipIds: recipients,
      title: `Joining reminder D-${String(daysRemaining)}`,
      message: `${prejoining.onboardingCase.candidateRequisition.candidate.fullName} is scheduled to join in ${String(daysRemaining)} day(s).`,
      actionUrl: '/app/hire/onboarding',
      metadata: {
        onboardingCaseId: prejoining.onboardingCaseId,
        confirmedJoiningDate: prejoining.confirmedJoiningDate.toISOString(),
        requisitionCode: prejoining.onboardingCase.candidateRequisition.requisition.requisitionCode,
        reminderDays: daysRemaining
      }
    });

    if (notification) {
      dispatched += 1;
    }
  }

  return dispatched;
};

const runContractEndAlertsForTenant = async (
  tenantId: string,
  settings: HireNotificationSettings,
  today = new Date()
) => {
  const contracts = await prisma.hireContract.findMany({
    where: {
      tenantId,
      status: {
        in: ['active', 'extended', 'on_hold', 'conversion_in_progress']
      },
      currentTerm: {
        is: {
          endDate: {
            not: null
          }
        }
      }
    },
    select: {
      id: true,
      currentTerm: {
        select: {
          endDate: true
        }
      },
      placement: {
        select: {
          candidateRequisition: {
            select: {
              candidate: {
                select: {
                  fullName: true
                }
              },
              requisition: {
                select: {
                  requisitionCode: true
                }
              }
            }
          }
        }
      }
    }
  });

  let dispatched = 0;
  for (const contract of contracts) {
    const endDate = contract.currentTerm?.endDate;
    if (!endDate) {
      continue;
    }

    const daysRemaining = getDaysRemaining(endDate, today);
    if (!settings.contractEndReminderDays.includes(daysRemaining)) {
      continue;
    }

    const recipients = await listContractRecipients(tenantId, contract.id);
    const notification = await sendHireNotificationIfMissing({
      tenantId,
      notificationType: `hire.contract_end_d${String(daysRemaining)}`,
      entityType: 'hire_contract',
      entityId: `${contract.id}:D-${String(daysRemaining)}:${getBusinessDate(endDate)}`,
      recipientMembershipIds: recipients,
      title: `Contract end reminder D-${String(daysRemaining)}`,
      message: `${contract.placement.candidateRequisition.candidate.fullName}'s contract is nearing its end date.`,
      actionUrl: '/app/hire/contracts',
      metadata: {
        contractId: contract.id,
        endDate: endDate.toISOString(),
        requisitionCode: contract.placement.candidateRequisition.requisition.requisitionCode,
        reminderDays: daysRemaining
      }
    });

    if (notification) {
      dispatched += 1;
    }
  }

  return dispatched;
};

const runConversionWindowAlertsForTenant = async (
  tenantId: string,
  settings: HireNotificationSettings,
  today = new Date()
) => {
  const contracts = await prisma.hireContract.findMany({
    where: {
      tenantId,
      conversionEligible: true,
      status: {
        in: ['active', 'extended', 'on_hold', 'conversion_in_progress']
      }
    },
    select: {
      id: true,
      conversionEligible: true,
      windowBasis: true,
      windowDays: true,
      currentTerm: {
        select: {
          startDate: true,
          endDate: true
        }
      },
      placement: {
        select: {
          placementDate: true,
          offer: {
            select: {
              respondedAt: true
            }
          },
          candidateRequisition: {
            select: {
              candidate: {
                select: {
                  fullName: true
                }
              },
              requisition: {
                select: {
                  requisitionCode: true
                }
              }
            }
          }
        }
      }
    }
  });

  let dispatched = 0;
  for (const contract of contracts) {
    const windowEndDate = computeConversionWindow({
      conversionEligible: contract.conversionEligible,
      windowBasis: contract.windowBasis,
      windowDays: contract.windowDays,
      currentTermStartDate: toDateOrNull(contract.currentTerm?.startDate),
      currentTermEndDate: toDateOrNull(contract.currentTerm?.endDate),
      placementDate: toDateOrNull(contract.placement?.placementDate),
      offerRespondedAt: toDateOrNull(contract.placement?.offer?.respondedAt)
    });

    if (!windowEndDate) {
      continue;
    }

    const daysRemaining = getDaysRemaining(windowEndDate, today);
    if (!settings.conversionWindowReminderDays.includes(daysRemaining)) {
      continue;
    }

    const recipients = await listContractRecipients(tenantId, contract.id);
    const notification = await sendHireNotificationIfMissing({
      tenantId,
      notificationType: `hire.conversion_window_d${String(daysRemaining)}`,
      entityType: 'hire_contract',
      entityId: `${contract.id}:conversion:D-${String(daysRemaining)}:${getBusinessDate(windowEndDate)}`,
      recipientMembershipIds: recipients,
      title: `Conversion window reminder D-${String(daysRemaining)}`,
      message: `${contract.placement.candidateRequisition.candidate.fullName}'s conversion window is nearing closure.`,
      actionUrl: '/app/hire/contracts',
      metadata: {
        contractId: contract.id,
        windowEndDate: windowEndDate.toISOString(),
        requisitionCode: contract.placement.candidateRequisition.requisition.requisitionCode,
        reminderDays: daysRemaining
      }
    });

    if (notification) {
      dispatched += 1;
    }
  }

  return dispatched;
};

const runReplacementGuaranteeAlertsForTenant = async (tenantId: string) => {
  const offboardings = await prisma.hireOffboarding.findMany({
    where: {
      tenantId,
      replacementGuaranteeOutcome: 'replacement_due'
    },
    select: {
      id: true,
      contractId: true,
      placementId: true,
      placement: {
        select: {
          candidateRequisition: {
            select: {
              candidate: {
                select: {
                  fullName: true
                }
              },
              requisition: {
                select: {
                  requisitionCode: true
                }
              }
            }
          }
        }
      }
    }
  });

  let dispatched = 0;
  for (const offboarding of offboardings) {
    const recipients = offboarding.contractId
      ? await listContractRecipients(tenantId, offboarding.contractId)
      : await listModuleRoleMembershipIds(tenantId, ['account_manager', 'hr_manager', 'management', 'finance']);

    const notification = await sendHireNotificationIfMissing({
      tenantId,
      notificationType: 'hire.replacement_guarantee_breach',
      entityType: 'hire_offboarding',
      entityId: offboarding.id,
      recipientMembershipIds: uniqueValues([
        ...recipients,
        ...(await listTenantAdminMembershipIds(tenantId))
      ]),
      title: 'Replacement guarantee breach',
      message: `${offboarding.placement.candidateRequisition.candidate.fullName}'s exit requires replacement guarantee action.`,
      actionUrl: '/app/hire/contracts',
      metadata: {
        offboardingId: offboarding.id,
        placementId: offboarding.placementId,
        contractId: offboarding.contractId,
        requisitionCode: offboarding.placement.candidateRequisition.requisition.requisitionCode
      }
    });

    if (notification) {
      dispatched += 1;
    }
  }

  return dispatched;
};

export const runHireNotificationJob = async (today = new Date()) => {
  const tenants = await prisma.tenant.findMany({
    where: {
      status: 'active'
    },
    select: {
      id: true
    }
  });

  const results: Array<Record<string, unknown>> = [];
  const summary = {
    firstSubmissionAlerts: 0,
    holdFollowUps: 0,
    offerExpiryAlerts: 0,
    joiningReminders: 0,
    contractEndReminders: 0,
    conversionWindowReminders: 0,
    replacementGuaranteeAlerts: 0
  };

  for (const tenant of tenants) {
    const settings = await resolveHireNotificationSettingsForTenant(tenant.id);
    const [
      firstSubmissionAlerts,
      holdFollowUps,
      offerExpiryAlerts,
      joiningReminders,
      contractEndReminders,
      conversionWindowReminders,
      replacementGuaranteeAlerts
    ] = await Promise.all([
      runFirstSubmissionAlertsForTenant(tenant.id, settings, today),
      runInterviewHoldFollowUpAlertsForTenant(tenant.id, today),
      runOfferExpiryAlertsForTenant(tenant.id, settings, today),
      runJoiningReminderAlertsForTenant(tenant.id, settings, today),
      runContractEndAlertsForTenant(tenant.id, settings, today),
      runConversionWindowAlertsForTenant(tenant.id, settings, today),
      runReplacementGuaranteeAlertsForTenant(tenant.id)
    ]);

    summary.firstSubmissionAlerts += firstSubmissionAlerts;
    summary.holdFollowUps += holdFollowUps;
    summary.offerExpiryAlerts += offerExpiryAlerts;
    summary.joiningReminders += joiningReminders;
    summary.contractEndReminders += contractEndReminders;
    summary.conversionWindowReminders += conversionWindowReminders;
    summary.replacementGuaranteeAlerts += replacementGuaranteeAlerts;

    results.push({
      tenantId: tenant.id,
      firstSubmissionAlerts,
      holdFollowUps,
      offerExpiryAlerts,
      joiningReminders,
      contractEndReminders,
      conversionWindowReminders,
      replacementGuaranteeAlerts
    });
  }

  logger.info({
    service: 'hire-notifications',
    auditEvent: true,
    message: 'Hire notification job completed',
    processedTenants: tenants.length,
    ...summary
  });

  return {
    processedTenants: tenants.length,
    summary,
    results
  };
};
