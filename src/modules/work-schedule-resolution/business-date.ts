import { ValidationError } from '@/shared/errors';

const formatterCache = new Map<string, Intl.DateTimeFormat>();

const getBusinessDateFormatter = (timeZone: string) => {
  const cached = formatterCache.get(timeZone);

  if (cached) {
    return cached;
  }

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });

  formatterCache.set(timeZone, formatter);
  return formatter;
};

const readDatePart = (parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes) =>
  parts.find((part) => part.type === type)?.value ?? '';

export const getBusinessDateKey = (value: Date, timeZone: string) => {
  const parts = getBusinessDateFormatter(timeZone).formatToParts(value);
  const year = readDatePart(parts, 'year');
  const month = readDatePart(parts, 'month');
  const day = readDatePart(parts, 'day');
  return `${year}-${month}-${day}`;
};

export const parseBusinessDateKey = (businessDateKey: string) => {
  const [year, month, day] = businessDateKey.split('-').map((part) => Number(part));

  if (!year || !month || !day) {
    throw new ValidationError('Business date key is invalid');
  }

  return { year, month, day };
};

export const toBusinessDateReference = (businessDateKey: string) =>
  new Date(`${businessDateKey}T12:00:00.000Z`);

export const addUtcDays = (date: Date, days: number) => {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
};

export const buildBusinessDateKeysInRange = (start: Date, end: Date) => {
  const keys: string[] = [];
  for (let cursor = start; cursor <= end; cursor = addUtcDays(cursor, 1)) {
    keys.push(getBusinessDateKey(cursor, 'UTC'));
  }
  return keys;
};
