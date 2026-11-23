export type LopReportTrigger = 'manual' | 'scheduled';

export type LopEmployeeDetail = {
  employeeId: string;
  employeeCode: string | null;
  employeeName: string;
  lopDays: number;
  lopDates: string[];
  reasons: string[];
};

export type LopManagerReport = {
  managerEmployeeId: string;
  managerName: string;
  managerEmail: string;
  teamName: string;
  totalTeamMembers: number;
  lopEmployeeCount: number;
  totalLopDays: number;
  employees: LopEmployeeDetail[];
};
