export type DailyAttendanceWorkMode = 'wfo' | 'wfh';

export const getAllowedAttendanceWorkModes = (
  employeeWorkMode: 'wfo' | 'wfh' | 'hybrid' | null | undefined
): DailyAttendanceWorkMode[] => {
  if (employeeWorkMode === 'wfo') return ['wfo'];
  if (employeeWorkMode === 'wfh') return ['wfh'];
  return ['wfh', 'wfo'];
};

export const getSelectedAttendanceWorkMode = (
  allowedWorkModes: readonly DailyAttendanceWorkMode[],
  selectedMode: unknown
): DailyAttendanceWorkMode | null => {
  if (allowedWorkModes.length === 1) return allowedWorkModes[0];
  if ((selectedMode === 'wfo' || selectedMode === 'wfh') && allowedWorkModes.includes(selectedMode)) {
    return selectedMode;
  }
  return null;
};
