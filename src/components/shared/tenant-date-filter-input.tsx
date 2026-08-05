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
  showClearButton = false,
  onChange
}: {
  label: string;
  displayValue: string;
  isoValue: string;
  settings: DateDisplaySettings;
  dateHint: string;
  disabled?: boolean;
  showClearButton?: boolean;
  onChange: (displayValue: string, isoValue: string) => void;
}) {
  return (
    <div className="relative">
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
      {showClearButton && isoValue && !disabled ? (
        <button
          type="button"
          aria-label={`Clear ${label}`}
          title={`Clear ${label}`}
          className="absolute right-9 top-7 z-10 -translate-y-1/2 rounded-full px-1.5 text-sm font-semibold leading-none text-red-500 hover:bg-red-50 hover:text-red-700"
          onClick={() => {
            onChange('', '');
          }}
        >
          ×
        </button>
      ) : null}
    </div>
  );
}
