'use client';

import {
  formatDisplayDate,
  formatDisplayDateTime,
  formatDisplayDateTimeInTimeZone,
  getDisplayDateFormatLabel,
  getDisplayDateTimeFormatLabel,
  type DateDisplaySettings
} from '@/shared/config/date-display';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';

type DateInputAssistProps = {
  mode: 'date' | 'datetime';
  value: string | Date | null | undefined;
  timezone?: string | null;
  settings?: DateDisplaySettings;
  className?: string;
  emptyValueLabel?: string;
  showValue?: boolean;
};

const hasValue = (value: DateInputAssistProps['value']) =>
  value !== null && value !== undefined && String(value).trim().length > 0;

export function DateInputAssist({
  mode,
  value,
  timezone,
  settings,
  className,
  emptyValueLabel = '--',
  showValue = true
}: DateInputAssistProps) {
  const { settings: tenantSettings } = useTenantDateTimeFormat();
  const resolvedSettings = settings ?? tenantSettings;
  const formatLabel =
    mode === 'date'
      ? getDisplayDateFormatLabel(resolvedSettings)
      : getDisplayDateTimeFormatLabel(resolvedSettings);
  const valueLabel = hasValue(value)
    ? mode === 'date'
      ? formatDisplayDate(value, emptyValueLabel, resolvedSettings)
      : timezone
        ? formatDisplayDateTimeInTimeZone(value, timezone, emptyValueLabel, resolvedSettings)
        : formatDisplayDateTime(value, emptyValueLabel, resolvedSettings)
    : null;

  return (
    <div className={className ?? 'mt-2 space-y-1 text-xs leading-5 text-[color:var(--text-muted)]'}>
      {mode === 'datetime' && timezone ? (
        <p>Displayed in {timezone}</p>
      ) : null}
      <p>Format: {formatLabel}</p>
      {showValue && valueLabel ? (
        <p className="font-semibold text-[color:var(--brand-strong)]">Value: {valueLabel}</p>
      ) : null}
    </div>
  );
}
