export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

const TIMEZONE_ALIASES: Record<string, string> = {
  'Asia/Calcutta': 'Asia/Kolkata'
};

const DEFAULT_TIMEZONE_OPTIONS = [
  DEFAULT_TIMEZONE,
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'America/New_York',
  'America/Los_Angeles'
] as const;

const sortTimezones = (timezones: string[]) =>
  [...timezones].sort((left, right) => left.localeCompare(right));

export const mergeTimezoneOptions = (...groups: Array<Array<string> | readonly string[]>) =>
  sortTimezones(
    Array.from(
      new Set(
        groups
          .flat()
          .map((option) => normalizeTimezone(option))
          .filter((option): option is string => Boolean(option))
      )
    )
  );

export const normalizeTimezone = (timezone: string | null | undefined) => {
  const trimmed = timezone?.trim();

  if (!trimmed) {
    return '';
  }

  return TIMEZONE_ALIASES[trimmed] ?? trimmed;
};

export const getInitialTimezoneOptions = () =>
  mergeTimezoneOptions([...DEFAULT_TIMEZONE_OPTIONS]);

export const getTimezoneOptions = () => {
  if (typeof Intl !== 'undefined' && 'supportedValuesOf' in Intl) {
    return mergeTimezoneOptions(
      [...DEFAULT_TIMEZONE_OPTIONS],
      Intl.supportedValuesOf('timeZone')
    );
  }

  return getInitialTimezoneOptions();
};

export const assertValidTimezone = (timezone: string) => {
  try {
    Intl.DateTimeFormat(undefined, {
      timeZone: normalizeTimezone(timezone)
    });
  } catch {
    throw new Error('Invalid timezone value');
  }
};
