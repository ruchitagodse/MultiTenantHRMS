/** Plain-word text for the attendance report screens, so no short codes are shown in explanations. */

const statusNames: Record<string, string> = {
  P: 'Present',
  A: 'Absent',
  WO: 'Weekly off',
  NH: 'Holiday',
  HD: 'Half day',
  PL: 'Privilege leave',
  SL: 'Sick leave',
  CL: 'Casual leave',
  LOP: 'Loss of pay',
  HLOP: 'Half-day loss of pay',
  'P / LM': 'Present, late-mark penalty applied'
};

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** Full name of a day's status, for example "WO" becomes "Weekly off". */
export const describeAttendanceCode = (code: string | null | undefined): string => {
  if (!code) {
    return 'Not marked yet';
  }

  if (statusNames[code]) {
    return statusNames[code];
  }

  if (code.startsWith('HD/')) {
    return `Half day with ${lowerFirst(describeAttendanceCode(code.slice(3)))}`;
  }

  const parts = code.split('/');

  if (parts.length === 2) {
    return `${describeAttendanceCode(parts[0])} and ${lowerFirst(describeAttendanceCode(parts[1]))}`;
  }

  return code;
};

const PENALTY_CODE = 'P / LM';

/** One sentence saying what happened to the day's result, never "Present changed to Present". */
export const describeResultChange = (from: string | null, to: string): string => {
  if (from === null) {
    return `Recorded as ${describeAttendanceCode(to)}`;
  }

  if (from === to) {
    return `The day stays ${lowerFirst(describeAttendanceCode(to))}`;
  }

  if (from === 'P' && to === PENALTY_CODE) {
    return 'Late-mark penalty applied. The day is still present, but part of it is now loss of pay';
  }

  if (from === PENALTY_CODE && to === 'P') {
    return 'Late-mark penalty removed. The day is present and fully paid';
  }

  return `${describeAttendanceCode(from)} changed to ${describeAttendanceCode(to)}`;
};

const adjustmentLead: Record<string, string> = {
  full_day: 'Half day counted as a full day.',
  full_day_late_mark: 'Half day counted as a full day, with a late mark.',
  waive_late_mark: 'Late mark waived.'
};

/** What an adjustment did to the day, in words. */
export const describeAdjustmentEffect = (type: string, from: string, to: string): string => {
  const lead = adjustmentLead[type];

  if (from === to) {
    return type === 'waive_late_mark'
      ? 'Late mark waived. The day stays present, but this late mark no longer counts toward the monthly total.'
      : `${lead ?? 'Adjusted.'} ${describeResultChange(from, to)}.`;
  }

  return `${lead ? `${lead} ` : ''}${describeResultChange(from, to)}.`;
};

/** Why a day's result changed, in words. */
export const describeChangeSource = (source: string) => {
  switch (source) {
    case 'sync':
      return 'Updated when the report was synced';
    case 'adjustment':
      return 'Adjusted by HR';
    case 'adjustment_revoked':
      return 'Adjustment removed by HR';
    case 'adjustment_cascade':
      return 'Changed because of an adjustment on another day';
    case 'attendance_change':
      return 'Changed because attendance was edited';
    case 'attendance_change_cascade':
      return 'Changed because attendance was edited on another day';
    case 'leave_change':
      return 'Changed because leave was approved or cancelled';
    default:
      return source;
  }
};

/** For example "24 Nov 2026, 12:30 pm". */
export const formatReportDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });

/** For example "Saturday, 14 Nov 2026". */
export const formatReportLongDate = (dateKey: string) =>
  new Date(`${dateKey}T00:00:00.000Z`).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

const dayWord = (amount: number) => (amount === 1 ? 'day' : 'days');

/** For example "Loss of pay days: from 1 day to 0 days". */
export const describeAmountChange = (label: string, from: number | null, to: number) => {
  if (from === null) {
    return `${label}: ${String(to)} ${dayWord(to)}`;
  }

  if (from === to) {
    return `${label}: no change (${String(to)} ${dayWord(to)})`;
  }

  return `${label}: from ${String(from)} ${dayWord(from)} to ${String(to)} ${dayWord(to)}`;
};
