'use client';

import type { ReactNode } from 'react';
import { applyTenantDateTimeFormatState } from '@/components/shared/tenant-date-time-format-state';

type TenantDateTimeFormatProviderProps = {
  initialSettings?: {
    dateFormat?: string | null;
    timeFormat?: string | null;
  } | null;
  children: ReactNode;
};

export function TenantDateTimeFormatProvider({
  initialSettings,
  children
}: TenantDateTimeFormatProviderProps) {
  applyTenantDateTimeFormatState(initialSettings);
  return children;
}
