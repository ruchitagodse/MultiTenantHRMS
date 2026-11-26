/** Small JSON request helper shared by the attendance report dialogs. */
export const requestReportJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');
  const response = await fetch(input, { ...init, headers, credentials: 'include' });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      typeof data === 'object' &&
      data !== null &&
      'error' in data &&
      typeof (data as { error?: { message?: unknown } }).error?.message === 'string'
        ? (data as { error: { message: string } }).error.message
        : 'Request failed';
    throw new Error(message);
  }

  return data as T;
};

export type AttendanceReportAdjustOption = { type: string; label: string };

export type AttendanceReportAdjustTarget = {
  employeeId: string;
  employeeName: string;
  dateKey: string;
  currentCode: string;
  calculatedCode: string;
  /** The adjustments that fit this day (worked out by the same rules the server enforces). */
  options: AttendanceReportAdjustOption[];
  /** The day's login, logout and total work, as shown in the report. */
  times: { login: string; logout: string; worked: string } | null;
};

export type AttendanceReportHistoryTarget = {
  employeeId: string;
  employeeName: string;
  dateKey: string;
};
