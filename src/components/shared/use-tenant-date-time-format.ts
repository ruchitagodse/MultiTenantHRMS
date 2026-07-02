'use client';

import { useEffect, useSyncExternalStore } from 'react';
import {
  getDisplayDateFormatLabel,
  getDisplayDateTimeFormatLabel,
  type DateDisplaySettings
} from '@/shared/config/date-display';
import {
  applyTenantDateTimeFormatState,
  defaultTenantDateTimeFormatState,
  getTenantDateTimeFormatState,
  subscribeTenantDateTimeFormatState
} from '@/components/shared/tenant-date-time-format-state';

type TenantDateTimeFormatResponse = {
  settings?: {
    dateFormat?: string | null;
    timeFormat?: string | null;
  };
};

let inflightRequest: Promise<void> | null = null;

const readSettings = async () => {
  const response = await fetch('/api/tenant/settings', {
    credentials: 'include'
  });

  if (!response.ok) {
    throw new Error('Unable to load tenant date and time format');
  }

  const payload = (await response.json()) as TenantDateTimeFormatResponse;
  applyTenantDateTimeFormatState(payload.settings);
};

const loadTenantDateTimeFormat = async () => {
  if (!inflightRequest) {
    inflightRequest = readSettings()
      .catch(() => {
        applyTenantDateTimeFormatState(defaultTenantDateTimeFormatState);
      })
      .finally(() => {
        inflightRequest = null;
      });
  }

  return inflightRequest;
};

export const useTenantDateTimeFormat = () => {
  const settings = useSyncExternalStore(
    subscribeTenantDateTimeFormatState,
    getTenantDateTimeFormatState,
    getTenantDateTimeFormatState
  );

  useEffect(() => {
    void loadTenantDateTimeFormat();
  }, []);

  const displaySettings: DateDisplaySettings = settings;

  return {
    settings: displaySettings,
    dateHint: getDisplayDateFormatLabel(displaySettings),
    dateTimeHint: getDisplayDateTimeFormatLabel(displaySettings)
  };
};
