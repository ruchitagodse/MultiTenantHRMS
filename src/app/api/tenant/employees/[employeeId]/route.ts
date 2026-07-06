import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  type EmployeeDetailTab,
  getEmployeeEditorOptions,
  getEmployeeTabDataById,
  updateEmployee
} from '@/modules/employees';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type RouteParams = {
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
  designation?: string | null;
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

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId } = await params;
    const searchParams = request.nextUrl.searchParams;
    const tabParam = searchParams.get('tab');
    const includeOptions = searchParams.get('includeOptions') === '1';

    if (
      tabParam === 'general' ||
      tabParam === 'personal' ||
      tabParam === 'employment' ||
      tabParam === 'compliance' ||
      tabParam === 'banking' ||
      tabParam === 'leave' ||
      tabParam === 'exit' ||
      tabParam === 'settings' ||
      tabParam === 'scheduleOverride'
    ) {
      const tab = tabParam as EmployeeDetailTab;
      const data = await getEmployeeTabDataById(
        employeeId,
        tenant.tenantId,
        tab,
        session
      );

      const options =
        includeOptions && tab === 'employment'
          ? await getEmployeeEditorOptions(tenant.tenantId, session)
          : null;

      return NextResponse.json({
        ...data,
        ...(options ? { options } : {})
      });
    }

    return NextResponse.json(
      await getEmployeeTabDataById(employeeId, tenant.tenantId, 'general', session)
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId } = await params;
    const body = (await request.json()) as UpdateEmployeeBody;

    const employee = await updateEmployee(
      {
        employeeId,
        tenantId: tenant.tenantId,
        professionalReferences: body.professionalReferences,
        firstName: body.firstName,
        lastName: body.lastName,
        namePrefix: body.namePrefix,
        dateOfBirth: body.dateOfBirth,
        gender: body.gender,
        joinDate: body.joinDate,
        joiningCompanyName: body.joiningCompanyName,
        departmentId: body.departmentId,
        employeeCode: body.employeeCode,
        email: body.email,
        designation: body.designation,
        employmentType: body.employmentType,
        office: body.office,
        managerEmployeeId: body.managerEmployeeId,
        lineManagerName: body.lineManagerName,
        phone: body.phone,
        workMode: body.workMode,
        standardWorkingDays: body.standardWorkingDays,
        plannedConfirmationDate: body.plannedConfirmationDate,
        actualConfirmationDate: body.actualConfirmationDate,
        oneYearCompletionDate: body.oneYearCompletionDate,
        oneYearSalaryRevisionDate: body.oneYearSalaryRevisionDate,
        timezone: body.timezone,
        parentGuardianName: body.parentGuardianName,
        parentGuardianPhone: body.parentGuardianPhone,
        parentGuardianDateOfBirth: body.parentGuardianDateOfBirth,
        secondParentGuardianName: body.secondParentGuardianName,
        secondParentGuardianPhone: body.secondParentGuardianPhone,
        secondParentGuardianDateOfBirth: body.secondParentGuardianDateOfBirth,
        maritalStatus: body.maritalStatus,
        spouseName: body.spouseName,
        spouseContactNumber: body.spouseContactNumber,
        spouseDateOfBirth: body.spouseDateOfBirth,
        marriageAnniversaryDate: body.marriageAnniversaryDate,
        bloodGroup: body.bloodGroup,
        medicalContactPersonName: body.medicalContactPersonName,
        emergencyMedicalContactNumber: body.emergencyMedicalContactNumber,
        medicalConditions: body.medicalConditions,
        allergies: body.allergies,
        currentMedicationsOrSupplements: body.currentMedicationsOrSupplements,
        pastSurgeriesOrProcedures: body.pastSurgeriesOrProcedures,
        mentalHealthHistory: body.mentalHealthHistory,
        immunizationStatus: body.immunizationStatus,
        tobaccoUse: body.tobaccoUse,
        tobaccoFrequencyType: body.tobaccoFrequencyType,
        alcoholUse: body.alcoholUse,
        alcoholFrequencyQuantity: body.alcoholFrequencyQuantity,
        exerciseFrequency: body.exerciseFrequency,
        exerciseRoutineDetails: body.exerciseRoutineDetails,
        wakeUpTime: body.wakeUpTime,
        sleepTime: body.sleepTime,
        medicalNotes: body.medicalNotes,
        panNumber: body.panNumber,
        aadhaarNumber: body.aadhaarNumber,
        uanNumber: body.uanNumber,
        esicNumber: body.esicNumber,
        epsAccountNumber: body.epsAccountNumber,
        bankName: body.bankName,
        bankIfscCode: body.bankIfscCode,
        bankAccountNumber: body.bankAccountNumber,
        accountHolderName: body.accountHolderName,
        bankBranch: body.bankBranch,
        resignationDate: body.resignationDate,
        lastWorkingDay: body.lastWorkingDay,
        fullAndFinalSettlementDate: body.fullAndFinalSettlementDate,
        experienceLetterSerialNumber: body.experienceLetterSerialNumber,
        relievingLetterSerialNumber: body.relievingLetterSerialNumber,
        currentAddressStreetName: body.currentAddressStreetName,
        currentAddressLandmark: body.currentAddressLandmark,
        currentAddressCity: body.currentAddressCity,
        currentAddressDistrict: body.currentAddressDistrict,
        currentAddressState: body.currentAddressState,
        currentAddressPostalCode: body.currentAddressPostalCode,
        currentAddressCountry: body.currentAddressCountry,
        commuteAddressStreetName: body.commuteAddressStreetName,
        commuteAddressLandmark: body.commuteAddressLandmark,
        commuteAddressCity: body.commuteAddressCity,
        commuteAddressDistrict: body.commuteAddressDistrict,
        commuteAddressState: body.commuteAddressState,
        commuteAddressPostalCode: body.commuteAddressPostalCode,
        commuteAddressCountry: body.commuteAddressCountry,
        commuteAddressSameAsCurrent: body.commuteAddressSameAsCurrent,
        employeeStatus: body.employeeStatus,
        employmentStatus: body.employmentStatus,
        loginAccessEnabled: body.loginAccessEnabled,
        loginEmail: body.loginEmail,
        loginRole: body.loginRole,
        allowPasswordLogin: body.allowPasswordLogin,
        allowGoogleLogin: body.allowGoogleLogin,
        allowMicrosoftLogin: body.allowMicrosoftLogin,
        loginPassword: body.loginPassword
      },
      session
    );

    return NextResponse.json({
      employee
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

