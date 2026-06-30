type DateTimeWallClockParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

const formatterCache = new Map<string, Intl.DateTimeFormat>();

const getFormatter = (timeZone: string, includeSeconds: boolean) => {
  const cacheKey = `${timeZone}:${includeSeconds ? 'with-seconds' : 'without-seconds'}`;
  const cached = formatterCache.get(cacheKey);

  if (cached) {
    return cached;
  }

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
    hourCycle: 'h23'
  });

  formatterCache.set(cacheKey, formatter);
  return formatter;
};

const readNumericPart = (parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes) =>
  Number(parts.find((part) => part.type === type)?.value ?? '0');

const getWallClockPartsInTimezone = (
  date: Date,
  timeZone: string,
  includeSeconds: boolean
): DateTimeWallClockParts => {
  const parts = getFormatter(timeZone, includeSeconds).formatToParts(date);

  return {
    year: readNumericPart(parts, 'year'),
    month: readNumericPart(parts, 'month'),
    day: readNumericPart(parts, 'day'),
    hour: readNumericPart(parts, 'hour'),
    minute: readNumericPart(parts, 'minute'),
    second: includeSeconds ? readNumericPart(parts, 'second') : 0
  };
};

const getTimeZoneOffsetMs = (date: Date, timeZone: string) => {
  const wallClock = getWallClockPartsInTimezone(date, timeZone, true);
  const asUtc = Date.UTC(
    wallClock.year,
    wallClock.month - 1,
    wallClock.day,
    wallClock.hour,
    wallClock.minute,
    wallClock.second
  );

  return asUtc - date.getTime();
};

export const toTimeZoneDateTimeLocalValue = (value: string | null, timeZone: string) => {
  if (!value) {
    return '';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const wallClock = getWallClockPartsInTimezone(date, timeZone, false);

  return [
    `${String(wallClock.year).padStart(4, '0')}-${String(wallClock.month).padStart(2, '0')}-${String(wallClock.day).padStart(2, '0')}`,
    `${String(wallClock.hour).padStart(2, '0')}:${String(wallClock.minute).padStart(2, '0')}`
  ].join('T');
};

export const parseTimeZoneDateTimeLocalValue = (value: string, timeZone: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);

  if (!match) {
    throw new Error('Date and time value is invalid');
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const wallClockUtc = Date.UTC(year, month - 1, day, hour, minute);
  let instant = wallClockUtc;

  for (let index = 0; index < 4; index += 1) {
    instant = wallClockUtc - getTimeZoneOffsetMs(new Date(instant), timeZone);
  }

  return new Date(instant).toISOString();
};

export const formatDateKeyInTimeZone = (value: Date, timeZone: string) => {
  const wallClock = getWallClockPartsInTimezone(value, timeZone, false);

  return [
    String(wallClock.year).padStart(4, '0'),
    String(wallClock.month).padStart(2, '0'),
    String(wallClock.day).padStart(2, '0')
  ].join('-');
};

export const parseTimeZoneDateKey = (value: string, timeZone: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('Date value is invalid');
  }

  return parseTimeZoneDateTimeLocalValue(`${value}T00:00`, timeZone);
};
