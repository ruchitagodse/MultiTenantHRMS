'use client';

import {
  formatDisplayDate,
  type DateDisplaySettings
} from '@/shared/config/date-display';
import { DateInputAssist } from '@/components/shared/date-input-assist';

export function TenantDateFilterInput({
  label,
  isoValue,
  settings,
  dateHint,
  disabled = false,
  onChange
}: {
  label: string;
  displayValue: string;
  isoValue: string;
  settings: DateDisplaySettings;
  dateHint: string;
  disabled?: boolean;
  onChange: (displayValue: string, isoValue: string) => void;
}) {
  return (
    <div>
      <input
        className="input-field min-h-14 w-full min-w-0 normal-case tracking-normal"
        type="date"
        value={isoValue}
        placeholder={dateHint}
        disabled={disabled}
        aria-label={label}
        onChange={(event) => {
          const nextValue = event.target.value;
          onChange(nextValue ? formatDisplayDate(nextValue, '', settings) : '', nextValue);
        }}
      />
      <DateInputAssist
        mode="date"
        value={isoValue}
        settings={settings}
        className="mt-2 space-y-1 text-xs font-normal normal-case leading-5 tracking-normal text-[color:var(--text-muted)]"
      />
    </div>
  );
}
