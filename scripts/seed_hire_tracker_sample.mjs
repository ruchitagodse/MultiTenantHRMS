import { Prisma, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const TENANT_SUBDOMAIN = 'karuyaki';

const requirementSamples = [
  {
    code: '18072025_KARU_ROLL_PMCS_001',
    client: 'Karuyaki',
    title: 'PM',
    experience: [6, 8],
    rateText: '4.50 - 5.50LPA',
    positions: 1,
    status: 'open',
    targetJoiningDate: '2025-07-18',
    skills: ['Project Management'],
    payrollRelationship: 'client_payroll',
    commercialModel: 'commission_placement',
    workModel: 'Hybrid',
    shift: 'General'
  },
  {
    code: '04082025_ORCI_CONT_DEVP_001',
    client: 'Orci Care',
    title: 'Agentic AI Developer',
    experience: [4, 6],
    rateText: '1.8LPM',
    positions: 1,
    status: 'on_hold',
    targetJoiningDate: '2025-08-04',
    skills: ['Agentic AI', 'AWS Bedrock'],
    payrollRelationship: 'agency_payroll_at_client',
    commercialModel: 'contract_margin',
    workModel: 'Remote',
    shift: 'Client shift'
  },
  {
    code: '17062025_UJC_ROLL_OPS_001',
    client: 'UJustConnect',
    title: 'Operations',
    experience: [1, 2],
    rateText: '15 - 25k/m',
    positions: 1,
    status: 'closed',
    targetJoiningDate: '2025-06-17',
    skills: ['Operations'],
    payrollRelationship: 'client_payroll',
    commercialModel: 'commission_placement',
    workModel: 'Onsite',
    shift: 'General'
  },
  {
    code: '24072025_VIRT_CONT_DEVP_002',
    client: 'Virtusa',
    title: 'Senior Java Developer',
    experience: [6, 9],
    rateText: '1.50LPM',
    positions: 1,
    status: 'closed',
    targetJoiningDate: '2025-07-25',
    skills: ['Java', 'Backend'],
    payrollRelationship: 'agency_payroll_at_client',
    commercialModel: 'contract_margin',
    workModel: 'Hybrid',
    shift: 'Client shift'
  },
  {
    code: '032025_BRIMM_CONT_DEVP_001',
    client: 'BrimmaTech',
    title: 'Sr. .NET Developer',
    experience: [7, 15],
    rateText: '2.3LPM',
    positions: 1,
    status: 'open',
    targetJoiningDate: '2025-03-19',
    skills: ['.NET', 'Backend'],
    payrollRelationship: 'agency_payroll_at_client',
    commercialModel: 'contract_margin',
    workModel: 'Remote',
    shift: 'Client shift'
  },
  {
    code: '042026_SCALEUP42_DEVP_001',
    client: 'ScaleUp42',
    title: 'Junior Web Developer',
    experience: [2, 4],
    rateText: '6 LPA',
    positions: 1,
    status: 'open',
    targetJoiningDate: '2026-04-03',
    skills: ['React', 'JavaScript'],
    payrollRelationship: 'client_payroll',
    commercialModel: 'commission_placement',
    workModel: 'Remote',
    shift: 'General'
  },
  {
    code: '092025_ACCR_CONT_DEVP_001',
    client: 'Accepro',
    title: 'ReactJs Developer',
    experience: [4, 8],
    rateText: '7.5 LPA',
    positions: 1,
    status: 'open',
    targetJoiningDate: '2025-09-05',
    skills: ['React', 'JavaScript'],
    payrollRelationship: 'agency_payroll_at_client',
    commercialModel: 'contract_margin',
    workModel: 'Hybrid',
    shift: 'General'
  }
];

const candidateSamples = [
  {
    req: '18072025_KARU_ROLL_PMCS_001',
    source: 'Indeed',
    name: 'Tanmay Joshi',
    phone: '9673619218',
    email: 'joshi.tanmay09@gmail.com',
    city: 'Pune',
    current: null,
    total: 3,
    relevant: 2.8,
    notice: '1 Month',
    interviewDate: '2025-07-25',
    round: 'Internal Screening',
    status: 'Rejected',
    comments: 'Under experienced'
  },
  {
    req: '18072025_KARU_ROLL_PMCS_001',
    source: 'TA',
    name: 'Chiquitta Chonkar',
    phone: '9819219091',
    email: 'chikita.chonkar@gmail.com',
    city: 'Mumbai',
    total: 10,
    relevant: 5,
    notice: 'Immediate',
    interviewDate: '2025-09-15',
    joiningDate: '2025-09-29',
    round: 'L1',
    status: 'Onboarded',
    comments: 'Had been shortlisted for the role'
  },
  {
    req: '18072025_KARU_ROLL_PMCS_001',
    source: 'TA',
    name: 'Priyanshu Keshri',
    phone: '7827049211',
    email: 'priyanshukeshri099@gmail.com',
    city: 'Mumbai',
    total: 5,
    relevant: 2,
    notice: 'Immediate',
    interviewDate: '2026-01-29',
    round: 'Internal L1',
    status: 'Internal L1 No Show',
    comments: 'The candidate went unresponsive after scheduling the interview'
  },
  {
    req: '04082025_ORCI_CONT_DEVP_001',
    source: 'ODA',
    name: 'Manjot Singh',
    phone: null,
    email: null,
    city: 'Remote',
    current: '1.8LPM',
    total: 9,
    relevant: 9,
    notice: 'Immediate',
    resumeSharedOn: '2025-05-08',
    interviewDate: '2025-08-11',
    round: 'Internal Screening, Client L1',
    status: 'Rejected',
    comments: 'Waiting for client feedback, as the project is on hold'
  },
  {
    req: '04082025_ORCI_CONT_DEVP_001',
    source: 'TA',
    name: 'Vamshi A',
    phone: null,
    email: null,
    city: 'Remote',
    current: '1.5LPM',
    total: 4,
    relevant: 3.5,
    notice: 'Immediate',
    resumeSharedOn: '2025-06-08',
    interviewDate: '2025-06-08',
    round: 'Internal Screening',
    status: 'No Show',
    comments: 'Candidate got another offer'
  },
  {
    req: '24072025_VIRT_CONT_DEVP_002',
    source: 'TA',
    name: 'Ravi Sharma',
    phone: '8074207799',
    email: 'ravisharmacool@gmail.com',
    city: 'Hyderabad',
    current: '2.5LPM',
    expected: '2.95LPM',
    total: 15,
    relevant: null,
    resumeSharedOn: '2025-06-19',
    interviewDate: '2025-06-30',
    joiningDate: '2025-07-23',
    round: 'L2',
    status: 'Offboarded',
    comments: 'Joined on 21/07. Joining date changed from 21st to 23rd. Later offboarded.',
    clientFeedbackDate: '2025-09-23',
    clientFeedback: 'Candidate will be offboarded due to consistent issues with availability'
  },
  {
    req: '042026_SCALEUP42_DEVP_001',
    source: 'Indeed',
    name: 'Surbhi Rajwansh',
    phone: '8630595127',
    email: 'surbhiragwanshi@gmail.com',
    city: 'Vijnoor',
    current: '6LPA',
    total: 2.8,
    relevant: 2.8,
    notice: '15 Days',
    resumeSharedOn: '2026-04-03',
    status: 'Client Submitted',
    comments: 'Details have been shared with the client; internal L1/L2 cleared'
  },
  {
    req: '092025_ACCR_CONT_DEVP_001',
    source: 'Kanhiya',
    name: 'Anish Unnikrishnan',
    phone: '9757388789',
    email: 'anish.unni@outlook.com',
    city: 'Mumbai',
    total: 7.5,
    relevant: 2.5,
    notice: 'Immediate',
    resumeSharedOn: '2025-09-05',
    interviewDate: '2025-09-05',
    round: 'L2',
    status: 'Shortlisted',
    comments: 'Shared the resume with the client'
  },
  {
    req: '032025_BRIMM_CONT_DEVP_001',
    source: 'TA',
    name: 'Vishal Ranjan',
    phone: '9507522554',
    email: 'v8667241@gmail.com',
    city: 'Bangalore',
    total: 8,
    relevant: 8,
    notice: 'Immediate',
    resumeSharedOn: '2025-03-19',
    interviewDate: '2025-03-23',
    round: 'Awaiting feedback for L2 round',
    status: 'Hold',
    comments: 'Shared the resume with the client'
  },
  {
    req: '17062025_UJC_ROLL_OPS_001',
    source: 'Indeed',
    name: 'Shruti Shetty',
    phone: '7045736748',
    email: 'shrutishetty31@gmail.com',
    city: 'Mumbai',
    total: 8,
    relevant: 8,
    notice: '1 Month',
    interviewDate: null,
    round: 'L1',
    status: 'Rejected',
    comments: 'High salary expectations'
  }
];

const clientCode = (name) =>
  name.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24);

const parseDate = (value) => value ? new Date(`${value}T00:00:00.000Z`) : null;

const addDays = (date, days) => {
  if (!date) return null;
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
};

const parseMoneyMonthly = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const text = String(value).toLowerCase().replace(/\s+/g, '');
  const nums = [...text.matchAll(/\d+(?:\.\d+)?/g)].map((item) => Number(item[0]));
  if (!nums.length) return null;
  const avg = nums.reduce((sum, item) => sum + item, 0) / nums.length;
  if (text.includes('lpm')) return avg * 100000;
  if (text.includes('lpa')) return (avg * 100000) / 12;
  if (text.includes('k')) return avg * 1000;
  return avg;
};

const normalizePhone = (value) => {
  if (!value) return null;
  const digits = String(value).replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return null;
};

const sourceChannelFor = (source) => {
  const text = String(source ?? '').trim().toLowerCase();
  if (!text) return { channel: 'Internal TA', detail: null };
  if (text.includes('indeed') || text.includes('job')) return { channel: 'Job Board', detail: source };
  if (text === 'ta' || text.includes('internal')) return { channel: 'Internal TA', detail: source };
  if (text === 'oda' || text.includes('ai')) return { channel: 'AI Matching Tool', detail: source };
  if (['kanhiya', 'jayesh', 'shubha'].includes(text)) return { channel: 'Referral', detail: source };
  return { channel: 'Internal TA', detail: source };
};

const statusFor = (status) => {
  const text = String(status ?? '').toLowerCase();
  if (text.includes('reject')) return 'rejected';
  if (text.includes('submit') || text.includes('shared')) return 'submitted_to_client';
  if (text.includes('shortlist')) return 'screening';
  if (text.includes('selected')) return 'selected';
  if (text.includes('onboard') || text.includes('joined') || text.includes('converted') || text.includes('offboard')) return 'joined';
  if (text.includes('hold')) return 'on_hold';
  if (text.includes('no show')) return 'in_interview';
  return 'sourced';
};

const screeningOutcomeFor = (status) => {
  const text = String(status ?? '').toLowerCase();
  if (text.includes('reject')) return 'rejected';
  if (text.includes('hold')) return 'on_hold_requirement';
  if (text.includes('no show')) return 'not_reachable';
  if (text.includes('shortlist') || text.includes('submit') || text.includes('selected') || text.includes('onboard') || text.includes('joined')) return 'shortlisted';
  return 'pending';
};

const interviewStatusFor = (status) => {
  const text = String(status ?? '').toLowerCase();
  if (text.includes('no show')) return 'no_show';
  if (text.includes('reject')) return 'rejected';
  if (text.includes('hold')) return 'hold';
  if (text.includes('shortlist') || text.includes('selected') || text.includes('onboard') || text.includes('joined')) return 'cleared';
  return 'scheduled';
};

const submissionStatusFor = (status) => {
  const text = String(status ?? '').toLowerCase();
  if (text.includes('reject')) return 'rejected';
  if (text.includes('hold')) return 'hold';
  if (text.includes('shortlist') || text.includes('selected') || text.includes('onboard') || text.includes('joined')) return 'shortlisted';
  if (text.includes('submit') || text.includes('shared')) return 'awaiting_feedback';
  return 'submitted';
};

const ensureClient = async (tenantId, name) => {
  const code = clientCode(name);
  const client = await prisma.hireClient.upsert({
    where: { tenantId_code: { tenantId, code } },
    update: { name, status: 'active' },
    create: { tenantId, name, code, status: 'active', isInternalOrg: false }
  });

  const location = await prisma.hireClientLocation.findFirst({
    where: { tenantId, clientId: client.id, label: 'Mumbai' }
  }) ?? await prisma.hireClientLocation.create({
    data: { tenantId, clientId: client.id, label: 'Mumbai' }
  });

  const contact = await prisma.hireClientContact.findFirst({
    where: { tenantId, clientId: client.id, name: 'Tracker SPOC' }
  }) ?? await prisma.hireClientContact.create({
    data: { tenantId, clientId: client.id, name: 'Tracker SPOC', roleTitle: 'Client SPOC', isPrimary: true }
  });

  return { client, location, contact };
};

const ensureSkill = async (tenantId, name) =>
  prisma.hireSkill.upsert({
    where: { tenantId_name: { tenantId, name } },
    update: { status: 'active' },
    create: { tenantId, name, family: 'Tracker Import', status: 'active', systemSeeded: false }
  });

const ensureCity = async (tenantId, city) => {
  const normalized = city && city.toLowerCase() !== 'remote' ? city : 'Remote';
  return prisma.hireCity.upsert({
    where: { tenantId_city_state: { tenantId, city: normalized, state: normalized === 'Remote' ? 'Remote' : 'Tracker Import' } },
    update: { status: 'active' },
    create: { tenantId, city: normalized, state: normalized === 'Remote' ? 'Remote' : 'Tracker Import', status: 'active' }
  });
};

const findNotice = async (tenantId, value) => {
  const text = String(value ?? '').toLowerCase();
  const label = text.includes('immediate') ? 'Immediate'
    : text.includes('7') ? '7 Days'
      : text.includes('15') ? '15 Days'
        : text.includes('1 month') || text.includes('30') ? '1 Month'
          : 'Other';
  return prisma.hireNoticePeriod.findFirst({ where: { tenantId, label } });
};

const getRoundType = async (tenantId, round) => {
  const text = String(round ?? '').toLowerCase();
  const name = text.includes('l3') ? 'L3'
    : text.includes('l2') ? 'L2'
      : text.includes('l1') ? 'L1'
        : text.includes('client') ? 'Client Round'
          : 'Internal Screening';
  return prisma.hireRoundType.findFirst({ where: { tenantId, name } });
};

const ensureCandidate = async (tenantId, sample, ownerMembershipId) => {
  const phone = normalizePhone(sample.phone);
  const email = sample.email ? String(sample.email).trim().toLowerCase() : null;
  const city = await ensureCity(tenantId, sample.city || 'Mumbai');
  const notice = await findNotice(tenantId, sample.notice);
  const existing = await prisma.hireCandidate.findFirst({
    where: {
      tenantId,
      OR: [
        ...(phone ? [{ phone }] : []),
        ...(email ? [{ email }] : []),
        { fullName: sample.name }
      ]
    }
  });
  const data = {
    fullName: sample.name,
    phone,
    email,
    currentCityId: city.id,
    currentCtcMonthlyInr: parseMoneyMonthly(sample.current) ? new Prisma.Decimal(parseMoneyMonthly(sample.current)) : null,
    expectedCtcMonthlyInr: parseMoneyMonthly(sample.expected) ? new Prisma.Decimal(parseMoneyMonthly(sample.expected)) : null,
    totalExperienceYears: sample.total !== null && sample.total !== undefined ? new Prisma.Decimal(sample.total) : null,
    relevantExperienceYears: sample.relevant !== null && sample.relevant !== undefined ? new Prisma.Decimal(sample.relevant) : null,
    noticePeriodId: notice?.id ?? null,
    ownerMembershipId,
    isFlagged: ['Hold', 'No Show', 'Offboarded'].some((item) => String(sample.status).includes(item)),
    duplicateOverrideJustification: null
  };

  if (existing) {
    return prisma.hireCandidate.update({ where: { id: existing.id }, data });
  }

  return prisma.hireCandidate.create({ data: { tenantId, ...data } });
};

const main = async () => {
  const tenant = await prisma.tenant.findFirst({
    where: { OR: [{ subdomain: TENANT_SUBDOMAIN }, { slug: TENANT_SUBDOMAIN }] }
  });
  if (!tenant) throw new Error(`Tenant not found: ${TENANT_SUBDOMAIN}`);

  const owner = await prisma.membership.findFirst({
    where: { tenantId: tenant.id, user: { email: 'prasad.mhaismale@karuyaki.com' } },
    select: { id: true }
  }) ?? await prisma.membership.findFirst({
    where: { tenantId: tenant.id, status: 'active' },
    select: { id: true }
  });

  if (!owner) throw new Error('No active membership found for seed ownership');

  const sourceChannels = Object.fromEntries(
    (await prisma.hireSourceChannel.findMany({ where: { tenantId: tenant.id } }))
      .map((item) => [item.channel, item])
  );

  const roundTypes = await prisma.hireRoundType.findMany({ where: { tenantId: tenant.id } });
  if (roundTypes.length === 0 || Object.keys(sourceChannels).length === 0) {
    throw new Error('Run Hire master seed first before tracker sample seed');
  }

  const clients = new Map();
  for (const requirement of requirementSamples) {
    clients.set(requirement.client, await ensureClient(tenant.id, requirement.client));
    for (const skill of requirement.skills) await ensureSkill(tenant.id, skill);
  }

  const requisitions = new Map();
  for (const requirement of requirementSamples) {
    const clientBundle = clients.get(requirement.client);
    const skillRows = await Promise.all(requirement.skills.map((skill) => ensureSkill(tenant.id, skill)));
    const status = requirement.status;
    const req = await prisma.hireRequisition.upsert({
      where: { tenantId_requisitionCode: { tenantId: tenant.id, requisitionCode: requirement.code } },
      update: {
        clientId: clientBundle.client.id,
        positionTitle: requirement.title,
        status,
        holdReason: status === 'on_hold' ? 'Tracker sample status: Hold' : null,
        closedAt: status === 'closed' ? new Date() : null,
        targetJoiningDate: parseDate(requirement.targetJoiningDate),
        budgetOrRateMonthlyInr: parseMoneyMonthly(requirement.rateText) ? new Prisma.Decimal(parseMoneyMonthly(requirement.rateText)) : null
      },
      create: {
        tenantId: tenant.id,
        requisitionCode: requirement.code,
        hiringStream: 'external',
        clientId: clientBundle.client.id,
        positionTitle: requirement.title,
        experienceMinYears: new Prisma.Decimal(requirement.experience[0]),
        experienceMaxYears: new Prisma.Decimal(requirement.experience[1]),
        numberOfPositions: requirement.positions,
        targetJoiningDate: parseDate(requirement.targetJoiningDate),
        budgetOrRateMonthlyInr: parseMoneyMonthly(requirement.rateText) ? new Prisma.Decimal(parseMoneyMonthly(requirement.rateText)) : null,
        workModel: requirement.workModel,
        shift: requirement.shift,
        payrollRelationship: requirement.payrollRelationship,
        commercialModel: requirement.commercialModel,
        derivedEmployeeCategory: requirement.payrollRelationship === 'client_payroll' ? 'commission_placement' : 'contractor',
        clientLocationId: clientBundle.location.id,
        spocContactIds: [clientBundle.contact.id],
        accountOwnerMembershipId: owner.id,
        createdByMembershipId: owner.id,
        status,
        holdReason: status === 'on_hold' ? 'Tracker sample status: Hold' : null,
        closedAt: status === 'closed' ? new Date() : null
      }
    });

    await prisma.hireRequisitionSkill.deleteMany({ where: { tenantId: tenant.id, requisitionId: req.id } });
    if (skillRows.length > 0) {
      await prisma.hireRequisitionSkill.createMany({
        data: skillRows.map((skill) => ({ tenantId: tenant.id, requisitionId: req.id, skillId: skill.id })),
        skipDuplicates: true
      });
    }

    requisitions.set(requirement.code, req);
  }

  let candidateCount = 0;
  let linkCount = 0;
  let interviewCount = 0;
  for (const sample of candidateSamples) {
    const req = requisitions.get(sample.req);
    if (!req) continue;
    const candidate = await ensureCandidate(tenant.id, sample, owner.id);
    candidateCount += 1;
    const source = sourceChannelFor(sample.source);
    const sourceChannel = sourceChannels[source.channel] ?? sourceChannels['Internal TA'];
    const link = await prisma.hireCandidateRequisition.upsert({
      where: { tenantId_candidateId_requisitionId: { tenantId: tenant.id, candidateId: candidate.id, requisitionId: req.id } },
      update: {
        sourceChannelId: sourceChannel?.id ?? null,
        sourceSubValue: source.detail,
        status: statusFor(sample.status),
        resumeSharedToClientDate: parseDate(sample.resumeSharedOn),
        ownerMembershipId: owner.id,
        onHoldDueToRequirement: statusFor(sample.status) === 'on_hold'
      },
      create: {
        tenantId: tenant.id,
        candidateId: candidate.id,
        requisitionId: req.id,
        sourceChannelId: sourceChannel?.id ?? null,
        sourceSubValue: source.detail,
        status: statusFor(sample.status),
        applicationDate: parseDate(sample.resumeSharedOn) ?? new Date(),
        resumeSharedToClientDate: parseDate(sample.resumeSharedOn),
        ownerMembershipId: owner.id,
        onHoldDueToRequirement: statusFor(sample.status) === 'on_hold'
      }
    });
    linkCount += 1;

    const existingScreening = await prisma.hireScreening.findFirst({
      where: { tenantId: tenant.id, candidateRequisitionId: link.id }
    });
    const screeningData = {
      score: screeningOutcomeFor(sample.status) === 'rejected' ? 2 : 3,
      outcome: screeningOutcomeFor(sample.status),
      skillFit: screeningOutcomeFor(sample.status) === 'rejected' ? 'concern' : 'fit',
      locationFit: sample.city && sample.city.toLowerCase() !== 'remote' ? 'fit' : 'unknown',
      shiftFit: 'unknown',
      remarks: [sample.comments, sample.clientFeedback ? `Client feedback: ${sample.clientFeedback}` : null]
        .filter(Boolean)
        .join(' | ')
    };
    if (existingScreening) {
      await prisma.hireScreening.update({ where: { id: existingScreening.id }, data: screeningData });
    } else {
      await prisma.hireScreening.create({
        data: {
          tenantId: tenant.id,
          candidateRequisitionId: link.id,
          screenedByMembershipId: owner.id,
          ...screeningData
        }
      });
    }

    const requirement = requirementSamples.find((item) => item.code === sample.req);
    const clientBundle = requirement ? clients.get(requirement.client) : null;
    const submittedAt = parseDate(sample.resumeSharedOn) ?? parseDate(sample.interviewDate) ?? parseDate(sample.joiningDate) ?? new Date();
    const submissionData = {
      submittedAt,
      submittedByMembershipId: owner.id,
      clientContactId: clientBundle?.contact.id ?? null,
      externalPortalSubmitted: ['Indeed', 'ODA'].includes(sample.source),
      externalPortalReference: ['Indeed', 'ODA'].includes(sample.source) ? sample.source : null,
      externalPortalSubmittedAt: ['Indeed', 'ODA'].includes(sample.source) ? submittedAt : null,
      fourthDayFollowUpAt: addDays(submittedAt, 4),
      eighthDayFollowUpAt: addDays(submittedAt, 8),
      nextFollowUpAt: submissionStatusFor(sample.status) === 'awaiting_feedback' ? addDays(submittedAt, 4) : null,
      clientFeedback: sample.clientFeedback ?? null,
      clientFeedbackAt: parseDate(sample.clientFeedbackDate),
      candidateFeedback: sample.comments ?? null,
      candidateFeedbackAt: parseDate(sample.interviewDate),
      status: submissionStatusFor(sample.status),
      remarks: sample.comments ?? null
    };
    const existingSubmission = await prisma.hireCandidateSubmission.findFirst({
      where: { tenantId: tenant.id, candidateRequisitionId: link.id }
    });
    if (existingSubmission) {
      await prisma.hireCandidateSubmission.update({ where: { id: existingSubmission.id }, data: submissionData });
    } else {
      await prisma.hireCandidateSubmission.create({
        data: {
          tenantId: tenant.id,
          candidateRequisitionId: link.id,
          ...submissionData
        }
      });
    }

    if (sample.round || sample.interviewDate) {
      const roundType = await getRoundType(tenant.id, sample.round);
      const existingRound = await prisma.hireInterviewRound.findFirst({
        where: { tenantId: tenant.id, candidateRequisitionId: link.id, sequence: 1 }
      });
      const roundData = {
        roundTypeId: roundType?.id ?? roundTypes[0].id,
        conductor: String(sample.round ?? '').toLowerCase().includes('client') ? 'client' : 'internal',
        scheduledAt: parseDate(sample.interviewDate),
        status: interviewStatusFor(sample.status),
        panelOrClientFeedback: sample.comments,
        clientFeedbackDate: parseDate(sample.clientFeedbackDate)
      };
      if (existingRound) {
        await prisma.hireInterviewRound.update({ where: { id: existingRound.id }, data: roundData });
      } else {
        await prisma.hireInterviewRound.create({
          data: {
            tenantId: tenant.id,
            candidateRequisitionId: link.id,
            sequence: 1,
            scheduledByMembershipId: owner.id,
            ...roundData
          }
        });
      }
      interviewCount += 1;
    }
  }

  console.log(JSON.stringify({
    tenant: tenant.subdomain,
    requirements: requisitions.size,
    candidates: candidateCount,
    links: linkCount,
    interviews: interviewCount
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
