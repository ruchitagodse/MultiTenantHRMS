import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const TENANT_SUBDOMAIN = 'karuyaki';

const addDays = (date, days) => {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
};

async function main() {
  console.log(`=== STARTING CLEAN & REALISTIC SEED FOR SUBDOMAIN: ${TENANT_SUBDOMAIN} ===\n`);

  // 1. Resolve Tenant & Administrator/Member Owner
  const tenant = await prisma.tenant.findUnique({
    where: { subdomain: TENANT_SUBDOMAIN }
  });

  if (!tenant) {
    throw new Error(`Tenant with subdomain ${TENANT_SUBDOMAIN} not found!`);
  }

  const tenantId = tenant.id;

  // Find Ruchita's membership to assign as creator/owner
  const member = await prisma.membership.findFirst({
    where: {
      tenantId,
      user: { email: 'ruchita.godse@ujustbe.com' }
    }
  });

  if (!member) {
    throw new Error(`Ruchita Godse membership not found in tenant ${TENANT_SUBDOMAIN}!`);
  }

  // 2. Clear transactional test data (Tenant-scoped)
  console.log('Clearing old transactional Hire tables...');
  await prisma.hireActivityEvent.deleteMany({ where: { tenantId } });
  await prisma.hirePayment.deleteMany({ where: { tenantId } });
  await prisma.hireInvoiceLine.deleteMany({ where: { tenantId } });
  await prisma.hireInvoice.deleteMany({ where: { tenantId } });
  await prisma.hireFeeEvent.deleteMany({ where: { tenantId } });
  await prisma.hireConversionEvent.deleteMany({ where: { tenantId } });
  await prisma.hireOffboarding.deleteMany({ where: { tenantId } });
  await prisma.hireContractTerm.deleteMany({ where: { tenantId } });
  await prisma.hireContract.deleteMany({ where: { tenantId } });
  await prisma.hirePlacement.deleteMany({ where: { tenantId } });
  await prisma.hireJoining.deleteMany({ where: { tenantId } });
  await prisma.hirePrejoining.deleteMany({ where: { tenantId } });
  await prisma.hireOnboardingCompletion.deleteMany({ where: { tenantId } });
  await prisma.hireOnboardingDocument.deleteMany({ where: { tenantId } });
  await prisma.hireOnboardingCase.deleteMany({ where: { tenantId } });
  await prisma.hireOffer.deleteMany({ where: { tenantId } });
  await prisma.hireSelection.deleteMany({ where: { tenantId } });
  await prisma.hireInterviewRound.deleteMany({ where: { tenantId } });
  await prisma.hireCandidateSubmission.deleteMany({ where: { tenantId } });
  await prisma.hireCandidateRequisition.deleteMany({ where: { tenantId } });
  await prisma.hireCandidateSkill.deleteMany({ where: { tenantId } });
  await prisma.hireCandidate.deleteMany({ where: { tenantId } });
  await prisma.hireRequisitionSkill.deleteMany({ where: { tenantId } });
  await prisma.hireRequisitionRound.deleteMany({ where: { tenantId } });
  await prisma.hireRequisition.deleteMany({ where: { tenantId } });
  await prisma.hireRequirementApproval.deleteMany({ where: { tenantId } });
  await prisma.hireRequirement.deleteMany({ where: { tenantId } });
  await prisma.hireClientContact.deleteMany({ where: { tenantId } });
  await prisma.hireClientLocation.deleteMany({ where: { tenantId } });
  await prisma.hireClientBillingConfig.deleteMany({ where: { tenantId } });
  await prisma.hireClientRoundConfig.deleteMany({ where: { tenantId } });
  await prisma.hireClient.deleteMany({ where: { tenantId } });

  console.log('✅ Clean up completed.\n');

  // 3. Retrieve master configurations
  const roundTypes = await prisma.hireRoundType.findMany({ where: { tenantId } });
  const interviewModes = await prisma.hireInterviewMode.findMany({ where: { tenantId } });
  const designationList = await prisma.hireDesignation.findMany({ where: { tenantId } });
  const skillList = await prisma.hireSkill.findMany({ where: { tenantId } });
  const cities = await prisma.hireCity.findMany({ where: { tenantId } });

  if (roundTypes.length === 0 || interviewModes.length === 0 || designationList.length === 0 || skillList.length === 0 || cities.length === 0) {
    throw new Error('Master configs are missing from this tenant! Run master seeding first.');
  }

  // 4. Seed Realistic Clients
  console.log('Seeding realistic clients...');
  const clientsData = [
    { name: 'Tata Consultancy Services (TCS)', key: 'TCS', industry: 'IT Services' },
    { name: 'Razorpay Software Pvt. Ltd.', key: 'RZP', industry: 'Fintech & Payments' },
    { name: 'Zomato Media Pvt. Ltd.', key: 'ZOM', industry: 'Foodtech & Logistics' }
  ];

  const clients = [];
  for (const c of clientsData) {
    const client = await prisma.hireClient.create({
      data: {
        tenantId,
        name: c.name,
        code: c.key,
        status: 'active',
        billingConfig: {
          create: {
            tenantId,
            defaultCommercialModel: c.key === 'RZP' ? 'contract_margin' : 'commission_placement',
            paymentTermsDays: 30,
            defaultRateBasis: 'percentage',
            defaultRateValue: c.key === 'RZP' ? 15.00 : 8.33
          }
        },
        locations: {
          create: {
            tenantId,
            label: 'Corporate Office',
            cityId: cities[0].id,
            address: `Block A, ${c.name} Tech Park`
          }
        },
        contacts: {
          create: {
            tenantId,
            name: `${c.key} Account Manager`,
            email: `hr@${c.key.toLowerCase()}.com`,
            phone: '+919988776655',
            roleTitle: 'Talent Acquisition Director',
            isPrimary: true
          }
        }
      },
      include: {
        contacts: true
      }
    });
    clients.push(client);
  }
  console.log(`✅ Seeded ${clients.length} clients.`);

  // 5. Seed Realistic Requisitions
  console.log('Seeding realistic requisitions...');
  const requisitionsData = [
    {
      code: 'REQ-2026-TCS-001',
      title: 'Senior Frontend Engineer (React/Next.js)',
      clientId: clients[0].id,
      positions: 2,
      model: 'commission_placement',
      payroll: 'client_payroll',
      budget: '18,00,000 INR per annum'
    },
    {
      code: 'REQ-2026-RZP-002',
      title: 'Full Stack Developer (Node.js/AWS)',
      clientId: clients[1].id,
      positions: 1,
      model: 'contract_margin',
      payroll: 'agency_payroll_at_client',
      budget: '1,20,000 INR per month billing'
    },
    {
      code: 'REQ-2026-ZOM-003',
      title: 'Technical Product Manager',
      clientId: clients[2].id,
      positions: 1,
      model: 'commission_placement',
      payroll: 'client_payroll',
      budget: '25,00,000 INR per annum'
    }
  ];

  const requisitions = [];
  for (const r of requisitionsData) {
    const requisition = await prisma.hireRequisition.create({
      data: {
        tenantId,
        requisitionCode: r.code,
        clientId: r.clientId,
        positionTitle: r.title,
        numberOfPositions: r.positions,
        commercialModel: r.model,
        payrollRelationship: r.payroll,
        hiringStream: 'external',
        derivedEmployeeCategory: r.model === 'contract_margin' ? 'contractor' : 'commission_placement',
        status: 'open',
        createdByMembershipId: member.id,
        accountOwnerMembershipId: member.id,
        commercialNotes: `Budget details: ${r.budget}`,
        targetJoiningDate: addDays(new Date(), 45),
        experienceMinYears: 4,
        experienceMaxYears: 8,
        skills: {
          create: {
            tenantId,
            skillId: skillList[0].id
          }
        },
        rounds: {
          create: roundTypes.map((rt, idx) => ({
            tenantId,
            roundTypeId: rt.id,
            sequence: idx + 1,
            conductor: idx >= 3 ? 'client' : 'internal'
          }))
        }
      }
    });
    requisitions.push(requisition);
  }
  console.log(`✅ Seeded ${requisitions.length} requisitions.`);

  // 6. Seed Realistic Candidates and Pipeline Links
  console.log('Seeding realistic candidates and pipeline states...');
  const candidatesData = [
    { name: 'Anjali Sharma', email: 'anjali.sharma.test@gmail.com', reqIdx: 0, status: 'offer' },
    { name: 'Vikram Malhotra', email: 'vikram.malhotra.test@gmail.com', reqIdx: 1, status: 'joined' },
    { name: 'Rohan Deshmukh', email: 'rohan.deshmukh.test@gmail.com', reqIdx: 2, status: 'in_interview' },
    { name: 'Priya Goel', email: 'priya.goel.test@gmail.com', reqIdx: 0, status: 'screening' }
  ];

  for (const c of candidatesData) {
    const candidate = await prisma.hireCandidate.create({
      data: {
        tenantId,
        fullName: c.name,
        email: c.email,
        phone: '+919876543210',
        currentCityId: cities[0].id,
        totalExperienceYears: 5.0,
        relevantExperienceYears: 4.0,
        positionTitle: c.name.includes('Anjali') || c.name.includes('Priya') ? 'Senior Frontend Engineer' : c.name.includes('Vikram') ? 'Full Stack Developer' : 'Technical Product Manager',
        currentCtcMonthlyInr: 100000.0,
        expectedCtcMonthlyInr: 130000.0,
        ownerMembershipId: member.id,
        createdByMembershipId: member.id,
        remarks: 'Matches core requisition skills.',
        skills: {
          create: {
            tenantId,
            skillId: skillList[0].id,
            isPrimary: true
          }
        }
      }
    });

    const req = requisitions[c.reqIdx];
    const link = await prisma.hireCandidateRequisition.create({
      data: {
        tenantId,
        candidateId: candidate.id,
        requisitionId: req.id,
        status: c.status
      }
    });

    // Seed Submission Record
    const sub = await prisma.hireCandidateSubmission.create({
      data: {
        tenantId,
        candidateRequisitionId: link.id,
        submittedAt: addDays(new Date(), -15),
        submittedByMembershipId: member.id,
        clientContactId: clients[c.reqIdx].contacts[0]?.id ?? null,
        status: 'submitted_to_client',
        remarks: `Profile shared with ${clients[c.reqIdx].name} team. High recommendation.`
      }
    });

    // Seed Interview Round for Rohan
    if (c.status === 'in_interview') {
      await prisma.hireInterviewRound.create({
        data: {
          tenantId,
          candidateRequisitionId: link.id,
          sequence: 1,
          roundTypeId: roundTypes[0].id,
          conductor: 'internal',
          scheduledByMembershipId: member.id,
          scheduledAt: addDays(new Date(), 2),
          status: 'scheduled',
          panelOrClientFeedback: 'First round technical review'
        }
      });
    }

    // Seed Selection and Offer for Anjali (Offer Accepted)
    if (c.status === 'offer' || c.status === 'joined') {
      const selection = await prisma.hireSelection.create({
        data: {
          tenantId,
          candidateRequisitionId: link.id,
          decision: 'approved',
          decisionRemarks: 'All rounds cleared with outstanding feedback.',
          approvedAt: addDays(new Date(), -10),
          approvedByMembershipId: member.id,
          recommendedAt: addDays(new Date(), -12),
          recommendedByMembershipId: member.id
        }
      });

      const offer = await prisma.hireOffer.create({
        data: {
          tenantId,
          candidateRequisitionId: link.id,
          version: 1,
          candidateCompMonthlyInr: c.reqIdx === 1 ? 120000 : 150000,
          candidateAnnualCtcInr: c.reqIdx === 1 ? 1440000 : 1800000,
          clientBillingRateMonthlyInr: c.reqIdx === 1 ? 150000 : null,
          joiningDate: addDays(new Date(), -5),
          expiryAt: addDays(new Date(), 2),
          status: 'accepted',
          releaseRemarks: 'Released standard offer package.',
          createdByMembershipId: member.id,
          approvedByMembershipId: member.id,
          approvedAt: addDays(new Date(), -8),
          releasedAt: addDays(new Date(), -8),
          releasedByMembershipId: member.id,
          respondedAt: addDays(new Date(), -5),
          respondedByMembershipId: member.id
        }
      });

      const ob = await prisma.hireOnboardingCase.create({
        data: {
          tenantId,
          candidateRequisitionId: link.id,
          offerId: offer.id,
          employeeCategory: c.reqIdx === 1 ? 'contractor' : 'commission_placement',
          track: 'full',
          overallStatus: c.status === 'joined' ? 'joined' : 'pre_joining',
          prejoining: {
            create: {
              tenantId,
              confirmedJoiningDate: addDays(new Date(), -5),
              status: c.status === 'joined' ? 'ready_to_join' : 'initiated'
            }
          }
        }
      });

      if (c.status === 'joined') {
        const joining = await prisma.hireJoining.create({
          data: {
            tenantId,
            onboardingCaseId: ob.id,
            joiningDate: addDays(new Date(), -5),
            status: 'joined'
          }
        });

        // For Vikram (Contract/Margin), seed an active Placement and Contract!
        if (req.commercialModel === 'contract_margin') {
          // Find or create a matching Org Employee
          let user = await prisma.user.findUnique({
            where: { email: c.email }
          });
          if (!user) {
            user = await prisma.user.create({
              data: {
                email: c.email,
                displayName: c.name,
                firebaseUid: `fb-${candidate.id}`
              }
            });
          }

          let empMember = await prisma.membership.findFirst({
            where: {
              tenantId,
              userId: user.id
            }
          });
          if (!empMember) {
            empMember = await prisma.membership.create({
              data: {
                tenantId,
                userId: user.id,
                role: 'employee',
                status: 'active'
              }
            });
          }

          let employee = await prisma.employee.findFirst({
            where: {
              tenantId,
              email: c.email
            }
          });
          if (employee) {
            // Delete old placement/contracts if they somehow exist or linked to this employee
            await prisma.hireContract.deleteMany({ where: { employeeId: employee.id } });
            await prisma.hirePlacement.deleteMany({ where: { employeeId: employee.id } });
            await prisma.employee.delete({ where: { id: employee.id } });
          }

          employee = await prisma.employee.create({
            data: {
              tenantId,
              membershipId: empMember.id,
              displayName: c.name,
              email: c.email,
              employeeCode: 'EMP-REAL-001',
              firstName: c.name.split(' ')[0],
              lastName: c.name.split(' ')[1] || '',
              employmentType: 'full_time',
              employeeStatus: 'active',
              employmentStatus: 'active',
              joinDate: addDays(new Date(), -5)
            }
          });

          const placement = await prisma.hirePlacement.create({
            data: {
              tenantId,
              offerId: offer.id,
              candidateRequisitionId: link.id,
              clientId: req.clientId,
              employeeId: employee.id,
              status: 'active',
              placementType: req.commercialModel,
              payrollRelationship: req.payrollRelationship,
              placementDate: addDays(new Date(), -5)
            }
          });

          const contract = await prisma.hireContract.create({
            data: {
              tenantId,
              placementId: placement.id,
              employeeId: employee.id,
              clientId: req.clientId,
              status: 'active',
              clientBillingRateMonthlyInr: 150000,
              candidateCostMonthlyInr: 110000,
              terms: {
                create: {
                  tenantId,
                  version: 1,
                  startDate: addDays(new Date(), -5),
                  endDate: addDays(new Date(), 360),
                  clientBillingRateMonthlyInr: 150000,
                  candidateCostMonthlyInr: 110000,
                  isCurrent: true
                }
              }
            }
          });

          const createdTerm = await prisma.hireContractTerm.findFirst({
            where: { tenantId, contractId: contract.id }
          });
          if (createdTerm) {
            await prisma.hireContract.update({
              where: { id: contract.id },
              data: { currentTermId: createdTerm.id }
            });
          }

          // 7. Seed Financial Event, Invoice & Payment for contract
          let feeType = await prisma.hireFeeType.findFirst({
            where: { tenantId }
          });
          if (!feeType) {
            feeType = await prisma.hireFeeType.create({
              data: {
                tenantId,
                name: 'Standard Placement Margin',
                code: 'CONTRACT_MARGIN',
                description: 'Standard client contractor margin billing'
              }
            });
          }

          const feeEvent = await prisma.hireFeeEvent.create({
            data: {
              tenantId,
              feeTypeId: feeType.id,
              clientId: req.clientId,
              placementId: placement.id,
              contractId: contract.id,
              sourceTrigger: 'billing_cycle',
              periodStart: addDays(new Date(), -5),
              periodEnd: addDays(new Date(), -1),
              basis: 'margin',
              computedAmountInr: 40000.00,
              status: 'invoiced',
              idempotencyKey: `fee-event-real-${placement.id}`
            }
          });

          let paymentMode = await prisma.hirePaymentMode.findFirst({
            where: { tenantId }
          });
          if (!paymentMode) {
            paymentMode = await prisma.hirePaymentMode.create({
              data: {
                tenantId,
                mode: 'Bank Transfer',
                status: 'active',
                systemSeeded: true
              }
            });
          }

          const invoice = await prisma.hireInvoice.create({
            data: {
              tenantId,
              clientId: req.clientId,
              invoiceNumber: 'INV-2026-0001',
              invoiceDate: new Date(),
              dueDate: addDays(new Date(), 25),
              subtotalInr: 150000.00,
              gstSplitKind: 'igst',
              igstInr: 27000.00,
              totalInr: 177000.00,
              balanceInr: 0.00,
              status: 'paid',
              pdfRef: `tenants/${tenantId}/hire/invoices/INV-2026-0001.pdf`,
              createdByMembershipId: member.id,
              approvedByMembershipId: member.id,
              dispatchedAt: new Date(),
              lines: {
                create: {
                  tenantId,
                  feeEventId: feeEvent.id,
                  description: 'Contract placement billing margin for Vikram Malhotra - Period Sep 2026',
                  amountInr: 150000.00
                }
              }
            }
          });

          await prisma.hirePayment.create({
            data: {
              tenantId,
              invoiceId: invoice.id,
              paymentModeId: paymentMode.id,
              amountInr: 177000.00,
              paymentDate: new Date(),
              reference: 'TXN-REAL-999',
              recordedByMembershipId: member.id
            }
          });
        }
      }
    }
  }

  console.log('\n======================================================');
  console.log('✅ CLEAN & REALISTIC HIRE TRACKER DATA SEEDED SUCCESSFULLY!');
  console.log('======================================================');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
