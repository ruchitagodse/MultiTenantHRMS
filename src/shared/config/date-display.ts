export const DISPLAY_DATE_FORMATS = [
  'dd-mm-yyyy',
  'mm-dd-yyyy'
] as const;

export const DISPLAY_TIME_FORMATS = ['12h', '24h'] as const;

export type DisplayDateFormat = (typeof DISPLAY_DATE_FORMATS)[number];
export type DisplayTimeFormat = (typeof DISPLAY_TIME_FORMATS)[number];

export type DateDisplaySettings = {
  dateFormat?: DisplayDateFormat | null;
  timeFormat?: DisplayTimeFormat | null;
};

type ParsedDateLike = Date | null;

export const DEFAULT_DATE_FORMAT: DisplayDateFormat = 'dd-mm-yyyy';
export const DEFAULT_TIME_FORMAT: DisplayTimeFormat = '12h';

const parseDateLike = (value: string | Date): ParsedDateLike => {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    // Keep date-only keys stable across locales/timezones.
    const date = new Date(`${value}T12:00:00.000Z`);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const normalizeDisplayDateFormat = (
  value: string | null | undefined
): DisplayDateFormat =>
  DISPLAY_DATE_FORMATS.includes(value as DisplayDateFormat)
    ? (value as DisplayDateFormat)
    : DEFAULT_DATE_FORMAT;

export const normalizeDisplayTimeFormat = (
  value: string | null | undefined
): DisplayTimeFormat =>
  DISPLAY_TIME_FORMATS.includes(value as DisplayTimeFormat)
    ? (value as DisplayTimeFormat)
    : DEFAULT_TIME_FORMAT;

const getResolvedDateFormat = (settings?: DateDisplaySettings) =>
  normalizeDisplayDateFormat(settings?.dateFormat);

const getResolvedTimeFormat = (settings?: DateDisplaySettings) =>
  normalizeDisplayTimeFormat(settings?.timeFormat);

export const getDisplayDateFormatLabel = (settings?: DateDisplaySettings) => {
  switch (getResolvedDateFormat(settings)) {
    case 'dd-mm-yyyy':
      return 'DD-MM-YYYY';
    case 'mm-dd-yyyy':
      return 'MM-DD-YYYY';
    default:
      return 'DD-MM-YYYY';
  }
};

export const getDisplayTimeFormatLabel = (settings?: DateDisplaySettings) =>
  getResolvedTimeFormat(settings) === '24h' ? 'HH:MM' : 'HH:MM AM/PM';

export const getDisplayDateTimeFormatLabel = (settings?: DateDisplaySettings) =>
  `${getDisplayDateFormatLabel(settings)} ${getDisplayTimeFormatLabel(settings)}`;

const formatDateParts = (
  date: Date,
  settings: DateDisplaySettings | undefined,
  timeZone?: string
) => {
  const dateFormat = getResolvedDateFormat(settings);
  const formatter = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(timeZone ? { timeZone } : {})
  });
  const parts = formatter.formatToParts(date);
  const day = parts.find((part) => part.type === 'day')?.value;
  const monthPart = parts.find((part) => part.type === 'month');
  const month = monthPart ? monthPart.value.toUpperCase() : undefined;
  const year = parts.find((part) => part.type === 'year')?.value;

  if (!day || !month || !year) {
    return null;
  }

  switch (dateFormat) {
    case 'dd-mm-yyyy':
      return `${day}-${month}-${year}`;
    case 'mm-dd-yyyy':
      return `${month}-${day}-${year}`;
    default:
      return `${day}-${month}-${year}`;
  }
};

const formatTimeParts = (
  date: Date,
  settings: DateDisplaySettings | undefined,
  timeZone?: string
) => {
  const timeFormat = getResolvedTimeFormat(settings);
  const formatter = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: timeFormat === '24h' ? 'h23' : 'h12',
    hour12: timeFormat === '12h',
    ...(timeZone ? { timeZone } : {})
  });
  const parts = formatter.formatToParts(date);
  const hour = parts.find((part) => part.type === 'hour')?.value;
  const minute = parts.find((part) => part.type === 'minute')?.value;
  const dayPeriod = parts.find((part) => part.type === 'dayPeriod')?.value?.toUpperCase();

  if (!hour || !minute) {
    return null;
  }

  return timeFormat === '12h'
    ? dayPeriod
      ? `${hour}:${minute} ${dayPeriod}`
      : null
    : `${hour}:${minute}`;
};

export const formatDisplayDate = (
  value: string | Date | null | undefined,
  fallback = '--',
  settings?: DateDisplaySettings
) => {
  if (!value) {
    return fallback;
  }

  const date = parseDateLike(value);
  if (!date) {
    return fallback;
  }

  return formatDateParts(date, settings, 'UTC') ?? fallback;
};

export const formatDisplayDateTime = (
  value: string | Date | null | undefined,
  fallback = '--',
  settings?: DateDisplaySettings
) => {
  if (!value) {
    return fallback;
  }

  const date = parseDateLike(value);
  if (!date) {
    return fallback;
  }

  const datePart = formatDateParts(date, settings);
  const timePart = formatTimeParts(date, settings, undefined);

  if (!datePart || !timePart) {
    return fallback;
  }

  return `${datePart} ${timePart}`;
};

export const formatDisplayDateTimeInTimeZone = (
  value: string | Date | null | undefined,
  timeZone: string,
  fallback = '--',
  settings?: DateDisplaySettings
) => {
  if (!value) {
    return fallback;
  }

  const date = parseDateLike(value);
  if (!date) {
    return fallback;
  }

  const datePart = formatDateParts(date, settings, timeZone);
  const timePart = formatTimeParts(date, settings, timeZone);

  if (!datePart || !timePart) {
    return fallback;
  }

  return `${datePart} ${timePart}`;
};
