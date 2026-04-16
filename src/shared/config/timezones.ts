const DEFAULT_TIMEZONE_OPTIONS = [
  'Asia/Calcutta',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'America/New_York',
  'America/Los_Angeles'
] as const;

export const getTimezoneOptions = () => {
  if (typeof Intl !== 'undefined' && 'supportedValuesOf' in Intl) {
    return Intl.supportedValuesOf('timeZone');
  }

  return [...DEFAULT_TIMEZONE_OPTIONS];
};

export const assertValidTimezone = (timezone: string) => {
  try {
    Intl.DateTimeFormat(undefined, {
      timeZone: timezone
    });
  } catch {
    throw new Error('Invalid timezone value');
  }
};
