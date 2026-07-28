'use client';

import {
  formatDisplayDate,
  type DateDisplaySettings
} from '@/shared/config/date-display';
import { FormattedDateInput } from '@/components/shared/formatted-date-input';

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
      <FormattedDateInput
        className="input-field min-h-14 w-full min-w-0 normal-case tracking-normal"
        value={isoValue}
        placeholder={dateHint}
        disabled={disabled}
        aria-label={label}
        onChange={(event) => {
          const nextValue = event.target.value;
          onChange(nextValue ? formatDisplayDate(nextValue, '', settings) : '', nextValue);
        }}
      />
    </div>
  );
}
