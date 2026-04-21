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

export const normalizeTimezone = (timezone: string | null | undefined) => {
  const trimmed = timezone?.trim();

  if (!trimmed) {
    return '';
  }

  return TIMEZONE_ALIASES[trimmed] ?? trimmed;
};

export const getTimezoneOptions = () => {
  if (typeof Intl !== 'undefined' && 'supportedValuesOf' in Intl) {
    const browserOptions = Intl.supportedValuesOf('timeZone').map((option) =>
      normalizeTimezone(option)
    );
    return Array.from(
      new Set([...DEFAULT_TIMEZONE_OPTIONS, ...browserOptions].map((option) => normalizeTimezone(option)))
    ).sort((left, right) => left.localeCompare(right));
  }

  return [...DEFAULT_TIMEZONE_OPTIONS].map((option) => normalizeTimezone(option));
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
