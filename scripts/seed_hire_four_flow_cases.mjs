import { Prisma, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const TENANT_SUBDOMAIN = 'karuyaki';
const FAMILY = 'Four Flow Test';

const addDays = (date, days) => {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
};

const date = (value) => new Date(`${value}T09:30:00.000+05:30`);
const decimal = (value) => new Prisma.Decimal(value);

const commercialCases = [
  {
    key: 'commission',
    clientName: 'Flow Test Commission Client',
    clientCode: 'FLOW-COMM',
    location: ['Mumbai', 'Maharashtra'],
    contactName: 'Komal Placement',
    commercialModel: 'commission_placement',
    payrollRelationship: 'client_payroll',
    derivedEmployeeCategory: 'commission_placement',
    billing: {
      defaultRateBasis: 'percent_annual_ctc',
      defaultRateValue: 8,
      paymentTermsDays: 30,
      replacementGuaranteeDays: 90
    },
    reqCode: 'FLOW-COMM-REQ-001',
    title: 'Sales Manager',
    skills: ['Sales', 'CRM', 'Client Communication'],
    candidate: {
      name: 'Aarav Commission',
      email: 'aarav.commission.test@example.com',
      phone: '9000001001',
      city: ['Pune', 'Maharashtra'],
      currentCtc: 65000,
      expectedCtc: 78000,
      totalExp: 6,
      relevantExp: 5
    },
    source: ['Job Board', 'Naukri'],
    screening: ['shortlisted', 4],
    submissionStatus: 'shortlisted',
    interview: ['client', 'cleared']
  },
  {
    key: 'contract_margin',
    clientName: 'Flow Test Contract Margin Client',
    clientCode: 'FLOW-MARGIN',
    location: ['Bengaluru', 'Karnataka'],
    contactName: 'Manish Margin',
    commercialModel: 'contract_margin',
    payrollRelationship: 'agency_payroll_at_client',
    derivedEmployeeCategory: 'contractor',
    billing: {
      defaultRateBasis: 'monthly_margin',
      defaultRateValue: 45000,
      paymentTermsDays: 45,
      replacementGuaranteeDays: 0,
      overheadPercent: 10
    },
    reqCode: 'FLOW-MARGIN-REQ-001',
    title: 'Backend Developer Contractor',
    skills: ['Node.js', 'PostgreSQL', 'Backend'],
    candidate: {
      name: 'Bhavya Margin',
      email: 'bhavya.margin.test@example.com',
      phone: '9000001002',
      city: ['Hyderabad', 'Telangana'],
      currentCtc: 105000,
      expectedCtc: 125000,
      totalExp: 5,
      relevantExp: 4.5
    },
    source: ['Internal TA', 'TA shortlisting'],
    screening: ['shortlisted', 4],
    submissionStatus: 'awaiting_feedback',
    interview: ['internal', 'scheduled']
  },
  {
    key: 'contract_conversion',
    clientName: 'Flow Test Conversion Client',
    clientCode: 'FLOW-CONV',
    location: ['Chennai', 'Tamil Nadu'],
    contactName: 'Charu Conversion',
    commercialModel: 'contract_plus_conversion',
    payrollRelationship: 'agency_payroll_at_client',
    derivedEmployeeCategory: 'contractor',
    billing: {
      defaultRateBasis: 'monthly_margin',
      defaultRateValue: 55000,
      paymentTermsDays: 30,
      replacementGuaranteeDays: 0,
      conversionDefaultEligible: true,
      conversionDefaultWindowBasis: 'joining_date',
      conversionDefaultWindowDays: 180,
      conversionDefaultFeeBasis: 'percent_annual_ctc',
      conversionDefaultFeeValue: 6,
      overheadPercent: 12
    },
    reqCode: 'FLOW-CONV-REQ-001',
    title: 'React Lead Contract To Hire',
    skills: ['React', 'JavaScript', 'Leadership'],
    candidate: {
      name: 'Chirag Conversion',
      email: 'chirag.conversion.test@example.com',
      phone: '9000001003',
      city: ['Mumbai', 'Maharashtra'],
      currentCtc: 140000,
      expectedCtc: 165000,
      totalExp: 8,
      relevantExp: 7
    },
    source: ['AI Matching Tool', 'Flow test matching run'],
    screening: ['shortlisted', 5],
    submissionStatus: 'shortlisted',
    interview: ['client', 'hold']
  },
  {
    key: 'management_fee',
    clientName: 'Flow Test Management Fee Client',
    clientCode: 'FLOW-MGMT',
    location: ['Delhi', 'Delhi'],
    contactName: 'Meera Management',
    commercialModel: 'management_fee',
    payrollRelationship: 'agency_payroll_at_client',
    derivedEmployeeCategory: 'managed_on_roll',
    billing: {
      defaultRateBasis: 'fixed_per_resource',
      defaultRateValue: 18000,
      paymentTermsDays: 15,
      replacementGuaranteeDays: 0
    },
    reqCode: 'FLOW-MGMT-REQ-001',
    title: 'Managed Support Executive',
    skills: ['Operations', 'Support', 'Client Communication'],
    candidate: {
      name: 'Diya Management',
      email: 'diya.management.test@example.com',
      phone: '9000001004',
      city: ['Delhi', 'Delhi'],
      currentCtc: 42000,
      expectedCtc: 52000,
      totalExp: 3,
      relevantExp: 2.5
    },
    source: ['Referral', 'Internal referral'],
    screening: ['shortlisted', 3],
    submissionStatus: 'submitted',
    interview: ['internal', 'scheduled']
  }
];

const ensureTenant = async () => {
  const tenant = await prisma.tenant.findFirst({
    where: { OR: [{ subdomain: TENANT_SUBDOMAIN }, { slug: TENANT_SUBDOMAIN }] }
  });
  if (!tenant) {
    throw new Error(`Tenant not found: ${TENANT_SUBDOMAIN}`);
  }
  return tenant;
};

const ensureOwner = async (tenantId) => {
  const owner = await prisma.membership.findFirst({
    where: { tenantId, status: 'active', role: 'tenant_admin' },
    select: { id: true }
  }) ?? await prisma.membership.findFirst({
    where: { tenantId, status: 'active' },
    select: { id: true }
  });

  if (!owner) {
    throw new Error('No active membership found for Hire test ownership');
  }
  return owner;
};

const ensureCity = async (tenantId, [city, state]) =>
  prisma.hireCity.upsert({
    where: { tenantId_city_state: { tenantId, city, state } },
    update: { status: 'active' },
    create: { tenantId, city, state, status: 'active', systemSeeded: false }
  });

const ensureSkill = async (tenantId, name) =>
  prisma.hireSkill.upsert({
    where: { tenantId_name: { tenantId, name } },
    update: { status: 'active', family: FAMILY },
    create: { tenantId, name, family: FAMILY, status: 'active', systemSeeded: false }
  });

const ensureSourceChannel = async (tenantId, channel, subFieldKind) =>
  prisma.hireSourceChannel.upsert({
    where: { tenantId_channel: { tenantId, channel } },
    update: { status: 'active', subFieldKind },
    create: { tenantId, channel, subFieldKind, status: 'active', systemSeeded: false }
  });

const ensureNotice = async (tenantId) =>
  prisma.hireNoticePeriod.upsert({
    where: { tenantId_label: { tenantId, label: '30 Days' } },
    update: { status: 'active', approxDays: 30 },
    create: { tenantId, label: '30 Days', approxDays: 30, status: 'active', systemSeeded: false }
  });

const ensureRoundType = async (tenantId, name) =>
  prisma.hireRoundType.upsert({
    where: { tenantId_name: { tenantId, name } },
    update: { status: 'active' },
    create: { tenantId, name, status: 'active', systemSeeded: false }
  });

const ensureMode = async (tenantId) =>
  prisma.hireInterviewMode.upsert({
    where: { tenantId_mode: { tenantId, mode: 'Video Call' } },
    update: { status: 'active', extraFieldKind: 'meeting_link' },
    create: { tenantId, mode: 'Video Call', extraFieldKind: 'meeting_link', status: 'active', systemSeeded: false }
  });

const ensureClientBundle = async (tenantId, ownerId, item, city) => {
  const client = await prisma.hireClient.upsert({
    where: { tenantId_code: { tenantId, code: item.clientCode } },
    update: {
      name: item.clientName,
      status: 'active',
      gstin: `27${item.clientCode.replace(/[^A-Z]/g, '').padEnd(5, 'X').slice(0, 5)}1234F1Z5`,
      accountOwnerMembershipId: ownerId,
      isInternalOrg: false
    },
    create: {
      tenantId,
      name: item.clientName,
      code: item.clientCode,
      status: 'active',
      gstin: `27${item.clientCode.replace(/[^A-Z]/g, '').padEnd(5, 'X').slice(0, 5)}1234F1Z5`,
      accountOwnerMembershipId: ownerId,
      isInternalOrg: false
    }
  });

  const location = await prisma.hireClientLocation.findFirst({
    where: { tenantId, clientId: client.id, label: item.location[0] }
  }) ?? await prisma.hireClientLocation.create({
    data: {
      tenantId,
      clientId: client.id,
      label: item.location[0],
      address: `${item.location[0]} flow test office`,
      cityId: city.id,
      status: 'active'
    }
  });

  const contact = await prisma.hireClientContact.findFirst({
    where: { tenantId, clientId: client.id, name: item.contactName }
  }) ?? await prisma.hireClientContact.create({
    data: {
      tenantId,
      clientId: client.id,
      name: item.contactName,
      roleTitle: 'Hiring SPOC',
      email: `${item.key}.spoc@example.com`,
      phone: `91000010${commercialCases.findIndex((row) => row.key === item.key) + 10}`,
      isPrimary: true,
      status: 'active'
    }
  });

  await prisma.hireClientBillingConfig.upsert({
    where: { tenantId_clientId: { tenantId, clientId: client.id } },
    update: {
      defaultCommercialModel: item.commercialModel,
      defaultRateBasis: item.billing.defaultRateBasis,
      defaultRateValue: decimal(item.billing.defaultRateValue),
      paymentTermsDays: item.billing.paymentTermsDays,
      conversionDefaultEligible: item.billing.conversionDefaultEligible ?? false,
      conversionDefaultWindowBasis: item.billing.conversionDefaultWindowBasis ?? null,
      conversionDefaultWindowDays: item.billing.conversionDefaultWindowDays ?? null,
      conversionDefaultFeeBasis: item.billing.conversionDefaultFeeBasis ?? null,
      conversionDefaultFeeValue: item.billing.conversionDefaultFeeValue ? decimal(item.billing.conversionDefaultFeeValue) : null,
      replacementGuaranteeDays: item.billing.replacementGuaranteeDays,
      overheadPercent: item.billing.overheadPercent ? decimal(item.billing.overheadPercent) : null,
      gstin: client.gstin
    },
    create: {
      tenantId,
      clientId: client.id,
      defaultCommercialModel: item.commercialModel,
      defaultRateBasis: item.billing.defaultRateBasis,
      defaultRateValue: decimal(item.billing.defaultRateValue),
      paymentTermsDays: item.billing.paymentTermsDays,
      conversionDefaultEligible: item.billing.conversionDefaultEligible ?? false,
      conversionDefaultWindowBasis: item.billing.conversionDefaultWindowBasis ?? null,
      conversionDefaultWindowDays: item.billing.conversionDefaultWindowDays ?? null,
      conversionDefaultFeeBasis: item.billing.conversionDefaultFeeBasis ?? null,
      conversionDefaultFeeValue: item.billing.conversionDefaultFeeValue ? decimal(item.billing.conversionDefaultFeeValue) : null,
      replacementGuaranteeDays: item.billing.replacementGuaranteeDays,
      overheadPercent: item.billing.overheadPercent ? decimal(item.billing.overheadPercent) : null,
      gstin: client.gstin
    }
  });

  return { client, location, contact };
};

const ensureRequisition = async (tenantId, ownerId, item, bundle, skillRows, roundTypes) => {
  const req = await prisma.hireRequisition.upsert({
    where: { tenantId_requisitionCode: { tenantId, requisitionCode: item.reqCode } },
    update: {
      clientId: bundle.client.id,
      positionTitle: item.title,
      status: 'open',
      budgetOrRateMonthlyInr: decimal(item.candidate.expectedCtc + item.billing.defaultRateValue),
      payrollRelationship: item.payrollRelationship,
      commercialModel: item.commercialModel,
      derivedEmployeeCategory: item.derivedEmployeeCategory,
      clientLocationId: bundle.location.id,
      spocContactIds: [bundle.contact.id],
      accountOwnerMembershipId: ownerId,
      conversionClause: item.billing.conversionDefaultEligible
        ? {
            eligible: true,
            windowBasis: item.billing.conversionDefaultWindowBasis,
            windowDays: item.billing.conversionDefaultWindowDays,
            feeBasis: item.billing.conversionDefaultFeeBasis,
            feeValue: item.billing.conversionDefaultFeeValue
          }
        : {}
    },
    create: {
      tenantId,
      requisitionCode: item.reqCode,
      hiringStream: 'external',
      clientId: bundle.client.id,
      positionTitle: item.title,
      experienceMinYears: decimal(Math.max(1, item.candidate.relevantExp - 1)),
      experienceMaxYears: decimal(item.candidate.totalExp + 2),
      numberOfPositions: 1,
      targetJoiningDate: date('2026-08-15'),
      budgetOrRateMonthlyInr: decimal(item.candidate.expectedCtc + item.billing.defaultRateValue),
      workModel: item.key === 'contract_margin' ? 'Remote' : 'Hybrid',
      shift: item.key === 'management_fee' ? 'Rotational' : 'General',
      payrollRelationship: item.payrollRelationship,
      commercialModel: item.commercialModel,
      derivedEmployeeCategory: item.derivedEmployeeCategory,
      clientLocationId: bundle.location.id,
      spocContactIds: [bundle.contact.id],
      contractTerm: item.commercialModel === 'commission_placement' ? null : '12 months',
      conversionClause: item.billing.conversionDefaultEligible
        ? {
            eligible: true,
            windowBasis: item.billing.conversionDefaultWindowBasis,
            windowDays: item.billing.conversionDefaultWindowDays,
            feeBasis: item.billing.conversionDefaultFeeBasis,
            feeValue: item.billing.conversionDefaultFeeValue
          }
        : {},
      accountOwnerMembershipId: ownerId,
      createdByMembershipId: ownerId,
      status: 'open'
    }
  });

  await prisma.hireRequisitionSkill.deleteMany({ where: { tenantId, requisitionId: req.id } });
  await prisma.hireRequisitionSkill.createMany({
    data: skillRows.map((skill) => ({ tenantId, requisitionId: req.id, skillId: skill.id })),
    skipDuplicates: true
  });

  await prisma.hireRequisitionRound.deleteMany({ where: { tenantId, requisitionId: req.id } });
  await prisma.hireRequisitionRound.createMany({
    data: [
      {
        tenantId,
        requisitionId: req.id,
        sequence: 1,
        roundTypeId: roundTypes.internal.id,
        conductor: 'internal',
        isCustom: false
      },
      {
        tenantId,
        requisitionId: req.id,
        sequence: 2,
        roundTypeId: roundTypes.client.id,
        conductor: 'client',
        isCustom: false
      }
    ]
  });

  await prisma.hireRequirement.upsert({
    where: { requisitionId: req.id },
    update: {
      status: 'converted',
      title: item.title,
      clientId: bundle.client.id,
      reviewedByMembershipId: ownerId,
      reviewedAt: new Date(),
      requestPayload: {
        source: 'four_flow_test',
        commercialModel: item.commercialModel,
        payrollRelationship: item.payrollRelationship,
        rateBasis: item.billing.defaultRateBasis,
        rateValue: item.billing.defaultRateValue
      }
    },
    create: {
      tenantId,
      kind: 'external_client_requirement',
      status: 'converted',
      title: item.title,
      clientId: bundle.client.id,
      requestPayload: {
        source: 'four_flow_test',
        commercialModel: item.commercialModel,
        payrollRelationship: item.payrollRelationship,
        rateBasis: item.billing.defaultRateBasis,
        rateValue: item.billing.defaultRateValue
      },
      createdByMembershipId: ownerId,
      reviewedByMembershipId: ownerId,
      reviewedAt: new Date(),
      requisitionId: req.id
    }
  });

  return req;
};

const ensureCandidate = async (tenantId, ownerId, item, city, notice, skillRows) => {
  const existing = await prisma.hireCandidate.findFirst({
    where: { tenantId, OR: [{ email: item.candidate.email }, { phone: item.candidate.phone }] }
  });

  const data = {
    fullName: item.candidate.name,
    phone: item.candidate.phone,
    email: item.candidate.email,
    currentCityId: city.id,
    currentCtcMonthlyInr: decimal(item.candidate.currentCtc),
    expectedCtcMonthlyInr: decimal(item.candidate.expectedCtc),
    totalExperienceYears: decimal(item.candidate.totalExp),
    relevantExperienceYears: decimal(item.candidate.relevantExp),
    noticePeriodId: notice.id,
    ownerMembershipId: ownerId,
    resumeFileRef: `flow-test/${item.key}/resume.pdf`,
    isFlagged: false,
    duplicateOverrideJustification: null
  };

  const candidate = existing
    ? await prisma.hireCandidate.update({ where: { id: existing.id }, data })
    : await prisma.hireCandidate.create({ data: { tenantId, ...data } });

  await prisma.hireCandidateSkill.deleteMany({ where: { tenantId, candidateId: candidate.id } });
  await prisma.hireCandidateSkill.createMany({
    data: skillRows.map((skill, index) => ({
      tenantId,
      candidateId: candidate.id,
      skillId: skill.id,
      isPrimary: index === 0
    })),
    skipDuplicates: true
  });

  return candidate;
};

const ensurePipeline = async (tenantId, ownerId, item, candidate, req, sourceChannel, bundle, notice, roundTypes, mode) => {
  const applicationDate = date('2026-07-10');
  const link = await prisma.hireCandidateRequisition.upsert({
    where: {
      tenantId_candidateId_requisitionId: {
        tenantId,
        candidateId: candidate.id,
        requisitionId: req.id
      }
    },
    update: {
      sourceChannelId: sourceChannel.id,
      sourceSubValue: item.source[1],
      status: item.interview[1] === 'cleared' ? 'in_interview' : 'submitted_to_client',
      applicationDate,
      resumeSharedToClientDate: date('2026-07-12'),
      ownerMembershipId: ownerId,
      onHoldDueToRequirement: false
    },
    create: {
      tenantId,
      candidateId: candidate.id,
      requisitionId: req.id,
      sourceChannelId: sourceChannel.id,
      sourceSubValue: item.source[1],
      status: item.interview[1] === 'cleared' ? 'in_interview' : 'submitted_to_client',
      applicationDate,
      resumeSharedToClientDate: date('2026-07-12'),
      ownerMembershipId: ownerId,
      onHoldDueToRequirement: false
    }
  });

  const screeningData = {
    screeningDate: date('2026-07-11'),
    screenedByMembershipId: ownerId,
    score: item.screening[1],
    confirmedCtcMonthlyInr: decimal(item.candidate.expectedCtc),
    confirmedNoticePeriodId: notice.id,
    confirmedAvailabilityDate: date('2026-08-01'),
    skillFit: 'fit',
    locationFit: 'fit',
    shiftFit: 'fit',
    outcome: item.screening[0],
    remarks: `${FAMILY}: ${item.commercialModel} screening baseline.`
  };
  const screening = await prisma.hireScreening.findFirst({ where: { tenantId, candidateRequisitionId: link.id } });
  if (screening) {
    await prisma.hireScreening.update({ where: { id: screening.id }, data: screeningData });
  } else {
    await prisma.hireScreening.create({ data: { tenantId, candidateRequisitionId: link.id, ...screeningData } });
  }

  const submissionData = {
    submittedAt: date('2026-07-12'),
    submittedByMembershipId: ownerId,
    clientContactId: bundle.contact.id,
    externalPortalSubmitted: item.key === 'commission',
    externalPortalReference: item.key === 'commission' ? 'Naukri FLOW-TEST' : null,
    externalPortalSubmittedAt: item.key === 'commission' ? date('2026-07-12') : null,
    fourthDayFollowUpAt: date('2026-07-16'),
    eighthDayFollowUpAt: date('2026-07-20'),
    nextFollowUpAt: item.submissionStatus === 'awaiting_feedback' ? date('2026-07-16') : null,
    clientFeedback: item.submissionStatus === 'shortlisted' ? 'Client shortlisted for next round.' : null,
    clientFeedbackAt: item.submissionStatus === 'shortlisted' ? date('2026-07-13') : null,
    candidateFeedback: 'Candidate is available for this flow test case.',
    candidateFeedbackAt: date('2026-07-13'),
    status: item.submissionStatus,
    remarks: `${FAMILY}: submission record for ${item.commercialModel}.`
  };
  const submission = await prisma.hireCandidateSubmission.findFirst({ where: { tenantId, candidateRequisitionId: link.id } });
  if (submission) {
    await prisma.hireCandidateSubmission.update({ where: { id: submission.id }, data: submissionData });
  } else {
    await prisma.hireCandidateSubmission.create({ data: { tenantId, candidateRequisitionId: link.id, ...submissionData } });
  }

  const interviewData = {
    roundTypeId: item.interview[0] === 'client' ? roundTypes.client.id : roundTypes.internal.id,
    conductor: item.interview[0],
    scheduledAt: date('2026-07-18'),
    modeId: mode.id,
    modeLinkOrVenue: 'https://meet.example.com/hire-flow-test',
    internalInterviewerMembershipIds: item.interview[0] === 'internal' ? [ownerId] : [],
    clientPanelContactIds: item.interview[0] === 'client' ? [bundle.contact.id] : [],
    status: item.interview[1],
    rating: item.interview[1] === 'hold' ? 3 : 4,
    panelOrClientFeedback: `${FAMILY}: ${item.interview[1]} for ${item.commercialModel}.`,
    candidateExperienceFeedback: 'Candidate confirmed interview availability.',
    clientFeedbackDate: item.interview[0] === 'client' ? date('2026-07-18') : null,
    scheduledByMembershipId: ownerId
  };
  const interview = await prisma.hireInterviewRound.findFirst({
    where: { tenantId, candidateRequisitionId: link.id, sequence: 1 }
  });
  if (interview) {
    await prisma.hireInterviewRound.update({ where: { id: interview.id }, data: interviewData });
  } else {
    await prisma.hireInterviewRound.create({
      data: { tenantId, candidateRequisitionId: link.id, sequence: 1, ...interviewData }
    });
  }

  return link;
};

const main = async () => {
  const tenant = await ensureTenant();
  const owner = await ensureOwner(tenant.id);
  const notice = await ensureNotice(tenant.id);
  const mode = await ensureMode(tenant.id);
  const roundTypes = {
    internal: await ensureRoundType(tenant.id, 'Internal Screening'),
    client: await ensureRoundType(tenant.id, 'Client Round')
  };

  const sourceKinds = {
    'Job Board': 'platform',
    'Internal TA': 'recruiter',
    'AI Matching Tool': 'tool',
    Referral: 'referrer'
  };

  const result = [];
  for (const item of commercialCases) {
    const clientCity = await ensureCity(tenant.id, item.location);
    const candidateCity = await ensureCity(tenant.id, item.candidate.city);
    const source = await ensureSourceChannel(tenant.id, item.source[0], sourceKinds[item.source[0]] ?? 'note');
    const skills = await Promise.all(item.skills.map((skill) => ensureSkill(tenant.id, skill)));
    const bundle = await ensureClientBundle(tenant.id, owner.id, item, clientCity);
    const req = await ensureRequisition(tenant.id, owner.id, item, bundle, skills, roundTypes);
    const candidate = await ensureCandidate(tenant.id, owner.id, item, candidateCity, notice, skills);
    const link = await ensurePipeline(tenant.id, owner.id, item, candidate, req, source, bundle, notice, roundTypes, mode);

    result.push({
      client: item.clientName,
      requisition: item.reqCode,
      candidate: item.candidate.name,
      commercialModel: item.commercialModel,
      payrollRelationship: item.payrollRelationship,
      linkId: link.id
    });
  }

  console.log(JSON.stringify({
    tenant: tenant.subdomain,
    seededCases: result.length,
    cases: result
  }, null, 2));
};

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
