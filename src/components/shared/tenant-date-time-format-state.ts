import {
  DEFAULT_DATE_FORMAT,
  DEFAULT_TIME_FORMAT,
  normalizeDisplayDateFormat,
  normalizeDisplayTimeFormat,
  type DisplayDateFormat,
  type DisplayTimeFormat
} from '@/shared/config/date-display';
import {
  getDateDisplayRuntimeSettings,
  setDateDisplayRuntimeSettings,
  subscribeDateDisplayRuntimeSettings
} from '@/shared/config/date-display-runtime';

export type TenantDateTimeFormatState = {
  dateFormat: DisplayDateFormat;
  timeFormat: DisplayTimeFormat;
};

type TenantDateTimeFormatInput = {
  dateFormat?: string | null;
  timeFormat?: string | null;
};

export const defaultTenantDateTimeFormatState: TenantDateTimeFormatState = {
  dateFormat: DEFAULT_DATE_FORMAT,
  timeFormat: DEFAULT_TIME_FORMAT
};

export const normalizeTenantDateTimeFormatState = (
  settings?: TenantDateTimeFormatInput | null
): TenantDateTimeFormatState => ({
  dateFormat: normalizeDisplayDateFormat(settings?.dateFormat),
  timeFormat: normalizeDisplayTimeFormat(settings?.timeFormat)
});

export const getTenantDateTimeFormatState = () => {
  const settings = getDateDisplayRuntimeSettings();
  return settings ?? defaultTenantDateTimeFormatState;
};

export const applyTenantDateTimeFormatState = (
  settings?: TenantDateTimeFormatInput | null
) => {
  const normalized = normalizeTenantDateTimeFormatState(settings);
  setDateDisplayRuntimeSettings(normalized);
  return normalized;
};

export const subscribeTenantDateTimeFormatState = (
  listener: () => void
) => subscribeDateDisplayRuntimeSettings(listener);
