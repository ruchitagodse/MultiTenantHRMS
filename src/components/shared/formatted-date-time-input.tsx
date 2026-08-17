'use client';

import { useState, useEffect, type ChangeEvent } from 'react';
import { FormattedDateInput } from './formatted-date-input';
import { useTenantDateTimeFormat } from './use-tenant-date-time-format';

type FormattedDateTimeInputProps = {
  value?: string;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  className?: string;
  placeholder?: string;
  min?: string;
  max?: string;
};

export function FormattedDateTimeInput({
  value = '',
  onChange,
  className,
  placeholder,
  min,
  max
}: FormattedDateTimeInputProps) {
  const { settings } = useTenantDateTimeFormat();
  const [datePart, setDatePart] = useState('');
  const [timePart, setTimePart] = useState('');

  useEffect(() => {
    if (value && value.includes('T')) {
      const [d, t] = value.split('T');
      setDatePart(d || '');
      setTimePart(t ? t.slice(0, 5) : '00:00');
    } else {
      setDatePart('');
      setTimePart('');
    }
  }, [value]);

  const handleDateChange = (e: ChangeEvent<HTMLInputElement>) => {
    const nextDate = e.target.value;
    setDatePart(nextDate);
    
    if (nextDate) {
      const nextTime = timePart || '00:00';
      onChange?.({
        target: { value: `${nextDate}T${nextTime}` }
      } as ChangeEvent<HTMLInputElement>);
    } else {
      onChange?.({
        target: { value: '' }
      } as ChangeEvent<HTMLInputElement>);
    }
  };

  const handleTimeChange = (e: ChangeEvent<HTMLInputElement>) => {
    const nextTime = e.target.value;
    setTimePart(nextTime);
    
    if (datePart) {
      onChange?.({
        target: { value: `${datePart}T${nextTime || '00:00'}` }
      } as ChangeEvent<HTMLInputElement>);
    }
  };

  return (
    <div className="flex gap-2 items-center">
      <div className="flex-1">
        <FormattedDateInput
          value={datePart}
          onChange={handleDateChange}
          className={className}
          placeholder={placeholder}
          settings={settings}
          min={min}
          max={max}
        />
      </div>
      <input
        type="time"
        value={timePart}
        onChange={handleTimeChange}
        className={`${className} max-w-[8rem]`}
      />
    </div>
  );
}
