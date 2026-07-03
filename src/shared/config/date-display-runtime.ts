import type { DisplayDateFormat, DisplayTimeFormat } from '@/shared/config/date-display';

export type DateDisplayRuntimeSettings = {
  dateFormat: DisplayDateFormat;
  timeFormat: DisplayTimeFormat;
};

let cachedSettings: DateDisplayRuntimeSettings | null = null;
const listeners = new Set<() => void>();

export const getDateDisplayRuntimeSettings = () => cachedSettings;

export const setDateDisplayRuntimeSettings = (settings: DateDisplayRuntimeSettings) => {
  if (
    cachedSettings !== null &&
    cachedSettings.dateFormat === settings.dateFormat &&
    cachedSettings.timeFormat === settings.timeFormat
  ) {
    return;
  }

  cachedSettings = settings;
  for (const listener of listeners) {
    listener();
  }
};

export const subscribeDateDisplayRuntimeSettings = (listener: () => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

export const resetDateDisplayRuntimeSettings = () => {
  cachedSettings = null;
  for (const listener of listeners) {
    listener();
  }
};
