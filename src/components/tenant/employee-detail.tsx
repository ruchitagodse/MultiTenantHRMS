'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { EmployeeAssetsTab } from '@/components/tenant/employee-assets-tab';
import { ExitSettlementWorkspace } from '@/components/tenant/exit-settlement-workspace';
import { ExitDocumentsWorkspace } from '@/components/tenant/exit-documents-workspace';
import { buildEmployeeLeaveBalanceSummaryRows } from '@/components/tenant/leave/employee-leave-balance-summary';
import { InternationalPhoneInput } from '@/components/shared/international-phone-input';
import { FormattedDateInput } from '@/components/shared/formatted-date-input';
import { LeaveImportPanel } from '@/components/tenant/leave/leave-import-panel';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import {
  getInitialTimezoneOptions,
  getTimezoneOptions,
  mergeTimezoneOptions,
  normalizeTimezone
} from '@/shared/config/timezones';
import { formatDisplayDate } from '@/shared/config/date-display';
import {
  DOCUMENT_UPLOAD_ACCEPT,
  DOCUMENT_UPLOAD_ALLOWED_TYPES_LABEL,
  DOCUMENT_UPLOAD_MAX_SIZE_LABEL,
  getDocumentUploadValidationError
} from '@/shared/documents/document-upload-policy';
import {
  createEmptyPhoneInputValue,
  normalizeInternationalPhoneInput,
  parseStoredPhoneNumber,
  type InternationalPhoneInputValue
} from '@/shared/phone-number';
import { EmployeePhotoUploader } from '@/components/shared/employee-photo-uploader';
import {
  GeneratedPayslipDocument,
  type GeneratedPayslipLine,
  type GeneratedPayslipProfile
} from '@/components/shared/generated-payslip-document';

type DepartmentOption = {
  id: string;
  name: string;
  code: string | null;
  status: 'active' | 'archived';
};

type OfficeOption = {
  id: string;
  name: string;
  country: string;
  timezone: string;
  status: 'active' | 'archived';
};

type JobTitleOption = {
  id: string;
  title: string;
  description: string | null;
  status: 'active' | 'archived';
};

type EmployeeBandOption = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  status: 'active' | 'archived';
};

type EmploymentType = 'full_time' | 'part_time' | 'temporary' | 'contractual' | 'inter';

type EmploymentTypeOption = {
  value: EmploymentType;
  label: string;
};

const EMPLOYMENT_TYPE_OPTIONS: EmploymentTypeOption[] = [
  { value: 'full_time', label: 'Full-Time' },
  { value: 'part_time', label: 'Part-Time' },
  { value: 'temporary', label: 'Temporary' },
  { value: 'contractual', label: 'Contractual' },
  { value: 'inter', label: 'Inter' }
];

const SALUTATION_OPTIONS: Array<{ value: Exclude<EmployeeNamePrefix, null>; label: string }> = [
  { value: 'mr', label: 'Mr.' },
  { value: 'ms', label: 'Ms.' },
  { value: 'mrs', label: 'Mrs.' },
  { value: 'mx', label: 'Mx.' },
  { value: 'dr', label: 'Dr.' },
  { value: 'prof', label: 'Prof.' }
];

const LEGACY_SALUTATION_OPTIONS: Array<{
  value: Extract<EmployeeNamePrefix, 'master' | 'miss'>;
  label: string;
}> = [
  { value: 'master', label: 'Master' },
  { value: 'miss', label: 'Miss' }
];

const normalizeEmploymentOptions = (
  options: Partial<EmployeeEditorOptions> | null | undefined,
  currentEmployeeId?: string
): EmployeeEditorOptions => ({
  departments: options?.departments ?? [],
  offices: options?.offices ?? [],
  jobTitles: options?.jobTitles ?? [],
  employeeBands: options?.employeeBands ?? [],
  managers: (options?.managers ?? []).filter((manager) => manager.id !== currentEmployeeId),
  employmentTypes:
    options?.employmentTypes && options.employmentTypes.length > 0
      ? options.employmentTypes
      : EMPLOYMENT_TYPE_OPTIONS
});

type ManagerOption = {
  id: string;
  displayName: string;
  email: string;
};

type WorkScheduleOption = {
  id: string;
  name: string;
  timezone: string;
  status: 'active' | 'archived';
};

type EmployeeDocumentCategory = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  visibleToEmployeeByDefault: boolean;
  sortOrder: number;
};

type EmployeeDocument = {
  id: string;
  employeeId: string;
  tenantId: string;
  categoryId: string;
  title: string;
  fileName: string | null;
  fileUrl: string;
  mimeType: string | null;
  notes: string | null;
  visibleToEmployee: boolean;
  version: number;
  acknowledgementRequired: boolean;
  acknowledgementStatus: 'not_required' | 'pending' | 'acknowledged';
  acknowledgedAt: string | null;
  acknowledgements: Array<{ id: string; documentVersion: number; acknowledgedByMembershipId: string; statementSnapshot: string; acknowledgedAt: string }>;
  createdAt: string | Date;
  updatedAt: string | Date;
  archivedAt: string | Date | null;
  isArchived: boolean;
  category: EmployeeDocumentCategory;
  attachments: EmployeeDocumentAttachment[];
  events: EmployeeDocumentEvent[];
};

type EmployeeDocumentAttachment = {
  id: string;
  fileName: string | null;
  fileUrl: string;
  storagePath: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  sortOrder: number;
  createdAt: string | Date;
  updatedAt: string | Date;
};

type EmployeeDocumentEvent = {
  id: string;
  eventType: string;
  eventAt: string | Date;
  createdAt: string | Date;
  actorMembershipId: string;
  actorMembership: {
    id: string;
    role: string;
    status: string;
    user: {
      email: string;
      displayName: string;
    };
  };
  payload: Record<string, unknown> | null;
};

type EmployeePayslip = {
  id: string;
  payMonth: number;
  payYear: number;
  title: string;
  fileName: string | null;
  fileUrl: string;
  visibleToEmployee: boolean;
  createdAt: string | Date;
};

type GeneratedPayrollPayslip = {
  id: string;
  title: string;
  fileName: string | null;
  fileUrl: string | null;
  payMonth: number;
  payYear: number;
  periodLabel: string;
  startDate: string;
  endDate: string;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  grossEarnings: number;
  totalDeductions: number;
  netPay: number;
  payrollRun: {
    id: string;
    status: string;
    runType: string;
    createdAt: string;
  };
  attendanceSummaryJson: unknown;
  calculationSummaryJson: unknown;
};

type EmploymentStatus = 'active' | 'inactive' | 'resigned' | 'terminated' | 'absconding';
type EmployeeStatus =
  | 'active'
  | 'onboarding'
  | 'probation'
  | 'on_leave'
  | 'inactive'
  | 'resigned'
  | 'terminated'
  | 'absconding';
type EmployeeGender = 'male' | 'female' | 'transgender' | 'prefer_not_to_say' | null;
type EmployeeNamePrefix = 'mr' | 'ms' | 'mrs' | 'mx' | 'dr' | 'prof' | 'master' | 'miss' | null;

type ProfessionalReferenceFormData = {
  name?: string | null;
  contactNumber?: string | null;
  email?: string | null;
  designation?: string | null;
  organizationName?: string | null;
};

type GeneralTabData = {
  namePrefix: EmployeeNamePrefix;
  professionalReferences: ProfessionalReferenceFormData[];
  firstName: string | null;
  lastName: string | null;
  displayName: string;
  profilePhotoUrl: string | null;
  workEmail: string;
  personalEmail: string | null;
  phone: string | null;
  dateOfBirth: string | null;
  gender: EmployeeGender;
  timezone: string | null;
  currentAddress: AddressSectionData;
  commuteAddress: AddressSectionData;
  commuteSameAsCurrent: boolean;
};

type PersonalTabData = {
  professionalReferences: ProfessionalReferenceFormData[];
  parentGuardianName: string | null;
  parentGuardianPhone: string | null;
  parentGuardianDateOfBirth: string | null;
  secondParentGuardianName: string | null;
  secondParentGuardianPhone: string | null;
  secondParentGuardianDateOfBirth: string | null;
  maritalStatus: string | null;
  spouseName: string | null;
  spouseContactNumber: string | null;
  spouseDateOfBirth: string | null;
  marriageAnniversaryDate: string | null;
  bloodGroup: string | null;
};

type HealthTabData = {
  bloodGroup: string | null;
  medicalContactPersonName: string | null;
  emergencyMedicalContactNumber: string | null;
  medicalConditions: string | null;
  allergies: string | null;
  currentMedicationsOrSupplements: string | null;
  pastSurgeriesOrProcedures: string | null;
  mentalHealthHistory: string | null;
  immunizationStatus: string | null;
  tobaccoUse: string | null;
  tobaccoFrequencyType: string | null;
  alcoholUse: string | null;
  alcoholFrequencyQuantity: string | null;
  exerciseFrequency: string | null;
  exerciseRoutineDetails: string | null;
  wakeUpTime: string | null;
  sleepTime: string | null;
  medicalNotes: string | null;
};

type EmploymentTabData = {
  employeeCode: string | null;
  joinDate: string | null;
  tenureLabel: string | null;
  joiningCompanyName: string | null;
  employeeBandId: string | null;
  employeeBand: {
    id: string;
    code: string;
    name: string;
    status: 'active' | 'archived';
  } | null;
  designation: string | null;
  office: string | null;
  workMode: 'wfo' | 'wfh' | 'hybrid' | null;
  employmentType: EmploymentType;
  standardWorkingDays: number | null;
  plannedConfirmationDate: string | null;
  actualConfirmationDate: string | null;
  oneYearCompletionDate: string | null;
  oneYearSalaryRevisionDate: string | null;
  lineManagerName: string | null;
  department: {
    id: string;
    name: string;
  } | null;
  employeeStatus: EmployeeStatus;
};

type EmployeeBandHistoryItem = {
  id: string;
  tenantId: string;
  employeeId: string;
  employeeBandId: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  reason: string | null;
  changedByMembershipId: string | null;
  createdAt: string;
  updatedAt: string;
  employeeBand: {
    id: string;
    tenantId: string;
    code: string;
    name: string;
    description: string | null;
    status: 'active' | 'archived';
    minSalary: number | null;
    maxSalary: number | null;
    policyNotes: string | null;
    metadataJson: unknown;
    employeeCount?: number;
    createdAt: string | Date;
    updatedAt: string | Date;
  };
};

type LeaveBalanceSummary = {
  tenantId: string;
  employeeId: string;
  leaveYear: number;
  openingBalance: number;
  carryForward: number;
  accrued: number;
  reserved: number;
  consumed: number;
  released: number;
  correction: number;
  availablePaid: number;
  pendingReserved: number;
  approvedConsumed: number;
  loPDays: number;
  calculatedAt: string;
};

type LeaveBucketBalanceSummary = LeaveBalanceSummary & {
  bucketId: string;
  bucketCode: string;
  bucketName: string;
};

type LeaveLedgerEntry = {
  id: string;
  tenantId: string;
  employeeId: string;
  leaveYear: number;
  bucketId: string | null;
  bucketName: string | null;
  bucketCode: string | null;
  bucketCreditFrequency: 'none' | 'monthly' | 'quarterly' | 'yearly' | null;
  bucketCreditTiming: 'period_start' | 'period_end' | null;
  entryType: 'opening_balance' | 'carry_forward' | 'accrual' | 'reserve' | 'consume' | 'release' | 'correction';
  amount: number;
  paidDays: number;
  lopDays: number;
  requestId: string | null;
  requestLeaveType: string | null;
  requestStartDate: string | null;
  requestEndDate: string | null;
  requestHalfDayPlacement: 'none' | 'start' | 'end' | null;
  accrualMonthKey: string | null;
  accrualPeriodLabel: string | null;
  accrualPeriodStart: string | null;
  accrualPeriodEnd: string | null;
  accrualCreditedOn: string | null;
  reason: string | null;
  createdAt: string;
};

type LeaveAccrualRun = {
  id: string;
  tenantId: string;
  employeeId: string;
  leaveYear: number;
  bucketId: string | null;
  bucketName: string | null;
  bucketCode: string | null;
  bucketCreditFrequency: 'none' | 'monthly' | 'quarterly' | 'yearly' | null;
  bucketCreditTiming: 'period_start' | 'period_end' | null;
  accrualMonthKey: string;
  amount: number;
  status: string;
  accrualPeriodLabel: string | null;
  accrualPeriodStart: string | null;
  accrualPeriodEnd: string | null;
  accrualCreditedOn: string | null;
  createdAt: string;
};

type EmployeeLeaveTabData = {
  employee: {
    id: string;
    displayName: string;
    joinDate: string | null;
    plannedConfirmationDate: string | null;
    actualConfirmationDate: string | null;
    employeeStatus: EmployeeStatus;
  };
  balance: LeaveBalanceSummary;
  bucketBalances: LeaveBucketBalanceSummary[];
  ledgerEntries: LeaveLedgerEntry[];
  accrualRuns: LeaveAccrualRun[];
};

type LeaveOpeningBalanceForm = {
  bucketId: string;
  openingBalance: string;
  reason: string;
};

type LeaveManualAdjustmentForm = {
  action: 'add' | 'reduce';
  bucketId: string;
  quantity: string;
  reason: string;
};

type ComplianceTabData = {
  panNumber: string | null;
  aadhaarNumber: string | null;
  uanNumber: string | null;
  esicNumber: string | null;
  epsAccountNumber: string | null;
};

type BankingTabData = {
  bankName: string | null;
  bankIfscCode: string | null;
  bankAccountNumber: string | null;
  accountHolderName: string | null;
  bankBranch: string | null;
  cancelledChequeFileName: string | null;
  cancelledChequeFileUrl: string | null;
  cancelledChequeStoragePath: string | null;
  cancelledChequeMimeType: string | null;
  cancelledChequeFileSizeBytes: number | null;
};

type ExitTabData = {
  employmentStatus: EmploymentStatus;
  resignationDate: string | null;
  lastWorkingDay: string | null;
  fullAndFinalSettlementDate: string | null;
  experienceLetterSerialNumber: string | null;
  relievingLetterSerialNumber: string | null;
};

type LinkedExitCase = {
  id: string;
  exitReason: string;
  status: string;
  confirmedLastWorkingDay: string | null;
  ownerName: string | null;
};

type SettingsTabData = {
  loginAccessEnabled: boolean;
  accountState: 'activated' | 'need_invitation' | 'disabled';
  accountStateLabel: string;
  loginEmail: string | null;
  loginRole: 'tenant_admin' | 'employee' | 'platform_admin' | null;
  loginRoleLabel: string | null;
  allowPasswordLogin: boolean;
  allowGoogleLogin: boolean;
  allowMicrosoftLogin: boolean;
  timezone: string | null;
};

type ResolvedWorkSchedule = {
  source: 'employee' | 'department' | 'office' | 'tenant';
  sourceLabel: string;
  assignmentId: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  workSchedule: {
    id: string;
    name: string;
    timezone: string;
    saturdayPattern: string;
    totalWeeklyHoursLabel: string;
  };
} | null;

type EmployeeEditorOptions = {
  departments: DepartmentOption[];
  offices: OfficeOption[];
  jobTitles: JobTitleOption[];
  employeeBands: EmployeeBandOption[];
  managers: ManagerOption[];
  employmentTypes: EmploymentTypeOption[];
};

type EmployeeRejoinHistoryItem = {
  id: string;
  displayName: string;
  email: string;
  employeeCode: string | null;
  employeeStatus: EmployeeStatus;
  employmentStatus: EmploymentStatus;
  joinDate: string | null;
  archivedAt: string | null;
};

type EmployeeRejoinHistoryResponse = {
  employee: EmployeeRejoinHistoryItem | null;
  history: EmployeeRejoinHistoryItem[];
};

export type EmployeeDetailInitialData = {
  shell: {
    id: string;
    displayName: string;
    profilePhotoUrl: string | null;
  };
  general: GeneralTabData;
};

type EmployeeShellResponse = EmployeeDetailInitialData['shell'];

type EmployeeTabDataResponse = {
  shell: EmployeeShellResponse;
  general?: GeneralTabData;
  personal?: PersonalTabData;
  health?: HealthTabData;
  employment?: EmploymentTabData;
  currentEmployeeBand?: EmployeeBandHistoryItem | null;
  bandHistory?: EmployeeBandHistoryItem[];
  manager?: ManagerOption | null;
  compliance?: ComplianceTabData;
  banking?: BankingTabData;
  leave?: EmployeeLeaveTabData;
  exit?: ExitTabData;
  settings?: SettingsTabData;
  resolvedWorkSchedule?: ResolvedWorkSchedule;
  options?: EmployeeEditorOptions;
  generatedPayslips?: GeneratedPayrollPayslip[];
};

type PayrollSummaryLine = {
  componentId: string | null;
  componentName: string;
  componentCode: string;
  componentType: 'earning' | 'deduction';
  calculationMode: 'fixed' | 'formula' | 'input_based';
  plannedAmount: number;
  creditedAmount: number;
  amount: number;
};

type PayrollCalculationSummary = {
  reason?: string;
  company?: {
    name: string;
    logoUrl: string | null;
    officeAddressLines: string[];
  };
  assignment?: {
    id: string;
    salaryStructureId: string;
    salaryStructureName: string;
    monthlyGross: number;
    monthlyCtc: number | null;
  };
  lines?: PayrollSummaryLine[];
};

type PayrollAttendanceSummary = {
  employeeId?: string;
  employeeName?: string;
  employeeCode?: string | null;
  monthDays?: number;
  workingDays?: number;
  offDays?: number;
  payableDays?: number;
  lopDays?: number;
  paidLeaveDays?: number;
  presentDays?: number;
  absentDays?: number;
  holidayDays?: number;
  notes?: string;
};

const parsePayrollJson = (value: unknown): Record<string, unknown> | null => {
  if (!value) {
    return null;
  }

  if (typeof value === 'object') {
    return value as Record<string, unknown>;
  }

  if (typeof value !== 'string') {
    return null;
  }

  try {
    return JSON.parse(value) as Record<string, unknown>;
  } catch {
    return null;
  }
};

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const AADHAAR_REGEX = /^\d{4} \d{4} \d{4}$/;

const normalizePanNumberInput = (value: string) =>
  value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);

const formatAadhaarNumberInput = (value: string) =>
  value
    .replace(/\D/g, '')
    .slice(0, 12)
    .match(/.{1,4}/g)
    ?.join(' ') ?? '';

const formatFileSize = (size: number) => {
  if (size < 1024) {
    return String(size) + ' B';
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

type StructuredAddressParts = {
  streetName: string;
  landmark: string;
  city: string;
  district: string;
  state: string;
  postalCode: string;
  country: string;
};

type AddressSectionData = {
  streetName: string | null;
  landmark: string | null;
  city: string | null;
  district: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null;
};

const normalizeStructuredAddress = (
  value: AddressSectionData | null | undefined
): StructuredAddressParts => ({
  streetName: value?.streetName ?? '',
  landmark: value?.landmark ?? '',
  city: value?.city ?? '',
  district: value?.district ?? '',
  state: value?.state ?? '',
  postalCode: value?.postalCode ?? '',
  country: value?.country ?? ''
});

const createEmptyPhoneField = (): InternationalPhoneInputValue =>
  createEmptyPhoneInputValue();

const normalizePhoneField = (value: string | null | undefined): InternationalPhoneInputValue =>
  parseStoredPhoneNumber(value);

const createEmptyProfessionalReferenceForm = (): ProfessionalReferenceForm => ({
  name: '',
  contactNumber: createEmptyPhoneField(),
  email: '',
  designation: '',
  organizationName: ''
});

const normalizeProfessionalReferenceForm = (
  value: ProfessionalReferenceFormData
): ProfessionalReferenceForm => ({
  name: value.name ?? '',
  contactNumber: normalizePhoneField(value.contactNumber),
  email: value.email ?? '',
  designation: value.designation ?? '',
  organizationName: value.organizationName ?? ''
});

type AddressSectionForm = StructuredAddressParts;

type GeneralForm = {
  namePrefix: '' | Exclude<EmployeeNamePrefix, null>;
  professionalReferences: ProfessionalReferenceForm[];
  firstName: string;
  lastName: string;
  email: string;
  personalEmail: string;
  phone: InternationalPhoneInputValue;
  dateOfBirth: string;
  gender: '' | Exclude<EmployeeGender, null>;
  currentAddress: AddressSectionForm;
  commuteAddress: AddressSectionForm;
  commuteSameAsCurrent: boolean;
};

type EmploymentForm = {
  employeeCode: string;
  joinDate: string;
  joiningCompanyName: string;
  employeeBandId: string;
  bandEffectiveFrom: string;
  bandChangeReason: string;
  designation: string;
  departmentId: string;
  office: string;
  managerEmployeeId: string;
  lineManagerName: string;
  workMode: '' | 'wfo' | 'wfh' | 'hybrid';
  employmentType: '' | EmploymentType;
  standardWorkingDays: string;
  plannedConfirmationDate: string;
  actualConfirmationDate: string;
  oneYearCompletionDate: string;
  oneYearSalaryRevisionDate: string;
  employeeStatus: EmployeeStatus;
};

type PersonalForm = {
  professionalReferences: ProfessionalReferenceForm[];
  parentGuardianName: string;
  parentGuardianPhone: InternationalPhoneInputValue;
  parentGuardianDateOfBirth: string;
  secondParentGuardianName: string;
  secondParentGuardianPhone: InternationalPhoneInputValue;
  secondParentGuardianDateOfBirth: string;
  maritalStatus: string;
  spouseName: string;
  spouseContactNumber: InternationalPhoneInputValue;
  spouseDateOfBirth: string;
  marriageAnniversaryDate: string;
  bloodGroup: string;
  medicalContactPersonName: string;
  emergencyMedicalContactNumber: InternationalPhoneInputValue;
  medicalConditions: string;
  allergies: string;
  currentMedicationsOrSupplements: string;
  pastSurgeriesOrProcedures: string;
  mentalHealthHistory: string;
  immunizationStatus: string;
  tobaccoUse: string;
  tobaccoFrequencyType: string;
  alcoholUse: string;
  alcoholFrequencyQuantity: string;
  exerciseFrequency: string;
  exerciseRoutineDetails: string;
  wakeUpTime: string;
  sleepTime: string;
  medicalNotes: string;
};

type ProfessionalReferenceForm = {
  name: string;
  contactNumber: InternationalPhoneInputValue;
  email: string;
  designation: string;
  organizationName: string;
};

type ComplianceForm = {
  panNumber: string;
  aadhaarNumber: string;
  uanNumber: string;
  esicNumber: string;
  epsAccountNumber: string;
};

type BankingForm = {
  bankName: string;
  bankIfscCode: string;
  bankAccountNumber: string;
  accountHolderName: string;
  bankBranch: string;
};

type ExitForm = {
  employmentStatus: EmploymentStatus;
  resignationDate: string;
  lastWorkingDay: string;
  fullAndFinalSettlementDate: string;
  experienceLetterSerialNumber: string;
  relievingLetterSerialNumber: string;
};

type SettingsForm = {
  loginAccessEnabled: boolean;
  loginEmail: string;
  loginRole: 'tenant_admin' | 'employee' | 'platform_admin';
  allowPasswordLogin: boolean;
  allowGoogleLogin: boolean;
  allowMicrosoftLogin: boolean;
  loginPassword: string;
  timezone: string;
};

type ScheduleOverrideForm = {
    workScheduleId: string;
    effectiveFrom: string;
    effectiveTo: string;
};

type DocumentForm = {
  categoryId: string;
  title: string;
  notes: string;
  visibleToEmployee: boolean;
  acknowledgementRequired: boolean;
};

type DocumentDraftFile = {
  id: string;
  file: File;
};

type DocumentFormMode = 'create' | 'edit';

type PayrollAssignment = {
  id: string;
  salaryStructureId: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  monthlyGross: number;
  monthlyCtc: number | null;
  isActive: boolean;
  supersedesAssignmentId: string | null;
  bandSnapshot: PayrollBandSnapshot | null;
  recurringInputValues: Array<{
    id: string;
    salaryComponentId: string;
    amount: number;
    createdAt: string;
    updatedAt: string;
  }>;
  salaryStructure: {
    id: string;
    name: string;
    description: string | null;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
    components: Array<{
      id: string;
      amountOrPercent: number;
      valueMode: 'amount' | 'percent';
      sortOrder: number;
      salaryComponent: {
        id: string;
        name: string;
        code: string;
        componentType: 'earning' | 'deduction';
        calculationMode: 'fixed' | 'formula' | 'input_based';
        inputBehavior: 'per_payroll' | 'employee_recurring' | null;
        isTaxable: boolean;
        isProratable: boolean;
        isActive: boolean;
      };
    }>;
  } | null;
};

type PayrollBandSnapshot = {
  id: string;
  code: string;
  name: string;
  gradeCode: string | null;
  gradeName: string | null;
  minSalary: number | null;
  maxSalary: number | null;
};

type PayrollStructureOption = {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  components: Array<{
    id: string;
    amountOrPercent: number;
    valueMode: 'amount' | 'percent';
    sortOrder: number;
    salaryComponent: {
      id: string;
      name: string;
      code: string;
      componentType: 'earning' | 'deduction';
      calculationMode: 'fixed' | 'formula' | 'input_based';
      inputBehavior: 'per_payroll' | 'employee_recurring' | null;
      isTaxable: boolean;
      isProratable: boolean;
      isActive: boolean;
    };
  }>;
};

type PayrollAssignmentForm = {
  salaryStructureId: string;
  effectiveFrom: string;
  effectiveTo: string;
  monthlyGross: string;
  monthlyCtc: string;
  recurringInputValues: Record<string, string>;
};

type PayrollRevisionPayload = {
  effectiveEndMonth: string;
  salaryStructureId: string;
  employeeBandId: string | null;
  monthlyGross: number;
  monthlyCtc: number | null;
  recurringInputValues: Array<{
    salaryComponentId: string;
    amount: number;
  }>;
};

type PayrollRevisionForm = {
  salaryStructureId: string;
  employeeBandId: string;
  monthlyGross: string;
  monthlyCtc: string;
  recurringInputValues: Record<string, string>;
};

const getSalaryRevisionStartDate = (effectiveEndMonth: string) => {
  const match = /^(\d{4})-(\d{2})$/.exec(effectiveEndMonth);

  if (!match) {
    return '';
  }

  return new Date(Date.UTC(Number(match[1]), Number(match[2]), 1))
    .toISOString()
    .slice(0, 10);
};

type TabState = {
  loaded: boolean;
  loading: boolean;
  error: string | null;
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    cache: 'no-store',
    credentials: 'include',
    headers
  });
  const data = await parseApiErrorResponse(response);

  if (!response.ok) {
    throw new Error(data?.error?.message ?? 'Request failed');
  }

  return data as T;
};

const requestForm = async <T,>(input: RequestInfo, formData: FormData): Promise<T> => {
  const response = await fetch(input, {
    method: 'POST',
    body: formData,
    credentials: 'include'
  });
  const data = await parseApiErrorResponse(response);

  if (!response.ok) {
    throw new Error(data?.error?.message ?? 'Request failed');
  }

  return data as T;
};

const formatEmployeeAccessError = (message: string) => {
  if (message === 'Temporary password is required when password login is enabled') {
    return 'Enter a temporary password whenever Email and Password login is enabled.';
  }

  if (message === 'Select at least one login method when access is enabled') {
    return 'Choose at least one login method before saving access.';
  }

  return message;
};

const isValidEmailAddress = (value: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

type ApiErrorResponse = {
  error?: {
    message?: string;
  };
};

const parseApiErrorResponse = async (response: Response): Promise<ApiErrorResponse | null> => {
  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text) as ApiErrorResponse;
  } catch {
    return null;
  }
};

const tabs = [
  { value: 'general', label: 'General' },
  { value: 'personal', label: 'Personal' },
  { value: 'health', label: 'Health' },
  { value: 'employment', label: 'Employment' },
  { value: 'compliance', label: 'Compliance' },
  { value: 'banking', label: 'Banking' },
  { value: 'leave', label: 'Leave' },
  { value: 'documents', label: 'Documents' },
  { value: 'payroll', label: 'Payroll' },
  { value: 'exit', label: 'Exit' },
  { value: 'settings', label: 'Settings' },
  { value: 'scheduleOverride', label: 'Schedule Override' },
  { value: 'assets', label: 'Assets' }
] as const;

type EmployeeTab = (typeof tabs)[number]['value'];

const createDirtyFieldsState = (): Record<EmployeeTab, Set<string>> => ({
  general: new Set(),
  personal: new Set(),
  health: new Set(),
  employment: new Set(),
  compliance: new Set(),
  banking: new Set(),
  leave: new Set(),
  documents: new Set(),
  payroll: new Set(),
  exit: new Set(),
  settings: new Set(),
  scheduleOverride: new Set(),
  assets: new Set()
});

const generalAddressPayloadFields = [
  'currentAddressStreetName',
  'currentAddressLandmark',
  'currentAddressCity',
  'currentAddressDistrict',
  'currentAddressState',
  'currentAddressPostalCode',
  'currentAddressCountry',
  'commuteAddressStreetName',
  'commuteAddressLandmark',
  'commuteAddressCity',
  'commuteAddressDistrict',
  'commuteAddressState',
  'commuteAddressPostalCode',
  'commuteAddressCountry',
  'commuteAddressSameAsCurrent'
] as const;

type EditControlledTab =
  | 'general'
  | 'personal'
  | 'health'
  | 'employment'
  | 'compliance'
  | 'banking'
  | 'leave'
  | 'payroll'
  | 'exit'
  | 'settings'
  | 'scheduleOverride';

const createInitialEditState = (): Record<EditControlledTab, boolean> => ({
  general: false,
  personal: false,
  health: false,
  employment: false,
  compliance: false,
  banking: false,
  leave: false,
  payroll: false,
  exit: false,
  settings: false,
  scheduleOverride: false
});

type EmployeeDetailProps = {
  employeeId: string;
  initialData?: EmployeeDetailInitialData | null;
  initialTab?: EmployeeTab;
};

type PendingConfirmation = {
  title: string;
  message: string;
  confirmLabel?: string;
  confirmButtonClassName?: string;
  onConfirm: () => void;
};

const renderSavingOverlay = (saving: boolean, label: string) =>
  saving ? (
    <div className="absolute inset-0 z-10 flex items-center justify-center rounded-[1.25rem] bg-white/60 backdrop-blur-[1px]">
      <div className="flex items-center gap-2 rounded-full border border-[color:var(--border)] bg-white px-4 py-2 text-sm font-medium text-[color:var(--text-muted)] shadow-sm">
        <span
          className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[color:var(--brand)] border-r-transparent"
          aria-hidden="true"
        />
        {label}
      </div>
    </div>
  ) : null;

const renderEditModeActions = ({
  isEditing,
  saving,
  onStartEdit,
  onCancelEdit,
  canEdit = true
}: {
  isEditing: boolean;
  saving: boolean;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  canEdit?: boolean;
}) =>
  isEditing ? (
    <button
      type="button"
      onClick={onCancelEdit}
      disabled={saving}
      className="btn-secondary disabled:cursor-not-allowed disabled:opacity-60"
    >
      Cancel
    </button>
  ) : !canEdit ? (
    <button
      type="button"
      disabled
      className="btn-secondary cursor-not-allowed opacity-60"
    >
      History only
    </button>
  ) : (
    <button type="button" onClick={onStartEdit} className="btn-secondary">
      Edit
    </button>
  );

const getSectionInteractionClass = (saving: boolean, isEditing = true) => {
  if (saving) {
    return 'pointer-events-none opacity-45 transition-opacity duration-150';
  }

  return 'transition-opacity duration-150';
};

const renderReadOnlyOverlay = (isEditing: boolean, saving: boolean) =>
  !isEditing && !saving ? (
    <div
      aria-hidden="true"
      className="absolute inset-0 z-10 cursor-not-allowed rounded-[1.25rem] bg-transparent"
    />
  ) : null;

const renderTabFeedback = (error: string | null) =>
  error ? <p className="feedback-error">{error}</p> : null;

const EmployeeDetailTabSkeleton = ({ label }: { label: string }) => (
  <SectionCard
    title={label}
    description="Fetching only the data needed for this section."
  >
    <div className="relative overflow-hidden rounded-[1.25rem] border border-[color:var(--border)] bg-white">
      <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/55 backdrop-blur-[1px]">
        <div className="flex items-center gap-2 rounded-full border border-[color:var(--border)] bg-white px-4 py-2 text-sm font-medium text-[color:var(--text-muted)] shadow-sm">
          <span
            className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[color:var(--brand)] border-r-transparent"
            aria-hidden="true"
          />
          Loading {label.toLowerCase()}...
        </div>
      </div>

      <div
        aria-busy="true"
        aria-live="polite"
        className="animate-pulse space-y-4 p-6 opacity-60"
      >
        <div className="grid gap-4 md:grid-cols-2">
          <div className="h-12 rounded-2xl bg-slate-200/90" />
          <div className="h-12 rounded-2xl bg-slate-200/90" />
          <div className="h-12 rounded-2xl bg-slate-200/80" />
          <div className="h-12 rounded-2xl bg-slate-200/80" />
        </div>
        <div className="h-28 rounded-3xl bg-slate-200/75" />
        <div className="flex justify-start">
          <div className="h-11 w-36 rounded-full bg-slate-200/90" />
        </div>
      </div>
    </div>
  </SectionCard>
);

export function EmployeeDetail({
  employeeId,
  initialData,
  initialTab = 'general'
}: EmployeeDetailProps) {
  const initialGeneral = initialData?.general ?? null;
  const [employeeShell, setEmployeeShell] = useState<EmployeeShellResponse | null>(
    initialData?.shell ?? null
  );
  const [activeTab, setActiveTab] = useState<EmployeeTab>(initialTab);
  const initialTabLoadedRef = useRef(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [savingSection, setSavingSection] = useState<EmployeeTab | null>(null);
  const [profilePhotoDownloadPending, setProfilePhotoDownloadPending] = useState(false);
  const [pending, startTransition] = useTransition();
  const [timezoneOptions, setTimezoneOptions] = useState<string[]>(() =>
    getInitialTimezoneOptions()
  );
  const [employmentOptions, setEmploymentOptions] = useState<EmployeeEditorOptions>({
    departments: [],
    offices: [],
    jobTitles: [],
    employeeBands: [],
    managers: [],
    employmentTypes: EMPLOYMENT_TYPE_OPTIONS
  });
  const [currentEmployeeBand, setCurrentEmployeeBand] = useState<EmployeeBandHistoryItem | null>(null);
  const [employeeBandHistory, setEmployeeBandHistory] = useState<EmployeeBandHistoryItem[]>([]);
  const [editingTabs, setEditingTabs] = useState<Record<EditControlledTab, boolean>>(
    createInitialEditState
  );
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(
    null
  );
  const [rejoinHistory, setRejoinHistory] = useState<EmployeeRejoinHistoryItem[]>([]);
  const [rejoinHistoryLoading, setRejoinHistoryLoading] = useState(false);
  const [rejoinHistoryError, setRejoinHistoryError] = useState<string | null>(null);
  const [tabState, setTabState] = useState<Record<EmployeeTab, TabState>>({
    general: {
      loaded: Boolean(initialGeneral),
      loading: false,
      error: null
    },
    personal: { loaded: false, loading: false, error: null },
    health: { loaded: false, loading: false, error: null },
    employment: { loaded: false, loading: false, error: null },
    compliance: { loaded: false, loading: false, error: null },
    banking: { loaded: false, loading: false, error: null },
    leave: { loaded: false, loading: false, error: null },
    documents: { loaded: false, loading: false, error: null },
    payroll: { loaded: false, loading: false, error: null },
    exit: { loaded: false, loading: false, error: null },
    settings: { loaded: false, loading: false, error: null },
    scheduleOverride: { loaded: false, loading: false, error: null },
    assets: { loaded: false, loading: false, error: null }
  });
  const dirtyFieldsRef = useRef<Record<EmployeeTab, Set<string>>>(createDirtyFieldsState());

  const getDirtyFields = useCallback((tab: EmployeeTab) => {
    const current = dirtyFieldsRef.current;
    if (!current || typeof current !== 'object' || !(current[tab] instanceof Set)) {
      dirtyFieldsRef.current = createDirtyFieldsState();
    }

    return dirtyFieldsRef.current[tab];
  }, []);

  const markTabFieldsDirty = useCallback((tab: EmployeeTab, fields: readonly string[]) => {
    fields.forEach((field) => getDirtyFields(tab).add(field));
  }, [getDirtyFields]);

  const clearTabDirtyFields = useCallback((tab: EmployeeTab) => {
    getDirtyFields(tab).clear();
  }, [getDirtyFields]);

  const filterDirtyPayload = useCallback(
    (tab: EmployeeTab, body: Record<string, unknown>) =>
      Object.fromEntries(
        Object.entries(body).filter(([field]) => getDirtyFields(tab).has(field))
      ),
    [getDirtyFields]
  );

  const currentCycle = useMemo(() => {
    const activeCycle = rejoinHistory.find(
      (entry) => entry.employeeStatus === 'active' && entry.employmentStatus === 'active'
    );

    return activeCycle ?? rejoinHistory[rejoinHistory.length - 1] ?? null;
  }, [rejoinHistory]);
  const isHistoricalRecord = rejoinHistory.length > 1 && currentCycle?.id !== employeeId;
  const historicalRecordMessage =
    'You are viewing a historical employee cycle. Open the current cycle to edit this employee.';

  const [generalForm, setGeneralForm] = useState<GeneralForm>({
    namePrefix: (initialGeneral?.namePrefix ?? ''),
    professionalReferences: [],
    firstName: initialGeneral?.firstName ?? '',
    lastName: initialGeneral?.lastName ?? '',
    email: initialGeneral?.workEmail ?? '',
    personalEmail: initialGeneral?.personalEmail ?? '',
    phone: normalizePhoneField(initialGeneral?.phone),
    dateOfBirth: initialGeneral?.dateOfBirth?.slice(0, 10) ?? '',
    gender: (initialGeneral?.gender ?? ''),
    currentAddress: normalizeStructuredAddress(initialGeneral?.currentAddress),
    commuteAddress: normalizeStructuredAddress(initialGeneral?.commuteAddress),
    commuteSameAsCurrent: initialGeneral?.commuteSameAsCurrent ?? true
  });
  const [personalForm, setPersonalForm] = useState<PersonalForm>({
    professionalReferences: [],
    parentGuardianName: '',
    parentGuardianPhone: createEmptyPhoneField(),
    parentGuardianDateOfBirth: '',
    secondParentGuardianName: '',
    secondParentGuardianPhone: createEmptyPhoneField(),
    secondParentGuardianDateOfBirth: '',
    maritalStatus: '',
    spouseName: '',
    spouseContactNumber: createEmptyPhoneField(),
    spouseDateOfBirth: '',
    marriageAnniversaryDate: '',
    bloodGroup: '',
    medicalContactPersonName: '',
    emergencyMedicalContactNumber: createEmptyPhoneField(),
    medicalConditions: '',
    allergies: '',
    currentMedicationsOrSupplements: '',
    pastSurgeriesOrProcedures: '',
    mentalHealthHistory: '',
    immunizationStatus: '',
    tobaccoUse: '',
    tobaccoFrequencyType: '',
    alcoholUse: '',
    alcoholFrequencyQuantity: '',
    exerciseFrequency: '',
    exerciseRoutineDetails: '',
    wakeUpTime: '',
    sleepTime: '',
    medicalNotes: ''
  });
  const [healthForm, setHealthForm] = useState<PersonalForm>({
    professionalReferences: [],
    parentGuardianName: '',
    parentGuardianPhone: createEmptyPhoneField(),
    parentGuardianDateOfBirth: '',
    secondParentGuardianName: '',
    secondParentGuardianPhone: createEmptyPhoneField(),
    secondParentGuardianDateOfBirth: '',
    maritalStatus: '',
    spouseName: '',
    spouseContactNumber: createEmptyPhoneField(),
    spouseDateOfBirth: '',
    marriageAnniversaryDate: '',
    bloodGroup: '',
    medicalContactPersonName: '',
    emergencyMedicalContactNumber: createEmptyPhoneField(),
    medicalConditions: '',
    allergies: '',
    currentMedicationsOrSupplements: '',
    pastSurgeriesOrProcedures: '',
    mentalHealthHistory: '',
    immunizationStatus: '',
    tobaccoUse: '',
    tobaccoFrequencyType: '',
    alcoholUse: '',
    alcoholFrequencyQuantity: '',
    exerciseFrequency: '',
    exerciseRoutineDetails: '',
    wakeUpTime: '',
    sleepTime: '',
    medicalNotes: ''
  });
  const [employmentForm, setEmploymentForm] = useState<EmploymentForm>({
    employeeCode: '',
    joinDate: '',
    joiningCompanyName: '',
    employeeBandId: '',
    bandEffectiveFrom: '',
    bandChangeReason: '',
    designation: '',
    departmentId: '',
    office: '',
    managerEmployeeId: '',
    lineManagerName: '',
    workMode: '',
    employmentType: '',
    standardWorkingDays: '',
    plannedConfirmationDate: '',
    actualConfirmationDate: '',
    oneYearCompletionDate: '',
    oneYearSalaryRevisionDate: '',
    employeeStatus: 'active'
  });
  const [complianceForm, setComplianceForm] = useState<ComplianceForm>({
    panNumber: '',
    aadhaarNumber: '',
    uanNumber: '',
    esicNumber: '',
    epsAccountNumber: ''
  });
  const [bankingForm, setBankingForm] = useState<BankingForm>({
    bankName: '',
    bankIfscCode: '',
    bankAccountNumber: '',
    accountHolderName: '',
    bankBranch: ''
  });
  const [bankingDetails, setBankingDetails] = useState<BankingTabData | null>(null);
  const [cancelledChequeFile, setCancelledChequeFile] = useState<File | null>(null);
  const [leaveData, setLeaveData] = useState<EmployeeLeaveTabData | null>(null);
  const [leaveOpeningBalanceForm, setLeaveOpeningBalanceForm] = useState<LeaveOpeningBalanceForm>({
    bucketId: '',
    openingBalance: '',
    reason: ''
  });
  const [leaveManualAdjustmentForm, setLeaveManualAdjustmentForm] = useState<LeaveManualAdjustmentForm>({
    action: 'add',
    bucketId: '',
    quantity: '',
    reason: ''
  });
  const [exitForm, setExitForm] = useState<ExitForm>({
    employmentStatus: 'active',
    resignationDate: '',
    lastWorkingDay: '',
    fullAndFinalSettlementDate: '',
    experienceLetterSerialNumber: '',
    relievingLetterSerialNumber: ''
  });
  const [linkedExitCase, setLinkedExitCase] = useState<LinkedExitCase | null>(null);
  const [settingsForm, setSettingsForm] = useState<SettingsForm>({
    loginAccessEnabled: false,
    loginEmail: initialGeneral?.workEmail ?? '',
    loginRole: 'employee',
    allowPasswordLogin: true,
    allowGoogleLogin: false,
    allowMicrosoftLogin: false,
    loginPassword: '',
    timezone: normalizeTimezone(initialGeneral?.timezone)
  });
  const [settingsAccountStateLabel, setSettingsAccountStateLabel] = useState('No Login Access');
  const [resolvedWorkSchedule, setResolvedWorkSchedule] = useState<ResolvedWorkSchedule>(null);
  const [workSchedules, setWorkSchedules] = useState<WorkScheduleOption[]>([]);
  const [scheduleForm, setScheduleForm] = useState<ScheduleOverrideForm>({
    workScheduleId: '',
    effectiveFrom: new Date().toISOString().slice(0, 10),
    effectiveTo: ''
  });
  const [documentCategories, setDocumentCategories] = useState<EmployeeDocumentCategory[]>([]);
  const [documents, setDocuments] = useState<EmployeeDocument[]>([]);
  const [archivedDocuments, setArchivedDocuments] = useState<EmployeeDocument[]>([]);
  const [showAddDocumentForm, setShowAddDocumentForm] = useState(false);
  const [documentFormMode, setDocumentFormMode] = useState<DocumentFormMode>('create');
  const [editingDocumentId, setEditingDocumentId] = useState<string | null>(null);
  const [documentForm, setDocumentForm] = useState<DocumentForm>({
    categoryId: '',
    title: '',
    notes: '',
    visibleToEmployee: true,
    acknowledgementRequired: false
  });
  const [documentDraftFiles, setDocumentDraftFiles] = useState<DocumentDraftFile[]>([]);
  const [documentRemovedAttachmentIds, setDocumentRemovedAttachmentIds] = useState<string[]>([]);
  const [payrollAssignments, setPayrollAssignments] = useState<PayrollAssignment[]>([]);
  const [payrollStructures, setPayrollStructures] = useState<PayrollStructureOption[]>([]);
  const [payrollBands, setPayrollBands] = useState<PayrollBandSnapshot[]>([]);
  const [currentPayrollBand, setCurrentPayrollBand] = useState<PayrollBandSnapshot | null>(null);
  const [legacyPayslips, setLegacyPayslips] = useState<EmployeePayslip[]>([]);
  const [generatedPayslips, setGeneratedPayslips] = useState<GeneratedPayrollPayslip[]>([]);
  const [payslipProfile, setPayslipProfile] = useState<GeneratedPayslipProfile | null>(null);
  const [expandedGeneratedPayslipId, setExpandedGeneratedPayslipId] = useState<string | null>(null);
  const [payrollEditingAssignmentId, setPayrollEditingAssignmentId] = useState<string | null>(null);
  const [payrollForm, setPayrollForm] = useState<PayrollAssignmentForm>({
    salaryStructureId: '',
    effectiveFrom: new Date().toISOString().slice(0, 10),
    effectiveTo: '',
    monthlyGross: '',
    monthlyCtc: '',
    recurringInputValues: {}
  });

  const getRecurringComponentsForStructure = useCallback(
    (structure?: PayrollStructureOption | null) =>
      structure?.components.filter(
        (component) =>
          component.salaryComponent.calculationMode === 'input_based' &&
          component.salaryComponent.inputBehavior === 'employee_recurring'
      ) ?? [],
    []
  );

  const mergeRecurringInputValues = useCallback(
    (structure?: PayrollStructureOption | null, currentValues: Record<string, string> = {}) => {
      const nextValues: Record<string, string> = {};

      getRecurringComponentsForStructure(structure).forEach((component) => {
        nextValues[component.salaryComponent.id] = currentValues[component.salaryComponent.id] ?? '';
      });

      return nextValues;
    },
    [getRecurringComponentsForStructure]
  );

  const buildPayrollFormFromAssignment = useCallback(
    (assignment?: PayrollAssignment | null): PayrollAssignmentForm => ({
      salaryStructureId: assignment?.salaryStructureId ?? '',
      effectiveFrom: assignment?.effectiveFrom ?? new Date().toISOString().slice(0, 10),
      effectiveTo: assignment?.effectiveTo ?? '',
      monthlyGross: assignment ? String(assignment.monthlyGross) : '',
      monthlyCtc: assignment?.monthlyCtc?.toString() ?? '',
      recurringInputValues:
        assignment?.recurringInputValues.reduce<Record<string, string>>((acc, value) => {
          acc[value.salaryComponentId] = value.amount.toString();
          return acc;
        }, {}) ?? {}
    }),
    []
  );

  const getPrimaryPayrollAssignment = useCallback((assignments: PayrollAssignment[]) => {
    const todayKey = new Date().toISOString().slice(0, 10);
    const activeAssignment = assignments.find((assignment) => {
      if (!assignment.isActive) {
        return false;
      }

      if (assignment.effectiveFrom > todayKey) {
        return false;
      }

      if (assignment.effectiveTo && assignment.effectiveTo < todayKey) {
        return false;
      }

      return true;
    });
    const fallbackAssignment = assignments.length > 0 ? assignments[0] : null;

    return activeAssignment ?? fallbackAssignment;
  }, []);

  const updateTabState = useCallback((tab: EmployeeTab, patch: Partial<TabState>) => {
    setTabState((current) => ({
      ...current,
      [tab]: {
        ...current[tab],
        ...patch
      }
    }));
  }, []);

  const loadTab = useCallback(
    async (tab: EmployeeTab, force = false) => {
      if (tab === 'assets') {
        clearTabDirtyFields('assets');
        updateTabState('assets', {
          loaded: true,
          loading: false,
          error: null
        });
        return;
      }

      if (!force && tabState[tab].loaded) {
        return;
      }

      updateTabState(tab, {
        loading: true,
        error: null
      });

      try {
        if (tab === 'documents') {
          const [categoryResponse, documentsResponse] = await Promise.all([
            requestJson<{ categories: EmployeeDocumentCategory[] }>(
              '/api/tenant/employee-document-categories'
            ),
            requestJson<{ documents: EmployeeDocument[]; archivedDocuments: EmployeeDocument[] }>(
              `/api/tenant/employees/${employeeId}/documents`
            ),
          ]);

          setDocumentCategories(categoryResponse.categories);
          setDocuments(documentsResponse.documents);
          setArchivedDocuments(documentsResponse.archivedDocuments);
          setDocumentForm((current) => ({
            ...current,
            categoryId: current.categoryId || categoryResponse.categories[0]?.id || '',
            visibleToEmployee:
              current.categoryId
                ? current.visibleToEmployee
                : categoryResponse.categories[0]?.visibleToEmployeeByDefault ?? true
          }));
        } else if (tab === 'payroll') {
          const response = await requestJson<{
            assignments: PayrollAssignment[];
            salaryStructures: PayrollStructureOption[];
            employeeBands: PayrollBandSnapshot[];
            currentEmployeeBand: PayrollBandSnapshot | null;
            legacyPayslips: EmployeePayslip[];
            generatedPayslips: GeneratedPayrollPayslip[];
            payslipProfile: GeneratedPayslipProfile;
          }>(
            `/api/tenant/payroll/salary-assignments?employeeId=${employeeId}`
          );
          setPayrollAssignments(response.assignments);
          setPayrollStructures(response.salaryStructures);
          setPayrollBands(response.employeeBands);
          setCurrentPayrollBand(response.currentEmployeeBand);
          setLegacyPayslips(response.legacyPayslips);
          setGeneratedPayslips(response.generatedPayslips);
          setPayslipProfile(response.payslipProfile);
          const currentAssignment = getPrimaryPayrollAssignment(response.assignments);
          setPayrollEditingAssignmentId(null);
          setPayrollForm(buildPayrollFormFromAssignment(currentAssignment));
        } else if (tab === 'leave') {
          const response = await requestJson<EmployeeTabDataResponse>(
            `/api/tenant/employees/${employeeId}/leave`
          );
          const defaultBucketId = response.leave?.bucketBalances[0]?.bucketId ?? '';
          setEmployeeShell(response.shell);
          setLeaveData(response.leave ?? null);
          setLeaveOpeningBalanceForm({
            bucketId: defaultBucketId,
            openingBalance: response.leave?.balance.openingBalance.toString() ?? '',
            reason: ''
          });
          setLeaveManualAdjustmentForm({
            action: 'add',
            bucketId: defaultBucketId,
            quantity: '',
            reason: ''
          });
        } else if (tab === 'scheduleOverride') {
          const [scheduleResponse, optionsResponse] = await Promise.all([
            requestJson<EmployeeTabDataResponse>(
              `/api/tenant/employees/${employeeId}/schedule-override`
            ),
            requestJson<{ workSchedules: WorkScheduleOption[] }>('/api/tenant/work-schedules')
          ]);

          setEmployeeShell(scheduleResponse.shell);
          setResolvedWorkSchedule(scheduleResponse.resolvedWorkSchedule ?? null);
          setWorkSchedules(
            optionsResponse.workSchedules.filter((schedule) => schedule.status === 'active')
          );
          setScheduleForm({
            workScheduleId: scheduleResponse.resolvedWorkSchedule?.workSchedule.id ?? '',
            effectiveFrom:
              scheduleResponse.resolvedWorkSchedule?.source === 'employee'
                ? scheduleResponse.resolvedWorkSchedule.effectiveFrom.slice(0, 10)
                : new Date().toISOString().slice(0, 10),
            effectiveTo:
              scheduleResponse.resolvedWorkSchedule?.source === 'employee'
                ? (scheduleResponse.resolvedWorkSchedule.effectiveTo?.slice(0, 10) ?? '')
                : ''
          });
        } else {
          const tabPath =
            tab === 'employment'
              ? 'employment?includeOptions=1'
              : tab === 'health'
                ? 'health'
                : tab;
          const response = await requestJson<EmployeeTabDataResponse>(
            `/api/tenant/employees/${employeeId}/${tabPath}`
          );

          setEmployeeShell(response.shell);

          if (tab === 'general' && response.general) {
            setGeneralForm({
              namePrefix: response.general.namePrefix ?? '',
              professionalReferences: response.general.professionalReferences.map(
                normalizeProfessionalReferenceForm
              ),
              firstName: response.general.firstName ?? '',
              lastName: response.general.lastName ?? '',
              email: response.general.workEmail,
              personalEmail: response.general.personalEmail ?? '',
              phone: normalizePhoneField(response.general.phone),
              dateOfBirth: response.general.dateOfBirth?.slice(0, 10) ?? '',
              gender: (response.general.gender ?? ''),
              currentAddress: normalizeStructuredAddress(response.general.currentAddress),
              commuteAddress: normalizeStructuredAddress(response.general.commuteAddress),
              commuteSameAsCurrent: response.general.commuteSameAsCurrent
            });
          }

          if (tab === 'personal' && response.personal) {
            setPersonalForm({
              professionalReferences: response.personal.professionalReferences.map(
                normalizeProfessionalReferenceForm
              ),
              parentGuardianName: response.personal.parentGuardianName ?? '',
              parentGuardianPhone: normalizePhoneField(response.personal.parentGuardianPhone),
              parentGuardianDateOfBirth:
                response.personal.parentGuardianDateOfBirth?.slice(0, 10) ?? '',
              secondParentGuardianName: response.personal.secondParentGuardianName ?? '',
              secondParentGuardianPhone: normalizePhoneField(
                response.personal.secondParentGuardianPhone
              ),
              secondParentGuardianDateOfBirth:
                response.personal.secondParentGuardianDateOfBirth?.slice(0, 10) ?? '',
              maritalStatus: response.personal.maritalStatus ?? '',
              spouseName: response.personal.spouseName ?? '',
              spouseContactNumber: normalizePhoneField(response.personal.spouseContactNumber),
              spouseDateOfBirth: response.personal.spouseDateOfBirth?.slice(0, 10) ?? '',
              marriageAnniversaryDate:
                response.personal.marriageAnniversaryDate?.slice(0, 10) ?? '',
              bloodGroup: response.personal.bloodGroup ?? '',
              medicalContactPersonName: '',
              emergencyMedicalContactNumber: normalizePhoneField(''),
              medicalConditions: '',
              allergies: '',
              currentMedicationsOrSupplements: '',
              pastSurgeriesOrProcedures: '',
              mentalHealthHistory: '',
              immunizationStatus: '',
              tobaccoUse: '',
              tobaccoFrequencyType: '',
              alcoholUse: '',
              alcoholFrequencyQuantity: '',
              exerciseFrequency: '',
              exerciseRoutineDetails: '',
              wakeUpTime: '',
              sleepTime: '',
              medicalNotes: ''
            });
          }

          if (tab === 'health' && response.health) {
            setHealthForm((current) => ({
              ...current,
              bloodGroup: response.health?.bloodGroup ?? '',
              medicalContactPersonName: response.health?.medicalContactPersonName ?? '',
              emergencyMedicalContactNumber: normalizePhoneField(
                response.health?.emergencyMedicalContactNumber
              ),
              medicalConditions: response.health?.medicalConditions ?? '',
              allergies: response.health?.allergies ?? '',
              currentMedicationsOrSupplements:
                response.health?.currentMedicationsOrSupplements ?? '',
              pastSurgeriesOrProcedures: response.health?.pastSurgeriesOrProcedures ?? '',
              mentalHealthHistory: response.health?.mentalHealthHistory ?? '',
              immunizationStatus: response.health?.immunizationStatus ?? '',
              tobaccoUse: response.health?.tobaccoUse ?? '',
              tobaccoFrequencyType: response.health?.tobaccoFrequencyType ?? '',
              alcoholUse: response.health?.alcoholUse ?? '',
              alcoholFrequencyQuantity: response.health?.alcoholFrequencyQuantity ?? '',
              exerciseFrequency: response.health?.exerciseFrequency ?? '',
              exerciseRoutineDetails: response.health?.exerciseRoutineDetails ?? '',
              wakeUpTime: response.health?.wakeUpTime ?? '',
              sleepTime: response.health?.sleepTime ?? '',
              medicalNotes: response.health?.medicalNotes ?? ''
            }));
          }

          if (tab === 'employment' && response.employment) {
            setEmploymentForm({
              employeeCode: response.employment.employeeCode ?? '',
              joinDate: response.employment.joinDate?.slice(0, 10) ?? '',
              joiningCompanyName: response.employment.joiningCompanyName ?? '',
              employeeBandId: response.employment.employeeBandId ?? '',
              bandEffectiveFrom:
                response.currentEmployeeBand?.effectiveFrom?.slice(0, 10) ??
                response.employment.joinDate?.slice(0, 10) ??
                '',
              bandChangeReason: response.currentEmployeeBand?.reason ?? '',
              designation: response.employment.designation ?? '',
              departmentId: response.employment.department?.id ?? '',
              office: response.employment.office ?? '',
              managerEmployeeId: response.manager?.id ?? '',
              lineManagerName: response.employment.lineManagerName ?? '',
              workMode: response.employment.workMode ?? '',
              employmentType: response.employment.employmentType,
              standardWorkingDays:
                response.employment.standardWorkingDays?.toString() ?? '',
              plannedConfirmationDate:
                response.employment.plannedConfirmationDate?.slice(0, 10) ?? '',
              actualConfirmationDate:
                response.employment.actualConfirmationDate?.slice(0, 10) ?? '',
              oneYearCompletionDate:
                response.employment.oneYearCompletionDate?.slice(0, 10) ?? '',
              oneYearSalaryRevisionDate:
                response.employment.oneYearSalaryRevisionDate?.slice(0, 10) ?? '',
              employeeStatus: response.employment.employeeStatus
            });
            setCurrentEmployeeBand(response.currentEmployeeBand ?? null);
            setEmployeeBandHistory(response.bandHistory ?? []);

            if (response.options) {
              setEmploymentOptions(
                normalizeEmploymentOptions(response.options, response.shell.id)
              );
            }
          }

          if (tab === 'compliance' && response.compliance) {
            setComplianceForm({
              panNumber: normalizePanNumberInput(response.compliance.panNumber ?? ''),
              aadhaarNumber: formatAadhaarNumberInput(response.compliance.aadhaarNumber ?? ''),
              uanNumber: response.compliance.uanNumber ?? '',
              esicNumber: response.compliance.esicNumber ?? '',
              epsAccountNumber: response.compliance.epsAccountNumber ?? ''
            });
          }

          if (tab === 'banking' && response.banking) {
            setBankingDetails(response.banking);
            setBankingForm({
              bankName: response.banking.bankName ?? '',
              bankIfscCode: response.banking.bankIfscCode ?? '',
              bankAccountNumber: response.banking.bankAccountNumber ?? '',
              accountHolderName: response.banking.accountHolderName ?? '',
              bankBranch: response.banking.bankBranch ?? ''
            });
            setCancelledChequeFile(null);
          } else if (tab === 'banking') {
            setBankingDetails(null);
            setBankingForm({
              bankName: '',
              bankIfscCode: '',
              bankAccountNumber: '',
              accountHolderName: '',
              bankBranch: ''
            });
            setCancelledChequeFile(null);
          }

          if (tab === 'exit' && response.exit) {
            setLinkedExitCase((response as any).exitCase ?? null);
            setExitForm({
              employmentStatus: response.exit.employmentStatus,
              resignationDate: response.exit.resignationDate?.slice(0, 10) ?? '',
              lastWorkingDay: response.exit.lastWorkingDay?.slice(0, 10) ?? '',
              fullAndFinalSettlementDate:
                response.exit.fullAndFinalSettlementDate?.slice(0, 10) ?? '',
              experienceLetterSerialNumber:
                response.exit.experienceLetterSerialNumber ?? '',
              relievingLetterSerialNumber:
                response.exit.relievingLetterSerialNumber ?? ''
            });
          }

          if (tab === 'settings' && response.settings) {
            setSettingsAccountStateLabel(response.settings.accountStateLabel);
            setSettingsForm({
              loginAccessEnabled: response.settings.loginAccessEnabled,
              loginEmail: response.settings.loginEmail ?? '',
              loginRole: (response.settings.loginRole ?? 'employee'),
              allowPasswordLogin: response.settings.allowPasswordLogin,
              allowGoogleLogin: response.settings.allowGoogleLogin,
              allowMicrosoftLogin: response.settings.allowMicrosoftLogin,
              loginPassword: '',
              timezone: normalizeTimezone(response.settings.timezone)
            });
          }
        }

        clearTabDirtyFields(tab);
        updateTabState(tab, {
          loaded: true,
          loading: false,
          error: null
        });
      } catch (error) {
        updateTabState(tab, {
          loading: false,
          error:
            error instanceof Error
              ? formatEmployeeAccessError(error.message)
              : 'Unable to load employee detail'
        });
      }
    },
    [
      buildPayrollFormFromAssignment,
      clearTabDirtyFields,
      employeeId,
      getPrimaryPayrollAssignment,
      tabState,
      updateTabState
    ]
  );

  useEffect(() => {
    if (initialTabLoadedRef.current) {
      return;
    }

    initialTabLoadedRef.current = true;
    setActiveTab(initialTab);
    if (initialTab !== 'general') {
      void loadTab(initialTab);
    }
  }, [initialTab, loadTab]);

  useEffect(() => {
    if (!initialData) {
      void loadTab('general', true);
    }
  }, [initialData, loadTab]);

  useEffect(() => {
    let cancelled = false;

    setRejoinHistoryLoading(true);
    setRejoinHistoryError(null);

    startTransition(async () => {
      try {
        const response = await requestJson<EmployeeRejoinHistoryResponse>(
          `/api/tenant/employees/${employeeId}/rejoin-history`
        );

        if (!cancelled) {
          setRejoinHistory(response.history);
        }
      } catch (loadError) {
        if (!cancelled) {
          setRejoinHistoryError(
            loadError instanceof Error ? loadError.message : 'Unable to load rejoin history'
          );
        }
      } finally {
        if (!cancelled) {
          setRejoinHistoryLoading(false);
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [employeeId]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setTimezoneOptions((current) => mergeTimezoneOptions(current, getTimezoneOptions()));
    }, 0);

    return () => { window.clearTimeout(timeoutId); };
  }, []);

  const downloadProfilePhoto = useCallback(() => {
    if (profilePhotoDownloadPending) {
      return;
    }

    if (!employeeShell?.profilePhotoUrl) {
      setStatusMessage('No profile photo available to download.');
      return;
    }

    setProfilePhotoDownloadPending(true);
    setStatusMessage(null);

    const link = document.createElement('a');
    link.href = `/api/tenant/employees/${employeeId}/photo`;
    link.download = '';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => {
      setProfilePhotoDownloadPending(false);
    }, 800);
  }, [
    employeeId,
    employeeShell?.profilePhotoUrl,
    profilePhotoDownloadPending
  ]);

  const blockHistoricalMutation = useCallback(
    (tab: EmployeeTab, message = historicalRecordMessage) => {
      setStatusMessage(message);
      updateTabState(tab, { error: message });
      return true;
    },
    [historicalRecordMessage, updateTabState]
  );

  const startEditingTab = useCallback((tab: EditControlledTab) => {
    if (isHistoricalRecord) {
      blockHistoricalMutation(tab);
      return;
    }

    setStatusMessage(null);
    updateTabState(tab, { error: null });
    setEditingTabs((current) => ({
      ...createInitialEditState(),
      ...current,
      [tab]: true
    }));
  }, [blockHistoricalMutation, isHistoricalRecord, updateTabState]);

  const startPayrollEditing = useCallback(() => {
    const currentAssignment = getPrimaryPayrollAssignment(payrollAssignments);
    setPayrollEditingAssignmentId(currentAssignment ? currentAssignment.id : null);
    setPayrollForm(buildPayrollFormFromAssignment(currentAssignment));
    startEditingTab('payroll');
  }, [
    buildPayrollFormFromAssignment,
    getPrimaryPayrollAssignment,
    payrollAssignments,
    startEditingTab
  ]);

  const editPayrollAssignment = useCallback(
    (assignment: PayrollAssignment) => {
      setPayrollEditingAssignmentId(assignment.id);
      setPayrollForm(buildPayrollFormFromAssignment(assignment));
      startEditingTab('payroll');
    },
    [buildPayrollFormFromAssignment, startEditingTab]
  );

  const finishEditingTab = useCallback((tab: EditControlledTab) => {
    setEditingTabs((current) => ({
      ...current,
      [tab]: false
    }));
  }, []);

  const cancelEditingTab = useCallback(
    async (tab: EditControlledTab) => {
      finishEditingTab(tab);
      setStatusMessage(null);
      updateTabState(tab, { error: null });

      if (tab === 'payroll') {
        setPayrollEditingAssignmentId(null);
      }

      if (tab === 'banking') {
        setCancelledChequeFile(null);
      }

      await loadTab(tab, true);
    },
    [finishEditingTab, loadTab, updateTabState]
  );

  const confirmAction = useCallback(
    ({
      title = 'Confirm changes',
      message,
      confirmLabel = 'Confirm',
      confirmButtonClassName = 'btn-primary',
      onConfirm
    }: {
      title?: string;
      message: string;
      confirmLabel?: string;
      confirmButtonClassName?: string;
      onConfirm: () => void;
    }) => {
      setPendingConfirmation({
        title,
        message,
        confirmLabel,
        confirmButtonClassName,
        onConfirm
      });
    },
    []
  );

  const handleConfirmAction = useCallback(() => {
    if (!pendingConfirmation) {
      return;
    }

    const action = pendingConfirmation.onConfirm;
    setPendingConfirmation(null);
    action();
  }, [pendingConfirmation]);

  const saveSection = useCallback(
    (
      tab: Exclude<EmployeeTab, 'documents' | 'payroll' | 'assets' | 'scheduleOverride'>,
      body: Record<string, unknown>,
      successMessage: string
    ) => {
      if (isHistoricalRecord) {
        blockHistoricalMutation(tab);
        return;
      }

      updateTabState(tab, { error: null });
      setStatusMessage(null);
      setSavingSection(tab);

      startTransition(async () => {
        try {
          const updateBody = filterDirtyPayload(tab, body);
          const response = await requestJson<{ employee?: { displayName?: string } }>(
            `/api/tenant/employees/${employeeId}/${tab}`,
            {
              method: 'PATCH',
              body: JSON.stringify(updateBody)
            }
          );

          if (response.employee?.displayName) {
            setEmployeeShell((current) =>
              current
                ? {
                    ...current,
                    displayName: response.employee?.displayName ?? current.displayName
                  }
                : current
            );
          }

          setStatusMessage(successMessage);
          finishEditingTab(tab);
          await loadTab(tab, true);
        } catch (error) {
          updateTabState(tab, {
            error:
              error instanceof Error
                ? formatEmployeeAccessError(error.message)
                : 'Unable to save employee section'
          });
        } finally {
          setSavingSection(null);
        }
      });
    },
    [
      blockHistoricalMutation,
      employeeId,
      filterDirtyPayload,
      finishEditingTab,
      isHistoricalRecord,
      loadTab,
      updateTabState
    ]
  );

  const uploadProfilePhoto = useCallback(
    (file: File) => {
      if (isHistoricalRecord) {
        blockHistoricalMutation(activeTab);
        return;
      }

      setStatusMessage(null);

      startTransition(async () => {
        try {
          const formData = new FormData();
          formData.set('file', file);
          const response = await requestForm<{
            employee: {
              profilePhotoUrl: string | null;
            };
          }>(`/api/tenant/employees/${employeeId}/photo`, formData);

          setEmployeeShell((current) =>
            current
              ? {
                  ...current,
                  profilePhotoUrl: response.employee.profilePhotoUrl
                }
              : current
          );
          setStatusMessage('Profile photo updated.');
        } catch (error) {
          updateTabState(activeTab, {
            error: error instanceof Error ? error.message : 'Unable to upload profile photo'
          });
        }
      });
    },
    [activeTab, blockHistoricalMutation, employeeId, isHistoricalRecord, updateTabState]
  );

  const removeProfilePhoto = useCallback(() => {
    if (isHistoricalRecord) {
      blockHistoricalMutation(activeTab);
      return;
    }

    setStatusMessage(null);

    startTransition(async () => {
      try {
        const response = await requestJson<{
          employee: {
            profilePhotoUrl: string | null;
          };
        }>(`/api/tenant/employees/${employeeId}/photo`, {
          method: 'DELETE'
        });

        setEmployeeShell((current) =>
          current
            ? {
                ...current,
                profilePhotoUrl: response.employee.profilePhotoUrl
              }
            : current
        );
        setStatusMessage('Profile photo removed.');
      } catch (error) {
        updateTabState(activeTab, {
          error: error instanceof Error ? error.message : 'Unable to remove profile photo'
        });
      }
    });
  }, [activeTab, blockHistoricalMutation, employeeId, isHistoricalRecord, updateTabState]);

  const saveBankingSection = useCallback(() => {
    if (isHistoricalRecord) {
      blockHistoricalMutation('banking');
      return;
    }

    updateTabState('banking', { error: null });
    setStatusMessage(null);
    setSavingSection('banking');

    const payload = {
      bankName: bankingForm.bankName || null,
      bankIfscCode: bankingForm.bankIfscCode || null,
      bankAccountNumber: bankingForm.bankAccountNumber || null,
      accountHolderName: bankingForm.accountHolderName || null,
      bankBranch: bankingForm.bankBranch || null
    };

    startTransition(async () => {
      try {
        const updateBody = filterDirtyPayload('banking', payload);
        await requestJson<{ employee?: { displayName?: string } }>(
          `/api/tenant/employees/${employeeId}/banking`,
          {
            method: 'PATCH',
            body: JSON.stringify(updateBody)
          }
        );

        if (cancelledChequeFile) {
          const formData = new FormData();
          formData.set('file', cancelledChequeFile);
          await requestForm<{ banking?: BankingTabData }>(
            `/api/tenant/employees/${employeeId}/banking/cancelled-cheque`,
            formData
          );
          setCancelledChequeFile(null);
        }

        setStatusMessage('Banking details updated.');
        finishEditingTab('banking');
        await loadTab('banking', true);
      } catch (error) {
        updateTabState('banking', {
          error:
            error instanceof Error
              ? error.message
              : 'Unable to save banking details'
        });
      } finally {
        setSavingSection(null);
      }
    });
  }, [
    bankingForm,
    blockHistoricalMutation,
    cancelledChequeFile,
    employeeId,
    filterDirtyPayload,
    finishEditingTab,
    isHistoricalRecord,
    loadTab,
    updateTabState
  ]);

  const saveEmployeeScheduleOverride = useCallback(
    (endExisting = false) => {
      if (isHistoricalRecord) {
        blockHistoricalMutation('scheduleOverride');
        return;
      }

      updateTabState('scheduleOverride', { error: null });
      setStatusMessage(null);
      setSavingSection('scheduleOverride');

      startTransition(async () => {
        try {
          if (
            endExisting &&
            resolvedWorkSchedule?.source === 'employee' &&
            resolvedWorkSchedule.assignmentId
          ) {
            await requestJson(
              `/api/tenant/work-schedule-assignments/${resolvedWorkSchedule.assignmentId}`,
              {
                method: 'PATCH',
                body: JSON.stringify({
                  action: 'end',
                  effectiveTo:
                    scheduleForm.effectiveTo || new Date().toISOString().slice(0, 10)
                })
              }
            );
            setStatusMessage('Employee schedule override ended.');
          } else if (
            resolvedWorkSchedule?.source === 'employee' &&
            resolvedWorkSchedule.assignmentId
          ) {
            await requestJson(
              `/api/tenant/work-schedule-assignments/${resolvedWorkSchedule.assignmentId}`,
              {
                method: 'PATCH',
                body: JSON.stringify({
                  workScheduleId: scheduleForm.workScheduleId,
                  effectiveFrom: scheduleForm.effectiveFrom,
                  effectiveTo: scheduleForm.effectiveTo || null
                })
              }
            );
            setStatusMessage('Employee schedule override updated.');
          } else {
            await requestJson('/api/tenant/work-schedule-assignments', {
              method: 'POST',
              body: JSON.stringify({
                workScheduleId: scheduleForm.workScheduleId,
                assigneeType: 'employee',
                assigneeId: employeeId,
                effectiveFrom: scheduleForm.effectiveFrom,
                effectiveTo: scheduleForm.effectiveTo || null
              })
            });
            setStatusMessage('Employee schedule override created.');
          }

          finishEditingTab('scheduleOverride');
          await loadTab('scheduleOverride', true);
        } catch (error) {
          updateTabState('scheduleOverride', {
            error:
              error instanceof Error
                ? formatEmployeeAccessError(error.message)
                : 'Unable to save employee schedule override'
          });
        } finally {
          setSavingSection(null);
        }
      });
    },
    [
      employeeId,
      finishEditingTab,
      loadTab,
      resolvedWorkSchedule,
      scheduleForm.effectiveFrom,
      scheduleForm.effectiveTo,
      scheduleForm.workScheduleId,
      updateTabState,
      blockHistoricalMutation,
      isHistoricalRecord
    ]
  );

  const openCreateDocumentForm = useCallback(() => {
    if (isHistoricalRecord) {
      blockHistoricalMutation('documents');
      return;
    }

    const defaultCategory = documentCategories[0];
    setDocumentFormMode('create');
    setEditingDocumentId(null);
    setDocumentForm({
      categoryId: defaultCategory.id,
      title: '',
      notes: '',
      visibleToEmployee: defaultCategory.visibleToEmployeeByDefault,
      acknowledgementRequired: false
    });
    setDocumentDraftFiles([]);
    setDocumentRemovedAttachmentIds([]);
    setShowAddDocumentForm(true);
  }, [blockHistoricalMutation, documentCategories, isHistoricalRecord]);

  const openEditDocumentForm = useCallback((document: EmployeeDocument) => {
    if (isHistoricalRecord) {
      blockHistoricalMutation('documents');
      return;
    }

    setDocumentFormMode('edit');
    setEditingDocumentId(document.id);
    setDocumentForm({
      categoryId: document.categoryId,
      title: document.title,
      notes: document.notes ?? '',
      visibleToEmployee: document.visibleToEmployee,
      acknowledgementRequired: document.acknowledgementRequired
    });
    setDocumentDraftFiles([]);
    setDocumentRemovedAttachmentIds([]);
    setShowAddDocumentForm(true);
  }, [blockHistoricalMutation, isHistoricalRecord]);

  const addDocumentDraftFiles = useCallback((files: File[]) => {
    if (isHistoricalRecord) {
      blockHistoricalMutation('documents');
      return;
    }

    if (files.length === 0) {
      return;
    }

    const invalidFile = files.find((file) => getDocumentUploadValidationError(file));
    if (invalidFile) {
      updateTabState('documents', {
        error: getDocumentUploadValidationError(invalidFile)
      });
    }

    const validFiles = files.filter((file) => !getDocumentUploadValidationError(file));
    if (validFiles.length === 0) {
      return;
    }

    setDocumentDraftFiles((current) => [
      ...current,
      ...validFiles.map((file) => ({
        id: `${String(Date.now())}-${Math.random().toString(36).slice(2)}`,
        file
      }))
    ]);
  }, [blockHistoricalMutation, isHistoricalRecord, updateTabState]);

  const removeDocumentDraftFile = useCallback((draftFileId: string) => {
    if (isHistoricalRecord) {
      blockHistoricalMutation('documents');
      return;
    }

    setDocumentDraftFiles((current) => current.filter((item) => item.id !== draftFileId));
  }, [blockHistoricalMutation, isHistoricalRecord]);

  const toggleDocumentAttachmentRemoval = useCallback((attachmentId: string) => {
    if (isHistoricalRecord) {
      blockHistoricalMutation('documents');
      return;
    }

    setDocumentRemovedAttachmentIds((current) =>
      current.includes(attachmentId)
        ? current.filter((id) => id !== attachmentId)
        : [...current, attachmentId]
    );
  }, [blockHistoricalMutation, isHistoricalRecord]);

  const saveDocument = useCallback(() => {
    if (isHistoricalRecord) {
      blockHistoricalMutation('documents');
      return;
    }

    updateTabState('documents', { error: null });
    setStatusMessage(null);

    if (!documentForm.categoryId) {
      updateTabState('documents', { error: 'Select a document category before saving.' });
      return;
    }

    if (documentFormMode === 'create' && documentDraftFiles.length === 0) {
      updateTabState('documents', { error: 'Add at least one doc/img before saving.' });
      return;
    }

    if (documentFormMode === 'edit' && !editingDocumentId) {
      updateTabState('documents', { error: 'Select a document to edit first.' });
      return;
    }

    setSavingSection('documents');

    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.set('categoryId', documentForm.categoryId);
        formData.set('title', documentForm.title);
        formData.set('notes', documentForm.notes);
        formData.set('visibleToEmployee', String(documentForm.visibleToEmployee));
        formData.set('acknowledgementRequired', String(documentForm.acknowledgementRequired && documentForm.visibleToEmployee));
        documentDraftFiles.forEach((draftFile) => {
          formData.append('files', draftFile.file);
        });
        formData.set('removeAttachmentIds', JSON.stringify(documentRemovedAttachmentIds));

        const endpoint =
          documentFormMode === 'create'
            ? `/api/tenant/employees/${employeeId}/documents`
            : `/api/tenant/employees/${employeeId}/documents/${editingDocumentId ?? ''}`;
        const response = await fetch(endpoint, {
          method: documentFormMode === 'create' ? 'POST' : 'PATCH',
          body: formData,
          credentials: 'include'
        });

        const data = await parseApiErrorResponse(response);
        if (!response.ok) {
          throw new Error(data?.error?.message ?? 'Request failed');
        }

        const defaultCategory = documentCategories[0];

        setDocumentForm({
          categoryId: defaultCategory.id,
          title: '',
          notes: '',
          visibleToEmployee: defaultCategory.visibleToEmployeeByDefault,
          acknowledgementRequired: false
        });
        setDocumentDraftFiles([]);
        setDocumentRemovedAttachmentIds([]);
        setShowAddDocumentForm(false);
        setDocumentFormMode('create');
        setEditingDocumentId(null);
        setStatusMessage(
          documentFormMode === 'create'
            ? 'Employee document saved.'
            : documentDraftFiles.length > 0 || documentRemovedAttachmentIds.length > 0
              ? 'Employee document attachments updated.'
              : 'Employee document updated.'
        );
        await loadTab('documents', true);
      } catch (error) {
        updateTabState('documents', {
          error: error instanceof Error ? error.message : 'Unable to save document'
        });
      } finally {
        setSavingSection(null);
      }
    });
  }, [
    documentCategories,
    documentForm,
    documentFormMode,
    documentDraftFiles,
    documentRemovedAttachmentIds,
    editingDocumentId,
    employeeId,
    loadTab,
    updateTabState,
    blockHistoricalMutation,
    isHistoricalRecord
  ]);

  const archiveDocument = useCallback(
    (documentId: string) => {
      if (isHistoricalRecord) {
        blockHistoricalMutation('documents');
        return;
      }

      updateTabState('documents', { error: null });
      setStatusMessage(null);
      setSavingSection('documents');

      startTransition(async () => {
        try {
          const response = await fetch(
            `/api/tenant/employees/${employeeId}/documents/${documentId}/archive`,
            {
              method: 'POST',
              credentials: 'include'
            }
          );

          const data = await parseApiErrorResponse(response);
          if (!response.ok) {
            throw new Error(data?.error?.message ?? 'Request failed');
          }

          setStatusMessage('Employee document archived.');
          await loadTab('documents', true);
        } catch (error) {
          updateTabState('documents', {
            error: error instanceof Error ? error.message : 'Unable to archive document'
          });
        } finally {
          setSavingSection(null);
        }
      });
    },
    [blockHistoricalMutation, employeeId, isHistoricalRecord, loadTab, updateTabState]
  );

  const savePayrollAssignment = useCallback(() => {
    if (isHistoricalRecord) {
      blockHistoricalMutation('payroll');
      return;
    }

    updateTabState('payroll', { error: null });
    setStatusMessage(null);

    if (!payrollForm.salaryStructureId) {
      updateTabState('payroll', { error: 'Select a salary structure before saving.' });
      return;
    }

    const structure =
      payrollStructures.find((entry) => entry.id === payrollForm.salaryStructureId) ?? null;
    const recurringInputValues = getRecurringComponentsForStructure(structure).map((component) => ({
      salaryComponentId: component.salaryComponent.id,
      amount: Number(payrollForm.recurringInputValues[component.salaryComponent.id] ?? 0)
    }));
    const isUpdate = payrollEditingAssignmentId !== null;
    const assignmentRequestUrl = isUpdate
      ? `/api/tenant/payroll/salary-assignments/${payrollEditingAssignmentId}`
      : '/api/tenant/payroll/salary-assignments';

    setSavingSection('payroll');

    startTransition(async () => {
      try {
        const response = await requestJson<{ assignment: PayrollAssignment }>(assignmentRequestUrl, {
          method: isUpdate ? 'PATCH' : 'POST',
          body: JSON.stringify({
            employeeId,
            salaryStructureId: payrollForm.salaryStructureId,
            effectiveFrom: payrollForm.effectiveFrom,
            effectiveTo: payrollForm.effectiveTo || null,
            monthlyGross: Number(payrollForm.monthlyGross),
            monthlyCtc: payrollForm.monthlyCtc ? Number(payrollForm.monthlyCtc) : null,
            recurringInputValues
          })
        });

        setPayrollEditingAssignmentId(response.assignment.id);
        setPayrollForm(buildPayrollFormFromAssignment(response.assignment));
        setStatusMessage(isUpdate ? 'Payroll assignment updated.' : 'Payroll assignment saved.');
        finishEditingTab('payroll');
        await loadTab('payroll', true);
      } catch (error) {
        updateTabState('payroll', {
          error: error instanceof Error ? error.message : 'Unable to save payroll assignment'
        });
      } finally {
        setSavingSection(null);
      }
    });
  }, [
    employeeId,
    getRecurringComponentsForStructure,
    finishEditingTab,
    loadTab,
    payrollForm,
    payrollEditingAssignmentId,
    payrollStructures,
    updateTabState,
    buildPayrollFormFromAssignment,
    blockHistoricalMutation,
    isHistoricalRecord
  ]);

  const revisePayrollAssignment = useCallback(
    (assignment: PayrollAssignment, payload: PayrollRevisionPayload) => {
      if (isHistoricalRecord) {
        blockHistoricalMutation('payroll');
        return;
      }

      updateTabState('payroll', { error: null });
      setStatusMessage(null);
      setSavingSection('payroll');

      startTransition(async () => {
        try {
          await requestJson<{ assignment: PayrollAssignment }>(
            `/api/tenant/payroll/salary-assignments/${assignment.id}/revise`,
            {
              method: 'POST',
              body: JSON.stringify(payload)
            }
          );
          setStatusMessage('Salary revision created and the previous assignment was preserved.');
          finishEditingTab('payroll');
          await loadTab('payroll', true);
        } catch (error) {
          updateTabState('payroll', {
            error: error instanceof Error ? error.message : 'Unable to revise salary assignment'
          });
        } finally {
          setSavingSection(null);
        }
      });
    },
    [
      blockHistoricalMutation,
      finishEditingTab,
      isHistoricalRecord,
      loadTab,
      updateTabState
    ]
  );

  const deletePayrollAssignment = useCallback(
    (assignment: PayrollAssignment) => {
      if (isHistoricalRecord) {
        blockHistoricalMutation('payroll');
        return;
      }

      updateTabState('payroll', { error: null });
      setStatusMessage(null);
      confirmAction({
        title: 'Delete payroll assignment',
        message: `Delete the salary assignment "${assignment.salaryStructure?.name ?? 'Unknown structure'}" starting ${assignment.effectiveFrom}? Historical payroll runs and payslips that were already generated will remain available.`,
        confirmLabel: 'Delete assignment',
        confirmButtonClassName: 'btn-danger',
        onConfirm: () => {
          setSavingSection('payroll');

          startTransition(async () => {
            try {
              await requestJson(`/api/tenant/payroll/salary-assignments/${assignment.id}`, {
                method: 'DELETE'
              });
              setStatusMessage('Payroll assignment deleted.');
              await loadTab('payroll', true);
            } catch (error) {
              updateTabState('payroll', {
                error: error instanceof Error ? error.message : 'Unable to delete payroll assignment'
              });
            } finally {
              setSavingSection(null);
            }
          });
        }
      });
    },
    [blockHistoricalMutation, confirmAction, isHistoricalRecord, loadTab, updateTabState]
  );

  const saveLeaveOpeningBalance = useCallback(() => {
    if (isHistoricalRecord) {
      blockHistoricalMutation('leave');
      return;
    }

    updateTabState('leave', { error: null });
    setSavingSection('leave');

    startTransition(async () => {
      try {
        const parsedOpeningBalance = Number(leaveOpeningBalanceForm.openingBalance);
        if (!Number.isFinite(parsedOpeningBalance) || parsedOpeningBalance < 0) {
          throw new Error('Starting balance must be zero or greater.');
        }
        if (!leaveOpeningBalanceForm.bucketId) {
          throw new Error('Bucket is required.');
        }

        await requestJson(`/api/tenant/employees/${employeeId}/leave-balance`, {
          method: 'PATCH',
          body: JSON.stringify({
            bucketId: leaveOpeningBalanceForm.bucketId,
            openingBalance: parsedOpeningBalance,
            reason: leaveOpeningBalanceForm.reason.trim() || null
          })
        });

        setStatusMessage('Starting balance updated.');
        finishEditingTab('leave');
        await loadTab('leave', true);
      } catch (error) {
        updateTabState('leave', {
          error: error instanceof Error ? error.message : 'Unable to update starting balance'
        });
      } finally {
        setSavingSection(null);
      }
    });
  }, [
    blockHistoricalMutation,
    employeeId,
    finishEditingTab,
    isHistoricalRecord,
    leaveOpeningBalanceForm,
    loadTab,
    updateTabState
  ]);

  const saveLeaveManualAdjustment = useCallback(() => {
    if (isHistoricalRecord) {
      blockHistoricalMutation('leave');
      return;
    }

    updateTabState('leave', { error: null });
    setSavingSection('leave');

    startTransition(async () => {
      try {
        const parsedQuantity = Number(leaveManualAdjustmentForm.quantity);
        if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0) {
          throw new Error('Quantity must be greater than zero.');
        }
        if (!leaveManualAdjustmentForm.bucketId) {
          throw new Error('Bucket is required.');
        }
        const signedAmount =
          leaveManualAdjustmentForm.action === 'reduce' ? -parsedQuantity : parsedQuantity;

        await requestJson(`/api/tenant/employees/${employeeId}/leave-balance`, {
          method: 'PATCH',
          body: JSON.stringify({
            bucketId: leaveManualAdjustmentForm.bucketId,
            adjustmentAmount: signedAmount,
            reason: leaveManualAdjustmentForm.reason.trim() || null
          })
        });

        setStatusMessage('Manual adjustment saved.');
        finishEditingTab('leave');
        await loadTab('leave', true);
      } catch (error) {
        updateTabState('leave', {
          error: error instanceof Error ? error.message : 'Unable to save manual adjustment'
        });
      } finally {
        setSavingSection(null);
      }
    });
  }, [
    blockHistoricalMutation,
    employeeId,
    finishEditingTab,
    isHistoricalRecord,
    leaveManualAdjustmentForm,
    loadTab,
    updateTabState
  ]);

  const runLeaveAccrual = useCallback(() => {
    if (isHistoricalRecord) {
      blockHistoricalMutation('leave');
      return;
    }

    updateTabState('leave', { error: null });
    setStatusMessage(null);
    setSavingSection('leave');

    startTransition(async () => {
      try {
        await requestJson('/api/tenant/leave-balance', {
          method: 'POST',
          body: JSON.stringify({
            employeeId
          })
        });

        setStatusMessage('Accrual run completed.');
        await loadTab('leave', true);
      } catch (error) {
        updateTabState('leave', {
          error: error instanceof Error ? error.message : 'Unable to run accrual'
        });
      } finally {
        setSavingSection(null);
      }
    });
  }, [blockHistoricalMutation, employeeId, isHistoricalRecord, loadTab, updateTabState]);

  if (!employeeShell) {
    return (
      <div className="space-y-6">
        <PageHeader title="Loading employee" subtitle="" />
      </div>
    );
  }

  const activeTabState = tabState[activeTab];

  return (
    <div className="employee-detail-page space-y-6">
      <PageHeader
        title={employeeShell.displayName}
        subtitle=""
        actions={
          <Link href="/app/employees" className="btn-secondary no-underline">
            Back to Employees
          </Link>
        }
      />

      <EmployeePhotoUploader
        displayName={employeeShell.displayName}
        profilePhotoUrl={employeeShell.profilePhotoUrl}
        pending={pending}
        onFileSelected={uploadProfilePhoto}
        onRemove={removeProfilePhoto}
        onDownload={downloadProfilePhoto}
        downloadPending={profilePhotoDownloadPending}
        helperText={
          isHistoricalRecord
            ? 'Historical cycle view only. Open the current cycle to change the profile photo.'
            : 'Visible in ESS profile, HR records, and celebration cards. JPG, PNG, or WebP up to 5 MB.'
        }
        readOnly={isHistoricalRecord}
      />

      {isHistoricalRecord ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {historicalRecordMessage}
        </div>
      ) : null}

      {rejoinHistoryLoading || rejoinHistoryError || rejoinHistory.length > 1 ? (
        <SectionCard
          title="Rejoin History"
          description="Employee cycles for the same person, including previous historical records."
        >
          {rejoinHistoryLoading ? (
            <p className="text-sm text-[color:var(--text-muted)]">Loading rejoin history...</p>
          ) : rejoinHistoryError ? (
            <p className="feedback-error">{rejoinHistoryError}</p>
          ) : (
            <div className="space-y-3">
              {rejoinHistory.map((item, index) => {
                const isViewing = item.id === employeeId;
                const isCurrent =
                  item.id === (currentCycle?.id ?? item.id);

                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[1.25rem] border border-[color:var(--border)] bg-white px-4 py-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900">{item.displayName}</p>
                        <span className={isCurrent ? 'status-pill-success' : 'status-pill-neutral'}>
                          {isCurrent ? 'Current cycle' : 'Historical cycle'}
                        </span>
                        {isViewing && !isCurrent ? (
                          <span className="status-pill-warning">Viewing</span>
                        ) : null}
                      </div>
                      <p className="text-sm text-[color:var(--text-muted)]">
                        {item.email}
                        {item.employeeCode ? ` · ${item.employeeCode}` : ''}
                      </p>
                      <p className="text-xs text-[color:var(--text-muted)]">
                        Status: {item.employeeStatus} · Employment: {item.employmentStatus}
                        {item.joinDate ? ` · Joined ${formatDisplayDate(item.joinDate)}` : ''}
                        {!isCurrent && item.archivedAt
                          ? ` · Archived ${formatDisplayDate(item.archivedAt)}`
                          : ''}
                      </p>
                    </div>
                    <Link
                      href={`/app/employees/${item.id}`}
                      className="btn-secondary !rounded-full !px-4 !py-2 no-underline"
                    >
                      {isViewing ? 'Viewing' : 'Open record'}
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      ) : null}

      <div className="employee-detail-tabs border-b border-[color:var(--border)]">
        <div className="flex flex-wrap gap-6">
          {tabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setActiveTab(tab.value);
                const nextUrl = new URL(window.location.href);
                nextUrl.searchParams.set('tab', tab.value);
                window.history.replaceState(
                  window.history.state,
                  '',
                  `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`
                );
                void loadTab(tab.value);
              }}
              className={`tab-button ${activeTab === tab.value ? 'tab-button-active' : ''}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="employee-detail-content">
      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}

      {activeTabState.loading ? (
        <EmployeeDetailTabSkeleton
          label={tabs.find((tab) => tab.value === activeTab)?.label ?? 'Tab'}
        />
      ) : null}

      {!activeTabState.loading && activeTab === 'general' ? (
        <GeneralTab
          error={tabState.general.error}
          form={generalForm}
          saving={savingSection === 'general'}
          onChange={(patch) => {
            setGeneralForm((current) => ({ ...current, ...patch }));
            const dirtyFields = Object.keys(patch).flatMap((field) => {
              if (field === 'currentAddress') {
                return generalForm.commuteSameAsCurrent
                  ? generalAddressPayloadFields
                  : generalAddressPayloadFields.slice(0, 7);
              }

              if (field === 'commuteAddress') {
                return generalAddressPayloadFields.slice(7);
              }

              if (field === 'commuteSameAsCurrent') {
                return generalAddressPayloadFields.slice(7);
              }

              return [field];
            });
            markTabFieldsDirty('general', dirtyFields);
          }}
          onStartEdit={() => { startEditingTab('general'); }}
          onCancelEdit={() => { void cancelEditingTab('general'); }}
          onSave={() => {
            try {
              if (
                generalForm.personalEmail.trim() &&
                !isValidEmailAddress(generalForm.personalEmail)
              ) {
                updateTabState('general', { error: 'Invalid personal email address.' });
                requestAnimationFrame(() => {
                  document.getElementById('employee-personal-email')?.focus();
                });
                return;
              }

              const normalizedPhone = normalizeInternationalPhoneInput(generalForm.phone);
              confirmAction({
                title: 'Save general details',
                message: 'Save changes to General details?',
                confirmLabel: 'Save changes',
                onConfirm: () => {
                saveSection(
                  'general',
                  {
                    namePrefix: generalForm.namePrefix || null,
                    professionalReferences: generalForm.professionalReferences.map((reference) => ({
                      name: reference.name || null,
                      contactNumber: normalizeInternationalPhoneInput(reference.contactNumber),
                      email: reference.email || null,
                      designation: reference.designation || null,
                      organizationName: reference.organizationName || null
                    })),
                    firstName: generalForm.firstName,
                    lastName: generalForm.lastName,
                    email: generalForm.email,
                    personalEmail: generalForm.personalEmail || null,
                    phone: normalizedPhone,
                    dateOfBirth: generalForm.dateOfBirth || null,
                    gender: generalForm.gender || null,
                    currentAddressStreetName: generalForm.currentAddress.streetName || null,
                    currentAddressLandmark: generalForm.currentAddress.landmark || null,
                    currentAddressCity: generalForm.currentAddress.city || null,
                    currentAddressDistrict: generalForm.currentAddress.district || null,
                    currentAddressState: generalForm.currentAddress.state || null,
                    currentAddressPostalCode: generalForm.currentAddress.postalCode || null,
                    currentAddressCountry: generalForm.currentAddress.country || null,
                    commuteAddressStreetName: generalForm.commuteSameAsCurrent
                      ? generalForm.currentAddress.streetName || null
                      : generalForm.commuteAddress.streetName || null,
                    commuteAddressLandmark: generalForm.commuteSameAsCurrent
                      ? generalForm.currentAddress.landmark || null
                      : generalForm.commuteAddress.landmark || null,
                    commuteAddressCity: generalForm.commuteSameAsCurrent
                      ? generalForm.currentAddress.city || null
                      : generalForm.commuteAddress.city || null,
                    commuteAddressDistrict: generalForm.commuteSameAsCurrent
                      ? generalForm.currentAddress.district || null
                      : generalForm.commuteAddress.district || null,
                    commuteAddressState: generalForm.commuteSameAsCurrent
                      ? generalForm.currentAddress.state || null
                      : generalForm.commuteAddress.state || null,
                    commuteAddressPostalCode: generalForm.commuteSameAsCurrent
                      ? generalForm.currentAddress.postalCode || null
                      : generalForm.commuteAddress.postalCode || null,
                    commuteAddressCountry: generalForm.commuteSameAsCurrent
                      ? generalForm.currentAddress.country || null
                      : generalForm.commuteAddress.country || null,
                    commuteAddressSameAsCurrent: generalForm.commuteSameAsCurrent
                  },
                  'General details updated.'
                );
                }
              });
            } catch (error) {
              updateTabState('general', {
                error: error instanceof Error ? error.message : 'Unable to save general details'
              });
            }
          }}
        />
      ) : null}

      {!activeTabState.loading && activeTab === 'personal' ? (
        <PersonalTab
          mode="personal"
          error={tabState.personal.error}
          form={personalForm}
          isEditing={editingTabs.personal}
          saving={savingSection === 'personal'}
          onChange={(patch) => {
            setPersonalForm((current) => ({ ...current, ...patch }));
            markTabFieldsDirty('personal', Object.keys(patch));
          }}
          onStartEdit={() => { startEditingTab('personal'); }}
          onCancelEdit={() => { void cancelEditingTab('personal'); }}
          onSave={() => {
            try {
              const parentGuardianPhone = normalizeInternationalPhoneInput(
                personalForm.parentGuardianPhone
              );
              const secondParentGuardianPhone = normalizeInternationalPhoneInput(
                personalForm.secondParentGuardianPhone
              );
              const spouseContactNumber = normalizeInternationalPhoneInput(
                personalForm.spouseContactNumber
              );
              confirmAction({
                title: 'Save personal information',
                message: 'Save changes to Personal information?',
                confirmLabel: 'Save changes',
                onConfirm: () => {
                saveSection(
                  'personal',
                  {
                    parentGuardianName: personalForm.parentGuardianName || null,
                    parentGuardianPhone,
                    parentGuardianDateOfBirth: personalForm.parentGuardianDateOfBirth || null,
                    secondParentGuardianName: personalForm.secondParentGuardianName || null,
                    secondParentGuardianPhone,
                    secondParentGuardianDateOfBirth:
                      personalForm.secondParentGuardianDateOfBirth || null,
                    maritalStatus: personalForm.maritalStatus || null,
                    spouseName: personalForm.spouseName || null,
                    spouseContactNumber,
                    spouseDateOfBirth: personalForm.spouseDateOfBirth || null,
                    marriageAnniversaryDate: personalForm.marriageAnniversaryDate || null,
                    bloodGroup: personalForm.bloodGroup || null,
                  },
                  'Personal information updated.'
                );
                }
              });
            } catch (error) {
              updateTabState('personal', {
                error: error instanceof Error ? error.message : 'Unable to save personal info'
              });
            }
          }}
        />
      ) : null}

      {!activeTabState.loading && activeTab === 'health' ? (
        <PersonalTab
          mode="health"
          error={tabState.health.error}
          form={healthForm}
          isEditing={editingTabs.health}
          saving={savingSection === 'health'}
          onChange={(patch) => {
            setHealthForm((current) => ({ ...current, ...patch }));
            markTabFieldsDirty('health', Object.keys(patch));
          }}
          onStartEdit={() => { startEditingTab('health'); }}
          onCancelEdit={() => { void cancelEditingTab('health'); }}
          onSave={() => {
            const emergencyMedicalContactNumber = normalizeInternationalPhoneInput(
              healthForm.emergencyMedicalContactNumber
            );

            confirmAction({
              title: 'Save health information',
              message: 'Save changes to Health details?',
              confirmLabel: 'Save changes',
              onConfirm: () => {
                saveSection(
                  'health',
                  {
                    bloodGroup: healthForm.bloodGroup || null,
                    medicalContactPersonName: healthForm.medicalContactPersonName || null,
                    emergencyMedicalContactNumber,
                    medicalConditions: healthForm.medicalConditions || null,
                    allergies: healthForm.allergies || null,
                    currentMedicationsOrSupplements:
                      healthForm.currentMedicationsOrSupplements || null,
                    pastSurgeriesOrProcedures: healthForm.pastSurgeriesOrProcedures || null,
                    mentalHealthHistory: healthForm.mentalHealthHistory || null,
                    immunizationStatus: healthForm.immunizationStatus || null,
                    tobaccoUse: healthForm.tobaccoUse || null,
                    tobaccoFrequencyType: healthForm.tobaccoFrequencyType || null,
                    alcoholUse: healthForm.alcoholUse || null,
                    alcoholFrequencyQuantity: healthForm.alcoholFrequencyQuantity || null,
                    exerciseFrequency: healthForm.exerciseFrequency || null,
                    exerciseRoutineDetails: healthForm.exerciseRoutineDetails || null,
                    wakeUpTime: healthForm.wakeUpTime || null,
                    sleepTime: healthForm.sleepTime || null,
                    medicalNotes: healthForm.medicalNotes || null
                  },
                  'Health details updated.'
                );
              }
            });
          }}
        />
      ) : null}

      {!activeTabState.loading && activeTab === 'employment' ? (
        <EmploymentTab
          error={tabState.employment.error}
          form={employmentForm}
          currentEmployeeBand={currentEmployeeBand}
          bandHistory={employeeBandHistory}
          isEditing={editingTabs.employment}
          options={employmentOptions}
          saving={savingSection === 'employment'}
          onChange={(patch) => {
            setEmploymentForm((current) => ({ ...current, ...patch }));
            markTabFieldsDirty('employment', Object.keys(patch));
          }}
          onStartEdit={() => { startEditingTab('employment'); }}
          onCancelEdit={() => { void cancelEditingTab('employment'); }}
          onSave={() =>
            {
              confirmAction({
                title: 'Save employment details',
                message: 'Save changes to Employment details?',
                confirmLabel: 'Save changes',
                onConfirm: () => {
                saveSection(
                  'employment',
                  {
                    employeeCode: employmentForm.employeeCode || null,
                    joinDate: employmentForm.joinDate || null,
                    joiningCompanyName: employmentForm.joiningCompanyName || null,
                    employeeBandId: employmentForm.employeeBandId || null,
                    bandEffectiveFrom: employmentForm.bandEffectiveFrom || null,
                    bandChangeReason: employmentForm.bandChangeReason || null,
                    designation: employmentForm.designation || null,
                    departmentId: employmentForm.departmentId || null,
                    office: employmentForm.office || null,
                    managerEmployeeId: employmentForm.managerEmployeeId || null,
                    lineManagerName: employmentForm.lineManagerName || null,
                    workMode: employmentForm.workMode || null,
                    employmentType: employmentForm.employmentType || null,
                    standardWorkingDays: employmentForm.standardWorkingDays
                      ? Number(employmentForm.standardWorkingDays)
                      : null,
                    plannedConfirmationDate: employmentForm.plannedConfirmationDate || null,
                    actualConfirmationDate: employmentForm.actualConfirmationDate || null,
                    oneYearCompletionDate: employmentForm.oneYearCompletionDate || null,
                    oneYearSalaryRevisionDate:
                      employmentForm.oneYearSalaryRevisionDate || null,
                    employeeStatus: employmentForm.employeeStatus
                  },
                  'Employment details updated.'
                );
                }
              });
            }
          }
        />
      ) : null}

      {!activeTabState.loading && activeTab === 'compliance' ? (
        <ComplianceTab
          error={tabState.compliance.error}
          form={complianceForm}
          isEditing={editingTabs.compliance}
          saving={savingSection === 'compliance'}
          onChange={(patch) => {
            setComplianceForm((current) => {
              const nextForm = { ...current, ...patch };

              if (patch.panNumber !== undefined) {
                nextForm.panNumber = normalizePanNumberInput(patch.panNumber);
              }

              if (patch.aadhaarNumber !== undefined) {
                nextForm.aadhaarNumber = formatAadhaarNumberInput(patch.aadhaarNumber);
              }

              return nextForm;
            });
            markTabFieldsDirty('compliance', Object.keys(patch));
          }}
          onStartEdit={() => { startEditingTab('compliance'); }}
          onCancelEdit={() => { void cancelEditingTab('compliance'); }}
          onSave={() =>
            {
              const normalizedPanNumber = normalizePanNumberInput(complianceForm.panNumber);
              const formattedAadhaarNumber = formatAadhaarNumberInput(
                complianceForm.aadhaarNumber
              );

              if (normalizedPanNumber && !PAN_REGEX.test(normalizedPanNumber)) {
                updateTabState('compliance', {
                  error: 'PAN number must be in format AAAAA9999A.'
                });
                return;
              }

              if (formattedAadhaarNumber && !AADHAAR_REGEX.test(formattedAadhaarNumber)) {
                updateTabState('compliance', {
                  error: 'Aadhaar number must be 12 digits in the format 1234 5678 9012.'
                });
                return;
              }

              confirmAction({
                title: 'Save compliance details',
                message: 'Save changes to Compliance details?',
                confirmLabel: 'Save changes',
                onConfirm: () => {
                saveSection(
                  'compliance',
                  {
                    panNumber: normalizedPanNumber || null,
                    aadhaarNumber: formattedAadhaarNumber || null,
                    uanNumber: complianceForm.uanNumber || null,
                    esicNumber: complianceForm.esicNumber || null,
                    epsAccountNumber: complianceForm.epsAccountNumber || null
                  },
                  'Compliance details updated.'
                );
                }
              });
            }
          }
        />
      ) : null}

      {!activeTabState.loading && activeTab === 'banking' ? (
        <BankingTab
          error={tabState.banking.error}
          form={bankingForm}
          details={bankingDetails}
          cancelledChequeFile={cancelledChequeFile}
          isEditing={editingTabs.banking}
          saving={savingSection === 'banking'}
          onChange={(patch) => {
            setBankingForm((current) => ({ ...current, ...patch }));
            markTabFieldsDirty('banking', Object.keys(patch));
          }}
          onCancelledChequeFileChange={setCancelledChequeFile}
          onStartEdit={() => { startEditingTab('banking'); }}
          onCancelEdit={() => { void cancelEditingTab('banking'); }}
          onSave={() => {
            confirmAction({
              title: 'Save banking details',
              message: 'Save changes to Banking details?',
              confirmLabel: 'Save changes',
              onConfirm: saveBankingSection
            });
          }}
        />
      ) : null}

      {!activeTabState.loading && activeTab === 'leave' ? (
        <LeaveTab
          employeeId={employeeId}
          error={tabState.leave.error}
          data={leaveData}
          openingBalanceForm={leaveOpeningBalanceForm}
          manualAdjustmentForm={leaveManualAdjustmentForm}
          isEditing={editingTabs.leave}
          saving={savingSection === 'leave'}
          onChangeOpeningBalance={(patch) => {
            setLeaveOpeningBalanceForm((current) => ({ ...current, ...patch }));
          }}
          onChangeManualAdjustment={(patch) => {
            setLeaveManualAdjustmentForm((current) => ({ ...current, ...patch }));
          }}
          onStartEdit={() => { startEditingTab('leave'); }}
          onCancelEdit={() => { void cancelEditingTab('leave'); }}
          onSaveOpeningBalance={() => {
            confirmAction({
              title: 'Save starting balance',
              message: 'Save the starting balance changes?',
              confirmLabel: 'Save changes',
              onConfirm: saveLeaveOpeningBalance
            });
          }}
          onSaveManualAdjustment={() => {
            confirmAction({
              title: 'Save manual adjustment',
              message: 'Save this manual leave adjustment?',
              confirmLabel: 'Save adjustment',
              onConfirm: saveLeaveManualAdjustment
            });
          }}
          onRunAccrual={runLeaveAccrual}
          onImportCompleted={async () => {
            setStatusMessage('Leave import completed.');
            await loadTab('leave', true);
          }}
        />
      ) : null}

      {!activeTabState.loading && activeTab === 'documents' ? (
        <DocumentsTab
          categories={documentCategories}
          documents={documents}
          archivedDocuments={archivedDocuments}
          error={tabState.documents.error}
          form={documentForm}
          formMode={documentFormMode}
          saving={savingSection === 'documents'}
          showAddDocumentForm={showAddDocumentForm}
          draftFiles={documentDraftFiles}
          removedAttachmentIds={documentRemovedAttachmentIds}
          editingDocumentId={editingDocumentId}
          onChange={(patch) => { setDocumentForm((current) => ({ ...current, ...patch })); }}
          onAddFiles={addDocumentDraftFiles}
          onRemoveDraftFile={removeDocumentDraftFile}
          onToggleAttachmentRemoval={toggleDocumentAttachmentRemoval}
          onSave={saveDocument}
          onToggleForm={() => {
            if (showAddDocumentForm) {
              setShowAddDocumentForm(false);
              setDocumentFormMode('create');
              setEditingDocumentId(null);
              setDocumentDraftFiles([]);
              setDocumentRemovedAttachmentIds([]);
              return;
            }

            openCreateDocumentForm();
          }}
          onEdit={openEditDocumentForm}
          onArchive={archiveDocument}
        />
      ) : null}

      {!activeTabState.loading && activeTab === 'payroll' ? (
        <PayrollTab
          error={tabState.payroll.error}
          assignments={payrollAssignments}
          generatedPayslips={generatedPayslips}
          payslipProfile={payslipProfile}
          salaryStructures={payrollStructures}
          employeeBands={payrollBands}
          currentPayrollBand={currentPayrollBand}
          legacyPayslips={legacyPayslips}
          form={payrollForm}
          editingAssignmentId={payrollEditingAssignmentId}
          isEditing={editingTabs.payroll}
          saving={savingSection === 'payroll'}
          onChange={(patch) => {
            setPayrollForm((current) => {
            const next = { ...current, ...patch };

              if (
                patch.salaryStructureId !== undefined &&
                patch.salaryStructureId !== current.salaryStructureId
              ) {
                const nextStructure =
                  payrollStructures.find((structure) => structure.id === patch.salaryStructureId) ?? null;
                next.recurringInputValues = mergeRecurringInputValues(
                  nextStructure,
                  current.recurringInputValues
                );
              }

              return next;
            });
          }}
          onStartEdit={startPayrollEditing}
          onEditAssignment={editPayrollAssignment}
          onReviseAssignment={revisePayrollAssignment}
          onCancelEdit={() => { void cancelEditingTab('payroll'); }}
          onSave={() => {
            confirmAction({
              title: payrollEditingAssignmentId ? 'Update payroll assignment' : 'Save payroll assignment',
              message: payrollEditingAssignmentId
                ? 'Update the current payroll assignment?'
                : 'Save the payroll assignment setup?',
              confirmLabel: payrollEditingAssignmentId ? 'Update assignment' : 'Save assignment',
              onConfirm: savePayrollAssignment
            });
          }}
          onDeleteAssignment={deletePayrollAssignment}
          expandedGeneratedPayslipId={expandedGeneratedPayslipId}
          onToggleGeneratedPayslip={(payslipId) => {
            setExpandedGeneratedPayslipId((current) => (current === payslipId ? null : payslipId));
          }}
        />
      ) : null}

      {!activeTabState.loading && activeTab === 'exit' ? (
        <ExitTab
          error={tabState.exit.error}
          form={exitForm}
          linkedExitCase={linkedExitCase}
          isEditing={editingTabs.exit}
          saving={savingSection === 'exit'}
          onChange={(patch) => {
            setExitForm((current) => ({ ...current, ...patch }));
            markTabFieldsDirty('exit', Object.keys(patch));
          }}
          onStartEdit={() => { startEditingTab('exit'); }}
          onCancelEdit={() => { void cancelEditingTab('exit'); }}
          onSave={() =>
            {
              confirmAction({
                title: 'Save exit details',
                message: 'Save changes to Exit details?',
                confirmLabel: 'Save changes',
                onConfirm: () => {
                saveSection(
                  'exit',
                  {
                    employmentStatus: exitForm.employmentStatus,
                    resignationDate: exitForm.resignationDate || null,
                    lastWorkingDay: exitForm.lastWorkingDay || null,
                    fullAndFinalSettlementDate: exitForm.fullAndFinalSettlementDate || null,
                    experienceLetterSerialNumber:
                      exitForm.experienceLetterSerialNumber || null,
                    relievingLetterSerialNumber:
                      exitForm.relievingLetterSerialNumber || null
                  },
                  'Exit details updated.'
                );
                }
              });
            }
          }
        />
      ) : null}

      {!activeTabState.loading && activeTab === 'settings' ? (
        <SettingsTab
          accountStateLabel={settingsAccountStateLabel}
          error={tabState.settings.error}
          form={settingsForm}
          isEditing={editingTabs.settings}
          saving={savingSection === 'settings'}
          timezoneOptions={timezoneOptions}
          onChange={(patch) => {
            setSettingsForm((current) => ({ ...current, ...patch }));
            markTabFieldsDirty('settings', Object.keys(patch));
          }}
          onStartEdit={() => { startEditingTab('settings'); }}
          onCancelEdit={() => { void cancelEditingTab('settings'); }}
          onSave={() =>
            {
              confirmAction({
                title: 'Save settings',
                message: 'Save changes to Settings?',
                confirmLabel: 'Save changes',
                onConfirm: () => {
                saveSection(
                  'settings',
                  {
                    loginAccessEnabled: settingsForm.loginAccessEnabled,
                    loginEmail: settingsForm.loginAccessEnabled
                      ? settingsForm.loginEmail || generalForm.email
                      : null,
                    loginRole:
                      settingsForm.loginRole === 'tenant_admin' ? 'tenant_admin' : 'employee',
                    allowPasswordLogin: settingsForm.loginAccessEnabled
                      ? settingsForm.allowPasswordLogin
                      : false,
                    allowGoogleLogin: settingsForm.loginAccessEnabled
                      ? settingsForm.allowGoogleLogin
                      : false,
                    allowMicrosoftLogin: settingsForm.loginAccessEnabled
                      ? settingsForm.allowMicrosoftLogin
                      : false,
                    loginPassword: settingsForm.loginPassword || undefined,
                    timezone: settingsForm.timezone || null
                  },
                  'Settings updated.'
                );
                }
              });
            }
          }
        />
      ) : null}

      {!activeTabState.loading && activeTab === 'scheduleOverride' ? (
        <ScheduleOverrideTab
          error={tabState.scheduleOverride.error}
          form={scheduleForm}
          isEditing={editingTabs.scheduleOverride}
          resolvedWorkSchedule={resolvedWorkSchedule}
          saving={savingSection === 'scheduleOverride'}
          workSchedules={workSchedules}
          onChange={(patch) => { setScheduleForm((current) => ({ ...current, ...patch })); }}
          onStartEdit={() => { startEditingTab('scheduleOverride'); }}
          onCancelEdit={() => { void cancelEditingTab('scheduleOverride'); }}
          onEndOverride={() => {
            confirmAction({
              title: 'End schedule override',
              message: 'End the current schedule override?',
              confirmLabel: 'End override',
              onConfirm: () => {
                saveEmployeeScheduleOverride(true);
              }
            });
          }}
          onSave={() => {
            confirmAction({
              title: 'Save schedule override',
              message: 'Save the schedule override changes?',
              confirmLabel: 'Save changes',
              onConfirm: () => {
                saveEmployeeScheduleOverride(false);
              }
            });
          }}
        />
      ) : null}

      {!activeTabState.loading && activeTab === 'assets' ? (
        <EmployeeAssetsTab employeeId={employeeId} />
      ) : null}
      </div>

      {pending ? <p className="text-sm text-[color:var(--text-muted)]">Saving changes...</p> : null}

      {pendingConfirmation ? (
        <ConfirmModal
          open={Boolean(pendingConfirmation)}
          title={pendingConfirmation.title}
          message={pendingConfirmation.message}
          confirmLabel={pendingConfirmation.confirmLabel}
          confirmButtonClassName={pendingConfirmation.confirmButtonClassName}
          pending={Boolean(savingSection)}
          onConfirm={handleConfirmAction}
          onCancel={() => {
            if (savingSection) {
              return;
            }

            setPendingConfirmation(null);
          }}
        />
      ) : null}
    </div>
  );
}

type GeneralTabProps = {
  error: string | null;
  form: GeneralForm;
  saving: boolean;
  onChange: (patch: Partial<GeneralForm>) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSave: () => void;
};

function GeneralTab({
  error,
  form,
  saving,
  onChange,
  onStartEdit,
  onCancelEdit,
  onSave
}: GeneralTabProps) {
  type GeneralCardKey = 'basic' | 'contact' | 'currentAddress' | 'commuteAddress' | 'references';
  const [editingCards, setEditingCards] = useState<Record<GeneralCardKey, boolean>>({
    basic: false,
    contact: false,
    currentAddress: false,
    commuteAddress: false,
    references: false
  });

  const startCardEdit = (card: GeneralCardKey) => {
    onStartEdit();
    setEditingCards((current) => ({ ...current, [card]: true }));
  };

  const resetEditingCards = () => {
    setEditingCards({
      basic: false,
      contact: false,
      currentAddress: false,
      commuteAddress: false,
      references: false
    });
  };

  const cancelCardEdit = () => {
    resetEditingCards();
    onCancelEdit();
  };

  const saveCard = () => {
    onSave();
    resetEditingCards();
  };

  const cardActions = (card: GeneralCardKey) =>
    renderEditModeActions({
      isEditing: editingCards[card],
      saving,
      onStartEdit: () => { startCardEdit(card); },
      onCancelEdit: cancelCardEdit
    });

  const cardSaveButton = (card: GeneralCardKey, label: string) =>
    editingCards[card] ? (
      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={saveCard}
          disabled={saving}
          className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? 'Saving...' : label}
        </button>
      </div>
    ) : null;

  const personalEmailError =
    form.personalEmail.trim() && !isValidEmailAddress(form.personalEmail)
      ? 'Invalid email'
      : null;

  const updateProfessionalReference = (
    index: number,
    patch: Partial<ProfessionalReferenceForm>
  ) => {
    onChange({
      professionalReferences: form.professionalReferences.map((reference, referenceIndex) =>
        referenceIndex === index ? { ...reference, ...patch } : reference
      )
    });
  };

  const addProfessionalReference = () => {
    onChange({
      professionalReferences: [
        ...form.professionalReferences,
        createEmptyProfessionalReferenceForm()
      ]
    });
  };

  const removeProfessionalReference = (index: number) => {
    onChange({
      professionalReferences: form.professionalReferences.filter(
        (_, referenceIndex) => referenceIndex !== index
      )
    });
  };

  const updateCurrentAddress = (patch: Partial<AddressSectionForm>) => {
    const nextCurrentAddress = { ...form.currentAddress, ...patch };
    onChange({
      currentAddress: nextCurrentAddress,
      ...(form.commuteSameAsCurrent
        ? {
            commuteAddress: nextCurrentAddress
          }
        : {})
    });
  };

  const updateCommuteAddress = (patch: Partial<AddressSectionForm>) => {
    onChange({
      commuteAddress: { ...form.commuteAddress, ...patch }
    });
  };

  return (
    <SectionCard
      title="Personal and contact info"
      description="Capture identity and contact data."
      className="employee-detail-card"
    >
      {renderTabFeedback(error)}
      <div className="relative">
        {renderSavingOverlay(saving, 'Saving general details...')}
        <div className={getSectionInteractionClass(saving, true)}>
          <fieldset disabled={saving} className="space-y-4">
            <div className="employee-detail-subcard">
              <div className="employee-detail-subcard-header">
                <p className="text-sm font-semibold text-slate-900">Basic details</p>
                {cardActions('basic')}
              </div>
              <fieldset disabled={!editingCards.basic || saving}>
              <div className="mt-4 grid gap-4 md:grid-cols-[minmax(8rem,12rem)_minmax(0,1fr)_minmax(0,1fr)]">
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Salutation
                <select
                  value={form.namePrefix}
                  onChange={(event) =>
                    { onChange({ namePrefix: event.target.value as GeneralForm['namePrefix'] }); }
                  }
                  className="control-input"
                >
                  <option value="">Not set</option>
                  {SALUTATION_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                  {LEGACY_SALUTATION_OPTIONS.some((option) => option.value === form.namePrefix)
                    ? LEGACY_SALUTATION_OPTIONS.filter(
                        (option) => option.value === form.namePrefix
                      ).map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label} (legacy)
                        </option>
                      ))
                    : null}
                </select>
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <span>First name <span className="text-red-600" aria-hidden="true">*</span></span>
                <input
                  required
                  value={form.firstName}
                  onChange={(event) => { onChange({ firstName: event.target.value }); }}
                  className="control-input"
                  placeholder="e.g. Rajesh"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <span>Last name <span className="text-red-600" aria-hidden="true">*</span></span>
                <input
                  required
                  value={form.lastName}
                  onChange={(event) => { onChange({ lastName: event.target.value }); }}
                  className="control-input"
                  placeholder="e.g. Kumar"
                />
              </label>
              </div>
              {cardSaveButton('basic', 'Save basic details')}
              </fieldset>
            </div>

            <div className="employee-detail-subcard">
              <div className="employee-detail-subcard-header">
                <p className="text-sm font-semibold text-slate-900">Contact information</p>
                {cardActions('contact')}
              </div>
              <fieldset disabled={!editingCards.contact || saving}>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <span>Work email <span className="text-red-600" aria-hidden="true">*</span></span>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(event) => { onChange({ email: event.target.value }); }}
                  className="control-input"
                  placeholder="e.g. rajesh.kumar@company.com"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Personal email
                <input
                  type="email"
                  id="employee-personal-email"
                  value={form.personalEmail}
                  onChange={(event) => { onChange({ personalEmail: event.target.value }); }}
                  aria-invalid={Boolean(personalEmailError)}
                  aria-describedby={personalEmailError ? 'employee-personal-email-error' : undefined}
                  className={`control-input ${personalEmailError ? 'border-red-500 focus:border-red-500 focus:ring-red-200' : ''}`}
                  placeholder="e.g. rajesh.kumar@gmail.com"
                />
                {personalEmailError ? (
                  <p id="employee-personal-email-error" className="text-xs font-medium text-red-600">
                    {personalEmailError}
                  </p>
                ) : null}
              </label>
              <InternationalPhoneInput
                label="Phone"
                value={form.phone}
                onChange={(nextValue) => { onChange({ phone: nextValue }); }}
                placeholder="Enter national number"
                hint="Select the country code first. The number is validated against that country before saving."
              />
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Birth date
                <FormattedDateInput
                  value={form.dateOfBirth}
                  onChange={(event) => { onChange({ dateOfBirth: event.target.value }); }}
                  className="control-input"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Gender
                <select
                  value={form.gender}
                  onChange={(event) =>
                    { onChange({ gender: event.target.value as GeneralForm['gender'] }); }
                  }
                  className="control-input"
                >
                  <option value="">Not set</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="transgender">Transgender</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </select>
              </label>
              </div>
              {cardSaveButton('contact', 'Save contact information')}
              </fieldset>
            </div>

          <div className="mt-4 space-y-6">
            <div className="employee-detail-subcard">
              <div className="employee-detail-subcard-header">
                <p className="section-label">Current address</p>
                {cardActions('currentAddress')}
              </div>
              <fieldset disabled={!editingCards.currentAddress || saving}>
              <div className="mt-3 grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)] md:col-span-2">
                  Street / house / apartment
                  <input
                    value={form.currentAddress.streetName}
                    onChange={(event) =>
                      { updateCurrentAddress({ streetName: event.target.value }); }
                    }
                    className="control-input"
                    placeholder="e.g. Flat No. 302, Block B"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Landmark
                  <input
                    value={form.currentAddress.landmark}
                    onChange={(event) => {
                      updateCurrentAddress({ landmark: event.target.value });
                    }}
                    className="control-input"
                    placeholder="e.g. Near City Mall"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  City
                  <input
                    value={form.currentAddress.city}
                    onChange={(event) => { updateCurrentAddress({ city: event.target.value }); }}
                    className="control-input"
                    placeholder="e.g. Bengaluru"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  District
                  <input
                    value={form.currentAddress.district}
                    onChange={(event) =>
                      { updateCurrentAddress({ district: event.target.value }); }
                    }
                    className="control-input"
                    placeholder="e.g. Bengaluru Urban"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  State / province / region
                  <input
                    value={form.currentAddress.state}
                    onChange={(event) => { updateCurrentAddress({ state: event.target.value }); }}
                    className="control-input"
                    placeholder="e.g. Karnataka"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Postal code
                  <input
                    value={form.currentAddress.postalCode}
                    onChange={(event) =>
                      { updateCurrentAddress({ postalCode: event.target.value }); }
                    }
                    className="control-input"
                    placeholder="e.g. 560103"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Country
                  <input
                    value={form.currentAddress.country}
                    onChange={(event) => { updateCurrentAddress({ country: event.target.value }); }}
                    className="control-input"
                    placeholder="e.g. India"
                  />
                </label>
              </div>
              {cardSaveButton('currentAddress', 'Save current address')}
              </fieldset>
            </div>

            <div className="employee-detail-subcard">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="section-label">Commute address</p>
                <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-sm text-[color:var(--text-muted)]">
                  <input
                    type="checkbox"
                    checked={form.commuteSameAsCurrent}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      onChange({
                        commuteSameAsCurrent: checked,
                        commuteAddress: checked
                          ? form.currentAddress
                          : form.commuteAddress
                      });
                    }}
                    className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                  />
                  Same as current address
                </label>
                {cardActions('commuteAddress')}
                </div>
              </div>
              <fieldset disabled={!editingCards.commuteAddress || saving}>
              <div className="mt-3 grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)] md:col-span-2">
                  Street / house / apartment
                  <input
                    value={form.commuteAddress.streetName}
                    onChange={(event) =>
                      { updateCommuteAddress({ streetName: event.target.value }); }
                    }
                    disabled={form.commuteSameAsCurrent}
                    className="control-input"
                    placeholder="e.g. 10 Downing Street"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Landmark
                  <input
                    value={form.commuteAddress.landmark}
                    onChange={(event) => {
                      updateCommuteAddress({ landmark: event.target.value });
                    }}
                    disabled={form.commuteSameAsCurrent}
                    className="control-input"
                    placeholder="e.g. Opposite Central Park"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  City
                  <input
                    value={form.commuteAddress.city}
                    onChange={(event) => { updateCommuteAddress({ city: event.target.value }); }}
                    disabled={form.commuteSameAsCurrent}
                    className="control-input"
                    placeholder="e.g. London"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  District
                  <input
                    value={form.commuteAddress.district}
                    onChange={(event) =>
                      { updateCommuteAddress({ district: event.target.value }); }
                    }
                    disabled={form.commuteSameAsCurrent}
                    className="control-input"
                    placeholder="e.g. Central London"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  State / province / region
                  <input
                    value={form.commuteAddress.state}
                    onChange={(event) => { updateCommuteAddress({ state: event.target.value }); }}
                    disabled={form.commuteSameAsCurrent}
                    className="control-input"
                    placeholder="e.g. Greater London"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Postal code
                  <input
                    value={form.commuteAddress.postalCode}
                    onChange={(event) =>
                      { updateCommuteAddress({ postalCode: event.target.value }); }
                    }
                    disabled={form.commuteSameAsCurrent}
                    className="control-input"
                    placeholder="e.g. SW1A 2AA"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Country
                  <input
                    value={form.commuteAddress.country}
                    onChange={(event) => { updateCommuteAddress({ country: event.target.value }); }}
                    disabled={form.commuteSameAsCurrent}
                    className="control-input"
                    placeholder="e.g. United Kingdom"
                  />
                </label>
              </div>
              {cardSaveButton('commuteAddress', 'Save commute address')}
              </fieldset>
            </div>

            <div className="employee-detail-subcard">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="section-label">Professional references</p>
                <div className="flex items-center gap-3">
                {editingCards.references ? (
                  <button
                    type="button"
                    onClick={addProfessionalReference}
                    className="btn-secondary"
                  >
                    Add reference
                  </button>
                ) : null}
                {cardActions('references')}
                </div>
              </div>
              <fieldset disabled={!editingCards.references || saving}>
              <div className="mt-3 space-y-4">
                {form.professionalReferences.length === 0 ? (
                  <div className="rounded-[var(--radius-lg)] border border-dashed border-[color:var(--border)] bg-slate-50/60 p-4 text-sm text-[color:var(--text-muted)]">
                    No professional references added yet.
                  </div>
                ) : (
                  form.professionalReferences.map((reference, index) => (
                    <div
                      key={`professional-reference-${String(index)}`}
                      className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4"
                    >
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <p className="text-sm font-semibold text-slate-900">
                          Reference {index + 1}
                        </p>
                        {editingCards.references ? (
                          <button
                            type="button"
                            onClick={() => { removeProfessionalReference(index); }}
                            className="btn-secondary"
                          >
                            Remove
                          </button>
                        ) : null}
                      </div>
                      <div className="grid gap-4 md:grid-cols-2">
                        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                          Name
                          <input
                            value={reference.name}
                            onChange={(event) =>
                              { updateProfessionalReference(index, { name: event.target.value }); }
                            }
                            className="control-input"
                            placeholder="e.g. John Doe"
                          />
                        </label>
                        <InternationalPhoneInput
                          label="Contact"
                          value={reference.contactNumber}
                          onChange={(nextValue) =>
                            { updateProfessionalReference(index, { contactNumber: nextValue }); }
                          }
                          placeholder="Enter national number"
                          hint="Stored in international format when provided."
                        />
                        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                          Email ID
                          <input
                            type="email"
                            value={reference.email}
                            onChange={(event) =>
                              { updateProfessionalReference(index, { email: event.target.value }); }
                            }
                            className="control-input"
                            placeholder="e.g. john@example.com"
                          />
                        </label>
                        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                          Designation
                          <input
                            value={reference.designation}
                            onChange={(event) =>
                              {
                                updateProfessionalReference(index, {
                                  designation: event.target.value
                                });
                              }
                            }
                            className="control-input"
                            placeholder="e.g. HR Manager"
                          />
                        </label>
                        <label className="grid gap-2 text-sm text-[color:var(--text-muted)] md:col-span-2">
                          Organisation name
                          <input
                            value={reference.organizationName}
                            onChange={(event) =>
                              {
                                updateProfessionalReference(index, {
                                  organizationName: event.target.value
                                });
                              }
                            }
                            className="control-input"
                            placeholder="e.g. ABC Pvt Ltd"
                          />
                        </label>
                      </div>
                    </div>
                  ))
                )}
              </div>
              {cardSaveButton('references', 'Save references')}
              </fieldset>
            </div>
          </div>

          </fieldset>
        </div>
      </div>
    </SectionCard>
  );
}

type PersonalTabProps = {
  mode: 'personal' | 'health';
  error: string | null;
  form: PersonalForm;
  isEditing: boolean;
  saving: boolean;
  onChange: (patch: Partial<PersonalForm>) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSave: () => void;
};

function PersonalTab({
  mode,
  error,
  form,
  isEditing,
  saving,
  onChange,
  onStartEdit,
  onCancelEdit,
  onSave
}: PersonalTabProps) {
  return (
    <SectionCard
      title={mode === 'health' ? 'Health details' : 'Personal details'}
      description={
        mode === 'health'
          ? 'Keep medical, lifestyle, and emergency health information separate.'
          : 'Add family contacts, marital details, and blood group.'
      }
      className="employee-detail-card"
      actions={renderEditModeActions({ isEditing, saving, onStartEdit, onCancelEdit })}
    >
      {renderTabFeedback(error)}
      <div className="relative">
        {renderSavingOverlay(saving, `Saving ${mode} information...`)}
        {renderReadOnlyOverlay(isEditing, saving)}
        <div className={getSectionInteractionClass(saving, isEditing)}>
          <fieldset disabled={!isEditing || saving} className="space-y-8">
          <div className="space-y-8">
            {mode === 'personal' ? (
            <div className="employee-detail-subcard">
              <p className="section-label">Parent info</p>
              <div className="mt-3 grid gap-6 md:grid-cols-2">
                <div className="space-y-4 rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4">
                  <p className="text-base font-semibold text-slate-900">Father / guardian</p>
                  <label className="grid gap-2 text-base text-[color:var(--text-muted)]">
                    Name
                    <input
                      value={form.parentGuardianName}
                      onChange={(event) => { onChange({ parentGuardianName: event.target.value }); }}
                      className="control-input"
                      placeholder="e.g. Ramesh Kumar"
                    />
                  </label>
                  <InternationalPhoneInput
                    label="Phone number"
                    value={form.parentGuardianPhone}
                    onChange={(nextValue) => { onChange({ parentGuardianPhone: nextValue }); }}
                    placeholder="Enter national number"
                    hint="Use the guardian's own country code if it differs from the employee."
                  />
                  <label className="grid gap-2 text-base text-[color:var(--text-muted)]">
                    Birth date
                    <FormattedDateInput
                      value={form.parentGuardianDateOfBirth}
                      onChange={(event) =>
                        { onChange({ parentGuardianDateOfBirth: event.target.value }); }
                      }
                      className="control-input"
                    />
                  </label>
                </div>
                <div className="space-y-4 rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4">
                  <p className="text-base font-semibold text-slate-900">Mother / guardian</p>
                  <label className="grid gap-2 text-base text-[color:var(--text-muted)]">
                    Name
                    <input
                      value={form.secondParentGuardianName}
                      onChange={(event) =>
                        { onChange({ secondParentGuardianName: event.target.value }); }
                      }
                      className="control-input"
                      placeholder="e.g. Suresh Kumar"
                    />
                  </label>
                  <InternationalPhoneInput
                    label="Phone number"
                    value={form.secondParentGuardianPhone}
                    onChange={(nextValue) => { onChange({ secondParentGuardianPhone: nextValue }); }}
                    placeholder="Enter national number"
                    hint="Add a second emergency family contact if needed."
                  />
                  <label className="grid gap-2 text-base text-[color:var(--text-muted)]">
                    Birth date
                    <FormattedDateInput
                      value={form.secondParentGuardianDateOfBirth}
                      onChange={(event) =>
                        { onChange({ secondParentGuardianDateOfBirth: event.target.value }); }
                      }
                      className="control-input"
                    />
                  </label>
                </div>
              </div>
            </div>
            ) : null}

            {mode === 'personal' ? (
            <div className="employee-detail-subcard">
              <p className="section-label">Marriage details</p>
              <div className="mt-3 grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-base text-[color:var(--text-muted)]">
                  Married
                  <select
                    value={form.maritalStatus}
                    onChange={(event) => { onChange({ maritalStatus: event.target.value }); }}
                    className="control-input"
                  >
                    <option value="">Not set</option>
                    <option value="No">No</option>
                    <option value="Yes">Yes</option>
                  </select>
                </label>
                {form.maritalStatus === 'Yes' ? (
                  <>
                    <label className="grid gap-2 text-base text-[color:var(--text-muted)]">
                      Spouse name
                      <input
                        value={form.spouseName}
                        onChange={(event) => { onChange({ spouseName: event.target.value }); }}
                        className="control-input"
                        placeholder="e.g. Neha Kumar"
                      />
                    </label>
                    <InternationalPhoneInput
                      label="Spouse contact number"
                      value={form.spouseContactNumber}
                      onChange={(nextValue) => { onChange({ spouseContactNumber: nextValue }); }}
                      placeholder="Enter national number"
                      hint="Stored in international format when provided."
                    />
                    <label className="grid gap-2 text-base text-[color:var(--text-muted)]">
                      Spouse birth date
                      <FormattedDateInput
                        value={form.spouseDateOfBirth}
                        onChange={(event) =>
                          { onChange({ spouseDateOfBirth: event.target.value }); }
                        }
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-base text-[color:var(--text-muted)]">
                      Marriage anniversary date
                      <FormattedDateInput
                        value={form.marriageAnniversaryDate}
                        onChange={(event) =>
                          { onChange({ marriageAnniversaryDate: event.target.value }); }
                        }
                        className="control-input"
                      />
                    </label>
                  </>
                ) : null}
              </div>
            </div>
            ) : null}

            {mode === 'health' ? (
            <div className="employee-detail-subcard">
              <p className="section-label">Medical history</p>
              <div className="mt-3 grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-base text-[color:var(--text-muted)]">
                  Blood group
                  <input
                    value={form.bloodGroup}
                    onChange={(event) => { onChange({ bloodGroup: event.target.value }); }}
                    className="control-input"
                    placeholder="e.g. O+"
                  />
                </label>
                <label className="grid gap-2 text-base text-[color:var(--text-muted)] md:col-span-2">
                  Chronic conditions
                  <textarea
                    value={form.medicalConditions}
                    onChange={(event) => { onChange({ medicalConditions: event.target.value }); }}
                    className="control-textarea"
                    placeholder="e.g. Asthma, Hypertension"
                  />
                </label>
                <label className="grid gap-2 text-base text-[color:var(--text-muted)]">
                  Medical contact person name
                  <input
                    value={form.medicalContactPersonName}
                    onChange={(event) =>
                      { onChange({ medicalContactPersonName: event.target.value }); }
                    }
                    className="control-input"
                    placeholder="e.g. Anjali Sharma"
                  />
                </label>
                <InternationalPhoneInput
                  label="Emergency medical contact number"
                  value={form.emergencyMedicalContactNumber}
                  onChange={(nextValue) =>
                    { onChange({ emergencyMedicalContactNumber: nextValue }); }
                  }
                  placeholder="Enter national number"
                  hint="This number is also stored in international format."
                />
                <label className="grid gap-2 text-base text-[color:var(--text-muted)] md:col-span-2">
                  Allergies
                  <textarea
                    value={form.allergies}
                    onChange={(event) => { onChange({ allergies: event.target.value }); }}
                    className="control-textarea"
                    placeholder="e.g. Peanuts, Penicillin"
                  />
                </label>
                <label className="grid gap-2 text-base text-[color:var(--text-muted)] md:col-span-2">
                  Current medications or supplements
                  <textarea
                    value={form.currentMedicationsOrSupplements}
                    onChange={(event) =>
                      { onChange({ currentMedicationsOrSupplements: event.target.value }); }
                    }
                    className="control-textarea"
                    placeholder="e.g. Multivitamin, daily blood pressure tablet"
                  />
                </label>
                <label className="grid gap-2 text-base text-[color:var(--text-muted)] md:col-span-2">
                  Past surgeries or major procedures
                  <textarea
                    value={form.pastSurgeriesOrProcedures}
                    onChange={(event) =>
                      { onChange({ pastSurgeriesOrProcedures: event.target.value }); }
                    }
                    className="control-textarea"
                    placeholder="Include procedure names and dates"
                  />
                </label>
                <label className="grid gap-2 text-base text-[color:var(--text-muted)] md:col-span-2">
                  Mental health history
                  <textarea
                    value={form.mentalHealthHistory}
                    onChange={(event) => { onChange({ mentalHealthHistory: event.target.value }); }}
                    className="control-textarea"
                    placeholder="e.g. Anxiety treatment in 2023"
                  />
                </label>
                <label className="grid gap-2 text-base text-[color:var(--text-muted)] md:col-span-2">
                  Immunization status
                  <textarea
                    value={form.immunizationStatus}
                    onChange={(event) => { onChange({ immunizationStatus: event.target.value }); }}
                    className="control-textarea"
                    placeholder="e.g. Vaccinations up to date, COVID booster pending"
                  />
                </label>
                <label className="grid gap-2 text-base text-[color:var(--text-muted)]">
                  Tobacco use
                  <select
                    value={form.tobaccoUse}
                    onChange={(event) => { onChange({ tobaccoUse: event.target.value }); }}
                    className="control-input"
                  >
                    <option value="">Not set</option>
                    <option value="No">No</option>
                    <option value="Yes">Yes</option>
                  </select>
                </label>
                <label className="grid gap-2 text-base text-[color:var(--text-muted)]">
                  Tobacco frequency / type
                  <input
                    value={form.tobaccoFrequencyType}
                    onChange={(event) =>
                      { onChange({ tobaccoFrequencyType: event.target.value }); }
                    }
                    className="control-input"
                    placeholder="e.g. Occasionally, cigarettes"
                  />
                </label>
                <label className="grid gap-2 text-base text-[color:var(--text-muted)]">
                  Alcohol use
                  <select
                    value={form.alcoholUse}
                    onChange={(event) => { onChange({ alcoholUse: event.target.value }); }}
                    className="control-input"
                  >
                    <option value="">Not set</option>
                    <option value="No">No</option>
                    <option value="Yes">Yes</option>
                  </select>
                </label>
                <label className="grid gap-2 text-base text-[color:var(--text-muted)]">
                  Alcohol frequency / quantity
                  <input
                    value={form.alcoholFrequencyQuantity}
                    onChange={(event) =>
                      { onChange({ alcoholFrequencyQuantity: event.target.value }); }
                    }
                    className="control-input"
                    placeholder="e.g. Once a week, 2 drinks"
                  />
                </label>
                <label className="grid gap-2 text-base text-[color:var(--text-muted)]">
                  Exercise frequency
                  <select
                    value={form.exerciseFrequency}
                    onChange={(event) => { onChange({ exerciseFrequency: event.target.value }); }}
                    className="control-input"
                  >
                    <option value="">Not set</option>
                    <option value="Daily">Daily</option>
                    <option value="2-3 times a week">2-3 times a week</option>
                    <option value="2-3 times a month">2-3 times a month</option>
                    <option value="Rarely">Rarely</option>
                  </select>
                </label>
                <label className="grid gap-2 text-base text-[color:var(--text-muted)] md:col-span-2">
                  Exercise routine details
                  <textarea
                    value={form.exerciseRoutineDetails}
                    onChange={(event) =>
                      { onChange({ exerciseRoutineDetails: event.target.value }); }
                    }
                    className="control-textarea"
                    placeholder="e.g. Walking in the evening, gym on weekends"
                  />
                </label>
                <label className="grid gap-2 text-base text-[color:var(--text-muted)]">
                  Wake-up time
                  <input
                    type="time"
                    value={form.wakeUpTime}
                    onChange={(event) => { onChange({ wakeUpTime: event.target.value }); }}
                    className="control-input"
                  />
                </label>
                <label className="grid gap-2 text-base text-[color:var(--text-muted)]">
                  Sleeping time
                  <input
                    type="time"
                    value={form.sleepTime}
                    onChange={(event) => { onChange({ sleepTime: event.target.value }); }}
                    className="control-input"
                  />
                </label>
                <label className="grid gap-2 text-base text-[color:var(--text-muted)] md:col-span-2">
                  Medical notes
                  <textarea
                    value={form.medicalNotes}
                    onChange={(event) => { onChange({ medicalNotes: event.target.value }); }}
                    className="control-textarea"
                    placeholder="Additional health notes or context"
                  />
                </label>
              </div>
            </div>
            ) : null}
          </div>
          </fieldset>
          {isEditing ? (
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={onSave}
                disabled={saving}
                className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? 'Saving...' : `Save ${mode === 'health' ? 'Health' : 'Personal'} Information`}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </SectionCard>
  );
}

type EmploymentTabProps = {
  error: string | null;
  form: EmploymentForm;
  currentEmployeeBand: EmployeeBandHistoryItem | null;
  bandHistory: EmployeeBandHistoryItem[];
  options: EmployeeEditorOptions;
  isEditing: boolean;
  saving: boolean;
  onChange: (patch: Partial<EmploymentForm>) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSave: () => void;
};

function EmploymentTab({
  error,
  form,
  currentEmployeeBand,
  bandHistory,
  options,
  isEditing,
  saving,
  onChange,
  onStartEdit,
  onCancelEdit,
  onSave
}: EmploymentTabProps) {
  return (
    <SectionCard
      title="Employment and assignment"
      description="Track assignment, lifecycle milestones, and core employment context."
      className="employee-detail-card"
      actions={renderEditModeActions({ isEditing, saving, onStartEdit, onCancelEdit })}
    >
      {renderTabFeedback(error)}
      <div className="relative">
        {renderSavingOverlay(saving, 'Saving employment details...')}
        {renderReadOnlyOverlay(isEditing, saving)}
        <div className={getSectionInteractionClass(saving, isEditing)}>
          <fieldset disabled={!isEditing || saving} className="space-y-4">
          <div className="employee-detail-subcard">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Employee code
              <input
                value={form.employeeCode}
                onChange={(event) => { onChange({ employeeCode: event.target.value }); }}
                className="control-input"
                placeholder="e.g. EMP001"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Joining company
              <input
                value={form.joiningCompanyName}
                onChange={(event) => { onChange({ joiningCompanyName: event.target.value }); }}
                className="control-input"
                placeholder="e.g. Acme India Pvt Ltd"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Join date
              <FormattedDateInput
                value={form.joinDate}
                onChange={(event) => { onChange({ joinDate: event.target.value }); }}
                className="control-input"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Work mode
              <select
                value={form.workMode}
                onChange={(event) =>
                  { onChange({ workMode: event.target.value as EmploymentForm['workMode'] }); }
                }
                className="control-input"
              >
                <option value="">Not set</option>
                <option value="wfo">Work from office</option>
                <option value="wfh">Work from home</option>
                <option value="hybrid">Hybrid</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Employment type
              <select
                value={form.employmentType}
                onChange={(event) =>
                  { onChange({ employmentType: event.target.value as EmploymentForm['employmentType'] }); }
                }
                className="control-input"
              >
                <option value="">Not set</option>
                {normalizeEmploymentOptions(options).employmentTypes.map((employmentType) => (
                  <option key={employmentType.value} value={employmentType.value}>
                    {employmentType.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Employee band
              <select
                value={form.employeeBandId}
                onChange={(event) => { onChange({ employeeBandId: event.target.value }); }}
                className="control-input"
              >
                <option value="">No employee band linked</option>
                {normalizeEmploymentOptions(options).employeeBands.map((employeeBand) => (
                  <option key={employeeBand.id} value={employeeBand.id}>
                    {employeeBand.code} - {employeeBand.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Job title
              <select
                value={form.designation}
                onChange={(event) => { onChange({ designation: event.target.value }); }}
                className="control-input"
              >
                <option value="">No job title linked</option>
                {normalizeEmploymentOptions(options).jobTitles.map((jobTitle) => (
                  <option key={jobTitle.id} value={jobTitle.title}>
                    {jobTitle.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Department
              <select
                value={form.departmentId}
                onChange={(event) => { onChange({ departmentId: event.target.value }); }}
                className="control-input"
              >
                <option value="">No department linked</option>
                {normalizeEmploymentOptions(options).departments.map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Work Location
              <select
                value={form.office}
                onChange={(event) => { onChange({ office: event.target.value }); }}
                className="control-input"
              >
                <option value="">No office linked</option>
                {normalizeEmploymentOptions(options).offices.map((office) => (
                  <option key={office.id} value={office.name}>
                    {office.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Reporting manager
              <select
                value={form.managerEmployeeId}
                onChange={(event) =>
                  { onChange({
                    managerEmployeeId: event.target.value,
                    lineManagerName:
                      normalizeEmploymentOptions(options).managers.find(
                        (manager) => manager.id === event.target.value
                      )
                        ?.displayName ?? ''
                  }); }
                }
                className="control-input"
              >
                <option value="">No manager linked</option>
                {normalizeEmploymentOptions(options).managers.map((manager) => (
                  <option key={manager.id} value={manager.id}>
                    {manager.displayName}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Standard working days
              <input
                type="number"
                min="0"
                max="31"
                value={form.standardWorkingDays}
                onChange={(event) => { onChange({ standardWorkingDays: event.target.value }); }}
                className="control-input"
                placeholder="e.g. 26"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Employee status
              <select
                value={form.employeeStatus}
                onChange={(event) =>
                  { onChange({ employeeStatus: event.target.value as EmployeeStatus }); }
                }
                className="control-input"
              >
                <option value="active">Active</option>
                <option value="onboarding">Onboarding</option>
                <option value="probation">Probation</option>
                <option value="inactive">Inactive</option>
                <option value="resigned">Resigned</option>
                <option value="terminated">Terminated</option>
                <option value="absconding">Absconding</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Band effective from
              <FormattedDateInput
                value={form.bandEffectiveFrom}
                onChange={(event) => { onChange({ bandEffectiveFrom: event.target.value }); }}
                className="control-input"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Planned confirmation date
              <FormattedDateInput
                value={form.plannedConfirmationDate}
                onChange={(event) => { onChange({ plannedConfirmationDate: event.target.value }); }}
                className="control-input"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Actual confirmation date
              <FormattedDateInput
                value={form.actualConfirmationDate}
                onChange={(event) => { onChange({ actualConfirmationDate: event.target.value }); }}
                className="control-input"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              1-year completion date
              <FormattedDateInput
                value={form.oneYearCompletionDate}
                onChange={(event) => { onChange({ oneYearCompletionDate: event.target.value }); }}
                className="control-input"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Next salary revision date
              <FormattedDateInput
                value={form.oneYearSalaryRevisionDate}
                onChange={(event) =>
                  { onChange({ oneYearSalaryRevisionDate: event.target.value }); }
                }
                className="control-input"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)] md:col-span-2">
              Band change reason
              <textarea
                value={form.bandChangeReason}
                onChange={(event) => { onChange({ bandChangeReason: event.target.value }); }}
                className="control-textarea"
                placeholder="Optional note for why the band changed"
              />
            </label>
          </div>
          </div>
          <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">Current employee band</p>
                <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                  {currentEmployeeBand
                    ? `${currentEmployeeBand.employeeBand.code} - ${currentEmployeeBand.employeeBand.name}`
                    : 'No band assigned yet.'}
                </p>
                {currentEmployeeBand?.reason ? (
                  <p className="mt-1 text-xs text-[color:var(--text-soft)]">
                    Reason: {currentEmployeeBand.reason}
                  </p>
                ) : null}
              </div>
              {currentEmployeeBand ? (
                <p className="text-xs text-[color:var(--text-soft)]">
                  Effective from {formatDisplayDate(currentEmployeeBand.effectiveFrom)}
                </p>
              ) : null}
            </div>
            <div className="mt-4 space-y-3">
              <p className="text-sm font-semibold text-slate-900">Band history</p>
              {bandHistory.length === 0 ? (
                <p className="text-sm text-[color:var(--text-muted)]">
                  No employee-band history recorded yet.
                </p>
              ) : (
                bandHistory.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-2xl border border-[color:var(--border)] bg-white p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {entry.employeeBand.code} - {entry.employeeBand.name}
                        </p>
                        <p className="mt-1 text-xs text-[color:var(--text-soft)]">
                          {formatDisplayDate(entry.effectiveFrom)}
                          {entry.effectiveTo ? ` to ${formatDisplayDate(entry.effectiveTo)}` : ' onward'}
                        </p>
                      </div>
                      <span
                        className={
                          entry.employeeBand.status === 'active'
                            ? 'status-pill-success'
                            : 'status-pill-neutral'
                        }
                      >
                        {entry.employeeBand.status}
                      </span>
                    </div>
                    {entry.reason ? (
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">{entry.reason}</p>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </div>
          </fieldset>
          {isEditing ? (
            <div className="mt-4">
              <button
                type="button"
                onClick={onSave}
                disabled={saving}
                className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Employment'}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </SectionCard>
  );
}

type ComplianceTabProps = {
  error: string | null;
  form: ComplianceForm;
  isEditing: boolean;
  saving: boolean;
  onChange: (patch: Partial<ComplianceForm>) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSave: () => void;
};

function ComplianceTab({
  error,
  form,
  isEditing,
  saving,
  onChange,
  onStartEdit,
  onCancelEdit,
  onSave
}: ComplianceTabProps) {
  return (
    <SectionCard
      title="Statutory and compliance details"
      description="Store statutory identifiers separately from the basic HR profile."
      className="employee-detail-card"
      actions={renderEditModeActions({ isEditing, saving, onStartEdit, onCancelEdit })}
    >
      {renderTabFeedback(error)}
      <div className="relative">
        {renderSavingOverlay(saving, 'Saving compliance details...')}
        {renderReadOnlyOverlay(isEditing, saving)}
        <div className={getSectionInteractionClass(saving, isEditing)}>
          <fieldset disabled={!isEditing || saving} className="space-y-4">
          <div className="employee-detail-subcard">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              PAN number
              <input
                value={form.panNumber}
                onChange={(event) => { onChange({ panNumber: event.target.value }); }}
                className="control-input"
                placeholder="e.g. ABCDE1234F"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Aadhaar number
              <input
                value={form.aadhaarNumber}
                onChange={(event) => { onChange({ aadhaarNumber: event.target.value }); }}
                className="control-input"
                placeholder="e.g. 1234 5678 9012"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              UAN number
              <input
                value={form.uanNumber}
                onChange={(event) => { onChange({ uanNumber: event.target.value }); }}
                className="control-input"
                placeholder="e.g. 100912345678"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              ESIC number
              <input
                value={form.esicNumber}
                onChange={(event) => { onChange({ esicNumber: event.target.value }); }}
                className="control-input"
                placeholder="e.g. 31-00-123456-000-0001"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              EPS account number
              <input
                value={form.epsAccountNumber}
                onChange={(event) => { onChange({ epsAccountNumber: event.target.value }); }}
                className="control-input"
                placeholder="e.g. MH/BAN/1234567/123/1234567"
              />
            </label>
          </div>
          </div>
          </fieldset>
          {isEditing ? (
            <div className="mt-4">
              <button
                type="button"
                onClick={onSave}
                disabled={saving}
                className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Compliance'}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </SectionCard>
  );
}

type BankingTabProps = {
  error: string | null;
  form: BankingForm;
  details: BankingTabData | null;
  cancelledChequeFile: File | null;
  isEditing: boolean;
  saving: boolean;
  onChange: (patch: Partial<BankingForm>) => void;
  onCancelledChequeFileChange: (file: File | null) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSave: () => void;
};

function BankingTab({
  error,
  form,
  details,
  cancelledChequeFile,
  isEditing,
  saving,
  onChange,
  onCancelledChequeFileChange,
  onStartEdit,
  onCancelEdit,
  onSave
}: BankingTabProps) {
  return (
    <SectionCard
      title="Banking details"
      description="Keep payroll-facing bank fields in a dedicated section."
      className="employee-detail-card"
      actions={renderEditModeActions({ isEditing, saving, onStartEdit, onCancelEdit })}
    >
      {renderTabFeedback(error)}
      <div className="relative">
        {renderSavingOverlay(saving, 'Saving banking details...')}
        {renderReadOnlyOverlay(isEditing, saving)}
        <div className={getSectionInteractionClass(saving, isEditing)}>
          <fieldset disabled={!isEditing || saving} className="space-y-4">
          <div className="employee-detail-subcard">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Bank name
              <input
                value={form.bankName}
                onChange={(event) => { onChange({ bankName: event.target.value }); }}
                className="control-input"
                placeholder="e.g. HDFC Bank"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              IFSC code
              <input
                value={form.bankIfscCode}
                onChange={(event) => { onChange({ bankIfscCode: event.target.value }); }}
                className="control-input"
                placeholder="e.g. HDFC0000001"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)] md:col-span-2">
              Account number
              <input
                value={form.bankAccountNumber}
                onChange={(event) => { onChange({ bankAccountNumber: event.target.value }); }}
                className="control-input"
                placeholder="e.g. 50100123456789"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Employee name on bank account
              <input
                value={form.accountHolderName}
                onChange={(event) => { onChange({ accountHolderName: event.target.value }); }}
                className="control-input"
                placeholder="e.g. Rajesh Kumar"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Branch
              <input
                value={form.bankBranch}
                onChange={(event) => { onChange({ bankBranch: event.target.value }); }}
                className="control-input"
                placeholder="e.g. Bandra East, Mumbai"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)] md:col-span-2">
              Cancelled cheque
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={(event) => {
                  onCancelledChequeFileChange(event.target.files?.[0] ?? null);
                }}
                className="control-input"
              />
            </label>
          </div>

          <div className="mt-4 grid gap-3 text-sm text-[color:var(--text-muted)] md:grid-cols-2">
            <div className="surface-muted rounded-2xl p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                Current cheque
              </p>
              {details?.cancelledChequeFileUrl ? (
                <div className="mt-2 space-y-1">
                  <p className="text-slate-900">{details.cancelledChequeFileName ?? 'Uploaded file'}</p>
                  <a
                    href={details.cancelledChequeFileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[color:var(--brand)] underline"
                  >
                    Open current file
                  </a>
                  {details.cancelledChequeFileSizeBytes ? (
                    <p>{formatFileSize(details.cancelledChequeFileSizeBytes)}</p>
                  ) : null}
                </div>
              ) : (
                <p className="mt-2">No cancelled cheque uploaded yet.</p>
              )}
            </div>
            <div className="surface-muted rounded-2xl p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                Selected file
              </p>
              {cancelledChequeFile ? (
                <p className="mt-2 text-slate-900">{cancelledChequeFile.name}</p>
              ) : (
                <p className="mt-2">No file selected.</p>
              )}
            </div>
          </div>
          </div>
          </fieldset>
          {isEditing ? (
            <div className="mt-4">
              <button
                type="button"
                onClick={onSave}
                disabled={saving}
                className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Banking'}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </SectionCard>
  );
}

type LeaveTabProps = {
  employeeId: string;
  error: string | null;
  data: EmployeeLeaveTabData | null;
  openingBalanceForm: LeaveOpeningBalanceForm;
  manualAdjustmentForm: LeaveManualAdjustmentForm;
  isEditing: boolean;
  saving: boolean;
  onChangeOpeningBalance: (patch: Partial<LeaveOpeningBalanceForm>) => void;
  onChangeManualAdjustment: (patch: Partial<LeaveManualAdjustmentForm>) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveOpeningBalance: () => void;
  onSaveManualAdjustment: () => void;
  onRunAccrual: () => void;
  onImportCompleted: () => Promise<void> | void;
};

const leaveEntryTypeLabels: Record<LeaveLedgerEntry['entryType'], string> = {
  opening_balance: 'Opening balance',
  carry_forward: 'Carry forward',
  accrual: 'Monthly accrual',
  reserve: 'Reservation',
  consume: 'Approved',
  release: 'Released',
  correction: 'Manual adjustment'
};

const leaveLedgerGroupOrder = [
  'balance_start',
  'accrual',
  'request_flow',
  'adjustments'
] as const;

type LeaveLedgerGroupKey = (typeof leaveLedgerGroupOrder)[number];

const getLeaveLedgerGroup = (entryType: LeaveLedgerEntry['entryType']): LeaveLedgerGroupKey => {
  if (entryType === 'opening_balance' || entryType === 'carry_forward') {
    return 'balance_start';
  }

  if (entryType === 'accrual') {
    return 'accrual';
  }

  if (entryType === 'reserve' || entryType === 'consume') {
    return 'request_flow';
  }

  return 'adjustments';
};

const leaveLedgerGroupMeta: Record<
  LeaveLedgerGroupKey,
  { title: string; description: string; tone: 'brand' | 'success' | 'warning' | 'neutral' }
> = {
  balance_start: {
    title: 'Balance setup',
    description: 'Imported opening balance and carry forward that start the year.',
    tone: 'brand'
  },
  accrual: {
    title: 'Accrual credits',
    description: 'Leave credited automatically into the employee bucket based on the configured cycle.',
    tone: 'success'
  },
  request_flow: {
    title: 'Leave request flow',
    description: 'A timeline of submitted, reserved, approved, and consumed balance movements.',
    tone: 'warning'
  },
  adjustments: {
    title: 'Releases and corrections',
    description: 'Balance returned after cancellation or adjusted manually when needed.',
    tone: 'neutral'
  }
};

const formatMonthKeyLabel = (monthKey: string) => {
  const [yearPart, monthPart] = monthKey.split('-');
  const year = Number(yearPart);
  const month = Number(monthPart);

  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return monthKey;
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    year: 'numeric'
  }).format(new Date(Date.UTC(year, month - 1, 1)));
};

const formatAccrualEntryTitle = (entry: LeaveLedgerEntry) => {
  const bucketLabel = entry.bucketCode || entry.bucketName || 'Leave';
  return `${bucketLabel} accrual`;
};

const formatAccrualEntryTiming = (timing: LeaveLedgerEntry['bucketCreditTiming']) => {
  if (timing === 'period_end') {
    return 'Credited after the cycle completed';
  }

  if (timing === 'period_start') {
    return 'Credited at the cycle start';
  }

  return 'Credited by system accrual';
};

const formatLeaveRequestRange = (startDate: string | null, endDate: string | null) => {
  if (!startDate || !endDate) {
    return null;
  }

  if (startDate === endDate) {
    return formatDisplayDate(startDate);
  }

  return `${formatDisplayDate(startDate)} to ${formatDisplayDate(endDate)}`;
};

const getRequestFlowStepMeta = (entryType: LeaveLedgerEntry['entryType']) => {
  if (entryType === 'reserve') {
    return {
      label: 'Submitted and reserved',
      description: 'Balance held while the leave request waits for approval.',
      toneClass: 'status-pill-warning'
    };
  }

  return {
    label: 'Approved and consumed',
    description: 'Balance finalized after the request was approved.',
    toneClass: 'status-pill-brand'
  };
};

const formatLeaveBalanceAmount = (value: number) => value.toFixed(2);

function LeaveTab({
  employeeId,
  error,
  data,
  openingBalanceForm,
  manualAdjustmentForm,
  isEditing,
  saving,
  onChangeOpeningBalance,
  onChangeManualAdjustment,
  onStartEdit,
  onCancelEdit,
  onSaveOpeningBalance,
  onSaveManualAdjustment,
  onRunAccrual,
  onImportCompleted
}: LeaveTabProps) {
  const [importDrawerOpen, setImportDrawerOpen] = useState(false);

  const groupedLedgerEntries = useMemo(() => {
    if (!data) {
      return [];
    }

    const groups = new Map<
      LeaveLedgerGroupKey,
      {
        key: LeaveLedgerGroupKey;
        meta: (typeof leaveLedgerGroupMeta)[LeaveLedgerGroupKey];
        entries: LeaveLedgerEntry[];
        totalAmount: number;
      }
    >(
      leaveLedgerGroupOrder.map((key) => [
        key,
        {
          key,
          meta: leaveLedgerGroupMeta[key],
          entries: [],
          totalAmount: 0
        }
      ])
    );

    for (const entry of data.ledgerEntries) {
      const groupKey = getLeaveLedgerGroup(entry.entryType);
      const group = groups.get(groupKey);
      if (!group) {
        continue;
      }

      group.entries.push(entry);
      group.totalAmount += entry.amount;
    }

    return leaveLedgerGroupOrder
      .map((key) => groups.get(key))
      .filter((group): group is NonNullable<typeof group> => Boolean(group))
      .filter((group) => group.entries.length > 0);
  }, [data]);

  const ledgerTableRows = useMemo(() => {
    if (!data) {
      return [];
    }

    return groupedLedgerEntries.flatMap((group) =>
      group.entries.map((entry) => {
        const requestRange =
          formatLeaveRequestRange(entry.requestStartDate, entry.requestEndDate) ?? null;
        const requestFlowMeta =
          group.key === 'request_flow' ? getRequestFlowStepMeta(entry.entryType) : null;

        return {
          id: entry.id,
          clusterTitle: group.meta.title,
          clusterDescription: group.meta.description,
          eventDate:
            entry.entryType === 'accrual'
              ? entry.accrualCreditedOn ?? entry.createdAt
              : entry.createdAt,
          entryLabel:
            entry.entryType === 'accrual'
              ? formatAccrualEntryTitle(entry)
              : requestFlowMeta?.label ?? leaveEntryTypeLabels[entry.entryType],
          bucketLabel: entry.bucketCode ?? entry.bucketName ?? 'System',
          requestLabel: entry.requestId ? entry.requestId.slice(0, 8) : 'System',
          leaveTypeLabel: entry.requestLeaveType ?? null,
          periodLabel:
            entry.entryType === 'accrual'
              ? entry.accrualPeriodLabel
              : requestRange,
          reasonLabel:
            entry.entryType === 'accrual'
              ? `${formatAccrualEntryTiming(entry.bucketCreditTiming)}${
                  entry.accrualPeriodLabel ? ` for ${entry.accrualPeriodLabel}.` : '.'
                }`
              : entry.reason ?? requestFlowMeta?.description ?? null,
          leaveYear: entry.leaveYear,
          amount: entry.amount,
          paidDays: entry.paidDays,
          lopDays: entry.lopDays
        };
      })
    );
  }, [data, groupedLedgerEntries]);

  const balanceSummaryRows = useMemo(() => {
    if (!data) {
      return [];
    }

    return buildEmployeeLeaveBalanceSummaryRows(data);
  }, [data]);

  const bucketOptions = data?.bucketBalances ?? [];
  const hasStartingBalance =
    data?.ledgerEntries.some((entry) => entry.entryType === 'opening_balance') ?? false;

  return (
    <SectionCard
      title="Leave ledger"
      description="This section shows the employee balance snapshot and the underlying leave ledger rows."
      className="employee-detail-card"
      actions={
        <div className="flex flex-wrap gap-2">
          {renderEditModeActions({ isEditing, saving, onStartEdit, onCancelEdit })}
          <button
            type="button"
            onClick={() => {
              setImportDrawerOpen(true);
            }}
            className="btn-secondary"
          >
            Import Leave
          </button>
          <button
            type="button"
            onClick={onRunAccrual}
            disabled={saving}
            className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? 'Running...' : 'Run accrual'}
          </button>
        </div>
      }
    >
      {renderTabFeedback(error)}
      {importDrawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close import leave drawer"
            className="app-drawer-backdrop"
            onClick={() => {
              setImportDrawerOpen(false);
            }}
          />
          <aside className="app-drawer-panel">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Employee leave</p>
                <h2 className="mt-1 text-xl font-semibold text-slate-950">Import Leave</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setImportDrawerOpen(false);
                }}
                className="btn-secondary"
              >
                Close
              </button>
            </div>
            <LeaveImportPanel
              employeeId={employeeId}
              onImported={onImportCompleted}
              onClose={() => {
                setImportDrawerOpen(false);
              }}
              variant="plain"
            />
          </aside>
        </>
      ) : null}
      {!data ? (
        <p className="text-sm text-[color:var(--text-muted)]">
          Leave accounting data is not available yet for this employee.
        </p>
      ) : (
        <div className="space-y-6">
          {!hasStartingBalance ? (
            <div className="relative">
              {renderReadOnlyOverlay(isEditing, saving)}
              <div
                className={`rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4 ${getSectionInteractionClass(
                  saving,
                  isEditing
                )}`}
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="section-label">Starting Balance</p>
                    <p className="text-sm text-[color:var(--text-muted)]">
                      Set the opening balance for {data.employee.displayName}.
                    </p>
                  </div>
                  <span className="status-pill-brand">Admin only</span>
                </div>

                <fieldset disabled={!isEditing || saving} className="grid gap-4 md:grid-cols-3">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Bucket
                    <select
                      value={openingBalanceForm.bucketId}
                      onChange={(event) => {
                        onChangeOpeningBalance({
                          bucketId: event.target.value
                        });
                      }}
                      className="control-input"
                    >
                      <option value="">Select bucket</option>
                      {bucketOptions.map((bucket) => (
                        <option key={bucket.bucketId} value={bucket.bucketId}>
                          {bucket.bucketCode || bucket.bucketName} | Current {formatLeaveBalanceAmount(bucket.availablePaid)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Quantity
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={openingBalanceForm.openingBalance}
                      onChange={(event) => {
                        onChangeOpeningBalance({
                          openingBalance: event.target.value
                        });
                      }}
                      className="control-input"
                      placeholder="e.g. 15.5"
                    />
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Reason
                    <input
                      value={openingBalanceForm.reason}
                      onChange={(event) => {
                        onChangeOpeningBalance({
                          reason: event.target.value
                        });
                      }}
                      className="control-input"
                      placeholder="Short purpose, e.g. migration setup or carry forward"
                    />
                  </label>
                </fieldset>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {isEditing ? (
                    <button
                      type="button"
                      onClick={onSaveOpeningBalance}
                      disabled={saving}
                      className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {saving ? 'Saving...' : 'Save Starting Balance'}
                    </button>
                  ) : null}
                  <p className="text-xs text-[color:var(--text-soft)]">
                    Saved as an auditable starting-balance entry in the leave ledger.
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          {hasStartingBalance ? (
            <div className="relative">
              {renderReadOnlyOverlay(isEditing, saving)}
              <div
                className={`rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4 ${getSectionInteractionClass(
                  saving,
                  isEditing
                )}`}
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="section-label">Manual Adjustment</p>
                    <p className="text-sm text-[color:var(--text-muted)]">
                      Use this for later add or reduce.
                    </p>
                  </div>
                  <span className="status-pill-brand">Admin only</span>
                </div>

                <fieldset disabled={!isEditing || saving} className="grid gap-4 md:grid-cols-4">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Action
                    <select
                      value={manualAdjustmentForm.action}
                      onChange={(event) => {
                        onChangeManualAdjustment({
                          action: event.target.value as LeaveManualAdjustmentForm['action']
                        });
                      }}
                      className="control-input"
                    >
                      <option value="add">Add</option>
                      <option value="reduce">Reduce</option>
                    </select>
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Bucket
                    <select
                      value={manualAdjustmentForm.bucketId}
                      onChange={(event) => {
                        onChangeManualAdjustment({
                          bucketId: event.target.value
                        });
                      }}
                      className="control-input"
                    >
                      <option value="">Select bucket</option>
                      {bucketOptions.map((bucket) => (
                        <option key={bucket.bucketId} value={bucket.bucketId}>
                          {bucket.bucketCode || bucket.bucketName} | Current {formatLeaveBalanceAmount(bucket.availablePaid)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Quantity
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={manualAdjustmentForm.quantity}
                      onChange={(event) => {
                        onChangeManualAdjustment({
                          quantity: event.target.value
                        });
                      }}
                      className="control-input"
                      placeholder="e.g. 1"
                    />
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Reason
                    <input
                      value={manualAdjustmentForm.reason}
                      onChange={(event) => {
                        onChangeManualAdjustment({
                          reason: event.target.value
                        });
                      }}
                      className="control-input"
                      placeholder="Short purpose, e.g. extra leave credit or balance correction"
                    />
                  </label>
                </fieldset>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {isEditing ? (
                    <button
                      type="button"
                      onClick={onSaveManualAdjustment}
                      disabled={saving}
                      className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {saving ? 'Saving...' : 'Save Manual Adjustment'}
                    </button>
                  ) : null}
                  <p className="text-xs text-[color:var(--text-soft)]">
                    Saved as a separate auditable manual-adjustment entry in the leave ledger.
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-slate-50/60 p-4">
            <div className="grid gap-3 md:grid-cols-3">
              <div>
                <p className="section-label">Balance anchor</p>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  Actual confirmation: {data.employee.actualConfirmationDate ? formatDisplayDate(data.employee.actualConfirmationDate) : 'Not set'}
                </p>
                <p className="text-sm text-[color:var(--text-muted)]">
                  Planned confirmation: {data.employee.plannedConfirmationDate ? formatDisplayDate(data.employee.plannedConfirmationDate) : 'Not set'}
                </p>
                <p className="text-sm text-[color:var(--text-muted)]">
                  Join date: {data.employee.joinDate ? formatDisplayDate(data.employee.joinDate) : 'Not set'}
                </p>
              </div>
              <div>
                <p className="section-label">Employee state</p>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  Current status: {data.employee.employeeStatus}
                </p>
                <p className="text-sm text-[color:var(--text-muted)]">
                  Calculated at: {formatDisplayDate(data.balance.calculatedAt)}
                </p>
              </div>
              <div>
                <p className="section-label">Current leave year</p>
                <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {data.balance.leaveYear}
                </p>
                <p className="text-sm text-[color:var(--text-muted)]">
                  Snapshot for {data.employee.displayName}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Leave balance summary</h3>
                <p className="text-sm text-[color:var(--text-muted)]">
                  Bucket-wise credit and debit summary for the current leave year.
                </p>
              </div>
              <span className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                Current snapshot
              </span>
            </div>

            <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-[color:var(--border)]">
              <table className="employee-leave-balance-table min-w-[1180px] border-separate border-spacing-0">
                <thead>
                  <tr>
                    <th className="employee-leave-balance-bucket-sticky border-b border-[color:var(--border)] bg-slate-100 px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.18em] text-slate-900">
                      Bucket
                    </th>
                    <th className="border-b border-[color:var(--border)] bg-emerald-900 px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.18em] text-white">
                      Starting + Adjustments
                    </th>
                    <th className="border-b border-[color:var(--border)] bg-emerald-900 px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.18em] text-white">
                      Carry Forward Yearly
                    </th>
                    <th className="border-b border-[color:var(--border)] bg-emerald-900 px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.18em] text-white">
                      Accrued
                    </th>
                    <th className="border-b border-[color:var(--border)] bg-emerald-900 px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.18em] text-white">
                      Released
                    </th>
                    <th className="border-b border-[color:var(--border)] bg-emerald-900 px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.18em] text-white">
                      Total Credit
                    </th>
                    <th className="border-b border-[color:var(--border)] bg-yellow-300 px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.18em] text-slate-900">
                      Reserved
                    </th>
                    <th className="border-b border-[color:var(--border)] bg-red-700 px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.18em] text-white">
                      Consumed
                    </th>
                    <th className="border-b border-[color:var(--border)] bg-red-700 px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.18em] text-white">
                      LOP days
                    </th>
                    <th className="border-b border-[color:var(--border)] bg-red-700 px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.18em] text-white">
                      Total Debit
                    </th>
                    <th className="border-b border-[color:var(--border)] bg-emerald-900 px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.18em] text-white">
                      Available
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {balanceSummaryRows.map((row) => (
                    <tr key={row.id} className={row.isTotal ? 'bg-slate-100 font-semibold' : 'bg-white'}>
                      <td className={`employee-leave-balance-bucket-sticky border-b border-[color:var(--border)] px-4 py-3 text-sm text-slate-900 ${row.isTotal ? 'bg-slate-100' : 'bg-white'}`}>
                        {row.label}
                      </td>
                      <td className="border-b border-[color:var(--border)] px-4 py-3 text-right text-sm text-slate-900">
                        {formatLeaveBalanceAmount(row.openingBalance)}
                      </td>
                      <td className="border-b border-[color:var(--border)] px-4 py-3 text-right text-sm text-slate-900">
                        {formatLeaveBalanceAmount(row.carryForward)}
                      </td>
                      <td className="border-b border-[color:var(--border)] px-4 py-3 text-right text-sm text-slate-900">
                        {formatLeaveBalanceAmount(row.accrued)}
                      </td>
                      <td className="border-b border-[color:var(--border)] px-4 py-3 text-right text-sm text-slate-900">
                        {formatLeaveBalanceAmount(row.released)}
                      </td>
                      <td className="border-b border-[color:var(--border)] px-4 py-3 text-right text-sm font-semibold text-slate-900">
                        {formatLeaveBalanceAmount(row.totalCredit)}
                      </td>
                      <td className="border-b border-[color:var(--border)] px-4 py-3 text-right text-sm text-slate-900">
                        {formatLeaveBalanceAmount(row.reserved)}
                      </td>
                      <td className="border-b border-[color:var(--border)] px-4 py-3 text-right text-sm text-slate-900">
                        {formatLeaveBalanceAmount(row.consumed)}
                      </td>
                      <td className="border-b border-[color:var(--border)] px-4 py-3 text-right text-sm text-slate-900">
                        {formatLeaveBalanceAmount(row.loPDays)}
                      </td>
                      <td className="border-b border-[color:var(--border)] px-4 py-3 text-right text-sm font-semibold text-slate-900">
                        {formatLeaveBalanceAmount(row.totalDebit)}
                      </td>
                      <td className="border-b border-[color:var(--border)] px-4 py-3 text-right text-sm font-semibold text-slate-900">
                        {formatLeaveBalanceAmount(row.availablePaid)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Leave Balance Transactions</h3>
                <p className="text-sm text-[color:var(--text-muted)]">
                  Leave balance movements for the current leave year in an HR-friendly table view.
                </p>
              </div>
              <span className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                {data.ledgerEntries.length} rows
              </span>
            </div>

            {data.ledgerEntries.length === 0 ? (
              <p className="text-sm text-[color:var(--text-muted)]">
                No leave ledger entries have been recorded for this employee yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-[color:var(--border)]">
                <table className="min-w-[1180px] border-separate border-spacing-0">
                  <thead className="bg-slate-50/80">
                    <tr>
                      <th className="border-b border-[color:var(--border)] px-3 py-3 text-left text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                        Cluster
                      </th>
                      <th className="border-b border-[color:var(--border)] px-3 py-3 text-left text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                        Date
                      </th>
                      <th className="border-b border-[color:var(--border)] px-3 py-3 text-left text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                        Entry
                      </th>
                      <th className="border-b border-[color:var(--border)] px-3 py-3 text-left text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                        Bucket
                      </th>
                      <th className="border-b border-[color:var(--border)] px-3 py-3 text-left text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                        Request
                      </th>
                      <th className="border-b border-[color:var(--border)] px-3 py-3 text-left text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                        Leave Type
                      </th>
                      <th className="border-b border-[color:var(--border)] px-3 py-3 text-left text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                        Period
                      </th>
                      <th className="border-b border-[color:var(--border)] px-3 py-3 text-left text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                        Notes
                      </th>
                      <th className="border-b border-[color:var(--border)] px-3 py-3 text-right text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                        Amount
                      </th>
                      <th className="border-b border-[color:var(--border)] px-3 py-3 text-right text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                        Paid
                      </th>
                      <th className="border-b border-[color:var(--border)] px-3 py-3 text-right text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                        LOP
                      </th>
                      <th className="border-b border-[color:var(--border)] px-3 py-3 text-right text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                        Year
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white">
                    {[...ledgerTableRows].reverse().map((row, index) => (
                      <tr
                        key={row.id}
                        className={index % 2 === 0 ? 'bg-white' : 'bg-slate-50/40'}
                      >
                        <td className="border-b border-[color:var(--border)] px-3 py-3 align-top text-sm">
                          <div className="font-medium text-slate-900">{row.clusterTitle}</div>
                          <div className="mt-1 text-xs text-[color:var(--text-muted)]">
                            {row.clusterDescription}
                          </div>
                        </td>
                        <td className="border-b border-[color:var(--border)] px-3 py-3 align-top text-sm text-slate-700">
                          {formatDisplayDate(row.eventDate)}
                        </td>
                        <td className="border-b border-[color:var(--border)] px-3 py-3 align-top text-sm font-medium text-slate-900">
                          {row.entryLabel}
                        </td>
                        <td className="border-b border-[color:var(--border)] px-3 py-3 align-top text-sm text-slate-700">
                          {row.bucketLabel}
                        </td>
                        <td className="border-b border-[color:var(--border)] px-3 py-3 align-top text-sm text-slate-700">
                          {row.requestLabel}
                        </td>
                        <td className="border-b border-[color:var(--border)] px-3 py-3 align-top text-sm text-slate-700">
                          {row.leaveTypeLabel ?? '—'}
                        </td>
                        <td className="border-b border-[color:var(--border)] px-3 py-3 align-top text-sm text-slate-700">
                          {row.periodLabel ?? '—'}
                        </td>
                        <td className="border-b border-[color:var(--border)] px-3 py-3 align-top text-sm text-[color:var(--text-muted)]">
                          {row.reasonLabel ?? '—'}
                        </td>
                        <td className="border-b border-[color:var(--border)] px-3 py-3 align-top text-right text-sm font-semibold text-slate-900">
                          {row.amount >= 0 ? '+' : ''}
                          {formatLeaveBalanceAmount(row.amount)}
                        </td>
                        <td className="border-b border-[color:var(--border)] px-3 py-3 align-top text-right text-sm text-slate-700">
                          {formatLeaveBalanceAmount(row.paidDays)}
                        </td>
                        <td className="border-b border-[color:var(--border)] px-3 py-3 align-top text-right text-sm text-slate-700">
                          {formatLeaveBalanceAmount(row.lopDays)}
                        </td>
                        <td className="border-b border-[color:var(--border)] px-3 py-3 align-top text-right text-sm text-slate-700">
                          {row.leaveYear}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Accrual runs</h3>
                <p className="text-sm text-[color:var(--text-muted)]">
                  Monthly accrual jobs applied for this leave year.
                </p>
              </div>
              <span className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                {data.accrualRuns.length} rows
              </span>
            </div>

            {data.accrualRuns.length === 0 ? (
              <p className="text-sm text-[color:var(--text-muted)]">
                No accrual runs were recorded for this leave year.
              </p>
            ) : (
              <div className="space-y-2 text-sm">
                {data.accrualRuns.map((run) => (
                  <div
                    key={run.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] bg-slate-50 px-4 py-3"
                  >
                    <div>
                      <p className="font-medium text-slate-900">
                        {run.bucketCode || run.bucketName || 'Leave'} accrual
                      </p>
                      <p className="text-[color:var(--text-muted)]">
                        {run.accrualPeriodLabel
                          ? `Credited for ${run.accrualPeriodLabel}`
                          : formatMonthKeyLabel(run.accrualMonthKey)}
                      </p>
                      <p className="text-[color:var(--text-muted)]">
                        {run.status} |{' '}
                        {run.accrualCreditedOn
                          ? formatDisplayDate(run.accrualCreditedOn)
                          : formatDisplayDate(run.createdAt)}
                      </p>
                    </div>
                    <p className="font-semibold text-slate-900">
                      +{run.amount}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </SectionCard>
  );
}

type DocumentsTabProps = {
  categories: EmployeeDocumentCategory[];
  documents: EmployeeDocument[];
  archivedDocuments: EmployeeDocument[];
  error: string | null;
  form: DocumentForm;
  formMode: DocumentFormMode;
  saving: boolean;
  showAddDocumentForm: boolean;
  draftFiles: DocumentDraftFile[];
  removedAttachmentIds: string[];
  editingDocumentId: string | null;
  onChange: (patch: Partial<DocumentForm>) => void;
  onEdit: (document: EmployeeDocument) => void;
  onArchive: (documentId: string) => void;
  onAddFiles: (files: File[]) => void;
  onRemoveDraftFile: (draftFileId: string) => void;
  onToggleAttachmentRemoval: (attachmentId: string) => void;
  onSave: () => void;
  onToggleForm: () => void;
};

function DocumentsTab({
  categories,
  documents,
  archivedDocuments,
  error,
  form,
  formMode,
  saving,
  showAddDocumentForm,
  draftFiles,
  removedAttachmentIds,
  editingDocumentId,
  onChange,
  onEdit,
  onArchive,
  onAddFiles,
  onRemoveDraftFile,
  onToggleAttachmentRemoval,
  onSave,
  onToggleForm
}: DocumentsTabProps) {
  const editingDocument = editingDocumentId
    ? documents.find((document) => document.id === editingDocumentId) ?? null
    : null;
  const visibleAttachments = editingDocument
    ? editingDocument.attachments.filter(
        (attachment) => !removedAttachmentIds.includes(attachment.id)
      )
    : [];
  const canSave =
    form.title.trim().length > 0 &&
    form.categoryId.trim().length > 0 &&
    (formMode === 'edit'
      ? visibleAttachments.length + draftFiles.length > 0
      : draftFiles.length > 0);

  const viewDraftFile = (file: File) => {
    const objectUrl = URL.createObjectURL(file);
    window.open(objectUrl, '_blank', 'noopener,noreferrer');
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 60_000);
  };

  return (
    <SectionCard
      title="Employee documents"
      description="Register, edit, archive, and review employee-specific documents."
      className="employee-detail-card"
      actions={
        <button type="button" onClick={onToggleForm} className="btn-secondary">
          {showAddDocumentForm ? 'Close document form' : 'Add document'}
        </button>
      }
    >
      {renderTabFeedback(error)}
      <div className="relative">
        {renderSavingOverlay(saving, 'Saving document changes...')}
        <div className={getSectionInteractionClass(saving)}>
          {showAddDocumentForm ? (
            <>
              <button
                type="button"
                aria-label="Close document drawer"
                className="app-drawer-backdrop"
                onClick={() => {
                  onToggleForm();
                }}
              />
              <aside className="app-drawer-panel" role="dialog" aria-modal="true" aria-label="Document form">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="section-label">
                      {formMode === 'edit' ? 'Edit document' : 'Add document'}
                    </p>
                    <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                      {formMode === 'edit' ? 'Update employee document' : 'Add employee document'}
                    </h2>
                    <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                      {formMode === 'edit'
                        ? 'Update metadata now, or attach a new file to archive the prior version.'
                        : 'Create a new employee document. Category defaults determine the initial visibility.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {formMode === 'edit' ? (
                      <span className="status-pill-brand">Editing existing record</span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        onToggleForm();
                      }}
                      className="btn-secondary !px-4 !py-2"
                    >
                      Close
                    </button>
                  </div>
                </div>

                <div className="mt-8 grid gap-4 md:grid-cols-2">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <span>Category <span className="text-red-600" aria-hidden="true">*</span></span>
                    <select
                      required
                      value={form.categoryId}
                      onChange={(event) => {
                        const categoryId = event.target.value;
                        const selectedCategory = categories.find((category) => category.id === categoryId);
                        onChange({
                          categoryId,
                          visibleToEmployee: selectedCategory?.visibleToEmployeeByDefault ?? form.visibleToEmployee,
                          acknowledgementRequired: Boolean(selectedCategory?.visibleToEmployeeByDefault && form.acknowledgementRequired)
                        });
                      }}
                      className="control-input"
                    >
                      <option value="">Select a category</option>
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <span>Title <span className="text-red-600" aria-hidden="true">*</span></span>
                    <input
                      required
                      value={form.title}
                      onChange={(event) => { onChange({ title: event.target.value }); }}
                      className="control-input"
                      placeholder="e.g. Passport Copy"
                    />
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Visible to employee
                    <select
                      value={String(form.visibleToEmployee)}
                        onChange={(event) =>
                        { const visibleToEmployee = event.target.value === 'true'; onChange({ visibleToEmployee, acknowledgementRequired: visibleToEmployee && form.acknowledgementRequired }); }
                      }
                      className="control-input"
                    >
                      <option value="true">Yes</option>
                      <option value="false">No</option>
                    </select>
                  </label>
                  <label className={`flex items-center gap-3 text-sm ${form.visibleToEmployee ? 'text-slate-700' : 'text-slate-400'}`}>
                    <input type="checkbox" checked={form.acknowledgementRequired} disabled={!form.visibleToEmployee}
                      onChange={(event) => onChange({ acknowledgementRequired: event.target.checked })} />
                    Require employee acknowledgement
                  </label>
                </div>

                <label className="mt-4 grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Notes
                  <textarea
                    value={form.notes}
                    onChange={(event) => { onChange({ notes: event.target.value }); }}
                    className="control-textarea"
                  placeholder="e.g. Handover copy verified against original"
                />
              </label>

                <div className="mt-6 space-y-4 rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="section-label">
                  <span>Attachments{formMode === 'create' ? <span className="text-red-600" aria-hidden="true"> *</span> : null}</span>
                      </p>
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                        Add doc/img files to this document. You can remove a selected file before saving,
                        or mark an existing attachment for removal.
                      </p>
                      <p className="mt-2 text-xs text-[color:var(--text-muted)]">
                        Allowed: {DOCUMENT_UPLOAD_ALLOWED_TYPES_LABEL}. Maximum size per file: {DOCUMENT_UPLOAD_MAX_SIZE_LABEL}.
                      </p>
                    </div>
                    <label className="btn-secondary cursor-pointer">
                      Add doc/img
                      <input
                        type="file"
                        multiple
                        required={formMode === 'create'}
                        accept={DOCUMENT_UPLOAD_ACCEPT}
                        className="sr-only"
                        onChange={(event) => {
                          const nextFiles = Array.from(event.target.files ?? []);
                          onAddFiles(nextFiles);
                          event.target.value = '';
                        }}
                      />
                    </label>
                  </div>

                  {editingDocument ? (
                    <div className="space-y-2">
                      <p className="text-sm font-semibold text-slate-900">Saved attachments</p>
                      {editingDocument.attachments.length === 0 ? (
                        <p className="text-sm text-[color:var(--text-muted)]">No saved attachments yet.</p>
                      ) : (
                        editingDocument.attachments.map((attachment) => {
                          const removed = removedAttachmentIds.includes(attachment.id);
                          return (
                            <div
                              key={attachment.id}
                              className={[
                                'flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3',
                                removed
                                  ? 'border-rose-300 bg-rose-50'
                                  : 'border-[color:var(--border)] bg-white'
                              ].join(' ')}
                            >
                              <div>
                                <p className="text-sm font-semibold text-slate-900">
                                  {attachment.fileName ?? 'Document file'}
                                </p>
                                <p className="text-xs text-[color:var(--text-soft)]">
                                  {attachment.mimeType ?? 'Unknown type'}
                                </p>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                <a
                                  href={attachment.fileUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="btn-secondary !rounded-full !px-4 !py-2"
                                >
                                  View
                                </a>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onToggleAttachmentRemoval(attachment.id);
                                  }}
                                  className={removed ? 'btn-primary !rounded-full !px-4 !py-2' : 'btn-accent !rounded-full !px-4 !py-2'}
                                >
                                  {removed ? 'Undo remove' : 'Remove'}
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  ) : null}

                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-slate-900">New files</p>
                    {draftFiles.length === 0 ? (
                      <p className="text-sm text-[color:var(--text-muted)]">No new files selected.</p>
                    ) : (
                      draftFiles.map((draftFile) => (
                        <div
                          key={draftFile.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color:var(--border)] bg-white px-4 py-3"
                        >
                          <div>
                            <p className="text-sm font-semibold text-slate-900">{draftFile.file.name}</p>
                            <p className="text-xs text-[color:var(--text-soft)]">
                              {draftFile.file.type || 'Unknown type'} · {formatFileSize(draftFile.file.size)}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                viewDraftFile(draftFile.file);
                              }}
                              className="btn-secondary !rounded-full !px-4 !py-2"
                            >
                              View
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onRemoveDraftFile(draftFile.id);
                              }}
                              className="btn-accent !rounded-full !px-4 !py-2"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={onSave}
                    disabled={saving || !canSave}
                    className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving
                      ? 'Saving...'
                      : formMode === 'edit'
                        ? 'Save Changes'
                        : 'Save Document'}
                  </button>
                  <button type="button" onClick={onToggleForm} className="btn-secondary">
                    Cancel
                  </button>
                </div>
              </aside>
            </>
          ) : null}

          <div className="space-y-3">
            <div>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h3 className="text-base font-semibold text-slate-900">Active documents</h3>
                  <span className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                    {documents.length} active
                  </span>
              </div>
            {documents.length === 0 ? (
              <p className="text-sm text-[color:var(--text-muted)]">
                No employee documents have been added yet.
              </p>
            ) : (
              documents.map((document) => (
                <div
                  key={document.id}
                  className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4"
                >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">{document.title}</p>
                    <p className="text-sm text-[color:var(--text-muted)]">
                      {document.category.name}
                    </p>
                    <p className="mt-1 text-xs text-[color:var(--text-soft)]">
                      Updated {formatDisplayDate(document.updatedAt)} · {document.attachments.length} file
                      {document.attachments.length === 1 ? '' : 's'}
                    </p>
                  </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="status-pill-brand">
                        {document.visibleToEmployee ? 'Visible in ESS' : 'Internal only'}
                      </span>
                      <span className="status-pill-brand">
                        {!document.acknowledgementRequired ? 'Not required' : document.acknowledgementStatus === 'acknowledged' ? `Acknowledged ${formatDisplayDate(document.acknowledgedAt ?? '')}` : 'Pending acknowledgement'}
                      </span>
                      <button
                        type="button"
                        onClick={() => { onEdit(document); }}
                        className="btn-secondary"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => { onArchive(document.id); }}
                        className="btn-secondary"
                      >
                        Archive
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 space-y-1 text-sm text-[color:var(--text-muted)]">
                    <p>Primary file: {document.attachments[0]?.fileName ?? document.fileName ?? 'Linked file'}</p>
                    <div className="space-y-1">
                      {document.attachments.map((attachment) => (
                        <p key={attachment.id} className="flex flex-wrap items-center gap-3">
                          <span>{attachment.fileName ?? 'Attachment'}</span>
                          <a
                            href={attachment.fileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[color:var(--brand)] underline"
                          >
                            View
                          </a>
                        </p>
                      ))}
                    </div>
                    {document.notes ? <p>Notes: {document.notes}</p> : null}
                    {document.acknowledgements.length > 0 ? (
                      <div className="mt-2 border-t pt-2">
                        <p className="font-medium text-slate-800">Acknowledgement history</p>
                        {document.acknowledgements.map((item) => (
                          <p key={item.id}>Version {item.documentVersion}: acknowledged {formatDisplayDate(item.acknowledgedAt)}</p>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <details className="mt-4 rounded-2xl border border-dashed border-[color:var(--border)] px-4 py-3">
                    <summary className="cursor-pointer text-sm font-medium text-slate-800">
                      History and logs
                    </summary>
                    <div className="mt-3 space-y-2 text-sm text-[color:var(--text-muted)]">
                      {document.events.length === 0 ? (
                        <p>No document logs available yet.</p>
                      ) : (
                        document.events.map((event) => (
                          <div
                            key={event.id}
                            className="rounded-2xl bg-slate-50 px-3 py-2"
                          >
                            <p className="font-medium text-slate-800">
                              {event.eventType.toUpperCase()}
                            </p>
                            <p>
                              {event.actorMembership.user.displayName} (
                              {event.actorMembership.user.email})
                            </p>
                            <p>{formatDisplayDate(event.eventAt)}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </details>
                </div>
              ))
            )}
            </div>

            <div className="mt-6 rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="text-base font-semibold text-slate-900">Archived documents</h3>
                <span className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                  {archivedDocuments.length} archived
                </span>
              </div>
              {archivedDocuments.length === 0 ? (
                <p className="text-sm text-[color:var(--text-muted)]">
                  No archived document versions yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {archivedDocuments.map((document) => (
                    <div
                      key={document.id}
                      className="rounded-[var(--radius-lg)] border border-dashed border-[color:var(--border)] bg-slate-50/50 p-4"
                    >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900">{document.title}</p>
                      <p className="text-sm text-[color:var(--text-muted)]">
                        {document.category.name}
                      </p>
                      <p className="mt-1 text-xs text-[color:var(--text-soft)]">
                        Archived {document.archivedAt ? formatDisplayDate(document.archivedAt) : 'recently'} · {document.attachments.length} file
                        {document.attachments.length === 1 ? '' : 's'}
                      </p>
                    </div>
                        <span className="status-pill-brand">Archived</span>
                      </div>
                      <div className="mt-3 space-y-1 text-sm text-[color:var(--text-muted)]">
                        <p>Primary file: {document.attachments[0]?.fileName ?? document.fileName ?? 'Linked file'}</p>
                        <div className="space-y-1">
                          {document.attachments.map((attachment) => (
                            <p key={attachment.id} className="flex flex-wrap items-center gap-3">
                              <span>{attachment.fileName ?? 'Attachment'}</span>
                              <a
                                href={attachment.fileUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[color:var(--brand)] underline"
                              >
                                View
                              </a>
                            </p>
                          ))}
                        </div>
                      </div>
                      <p className="mt-3 text-xs text-[color:var(--text-soft)]">
                        Archived versions are read-only in v1. Delete and restore are disabled.
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </SectionCard>
  );
}

type PayrollTabProps = {
  error: string | null;
  form: PayrollAssignmentForm;
  assignments: PayrollAssignment[];
  generatedPayslips: GeneratedPayrollPayslip[];
  payslipProfile: GeneratedPayslipProfile | null;
  salaryStructures: PayrollStructureOption[];
  employeeBands: PayrollBandSnapshot[];
  currentPayrollBand: PayrollBandSnapshot | null;
  legacyPayslips: EmployeePayslip[];
  expandedGeneratedPayslipId: string | null;
  editingAssignmentId: string | null;
  isEditing: boolean;
  saving: boolean;
  onChange: (patch: Partial<PayrollAssignmentForm>) => void;
  onStartEdit: () => void;
  onEditAssignment: (assignment: PayrollAssignment) => void;
  onReviseAssignment: (assignment: PayrollAssignment, payload: PayrollRevisionPayload) => void;
  onCancelEdit: () => void;
  onSave: () => void;
  onDeleteAssignment: (assignment: PayrollAssignment) => void;
  onToggleGeneratedPayslip: (payslipId: string) => void;
};

function PayrollTab({
  error,
  form,
  assignments,
  generatedPayslips,
  payslipProfile,
  salaryStructures,
  employeeBands,
  currentPayrollBand,
  legacyPayslips,
  expandedGeneratedPayslipId,
  editingAssignmentId,
  isEditing,
  saving,
  onChange,
  onStartEdit,
  onEditAssignment,
  onReviseAssignment,
  onCancelEdit,
  onSave,
  onDeleteAssignment,
  onToggleGeneratedPayslip
}: PayrollTabProps) {
  const selectedStructure =
    salaryStructures.find((structure) => structure.id === form.salaryStructureId) ?? null;
  const recurringComponents =
    selectedStructure?.components.filter(
      (component) =>
        component.salaryComponent.calculationMode === 'input_based' &&
        component.salaryComponent.inputBehavior === 'employee_recurring'
    ) ?? [];
  const previewSalaryAmount = Number(form.monthlyGross || 0) || 0;
  const selectedStructurePreviewRows = selectedStructure
    ? [...selectedStructure.components]
        .sort((left, right) => left.sortOrder - right.sortOrder)
        .map((component) => {
          const configuredValue = component.amountOrPercent || 0;
          const recurringValue =
            component.salaryComponent.calculationMode === 'input_based' &&
            component.salaryComponent.inputBehavior === 'employee_recurring'
              ? Number(form.recurringInputValues[component.salaryComponent.id] ?? 0) || 0
              : null;
          const previewAmount =
            recurringValue !== null
              ? recurringValue
              : component.valueMode === 'amount'
              ? configuredValue
              : previewSalaryAmount > 0
                ? previewSalaryAmount * (configuredValue / 100)
                : 0;

          return {
            component,
            configuredValue,
            previewAmount,
            recurringValue
          };
        })
    : [];
  const getSignedSelectedStructurePreviewAmount = (row: (typeof selectedStructurePreviewRows)[number]) =>
    row.component.salaryComponent.componentType === 'deduction' ? -row.previewAmount : row.previewAmount;
  const selectedStructurePreviewTotal = selectedStructurePreviewRows.reduce(
    (total, row) => total + getSignedSelectedStructurePreviewAmount(row),
    0
  );
  const selectedStructurePreviewDifference = previewSalaryAmount - selectedStructurePreviewTotal;
  const [showDraftPayslipPreview, setShowDraftPayslipPreview] = useState(false);
  const [isDrawerExpanded, setIsDrawerExpanded] = useState(false);
  const [expandedSalaryAssignmentId, setExpandedSalaryAssignmentId] = useState<string | null>(null);
  const [revisionTarget, setRevisionTarget] = useState<PayrollAssignment | null>(null);
  const [isRevisionDrawerExpanded, setIsRevisionDrawerExpanded] = useState(false);
  const [showRevisionPayslipPreview, setShowRevisionPayslipPreview] = useState(false);
  const [revisionEndMonth, setRevisionEndMonth] = useState(new Date().toISOString().slice(0, 7));
  const [revisionForm, setRevisionForm] = useState<PayrollRevisionForm>({
    salaryStructureId: '',
    employeeBandId: '',
    monthlyGross: '',
    monthlyCtc: '',
    recurringInputValues: {}
  });
  const revisionStructure =
    salaryStructures.find((structure) => structure.id === revisionForm.salaryStructureId) ?? null;
  const revisionRecurringComponents =
    revisionStructure?.components.filter(
      (component) =>
        component.salaryComponent.calculationMode === 'input_based' &&
        component.salaryComponent.inputBehavior === 'employee_recurring'
    ) ?? [];
  const revisionEffectiveFrom = getSalaryRevisionStartDate(revisionEndMonth);
  const revisionPreviewSalaryAmount = Number(revisionForm.monthlyGross || 0) || 0;
  const revisionStructurePreviewRows = revisionStructure
    ? [...revisionStructure.components]
        .sort((left, right) => left.sortOrder - right.sortOrder)
        .map((component) => {
          const configuredValue = component.amountOrPercent || 0;
          const recurringValue =
            component.salaryComponent.calculationMode === 'input_based' &&
            component.salaryComponent.inputBehavior === 'employee_recurring'
              ? Number(revisionForm.recurringInputValues[component.salaryComponent.id] ?? 0) || 0
              : null;
          const previewAmount =
            recurringValue !== null
              ? recurringValue
              : component.valueMode === 'amount'
                ? configuredValue
                : revisionPreviewSalaryAmount > 0
                  ? revisionPreviewSalaryAmount * (configuredValue / 100)
                  : 0;

          return {
            component,
            configuredValue,
            previewAmount
          };
        })
    : [];
  const revisionPreviewTotal = revisionStructurePreviewRows.reduce(
    (total, row) =>
      total +
      (row.component.salaryComponent.componentType === 'deduction'
        ? -row.previewAmount
        : row.previewAmount),
    0
  );
  const revisionPreviewDifference = revisionPreviewSalaryAmount - revisionPreviewTotal;
  const revisionDraftPayslipLines: GeneratedPayslipLine[] = revisionStructurePreviewRows.map(
    ({ component, previewAmount }) => ({
      componentId: component.salaryComponent.id,
      componentName: component.salaryComponent.name,
      componentCode: component.salaryComponent.code,
      componentType: component.salaryComponent.componentType,
      monthlyAmount: previewAmount,
      plannedAmount: previewAmount,
      creditedAmount: previewAmount
    })
  );
  const revisionDraftGrossEarnings = revisionDraftPayslipLines
    .filter((line) => line.componentType === 'earning')
    .reduce((total, line) => total + line.creditedAmount, 0);
  const revisionDraftTotalDeductions = revisionDraftPayslipLines
    .filter((line) => line.componentType === 'deduction')
    .reduce((total, line) => total + line.creditedAmount, 0);
  const revisionDraftNetPay = revisionDraftGrossEarnings - revisionDraftTotalDeductions;
  const parsedRevisionEffectiveDate = revisionEffectiveFrom
    ? new Date(`${revisionEffectiveFrom}T00:00:00`)
    : null;
  const revisionDraftPayMonth =
    parsedRevisionEffectiveDate && !Number.isNaN(parsedRevisionEffectiveDate.getTime())
      ? parsedRevisionEffectiveDate.getMonth() + 1
      : new Date().getMonth() + 1;
  const revisionDraftPayYear =
    parsedRevisionEffectiveDate && !Number.isNaN(parsedRevisionEffectiveDate.getTime())
      ? parsedRevisionEffectiveDate.getFullYear()
      : new Date().getFullYear();
  const draftPayslipLines: GeneratedPayslipLine[] = selectedStructurePreviewRows.map(
    ({ component, previewAmount }) => ({
      componentId: component.salaryComponent.id,
      componentName: component.salaryComponent.name,
      componentCode: component.salaryComponent.code,
      componentType: component.salaryComponent.componentType,
      monthlyAmount: previewAmount,
      plannedAmount: previewAmount,
      creditedAmount: previewAmount
    })
  );
  const draftGrossEarnings = draftPayslipLines
    .filter((line) => line.componentType === 'earning')
    .reduce((total, line) => total + line.creditedAmount, 0);
  const draftTotalDeductions = draftPayslipLines
    .filter((line) => line.componentType === 'deduction')
    .reduce((total, line) => total + line.creditedAmount, 0);
  const draftNetPay = draftGrossEarnings - draftTotalDeductions;
  const parsedEffectiveDate = form.effectiveFrom ? new Date(`${form.effectiveFrom}T00:00:00`) : null;
  const draftPayMonth = parsedEffectiveDate && !Number.isNaN(parsedEffectiveDate.getTime())
    ? parsedEffectiveDate.getMonth() + 1
    : new Date().getMonth() + 1;
  const draftPayYear = parsedEffectiveDate && !Number.isNaN(parsedEffectiveDate.getTime())
    ? parsedEffectiveDate.getFullYear()
    : new Date().getFullYear();

  return (
    <SectionCard
      title="Employee payroll"
      description="Assign salary structures by effective date and review legacy manually uploaded payslips during the transition."
      className="employee-detail-card"
      actions={renderEditModeActions({ isEditing, saving, onStartEdit, onCancelEdit })}
    >
      {renderTabFeedback(error)}
      <div className="relative">
        {renderSavingOverlay(saving, 'Saving payroll assignment...')}
        <div className="space-y-6">
          <div className="relative">
            {renderReadOnlyOverlay(isEditing, saving)}
            <div className={getSectionInteractionClass(saving, isEditing)}>
              <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="section-label">Assignment draft</p>
                    <h3 className="mt-2 text-lg font-semibold text-slate-900">Current payroll selection</h3>
                    <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">
                      Open the drawer to choose a salary structure and capture recurring values.
                    </p>
                  </div>
                  <span className={selectedStructure ? 'status-pill-brand' : 'status-pill-neutral'}>
                    {selectedStructure ? selectedStructure.name : 'No structure selected'}
                  </span>
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-4">
                  <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                    <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Structure</p>
                    <p className="mt-2 text-sm font-semibold text-slate-900">
                      {selectedStructure ? selectedStructure.name : 'Not set'}
                    </p>
                  </div>
                  <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                    <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Effective from</p>
                    <p className="mt-2 text-sm font-semibold text-slate-900">{form.effectiveFrom || 'Not set'}</p>
                  </div>
                  <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                    <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Preview salary</p>
                    <p className="mt-2 text-sm font-semibold text-slate-900">
                      {form.monthlyGross || 'Not set'}
                    </p>
                    <p className="mt-1 text-xs text-[color:var(--text-soft)]">
                      Drives the structure preview amounts.
                    </p>
                  </div>
                  <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                    <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Recurring fields</p>
                    <p className="mt-2 text-sm font-semibold text-slate-900">
                      {recurringComponents.length > 0 ? String(recurringComponents.length) : 'None'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="relative z-20 mt-6 space-y-3">
                <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <h3 className="text-base font-semibold text-slate-900">Salary assignment history</h3>
                    <span className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                      {assignments.length} assignments
                    </span>
                  </div>
                  {assignments.length === 0 ? (
                    <p className="text-sm text-[color:var(--text-muted)]">
                      No salary assignments have been configured yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {assignments.map((assignment) => {
                        const isExpanded = expandedSalaryAssignmentId === assignment.id;

                        return (
                          <div
                            key={assignment.id}
                            className="overflow-hidden rounded-[var(--radius-lg)] border border-[color:var(--border)]"
                          >
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-slate-50"
                              onClick={() => {
                                setExpandedSalaryAssignmentId((current) =>
                                  current === assignment.id ? null : assignment.id
                                );
                              }}
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-900">
                                  {assignment.salaryStructure?.name ?? 'Unknown structure'}
                                </p>
                                <p className="text-sm text-[color:var(--text-muted)]">
                                  {assignment.effectiveFrom}
                                  {assignment.effectiveTo ? ` to ${assignment.effectiveTo}` : ' onward'}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-3">
                                <span className="status-pill-brand">
                                  Gross {assignment.monthlyGross.toFixed(2)}
                                </span>
                                <ChevronDown
                                  aria-hidden="true"
                                  className={`h-4 w-4 text-slate-500 transition-transform ${
                                    isExpanded ? 'rotate-180' : ''
                                  }`}
                                />
                              </div>
                            </button>
                            {isExpanded ? (
                              <div className="border-t border-[color:var(--border)] p-4">
                          <div className="mt-2 text-sm text-[color:var(--text-muted)]">
                            CTC: {assignment.monthlyCtc?.toFixed(2) ?? 'Not set'}
                          </div>
                          {assignment.bandSnapshot ? (
                            <div className="mt-1 text-sm text-[color:var(--text-muted)]">
                              Band: {assignment.bandSnapshot.code} - {assignment.bandSnapshot.name}
                              {assignment.bandSnapshot.gradeName
                                ? ` (${assignment.bandSnapshot.gradeName})`
                                : ''}
                            </div>
                          ) : null}
                          {assignment.recurringInputValues.length > 0 ? (
                            <div className="mt-3 rounded-2xl border border-dashed border-[color:var(--border)] bg-slate-50/70 p-3 text-sm text-[color:var(--text-muted)]">
                              <p className="font-medium text-slate-800">Recurring values</p>
                              <div className="table-shell mt-3 overflow-x-auto">
                                <table className="min-w-full text-sm">
                                  <thead className="bg-white text-left text-slate-600">
                                    <tr>
                                      <th className="px-4 py-3 font-semibold">Component</th>
                                      <th className="px-4 py-3 font-semibold">Code</th>
                                      <th className="px-4 py-3 font-semibold">Amount</th>
                                      <th className="px-4 py-3 font-semibold">Updated</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {assignment.recurringInputValues.map((value) => {
                                      const structureComponent = assignment.salaryStructure?.components.find(
                                        (component) => component.salaryComponent.id === value.salaryComponentId
                                      );

                                      return (
                                        <tr
                                          key={value.id}
                                          className="border-t border-[color:var(--border)] bg-white"
                                        >
                                          <td className="px-4 py-4 font-medium text-slate-900">
                                            {structureComponent?.salaryComponent.name ?? value.salaryComponentId}
                                          </td>
                                          <td className="px-4 py-4 text-[color:var(--text-muted)]">
                                            {structureComponent?.salaryComponent.code ?? 'Unknown'}
                                          </td>
                                          <td className="px-4 py-4 font-semibold text-slate-900">
                                            {value.amount.toFixed(2)}
                                          </td>
                                          <td className="px-4 py-4 text-[color:var(--text-muted)]">
                                            {formatDisplayDate(value.updatedAt)}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          ) : null}
                          {assignment.isActive && assignment.effectiveTo === null ? (
                            <div className="mt-3 flex justify-end">
                              {isEditing ? (
                                <button
                                  type="button"
                                  className="btn-secondary mr-3"
                                  disabled={saving}
                                  onClick={() => {
                                    onEditAssignment(assignment);
                                  }}
                                >
                                  Edit
                                </button>
                              ) : null}
                              <button
                                type="button"
                                className="btn-secondary mr-3"
                                disabled={saving}
                                onClick={() => {
                                  const assignmentStartMonth = assignment.effectiveFrom.slice(0, 7);
                                  const currentMonth = new Date().toISOString().slice(0, 7);
                                  const defaultEndMonth =
                                    assignmentStartMonth > currentMonth ? assignmentStartMonth : currentMonth;
                                  const currentBandId = assignment.bandSnapshot?.id ?? '';
                                  const selectableCurrentBandId = employeeBands.some(
                                    (band) => band.id === currentPayrollBand?.id
                                  )
                                    ? currentPayrollBand?.id ?? ''
                                    : '';

                                  setRevisionTarget(assignment);
                                  setIsRevisionDrawerExpanded(false);
                                  setShowRevisionPayslipPreview(false);
                                  setRevisionEndMonth(defaultEndMonth);
                                  setRevisionForm({
                                    salaryStructureId: assignment.salaryStructureId,
                                    employeeBandId: employeeBands.some((band) => band.id === currentBandId)
                                      ? currentBandId
                                      : assignment.bandSnapshot
                                        ? ''
                                        : selectableCurrentBandId,
                                    monthlyGross: String(assignment.monthlyGross),
                                    monthlyCtc: assignment.monthlyCtc?.toString() ?? '',
                                    recurringInputValues: assignment.recurringInputValues.reduce<Record<string, string>>(
                                      (values, value) => {
                                        values[value.salaryComponentId] = String(Math.abs(value.amount));
                                        return values;
                                      },
                                      {}
                                    )
                                  });
                                }}
                              >
                                Revise Salary
                              </button>
                              {isEditing && assignment.supersedesAssignmentId === null ? (
                                <button
                                  type="button"
                                  className="btn-secondary"
                                  disabled={saving}
                                  onClick={() => {
                                    onDeleteAssignment(assignment);
                                  }}
                                >
                                  Delete
                                </button>
                              ) : null}
                            </div>
                          ) : null}
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className={`space-y-3 ${getSectionInteractionClass(saving)}`}>
          <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-slate-900">Generated payslips</h3>
              <span className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                {generatedPayslips.length} published
              </span>
            </div>
            {generatedPayslips.length === 0 ? (
              <p className="text-sm text-[color:var(--text-muted)]">
                No generated payslips are published yet.
              </p>
            ) : (
              <div className="space-y-3">
                {generatedPayslips.map((payslip) => {
                  const calculationSummary =
                    parsePayrollJson(payslip.calculationSummaryJson) as PayrollCalculationSummary | null;
                  const attendanceSummary =
                    parsePayrollJson(payslip.attendanceSummaryJson) as PayrollAttendanceSummary | null;
                  const expanded = expandedGeneratedPayslipId === payslip.id;

                  return (
                    <div
                      key={payslip.id}
                      className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-900">{payslip.title}</p>
                          <p className="text-sm text-[color:var(--text-muted)]">
                            {payslip.periodLabel} | {payslip.payMonth}/{payslip.payYear}
                          </p>
                          <p className="text-xs text-[color:var(--text-soft)]">
                            Published {formatDisplayDate(payslip.publishedAt ?? payslip.createdAt)}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="status-pill-brand">
                            Net {payslip.netPay.toFixed(0)}
                          </span>
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => {
                              onToggleGeneratedPayslip(payslip.id);
                            }}
                          >
                            {expanded ? 'Hide details' : 'View details'}
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 grid gap-3 text-sm text-[color:var(--text-muted)] md:grid-cols-3">
                        <p>Gross earnings: {payslip.grossEarnings.toFixed(2)}</p>
                        <p>Deductions: {payslip.totalDeductions.toFixed(2)}</p>
                        <p>Run status: {payslip.payrollRun.status}</p>
                      </div>

                      {expanded ? (
                        <div className="mt-4 border-t border-[color:var(--border)] pt-4">
                          {payslipProfile ? (
                            <GeneratedPayslipDocument
                              profile={{
                                ...payslipProfile,
                                companyName: calculationSummary?.company?.name ?? payslipProfile.companyName,
                                companyLogoUrl: calculationSummary?.company?.logoUrl ?? payslipProfile.companyLogoUrl,
                                companyAddressLines:
                                  calculationSummary?.company?.officeAddressLines ?? payslipProfile.companyAddressLines
                              }}
                              periodLabel={payslip.periodLabel}
                              payMonth={payslip.payMonth}
                              payYear={payslip.payYear}
                              lines={calculationSummary?.lines ?? []}
                              grossEarnings={payslip.grossEarnings}
                              totalDeductions={payslip.totalDeductions}
                              netPay={payslip.netPay}
                              attendance={attendanceSummary}
                            />
                          ) : (
                            <p className="text-sm text-[color:var(--text-muted)]">
                              Payslip profile information is unavailable.
                            </p>
                          )}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-slate-900">Legacy manual payslips</h3>
              <span className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                Transition only
              </span>
            </div>
            {legacyPayslips.length === 0 ? (
              <p className="text-sm text-[color:var(--text-muted)]">
                No legacy manual payslips are attached.
              </p>
            ) : (
              legacyPayslips.map((payslip) => (
                <div
                  key={payslip.id}
                  className="mb-3 rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900">{payslip.title}</p>
                      <p className="text-sm text-[color:var(--text-muted)]">
                        {payslip.payMonth}/{payslip.payYear}
                      </p>
                    </div>
                    <span className="status-pill-brand">
                      {payslip.visibleToEmployee ? 'Visible in ESS' : 'Internal only'}
                    </span>
                  </div>
                  <div className="mt-3 text-sm">
                    <a
                      href={payslip.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[color:var(--brand)] underline"
                    >
                      Open payslip
                    </a>
                  </div>
                </div>
              ))
            )}
          </div>
          </div>
        </div>

        {isEditing ? (
          <>
            <button
              type="button"
              aria-label="Close payroll drawer"
              className="app-drawer-backdrop"
              onClick={onCancelEdit}
            />
            <aside
              className={`app-drawer-panel ${isDrawerExpanded ? 'sm:max-w-6xl' : ''}`}
              role="dialog"
              aria-modal="true"
              aria-label="Payroll assignment form"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="section-label">Payroll assignment</p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                    {editingAssignmentId ? 'Update payroll assignment' : 'Create payroll assignment'}
                  </h2>
                  <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                    Choose the salary structure and capture recurring assignment values here without leaving the tab.
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsDrawerExpanded((current) => !current)}
                    aria-expanded={isDrawerExpanded}
                    aria-label={isDrawerExpanded ? 'Collapse payroll drawer' : 'Expand payroll drawer'}
                    title={isDrawerExpanded ? 'Collapse drawer' : 'Expand drawer'}
                    className="btn-secondary !rounded-full !p-2"
                  >
                    {isDrawerExpanded ? (
                      <ChevronRight aria-hidden="true" className="h-5 w-5" />
                    ) : (
                      <ChevronLeft aria-hidden="true" className="h-5 w-5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onCancelEdit}
                    disabled={saving}
                    className="btn-secondary !rounded-full !px-4 !py-2"
                  >
                    Close
                  </button>
                </div>
              </div>

              <div className="mt-8 space-y-5">
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Salary structure
                    <select
                      value={form.salaryStructureId}
                      onChange={(event) => {
                        onChange({ salaryStructureId: event.target.value });
                      }}
                      className="control-input"
                    >
                      <option value="">Select structure</option>
                      {salaryStructures.map((structure) => (
                        <option key={structure.id} value={structure.id}>
                          {structure.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Effective from
                    <FormattedDateInput
                      value={form.effectiveFrom}
                      onChange={(event) => {
                        onChange({ effectiveFrom: event.target.value });
                      }}
                      className="control-input"
                    />
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Effective to
                    <FormattedDateInput
                      value={form.effectiveTo}
                      onChange={(event) => {
                        onChange({ effectiveTo: event.target.value });
                      }}
                      className="control-input"
                    />
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Monthly gross
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.monthlyGross}
                      onWheel={(event) => {
                        event.currentTarget.blur();
                      }}
                      onChange={(event) => {
                        onChange({ monthlyGross: event.target.value });
                      }}
                      className="control-input control-input-no-spin"
                      placeholder="e.g. 50000"
                    />
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Monthly CTC
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.monthlyCtc}
                      onWheel={(event) => {
                        event.currentTarget.blur();
                      }}
                      onChange={(event) => {
                        onChange({ monthlyCtc: event.target.value });
                      }}
                      className="control-input control-input-no-spin"
                      placeholder="e.g. 55000"
                    />
                  </label>
                </div>

                {selectedStructure ? (
                  recurringComponents.length > 0 ? (
                    <div className="rounded-[var(--radius-lg)] border border-dashed border-[color:var(--border)] bg-slate-50/60 p-4">
                      <p className="text-sm font-semibold text-slate-900">Recurring assignment values</p>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        These values are stored with the salary assignment and reflected in the preview amount.
                      </p>
                      <div className="mt-4 grid gap-4 md:grid-cols-2">
                        {recurringComponents.map((component) => (
                          <label
                            key={component.salaryComponent.id}
                            className="grid gap-2 text-sm text-[color:var(--text-muted)]"
                          >
                            {component.salaryComponent.code} - {component.salaryComponent.name}
                            <input
                              type="number"
                              step="0.01"
                              value={form.recurringInputValues[component.salaryComponent.id] ?? ''}
                              onWheel={(event) => {
                                event.currentTarget.blur();
                              }}
                              onChange={(event) => {
                                onChange({
                                  recurringInputValues: {
                                    ...form.recurringInputValues,
                                    [component.salaryComponent.id]: event.target.value
                                  }
                                });
                              }}
                              className="control-input control-input-no-spin"
                              placeholder="e.g. 2500"
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-[var(--radius-lg)] border border-dashed border-[color:var(--border)] bg-slate-50/60 p-4 text-sm text-[color:var(--text-muted)]">
                      This structure has no employee-recurring input-based components.
                    </div>
                  )
                ) : (
                  <div className="rounded-[var(--radius-lg)] border border-dashed border-[color:var(--border)] bg-slate-50/60 p-4 text-sm text-[color:var(--text-muted)]">
                    Select a salary structure to load recurring assignment fields.
                  </div>
                )}

                {selectedStructurePreviewRows.length > 0 ? (
                  <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">Selected components preview</p>
                        <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                          The table below uses the preview salary, and recurring components use the saved assignment amount directly.
                        </p>
                      </div>
                      <span className="status-pill-brand">
                        {selectedStructurePreviewRows.length} selected
                      </span>
                    </div>

                    <div className="table-shell mt-4 overflow-x-auto">
                      <table className="min-w-full text-sm">
                        <thead className="bg-slate-50 text-left text-slate-600">
                          <tr>
                            <th className="px-4 py-3 font-semibold">Order</th>
                            <th className="px-4 py-3 font-semibold">Component</th>
                            <th className="px-4 py-3 font-semibold">Mode</th>
                            <th className="px-4 py-3 font-semibold">Structure value</th>
                            <th className="px-4 py-3 font-semibold">Preview amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedStructurePreviewRows.map(({ component, configuredValue, previewAmount }) => (
                            <tr key={component.id} className="border-t border-[color:var(--border)]">
                              <td className="px-4 py-4 text-[color:var(--text-muted)]">
                                {component.sortOrder}
                              </td>
                              <td className="px-4 py-4">
                                <div className="font-medium text-slate-900">{component.salaryComponent.name}</div>
                                <div className="text-xs uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                                  {component.salaryComponent.code}
                                </div>
                              </td>
                              <td className="px-4 py-4 text-[color:var(--text-muted)]">
                                {component.salaryComponent.calculationMode}
                                {component.salaryComponent.calculationMode === 'input_based' &&
                                component.salaryComponent.inputBehavior
                                  ? ` / ${component.salaryComponent.inputBehavior}`
                                  : ''}
                              </td>
                              <td className="px-4 py-4 text-[color:var(--text-muted)]">
                                {component.valueMode === 'percent'
                                  ? `${configuredValue.toFixed(2)}%`
                                  : configuredValue.toFixed(2)}
                              </td>
                              <td className="px-4 py-4 font-semibold text-slate-900">
                                {previewAmount.toFixed(2)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="mt-4 grid gap-3 md:grid-cols-3">
                      <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                        <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                          Preview salary
                        </p>
                        <p className="mt-2 text-sm font-semibold text-slate-900">
                          {previewSalaryAmount > 0 ? previewSalaryAmount.toFixed(2) : 'Not set'}
                        </p>
                      </div>
                      <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                        <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                          Preview total
                        </p>
                        <p className="mt-2 text-sm font-semibold text-slate-900">
                          {selectedStructurePreviewTotal.toFixed(2)}
                        </p>
                      </div>
                      <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                        <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                          Difference
                        </p>
                        <p className="mt-2 text-sm font-semibold text-slate-900">
                          {selectedStructurePreviewDifference.toFixed(2)}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-slate-50/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">Salary slip preview</p>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        Review an estimated payslip using the values in this assignment draft.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowDraftPayslipPreview((current) => !current)}
                      disabled={!selectedStructure || !form.monthlyGross || !payslipProfile}
                      className="btn-secondary disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {showDraftPayslipPreview ? 'Hide salary slip' : 'Preview salary slip'}
                    </button>
                  </div>

                  {showDraftPayslipPreview ? (
                    payslipProfile ? (
                      <div className="mt-4 border-t border-[color:var(--border)] pt-4">
                        <div className="mb-4 rounded-[var(--radius-lg)] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                          Estimated preview only. Final payroll processing may change the amounts based on attendance, leave, tax, and other payroll calculations.
                        </div>
                        <GeneratedPayslipDocument
                          profile={payslipProfile}
                          periodLabel={`Draft salary slip - ${selectedStructure?.name ?? 'Salary assignment'}`}
                          payMonth={draftPayMonth}
                          payYear={draftPayYear}
                          lines={draftPayslipLines}
                          grossEarnings={draftGrossEarnings}
                          totalDeductions={draftTotalDeductions}
                          netPay={draftNetPay}
                          attendance={null}
                        />
                      </div>
                    ) : (
                      <p className="mt-4 text-sm text-[color:var(--text-muted)]">
                        Employee payroll profile information is unavailable for preview.
                      </p>
                    )
                  ) : null}
                </div>
              </div>

              <div className="mt-8 border-t border-[color:var(--border)] pt-5">
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={onSave}
                    disabled={saving || !form.salaryStructureId || !form.monthlyGross}
                    className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving
                      ? 'Saving...'
                      : editingAssignmentId
                        ? 'Update Payroll Assignment'
                        : 'Save Payroll Assignment'}
                  </button>
                  <button
                    type="button"
                    onClick={onCancelEdit}
                    disabled={saving}
                    className="btn-secondary"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </aside>
          </>
        ) : null}

        {revisionTarget ? (
          <>
            <button
              type="button"
              aria-label="Close salary revision drawer"
              className="app-drawer-backdrop"
              onClick={() => {
                setRevisionTarget(null);
              }}
            />
            <aside
              className={`app-drawer-panel ${isRevisionDrawerExpanded ? 'sm:max-w-6xl' : ''}`}
              role="dialog"
              aria-modal="true"
              aria-label="Salary revision form"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="section-label">Salary revision</p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                    Create the next salary assignment
                  </h2>
                  <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                    The current row will be preserved and closed at the selected month end.
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsRevisionDrawerExpanded((current) => !current);
                    }}
                    aria-expanded={isRevisionDrawerExpanded}
                    aria-label={isRevisionDrawerExpanded ? 'Collapse salary revision drawer' : 'Expand salary revision drawer'}
                    title={isRevisionDrawerExpanded ? 'Collapse drawer' : 'Expand drawer'}
                    className="btn-secondary !rounded-full !p-2"
                  >
                    {isRevisionDrawerExpanded ? (
                      <ChevronRight aria-hidden="true" className="h-5 w-5" />
                    ) : (
                      <ChevronLeft aria-hidden="true" className="h-5 w-5" />
                    )}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary !rounded-full !px-4 !py-2"
                    disabled={saving}
                    onClick={() => {
                      setRevisionTarget(null);
                    }}
                  >
                    Close
                  </button>
                </div>
              </div>

              <div className="mt-6 grid gap-4 rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-slate-50/70 p-4 md:grid-cols-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-[color:var(--text-soft)]">Current period</p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">
                    {revisionTarget.effectiveFrom} onward
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-[color:var(--text-soft)]">Current gross</p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">
                    {revisionTarget.monthlyGross.toFixed(2)}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-[color:var(--text-soft)]">Current structure</p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">
                    {revisionTarget.salaryStructure?.name ?? 'Unknown structure'}
                  </p>
                </div>
              </div>

              <div className="mt-6 grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Current salary ending month
                  <input
                    type="month"
                    value={revisionEndMonth}
                    min={revisionTarget.effectiveFrom.slice(0, 7)}
                    onChange={(event) => {
                      setRevisionEndMonth(event.target.value);
                    }}
                    className="control-input"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  New salary effective from
                  <input
                    type="text"
                    value={revisionEffectiveFrom}
                    disabled
                    className="control-input disabled:bg-slate-100"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Salary structure
                  <select
                    value={revisionForm.salaryStructureId}
                    onChange={(event) => {
                      const salaryStructureId = event.target.value;
                      const nextStructure =
                        salaryStructures.find((structure) => structure.id === salaryStructureId) ?? null;
                      const recurringInputValues: Record<string, string> = {};

                      nextStructure?.components
                        .filter(
                          (component) =>
                            component.salaryComponent.calculationMode === 'input_based' &&
                            component.salaryComponent.inputBehavior === 'employee_recurring'
                        )
                        .forEach((component) => {
                          recurringInputValues[component.salaryComponent.id] =
                            revisionForm.recurringInputValues[component.salaryComponent.id] ?? '';
                        });

                      setRevisionForm((current) => ({
                        ...current,
                        salaryStructureId,
                        recurringInputValues
                      }));
                    }}
                    className="control-input"
                  >
                    <option value="">Select structure</option>
                    {salaryStructures.map((structure) => (
                      <option key={structure.id} value={structure.id}>{structure.name}</option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Band snapshot
                  <select
                    value={revisionForm.employeeBandId}
                    onChange={(event) => {
                      setRevisionForm((current) => ({ ...current, employeeBandId: event.target.value }));
                    }}
                    className="control-input"
                  >
                    <option value="">
                      {revisionTarget.bandSnapshot
                        ? `Keep stored snapshot: ${revisionTarget.bandSnapshot.code} - ${revisionTarget.bandSnapshot.name}`
                        : 'No stored band snapshot'}
                    </option>
                    {employeeBands.map((band) => (
                      <option key={band.id} value={band.id}>
                        {band.code} - {band.name}
                        {band.id === currentPayrollBand?.id ? ' (current employee band)' : ''}
                      </option>
                    ))}
                  </select>
                  <div className="space-y-1 rounded-[var(--radius-md)] bg-slate-50 px-3 py-2 text-xs leading-5 text-[color:var(--text-muted)]">
                    <p>
                      Stored on current salary:{' '}
                      {revisionTarget.bandSnapshot
                        ? `${revisionTarget.bandSnapshot.code} - ${revisionTarget.bandSnapshot.name}`
                        : 'No snapshot stored'}
                    </p>
                    <p>
                      Employee&apos;s current band:{' '}
                      {currentPayrollBand
                        ? `${currentPayrollBand.code} - ${currentPayrollBand.name}${
                            currentPayrollBand.gradeName
                              ? ` (${currentPayrollBand.gradeName})`
                              : ''
                          }`
                        : 'Not assigned'}
                    </p>
                  </div>
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Monthly gross
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={revisionForm.monthlyGross}
                    onChange={(event) => {
                      setRevisionForm((current) => ({ ...current, monthlyGross: event.target.value }));
                    }}
                    className="control-input control-input-no-spin"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Monthly CTC
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={revisionForm.monthlyCtc}
                    onChange={(event) => {
                      setRevisionForm((current) => ({ ...current, monthlyCtc: event.target.value }));
                    }}
                    className="control-input control-input-no-spin"
                  />
                </label>
              </div>

              {revisionRecurringComponents.length > 0 ? (
                <div className="mt-6 rounded-[var(--radius-lg)] border border-dashed border-[color:var(--border)] p-4">
                  <p className="text-sm font-semibold text-slate-900">Recurring assignment values</p>
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    {revisionRecurringComponents.map((component) => (
                      <label key={component.salaryComponent.id} className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        {component.salaryComponent.code} - {component.salaryComponent.name}
                        <input
                          type="number"
                          step="0.01"
                          value={revisionForm.recurringInputValues[component.salaryComponent.id] ?? ''}
                          onChange={(event) => {
                            setRevisionForm((current) => ({
                              ...current,
                              recurringInputValues: {
                                ...current.recurringInputValues,
                                [component.salaryComponent.id]: event.target.value
                              }
                            }));
                          }}
                          className="control-input control-input-no-spin"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              ) : null}

              {revisionStructurePreviewRows.length > 0 ? (
                <div className="mt-6 rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">Selected components preview</p>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        Preview amounts use the revised gross and the recurring values entered above.
                      </p>
                    </div>
                    <span className="status-pill-brand">
                      {revisionStructurePreviewRows.length} selected
                    </span>
                  </div>

                  <div className="table-shell mt-4 overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead className="bg-slate-50 text-left text-slate-600">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Order</th>
                          <th className="px-4 py-3 font-semibold">Component</th>
                          <th className="px-4 py-3 font-semibold">Mode</th>
                          <th className="px-4 py-3 font-semibold">Structure value</th>
                          <th className="px-4 py-3 font-semibold">Preview amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {revisionStructurePreviewRows.map(({ component, configuredValue, previewAmount }) => (
                          <tr key={component.id} className="border-t border-[color:var(--border)]">
                            <td className="px-4 py-4 text-[color:var(--text-muted)]">
                              {component.sortOrder}
                            </td>
                            <td className="px-4 py-4">
                              <div className="font-medium text-slate-900">{component.salaryComponent.name}</div>
                              <div className="text-xs uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                                {component.salaryComponent.code}
                              </div>
                            </td>
                            <td className="px-4 py-4 text-[color:var(--text-muted)]">
                              {component.salaryComponent.calculationMode}
                              {component.salaryComponent.calculationMode === 'input_based' &&
                              component.salaryComponent.inputBehavior
                                ? ` / ${component.salaryComponent.inputBehavior}`
                                : ''}
                            </td>
                            <td className="px-4 py-4 text-[color:var(--text-muted)]">
                              {component.valueMode === 'percent'
                                ? `${configuredValue.toFixed(2)}%`
                                : configuredValue.toFixed(2)}
                            </td>
                            <td className="px-4 py-4 font-semibold text-slate-900">
                              {previewAmount.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-4 grid gap-3 md:grid-cols-3">
                    <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                      <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Revised gross</p>
                      <p className="mt-2 text-sm font-semibold text-slate-900">
                        {revisionPreviewSalaryAmount > 0
                          ? revisionPreviewSalaryAmount.toFixed(2)
                          : 'Not set'}
                      </p>
                    </div>
                    <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                      <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Preview total</p>
                      <p className="mt-2 text-sm font-semibold text-slate-900">
                        {revisionPreviewTotal.toFixed(2)}
                      </p>
                    </div>
                    <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                      <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Difference</p>
                      <p className="mt-2 text-sm font-semibold text-slate-900">
                        {revisionPreviewDifference.toFixed(2)}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-6 rounded-[var(--radius-lg)] border border-dashed border-[color:var(--border)] bg-slate-50/60 p-4 text-sm text-[color:var(--text-muted)]">
                  Select a salary structure to preview its components.
                </div>
              )}

              <div className="mt-6 rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-slate-50/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Revised salary slip preview</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      Review an estimated payslip using the revised assignment values.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowRevisionPayslipPreview((current) => !current);
                    }}
                    disabled={!revisionStructure || !revisionForm.monthlyGross || !payslipProfile}
                    className="btn-secondary disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {showRevisionPayslipPreview ? 'Hide salary slip' : 'Preview salary slip'}
                  </button>
                </div>

                {showRevisionPayslipPreview ? (
                  payslipProfile ? (
                    <div className="mt-4 border-t border-[color:var(--border)] pt-4">
                      <div className="mb-4 rounded-[var(--radius-lg)] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                        Estimated preview only. Final payroll processing may change the amounts based on attendance, leave, tax, and other payroll calculations.
                      </div>
                      <GeneratedPayslipDocument
                        profile={payslipProfile}
                        periodLabel={`Draft revision - ${revisionStructure?.name ?? 'Salary assignment'}`}
                        payMonth={revisionDraftPayMonth}
                        payYear={revisionDraftPayYear}
                        lines={revisionDraftPayslipLines}
                        grossEarnings={revisionDraftGrossEarnings}
                        totalDeductions={revisionDraftTotalDeductions}
                        netPay={revisionDraftNetPay}
                        attendance={null}
                      />
                    </div>
                  ) : (
                    <p className="mt-4 text-sm text-[color:var(--text-muted)]">
                      Employee payroll profile information is unavailable for preview.
                    </p>
                  )
                ) : null}
              </div>

              <div className="mt-6 rounded-[var(--radius-lg)] border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
                <p className="font-semibold">Revision summary</p>
                <p className="mt-2">
                  The current salary will end in {revisionEndMonth || 'the selected month'}, and the new salary will begin on {revisionEffectiveFrom || 'the first day of the following month'}.
                </p>
                <p className="mt-1">
                  New gross: {revisionForm.monthlyGross || 'Not set'} · New CTC: {revisionForm.monthlyCtc || 'Not set'}
                </p>
              </div>

              <div className="mt-6 flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={saving}
                  onClick={() => {
                    setRevisionTarget(null);
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={
                    saving ||
                    !revisionEndMonth ||
                    !revisionEffectiveFrom ||
                    !revisionForm.salaryStructureId ||
                    !revisionForm.monthlyGross
                  }
                  onClick={() => {
                    onReviseAssignment(revisionTarget, {
                      effectiveEndMonth: revisionEndMonth,
                      salaryStructureId: revisionForm.salaryStructureId,
                      employeeBandId: revisionForm.employeeBandId || null,
                      monthlyGross: Number(revisionForm.monthlyGross),
                      monthlyCtc: revisionForm.monthlyCtc ? Number(revisionForm.monthlyCtc) : null,
                      recurringInputValues: revisionRecurringComponents.map((component) => ({
                        salaryComponentId: component.salaryComponent.id,
                        amount: Number(revisionForm.recurringInputValues[component.salaryComponent.id] ?? 0)
                      }))
                    });
                    setRevisionTarget(null);
                  }}
                >
                  {saving ? 'Saving revision...' : 'Confirm Salary Revision'}
                </button>
              </div>
            </aside>
          </>
        ) : null}
      </div>
    </SectionCard>
  );
}
type ExitTabProps = {
  error: string | null;
  form: ExitForm;
  linkedExitCase: LinkedExitCase | null;
  isEditing: boolean;
  saving: boolean;
  onChange: (patch: Partial<ExitForm>) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSave: () => void;
};

function ExitClearanceSection({ exitCaseId }: { exitCaseId: string }) {
  const [clearance, setClearance] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/tenant/exit/cases/${exitCaseId}/clearance`, { credentials: 'include' })
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load clearance');
        return res.json();
      })
      .then((data) => {
        if (active) {
          if (data.clearance) setClearance(data.clearance);
          else if (data.error) setError(data.error.message ?? 'Unknown error');
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [exitCaseId]);

  if (loading) {
    return (
      <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-sm text-[color:var(--text-muted)]" role="status" aria-live="polite">
        <span className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-[color:var(--brand)]" aria-hidden="true" />
        Loading clearance checklist...
      </div>
    );
  }

  if (error) {
    return <p className="feedback-error">{error}</p>;
  }

  if (!clearance) {
    return <p className="feedback-error">No clearance checklist found.</p>;
  }

  const renderStatusBadge = (status: string) => {
    const classes = 
      status === 'completed' ? 'bg-emerald-100 text-emerald-800' :
      status === 'blocked' ? 'bg-rose-100 text-rose-800' :
      status === 'in_progress' ? 'bg-sky-100 text-sky-800' : 'bg-slate-100 text-slate-800';
    return (
      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${classes}`}>
        {status.replaceAll('_', ' ')}
      </span>
    );
  };

  const renderSection = (title: string, items: any[], typeLabel: string) => {
    return (
      <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4 bg-white">
        <h3 className="font-semibold text-slate-900">{title} ({items.length})</h3>
        {items.length ? (
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full border-separate border-spacing-0 text-left text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-600">
                  <th className="rounded-l-lg px-3 py-3 font-semibold">Item</th>
                  <th className="px-3 py-3 font-semibold">Details</th>
                  <th className="px-3 py-3 font-semibold">Evidence</th>
                  <th className="px-3 py-3 font-semibold">Note</th>
                  <th className="rounded-r-lg px-3 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.map((item) => {
                  const evidence = item.evidence ?? (item.document ? [{ id: item.document.id, document: item.document }] : []);
                  const detail = item.allocation 
                    ? `Code ${item.allocation.asset.assetCode} · Allocated ${new Date(item.allocation.allocationDate).toLocaleDateString('en-IN')} · Condition ${item.allocation.asset.conditionStatus.replaceAll('_', ' ')}` 
                    : item.systemKey === 'hrms_attendance' 
                    ? 'Disables HRMS login and attendance access.' 
                    : 'Clearance item for department/access.';

                  const label = item.allocation?.asset.assetName 
                    ? `${item.allocation.asset.assetName} (${item.allocation.asset.ownership ?? 'company'})` 
                    : item.departmentKey 
                    ? item.departmentKey.replaceAll('_', ' ') 
                    : item.systemKey 
                    ? item.systemKey.replaceAll('_', ' ') 
                    : typeLabel;

                  return (
                    <tr key={item.id} className="align-top text-slate-700">
                      <td className="border-b border-slate-200 px-3 py-4 font-semibold text-slate-900 capitalize">
                        {label}
                        {item.isMandatory === false ? <p className="mt-1 font-normal text-slate-500">Optional</p> : null}
                      </td>
                      <td className="border-b border-slate-200 px-3 py-4 max-w-xs leading-relaxed text-[color:var(--text-muted)]">
                        {detail}
                      </td>
                      <td className="border-b border-slate-200 px-3 py-4">
                        {evidence.length ? (
                          <div className="space-y-1">
                            {evidence.map((entry: any, idx: number) => (
                              <a key={entry.id} href={entry.document.fileUrl} target="_blank" rel="noreferrer" className="block font-semibold text-emerald-700 hover:underline">
                                Evidence {idx + 1}: {entry.document.fileName}
                              </a>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-500">Not attached</span>
                        )}
                      </td>
                      <td className="border-b border-slate-200 px-3 py-4 max-w-xs leading-relaxed text-slate-600">
                        {item.note ?? item.recoveryNote ?? '-'}
                      </td>
                      <td className="border-b border-slate-200 px-3 py-4">
                        {renderStatusBadge(item.status)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 text-sm text-[color:var(--text-muted)]">No items found.</p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <SectionCard
        title="Clearance checklist"
        description={`Clearance status: ${clearance.status.replaceAll('_', ' ')}`}
        className="employee-detail-card"
      >
        <div className="space-y-6">
          {renderSection('Asset recovery', clearance.assets, 'Asset')}
          {renderSection('Department clearance', clearance.departments, 'Department')}
          {renderSection('Access deprovisioning', clearance.accessItems ?? [], 'Access')}
        </div>
      </SectionCard>
    </div>
  );
}

function ExitTab({
  error,
  form,
  linkedExitCase,
  isEditing,
  saving,
  onChange,
  onStartEdit,
  onCancelEdit,
  onSave
}: ExitTabProps) {
  const [subTab, setSubTab] = useState<'details' | 'clearance' | 'settlement' | 'documents'>('details');

  return (
    <div className="space-y-6">
      {linkedExitCase ? (
        <div className="mb-5 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-slate-700">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-slate-900">Linked Exit Case</p>
              <p className="mt-1">{linkedExitCase.exitReason} · {linkedExitCase.status.replaceAll('_', ' ')}{linkedExitCase.confirmedLastWorkingDay ? ` · confirmed LWD ${formatDisplayDate(linkedExitCase.confirmedLastWorkingDay)}` : ''}{linkedExitCase.ownerName ? ` · owner ${linkedExitCase.ownerName}` : ''}</p>
            </div>
            <Link href={`/app/exit/cases/${linkedExitCase.id}`} className="btn-secondary no-underline">Open Exit Case Page</Link>
          </div>
          <p className="mt-2 text-xs text-slate-600">Operational clearance, settlement, and documents are managed in the Exit Case to keep this employee record as the single source of employment data.</p>
        </div>
      ) : null}

      {linkedExitCase ? (
        <div className="surface-card p-2 rounded-xl flex flex-wrap gap-2 border border-[color:var(--border)] mb-4">
          <button
            type="button"
            onClick={() => setSubTab('details')}
            className={`tab-button ${subTab === 'details' ? 'tab-button-active' : ''}`}
          >
            Exit details
          </button>
          <button
            type="button"
            onClick={() => setSubTab('clearance')}
            className={`tab-button ${subTab === 'clearance' ? 'tab-button-active' : ''}`}
          >
            Clearance Checklist
          </button>
          <button
            type="button"
            onClick={() => setSubTab('settlement')}
            className={`tab-button ${subTab === 'settlement' ? 'tab-button-active' : ''}`}
          >
            Final Settlement
          </button>
          <button
            type="button"
            onClick={() => setSubTab('documents')}
            className={`tab-button ${subTab === 'documents' ? 'tab-button-active' : ''}`}
          >
            Exit Documents
          </button>
        </div>
      ) : null}

      {(!linkedExitCase || subTab === 'details') && (
        <SectionCard
          title="Exit details"
          description="Keep resignation and settlement fields isolated from active employment data."
          className="employee-detail-card"
          actions={!linkedExitCase ? renderEditModeActions({ isEditing, saving, onStartEdit, onCancelEdit }) : undefined}
        >
          {renderTabFeedback(error)}
          <div className="relative">
            {renderSavingOverlay(saving, 'Saving exit details...')}
            {renderReadOnlyOverlay(isEditing, saving)}
            <div className={getSectionInteractionClass(saving, isEditing)}>
              <fieldset disabled={!isEditing || saving} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Employment status
                  <select
                    value={form.employmentStatus}
                    onChange={(event) =>
                      { onChange({ employmentStatus: event.target.value as EmploymentStatus }); }
                    }
                    className="control-input"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="resigned">Resigned</option>
                    <option value="terminated">Terminated</option>
                    <option value="absconding">Absconding</option>
                  </select>
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Resignation date
                  <FormattedDateInput
                    value={form.resignationDate}
                    onChange={(event) => { onChange({ resignationDate: event.target.value }); }}
                    className="control-input"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Last working day
                  <FormattedDateInput
                    value={form.lastWorkingDay}
                    onChange={(event) => { onChange({ lastWorkingDay: event.target.value }); }}
                    className="control-input"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  F&F settlement date
                  <FormattedDateInput
                    value={form.fullAndFinalSettlementDate}
                    onChange={(event) =>
                      { onChange({ fullAndFinalSettlementDate: event.target.value }); }
                    }
                    className="control-input"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Experience letter serial number
                  <input
                    value={form.experienceLetterSerialNumber}
                    onChange={(event) =>
                      { onChange({ experienceLetterSerialNumber: event.target.value }); }
                    }
                    className="control-input"
                    placeholder="e.g. EXP-2026-001"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Relieving letter serial number
                  <input
                    value={form.relievingLetterSerialNumber}
                    onChange={(event) =>
                      { onChange({ relievingLetterSerialNumber: event.target.value }); }
                    }
                    className="control-input"
                    placeholder="e.g. REL-2026-001"
                  />
                </label>
              </div>
              </fieldset>
              {isEditing ? (
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={onSave}
                    disabled={saving}
                    className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving ? 'Saving...' : 'Save Exit'}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </SectionCard>
      )}

      {linkedExitCase && subTab === 'clearance' && (
        <ExitClearanceSection exitCaseId={linkedExitCase.id} />
      )}

      {linkedExitCase && subTab === 'settlement' && (
        <ExitSettlementWorkspace exitCaseId={linkedExitCase.id} />
      )}

      {linkedExitCase && subTab === 'documents' && (
        <ExitDocumentsWorkspace exitCaseId={linkedExitCase.id} />
      )}
    </div>
  );
}

type SettingsTabProps = {
  accountStateLabel: string;
  error: string | null;
  form: SettingsForm;
  isEditing: boolean;
  saving: boolean;
  timezoneOptions: string[];
  onChange: (patch: Partial<SettingsForm>) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSave: () => void;
};

function SettingsTab({
  accountStateLabel,
  error,
  form,
  isEditing,
  saving,
  timezoneOptions,
  onChange,
  onStartEdit,
  onCancelEdit,
  onSave
}: SettingsTabProps) {
  return (
    <SectionCard
      title="Account and access settings"
      description="Keep access state separate from employment and schedule data."
      className="employee-detail-card"
      actions={renderEditModeActions({ isEditing, saving, onStartEdit, onCancelEdit })}
    >
      {renderTabFeedback(error)}
      <div className="relative">
        {renderSavingOverlay(saving, 'Saving access settings...')}
        {renderReadOnlyOverlay(isEditing, saving)}
        <div className={getSectionInteractionClass(saving, isEditing)}>
          <fieldset disabled={!isEditing || saving} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Employee timezone
              <select
                value={form.timezone}
                onChange={(event) => { onChange({ timezone: event.target.value }); }}
                className="control-input"
              >
                <option value="">Use fallback timezone</option>
                {timezoneOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
            <div className="surface-muted p-4">
              <p className="text-sm font-semibold text-slate-900">Account state</p>
              <p className="mt-2 text-sm text-[color:var(--text-muted)]">{accountStateLabel}</p>
            </div>
          </div>

          <div className="mt-4 surface-muted p-5">
            <label className="flex items-center gap-3 text-sm font-semibold text-slate-900">
              <input
                type="checkbox"
                checked={form.loginAccessEnabled}
                onChange={(event) => { onChange({ loginAccessEnabled: event.target.checked }); }}
                className="h-4 w-4 rounded border-[color:var(--border-strong)]"
              />
              Login access enabled
            </label>
          </div>

          {form.loginAccessEnabled ? (
            <div className="mt-4 grid gap-4">
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Login email
                <input
                  value={form.loginEmail}
                  onChange={(event) => { onChange({ loginEmail: event.target.value }); }}
                  className="control-input"
                  placeholder="e.g. rajesh.kumar@company.com"
                />
              </label>

              <div className="grid gap-3 md:grid-cols-3">
                <label className="flex items-center gap-3 rounded-2xl border border-[color:var(--border)] bg-white px-4 py-3 text-sm font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={form.allowPasswordLogin}
                    onChange={(event) =>
                      { onChange({ allowPasswordLogin: event.target.checked }); }
                    }
                    className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                  />
                  Email and Password
                </label>
                <label className="flex items-center gap-3 rounded-2xl border border-[color:var(--border)] bg-white px-4 py-3 text-sm font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={form.allowGoogleLogin}
                    onChange={(event) => { onChange({ allowGoogleLogin: event.target.checked }); }}
                    className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                  />
                  Google
                </label>
                <label className="flex items-center gap-3 rounded-2xl border border-[color:var(--border)] bg-white px-4 py-3 text-sm font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={form.allowMicrosoftLogin}
                    onChange={(event) =>
                      { onChange({ allowMicrosoftLogin: event.target.checked }); }
                    }
                    className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                  />
                  Microsoft
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  App role
                  <select
                    value={form.loginRole}
                    onChange={(event) =>
                      { onChange({ loginRole: event.target.value as SettingsForm['loginRole'] }); }
                    }
                    className="control-input"
                  >
                    <option value="employee">Employee</option>
                    <option value="tenant_admin">Tenant admin</option>
                  </select>
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Reset password
                  <input
                    type="password"
                    value={form.loginPassword}
                    onChange={(event) => { onChange({ loginPassword: event.target.value }); }}
                    className="control-input"
                    placeholder={
                      form.allowPasswordLogin
                        ? 'Leave blank to keep current password'
                        : 'Password not required unless Email and Password is enabled'
                    }
                    disabled={!form.allowPasswordLogin}
                  />
                </label>
              </div>
            </div>
          ) : null}

          </fieldset>
          {isEditing ? (
            <div className="mt-4">
              <button
                type="button"
                onClick={onSave}
                disabled={saving}
                className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </SectionCard>
  );
}

type ScheduleOverrideTabProps = {
  error: string | null;
  form: ScheduleOverrideForm;
  resolvedWorkSchedule: ResolvedWorkSchedule;
  isEditing: boolean;
  saving: boolean;
  workSchedules: WorkScheduleOption[];
  onChange: (patch: Partial<ScheduleOverrideForm>) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onEndOverride: () => void;
  onSave: () => void;
};

function ScheduleOverrideTab({
  error,
  form,
  resolvedWorkSchedule,
  isEditing,
  saving,
  workSchedules,
  onChange,
  onStartEdit,
  onCancelEdit,
  onEndOverride,
  onSave
}: ScheduleOverrideTabProps) {
  return (
    <SectionCard
      title="Employee schedule override"
      description="Load and manage schedule resolution only when this tab is opened."
      className="employee-detail-card"
      actions={renderEditModeActions({ isEditing, saving, onStartEdit, onCancelEdit })}
    >
      {renderTabFeedback(error)}
      <div className="relative">
        {renderSavingOverlay(saving, 'Saving schedule override...')}
        {renderReadOnlyOverlay(isEditing, saving)}
        <div className={getSectionInteractionClass(saving, isEditing)}>
          {resolvedWorkSchedule ? (
            <div className="surface-muted mb-4 p-4 text-sm text-[color:var(--text-muted)]">
              <p className="font-semibold text-slate-900">
                Current source: {resolvedWorkSchedule.sourceLabel}
              </p>
              <p className="mt-2">
                {resolvedWorkSchedule.workSchedule.name} ({resolvedWorkSchedule.workSchedule.timezone})
              </p>
              <p className="mt-1">
                Effective from {formatDisplayDate(resolvedWorkSchedule.effectiveFrom)}
                {resolvedWorkSchedule.effectiveTo
                  ? ` to ${formatDisplayDate(resolvedWorkSchedule.effectiveTo)}`
                  : ''}
              </p>
            </div>
          ) : (
            <div className="surface-muted mb-4 p-4 text-sm text-[color:var(--text-muted)]">
              No active schedule could be resolved for this employee.
            </div>
          )}

          <fieldset disabled={!isEditing || saving} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Override schedule
              <select
                value={form.workScheduleId}
                onChange={(event) => { onChange({ workScheduleId: event.target.value }); }}
                className="control-input"
              >
                <option value="">Select a work schedule</option>
                {workSchedules.map((schedule) => (
                  <option key={schedule.id} value={schedule.id}>
                    {schedule.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Effective from
              <FormattedDateInput
                value={form.effectiveFrom}
                onChange={(event) => { onChange({ effectiveFrom: event.target.value }); }}
                className="control-input"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Effective to
              <FormattedDateInput
                value={form.effectiveTo}
                onChange={(event) => { onChange({ effectiveTo: event.target.value }); }}
                className="control-input"
              />
            </label>
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            {isEditing ? (
              <button
                type="button"
                onClick={onSave}
                disabled={saving || !form.workScheduleId}
                className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Override'}
              </button>
            ) : null}
            {resolvedWorkSchedule?.source === 'employee' && resolvedWorkSchedule.assignmentId ? (
              <button
                type="button"
                onClick={onEndOverride}
                disabled={saving || !isEditing}
                className="btn-secondary disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'End Current Override'}
              </button>
            ) : null}
          </div>
          </fieldset>
        </div>
      </div>
    </SectionCard>
  );
}
