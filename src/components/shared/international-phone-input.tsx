'use client';

import type { ChangeEvent } from 'react';
import {
  PHONE_COUNTRY_OPTIONS,
  type InternationalPhoneInputValue,
  getInternationalPhoneLengthStatus,
  validateInternationalPhoneInput
} from '@/shared/phone-number';

type InternationalPhoneInputProps = {
  label: string;
  value: InternationalPhoneInputValue;
  onChange: (nextValue: InternationalPhoneInputValue) => void;
  placeholder?: string;
  disabled?: boolean;
  hint?: string;
};

export function InternationalPhoneInput({
  label,
  value,
  onChange,
  placeholder,
  disabled = false,
  hint
}: InternationalPhoneInputProps) {
  const validationMessage = validateInternationalPhoneInput(value);

  const handleCountryChange = (event: ChangeEvent<HTMLSelectElement>) => {
    onChange({
      ...value,
      countryCode: event.target.value as InternationalPhoneInputValue['countryCode']
    });
  };

  const handleNumberChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextValue = {
      ...value,
      nationalNumber: event.target.value.replace(/\D/g, '')
    };

    const lengthStatus = getInternationalPhoneLengthStatus(nextValue);
    if (lengthStatus !== 'TOO_LONG') {
      onChange(nextValue);
    }
  };

  return (
    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
      {label}
      <div className="grid gap-2 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
        <select
          value={value.countryCode}
          onChange={handleCountryChange}
          disabled={disabled}
          className="control-input"
          aria-label={`${label} country code`}
        >
          {PHONE_COUNTRY_OPTIONS.map((option) => (
            <option key={option.countryCode} value={option.countryCode}>
              {option.label}
            </option>
          ))}
        </select>
        <input
          value={value.nationalNumber}
          onChange={handleNumberChange}
          disabled={disabled}
          className="control-input"
          placeholder={placeholder}
          inputMode="numeric"
          autoComplete="tel-national"
          aria-describedby={validationMessage ? `${label}-phone-error` : undefined}
        />
      </div>
      {validationMessage ? (
        <p id={`${label}-phone-error`} className="text-xs text-red-500">
          {validationMessage}
        </p>
      ) : hint ? (
        <p className="text-xs text-[color:var(--text-muted)]">{hint}</p>
      ) : null}
    </label>
  );
}
