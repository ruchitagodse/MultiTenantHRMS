import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  type EmployeeDetailTab,
  getEmployeeEditorOptions,
  getEmployeeTabDataById,
  updateEmployeeBanking,
  updateEmployeeCompliance,
  updateEmployeeEmployment,
  updateEmployeeExit,
  updateEmployeeGeneral,
  updateEmployeeHealth,
  updateEmployeePersonal,
  updateEmployeeSettings
} from '@/modules/employees';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

export type RouteParams = {
  params: Promise<{
    employeeId: string;
  }>;
};

type UpdateEmployeeBody = {
  professionalReferences?: Array<{
    name?: string | null;
    contactNumber?: string | null;
    email?: string | null;
    designation?: string | null;
    organizationName?: string | null;
  }> | null;
  namePrefix?: 'mr' | 'ms' | 'mrs' | 'mx' | 'dr' | 'prof' | 'master' | 'miss' | null;
  firstName?: string;
  lastName?: string;
  dateOfBirth?: string | null;
  gender?: 'male' | 'female' | 'transgender' | 'prefer_not_to_say' | null;
  joinDate?: string | null;
  joiningCompanyName?: string | null;
  departmentId?: string | null;
  employeeCode?: string | null;
  email?: string;
  personalEmail?: string | null;
  designation?: string | null;
  employeeBandId?: string | null;
  bandEffectiveFrom?: string | null;
  bandChangeReason?: string | null;
  employmentType?: 'full_time' | 'part_time' | 'temporary' | 'contractual' | 'inter';
  office?: string | null;
  managerEmployeeId?: string | null;
  lineManagerName?: string | null;
  phone?: string | null;
  workMode?: 'wfo' | 'wfh' | 'hybrid' | null;
  standardWorkingDays?: number | null;
  plannedConfirmationDate?: string | null;
  actualConfirmationDate?: string | null;
  oneYearCompletionDate?: string | null;
  oneYearSalaryRevisionDate?: string | null;
  timezone?: string | null;
  parentGuardianName?: string | null;
  parentGuardianPhone?: string | null;
  parentGuardianDateOfBirth?: string | null;
  secondParentGuardianName?: string | null;
  secondParentGuardianPhone?: string | null;
  secondParentGuardianDateOfBirth?: string | null;
  maritalStatus?: string | null;
  spouseName?: string | null;
  spouseContactNumber?: string | null;
  spouseDateOfBirth?: string | null;
  marriageAnniversaryDate?: string | null;
  bloodGroup?: string | null;
  medicalContactPersonName?: string | null;
  emergencyMedicalContactNumber?: string | null;
  medicalConditions?: string | null;
  allergies?: string | null;
  currentMedicationsOrSupplements?: string | null;
  pastSurgeriesOrProcedures?: string | null;
  mentalHealthHistory?: string | null;
  immunizationStatus?: string | null;
  tobaccoUse?: string | null;
  tobaccoFrequencyType?: string | null;
  alcoholUse?: string | null;
  alcoholFrequencyQuantity?: string | null;
  exerciseFrequency?: string | null;
  exerciseRoutineDetails?: string | null;
  wakeUpTime?: string | null;
  sleepTime?: string | null;
  medicalNotes?: string | null;
  panNumber?: string | null;
  aadhaarNumber?: string | null;
  uanNumber?: string | null;
  esicNumber?: string | null;
  epsAccountNumber?: string | null;
  bankName?: string | null;
  bankIfscCode?: string | null;
  bankAccountNumber?: string | null;
  accountHolderName?: string | null;
  bankBranch?: string | null;
  resignationDate?: string | null;
  lastWorkingDay?: string | null;
  fullAndFinalSettlementDate?: string | null;
  experienceLetterSerialNumber?: string | null;
  relievingLetterSerialNumber?: string | null;
  currentAddressStreetName?: string | null;
  currentAddressLandmark?: string | null;
  currentAddressCity?: string | null;
  currentAddressDistrict?: string | null;
  currentAddressState?: string | null;
  currentAddressPostalCode?: string | null;
  currentAddressCountry?: string | null;
  commuteAddressStreetName?: string | null;
  commuteAddressLandmark?: string | null;
  commuteAddressCity?: string | null;
  commuteAddressDistrict?: string | null;
  commuteAddressState?: string | null;
  commuteAddressPostalCode?: string | null;
  commuteAddressCountry?: string | null;
  commuteAddressSameAsCurrent?: boolean;
  employeeStatus?:
    | 'active'
    | 'onboarding'
    | 'probation'
    | 'inactive'
    | 'resigned'
    | 'terminated'
    | 'absconding';
  employmentStatus?: 'active' | 'inactive' | 'resigned' | 'terminated' | 'absconding';
  loginAccessEnabled?: boolean;
  loginEmail?: string | null;
  loginRole?: 'tenant_admin' | 'employee';
  allowPasswordLogin?: boolean;
  allowGoogleLogin?: boolean;
  allowMicrosoftLogin?: boolean;
  loginPassword?: string;
};

const updateTabs = [
  'general',
  'personal',
  'health',
  'employment',
  'compliance',
  'banking',
  'exit',
  'settings'
] as const;

type UpdateEmployeeTab = (typeof updateTabs)[number];

const generalFields = [
  'professionalReferences',
  'namePrefix',
  'firstName',
  'lastName',
  'dateOfBirth',
  'gender',
  'email',
  'personalEmail',
  'phone',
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
] as const satisfies readonly (keyof UpdateEmployeeBody)[];

const personalFields = [
  'professionalReferences',
  'parentGuardianName',
  'parentGuardianPhone',
  'parentGuardianDateOfBirth',
  'secondParentGuardianName',
  'secondParentGuardianPhone',
  'secondParentGuardianDateOfBirth',
  'maritalStatus',
  'spouseName',
  'spouseContactNumber',
  'spouseDateOfBirth',
  'marriageAnniversaryDate',
  'bloodGroup',
  'medicalContactPersonName',
  'emergencyMedicalContactNumber',
  'medicalConditions',
  'allergies',
  'currentMedicationsOrSupplements',
  'pastSurgeriesOrProcedures',
  'mentalHealthHistory',
  'immunizationStatus',
  'tobaccoUse',
  'tobaccoFrequencyType',
  'alcoholUse',
  'alcoholFrequencyQuantity',
  'exerciseFrequency',
  'exerciseRoutineDetails',
  'wakeUpTime',
  'sleepTime',
  'medicalNotes'
] as const satisfies readonly (keyof UpdateEmployeeBody)[];

const healthFields = [
  'bloodGroup',
  'medicalContactPersonName',
  'emergencyMedicalContactNumber',
  'medicalConditions',
  'allergies',
  'currentMedicationsOrSupplements',
  'pastSurgeriesOrProcedures',
  'mentalHealthHistory',
  'immunizationStatus',
  'tobaccoUse',
  'tobaccoFrequencyType',
  'alcoholUse',
  'alcoholFrequencyQuantity',
  'exerciseFrequency',
  'exerciseRoutineDetails',
  'wakeUpTime',
  'sleepTime',
  'medicalNotes'
] as const satisfies readonly (keyof UpdateEmployeeBody)[];

const employmentFields = [
  'joinDate',
  'joiningCompanyName',
  'departmentId',
  'employeeCode',
  'designation',
  'employeeBandId',
  'bandEffectiveFrom',
  'bandChangeReason',
  'employmentType',
  'office',
  'managerEmployeeId',
  'lineManagerName',
  'workMode',
  'standardWorkingDays',
  'plannedConfirmationDate',
  'actualConfirmationDate',
  'oneYearCompletionDate',
  'oneYearSalaryRevisionDate',
  'employeeStatus'
] as const satisfies readonly (keyof UpdateEmployeeBody)[];

const complianceFields = [
  'panNumber',
  'aadhaarNumber',
  'uanNumber',
  'esicNumber',
  'epsAccountNumber'
] as const satisfies readonly (keyof UpdateEmployeeBody)[];

const bankingFields = [
  'bankName',
  'bankIfscCode',
  'bankAccountNumber',
  'accountHolderName',
  'bankBranch'
] as const satisfies readonly (keyof UpdateEmployeeBody)[];

const exitFields = [
  'employmentStatus',
  'resignationDate',
  'lastWorkingDay',
  'fullAndFinalSettlementDate',
  'experienceLetterSerialNumber',
  'relievingLetterSerialNumber'
] as const satisfies readonly (keyof UpdateEmployeeBody)[];

const settingsFields = [
  'loginAccessEnabled',
  'loginEmail',
  'loginRole',
  'allowPasswordLogin',
  'allowGoogleLogin',
  'allowMicrosoftLogin',
  'loginPassword',
  'timezone'
] as const satisfies readonly (keyof UpdateEmployeeBody)[];

const updateFieldMap: Record<UpdateEmployeeTab, readonly (keyof UpdateEmployeeBody)[]> = {
  general: generalFields,
  personal: personalFields,
  health: healthFields,
  employment: employmentFields,
  compliance: complianceFields,
  banking: bankingFields,
  exit: exitFields,
  settings: settingsFields
};

const buildUpdatePayload = (
  employeeId: string,
  tenantId: string,
  body: UpdateEmployeeBody,
  tab: UpdateEmployeeTab
) => {
  const payload = {
    employeeId,
    tenantId
  } as Parameters<typeof updateEmployeeGeneral>[0];

  for (const field of updateFieldMap[tab]) {
    if (body[field] !== undefined) {
      payload[field] = body[field] as never;
    }
  }

  return payload;
};

const tabUpdateHandlers: Record<
  UpdateEmployeeTab,
  (input: Parameters<typeof updateEmployeeGeneral>[0], ctx: Awaited<ReturnType<typeof getEmployeeRouteContext>>['session']) => Promise<unknown>
> = {
  general: updateEmployeeGeneral,
  personal: updateEmployeePersonal,
  health: updateEmployeeHealth,
  employment: updateEmployeeEmployment,
  compliance: updateEmployeeCompliance,
  banking: updateEmployeeBanking,
  exit: updateEmployeeExit,
  settings: updateEmployeeSettings
};

const getEmployeeRouteContext = async (
  request: NextRequest,
  { params }: RouteParams
) => {
  const session = assertTenantSession(await getCurrentSessionFromRequest(request));
  const tenant = await getTenantContextFromRequest(request);

  if (!tenant) {
    throw new ValidationError('Tenant context is required');
  }

  const { employeeId } = await params;

  return {
    employeeId,
    session,
    tenantId: tenant.tenantId
  };
};

export const handleEmployeeTabGet = async (
  request: NextRequest,
  routeParams: RouteParams,
  tab: EmployeeDetailTab,
  options?: {
    includeOptions?: boolean;
  }
) => {
  try {
    const { employeeId, session, tenantId } = await getEmployeeRouteContext(
      request,
      routeParams
    );

    const data = await getEmployeeTabDataById(employeeId, tenantId, tab, session);
    const includeOptions =
      options?.includeOptions ?? request.nextUrl.searchParams.get('includeOptions') === '1';
    const editorOptions =
      includeOptions && tab === 'employment'
        ? await getEmployeeEditorOptions(tenantId, session)
        : null;

    return NextResponse.json({
      ...data,
      ...(editorOptions ? { options: editorOptions } : {})
    });
  } catch (error) {
    return toErrorResponse(error);
  }
};

export const handleEmployeeTabPatch = async (
  request: NextRequest,
  routeParams: RouteParams,
  tab: UpdateEmployeeTab
) => {
  try {
    const { employeeId, session, tenantId } = await getEmployeeRouteContext(
      request,
      routeParams
    );
    const body = (await request.json()) as UpdateEmployeeBody;
    const employee = await tabUpdateHandlers[tab](
      buildUpdatePayload(employeeId, tenantId, body, tab),
      session
    );

    return NextResponse.json({
      employee
    });
  } catch (error) {
    return toErrorResponse(error);
  }
};
