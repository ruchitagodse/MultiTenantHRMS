import type { EmployeeProfileStatus } from '@prisma/client';

export type EmployeeStatus = EmployeeProfileStatus;

export type EmployeeBandOption = {
  id: string;
  code: string;
  name: string;
  status: 'active' | 'archived';
};

export type DepartmentOption = {
  id: string;
  name: string;
  status?: 'active' | 'archived';
};

export type OfficeOption = {
  id: string;
  name: string;
  status?: 'active' | 'archived';
};

export type ReportSummary = {
  totalBands: number;
  activeBands: number;
  assignedEmployees: number;
  unassignedEmployees: number;
  movementEvents: number;
};

export type HeadcountRow = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  status: 'active' | 'archived';
  currentEmployeeCount: number;
  minSalary: number | null;
  maxSalary: number | null;
  minExperienceYears: number | null;
  maxExperienceYears: number | null;
  gradeCode: string | null;
  gradeName: string | null;
};

export type EmployeeRow = {
  id: string;
  displayName: string;
  email: string;
  employeeCode: string | null;
  designation: string | null;
  employeeStatus: EmployeeStatus;
  office: string | null;
  department: {
    id: string;
    name: string;
  } | null;
  employeeBand: {
    id: string;
    code: string;
    name: string;
    status: 'active' | 'archived';
  } | null;
};

export type MovementRow = {
  id: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  reason: string | null;
  changedByMembershipId: string | null;
  employee: {
    id: string;
    displayName: string;
    employeeCode: string | null;
    email: string;
  };
  employeeBand: {
    id: string;
    code: string;
    name: string;
    status: 'active' | 'archived';
  };
  previousEmployeeBand: {
    id: string;
    code: string;
    name: string;
    status: 'active' | 'archived';
  } | null;
};

export type Filters = {
  bandId: string;
  status: 'all' | 'active' | 'archived';
  assignment: '' | 'assigned' | 'unassigned';
  departmentId: string;
  officeId: string;
  employeeStatus: EmployeeStatus | '';
  fromDate: string;
  toDate: string;
  search: string;
  includeArchived: boolean;
};

export type ActiveTab = 'headcount' | 'employees' | 'movements';

export type PaginationState = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};
