const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC'
});
const dateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true
});

const parseDateLike = (value: string | Date) => {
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

export const formatDisplayDate = (
  value: string | Date | null | undefined,
  fallback = '--'
) => {
  if (!value) {
    return fallback;
  }

  const date = parseDateLike(value);
  if (!date) {
    return fallback;
  }

  const parts = dateFormatter.formatToParts(date);
  const day = parts.find((part) => part.type === 'day')?.value;
  const monthPart = parts.find((part) => part.type === 'month');
  const month = monthPart ? monthPart.value.toUpperCase() : undefined;
  const year = parts.find((part) => part.type === 'year')?.value;

  if (!day || !month || !year) {
    return fallback;
  }

  return `${day}-${month}-${year}`;
};

export const formatDisplayDateTime = (
  value: string | Date | null | undefined,
  fallback = '--'
) => {
  if (!value) {
    return fallback;
  }

  const date = parseDateLike(value);
  if (!date) {
    return fallback;
  }

  const parts = dateTimeFormatter.formatToParts(date);
  const day = parts.find((part) => part.type === 'day')?.value;
  const monthPart = parts.find((part) => part.type === 'month');
  const month = monthPart ? monthPart.value.toUpperCase() : undefined;
  const year = parts.find((part) => part.type === 'year')?.value;
  const hour = parts.find((part) => part.type === 'hour')?.value;
  const minute = parts.find((part) => part.type === 'minute')?.value;
  const dayPeriod = parts.find((part) => part.type === 'dayPeriod')?.value.toUpperCase();

  if (!day || !month || !year || !hour || !minute || !dayPeriod) {
    return fallback;
  }

  return `${day}-${month}-${year} ${hour}:${minute} ${dayPeriod}`;
};

export const formatDisplayDateTimeInTimeZone = (
  value: string | Date | null | undefined,
  timeZone: string,
  fallback = '--'
) => {
  if (!value) {
    return fallback;
  }

  const date = parseDateLike(value);
  if (!date) {
    return fallback;
  }

  const formatter = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone
  });
  const parts = formatter.formatToParts(date);
  const day = parts.find((part) => part.type === 'day')?.value;
  const monthPart = parts.find((part) => part.type === 'month');
  const month = monthPart ? monthPart.value.toUpperCase() : undefined;
  const year = parts.find((part) => part.type === 'year')?.value;
  const hour = parts.find((part) => part.type === 'hour')?.value;
  const minute = parts.find((part) => part.type === 'minute')?.value;
  const dayPeriod = parts.find((part) => part.type === 'dayPeriod')?.value.toUpperCase();

  if (!day || !month || !year || !hour || !minute || !dayPeriod) {
    return fallback;
  }

  return `${day}-${month}-${year} ${hour}:${minute} ${dayPeriod}`;
};
