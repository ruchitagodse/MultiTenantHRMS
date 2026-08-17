import type { ComponentPropsWithoutRef } from 'react';

<<<<<<< Updated upstream
/**
 * Shared date control used by tenant forms. Keeping the native date input
 * preserves browser validation and sends values in the ISO yyyy-mm-dd format
 * expected by the API.
 */
export function FormattedDateInput(props: ComponentPropsWithoutRef<'input'>) {
  return <input type="date" {...props} />;
=======
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes
} from 'react';
import {
  getDisplayDateFormatLabel,
  normalizeDisplayDateFormat,
  type DateDisplaySettings
} from '@/shared/config/date-display';
import { DateInputAssist } from '@/components/shared/date-input-assist';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';

type FormattedDateInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'defaultValue' | 'onChange'
> & {
  value?: string;
  defaultValue?: string;
  settings?: DateDisplaySettings;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
};

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const isValidIsoDate = (value: string) => {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) {
    return false;
  }

  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return (
    date.getUTCFullYear() === Number(match[1]) &&
    date.getUTCMonth() === Number(match[2]) - 1 &&
    date.getUTCDate() === Number(match[3])
  );
};

const formatIsoDate = (value: string, settings?: DateDisplaySettings) => {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match || !isValidIsoDate(value)) {
    return '';
  }

  const [, year, month, day] = match;
  return normalizeDisplayDateFormat(settings?.dateFormat) === 'mm-dd-yyyy'
    ? `${month}-${day}-${year}`
    : `${day}-${month}-${year}`;
};

const parseDisplayDate = (value: string, settings?: DateDisplaySettings) => {
  const digits = value.replace(/\D/g, '');
  if (digits.length !== 8) {
    return null;
  }

  const isMonthFirst = normalizeDisplayDateFormat(settings?.dateFormat) === 'mm-dd-yyyy';
  const first = Number(digits.slice(0, 2));
  const second = Number(digits.slice(2, 4));
  const year = digits.slice(4);
  const month = isMonthFirst ? first : second;
  const day = isMonthFirst ? second : first;
  const isoValue = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return isValidIsoDate(isoValue) ? isoValue : null;
};

const formatDraft = (value: string) => {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) {
    return digits;
  }
  if (digits.length <= 4) {
    return `${digits.slice(0, 2)}-${digits.slice(2)}`;
  }
  return `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}`;
};

export function FormattedDateInput({
  value,
  defaultValue = '',
  settings: providedSettings,
  onChange,
  className,
  placeholder,
  name,
  min,
  max,
  ...inputProps
}: FormattedDateInputProps) {
  const { settings: tenantSettings } = useTenantDateTimeFormat();
  const settings = providedSettings ?? tenantSettings;
  const controlled = value !== undefined;
  const [internalIsoValue, setInternalIsoValue] = useState(defaultValue);
  const isoValue = controlled ? value : internalIsoValue;
  const [draft, setDraft] = useState(() => formatIsoDate(isoValue, settings));
  const [invalid, setInvalid] = useState(false);
  const nativeDateRef = useRef<HTMLInputElement>(null);
  const dateFormatLabel = getDisplayDateFormatLabel(settings);

  useEffect(() => {
    if (controlled) {
      setDraft(formatIsoDate(isoValue, settings));
      setInvalid(false);
    }
  }, [controlled, isoValue, settings]);

  const commitDisplayValue = (nextDraft: string) => {
    const nextIsoValue = parseDisplayDate(nextDraft, settings);
    setInvalid(nextDraft.length === 10 && !nextIsoValue);
    if (!controlled) {
      setInternalIsoValue(nextIsoValue ?? (nextDraft === '' ? '' : internalIsoValue));
    }
    if (nextDraft === '') {
      onChange?.({ target: { value: '' } } as ChangeEvent<HTMLInputElement>);
    } else if (nextIsoValue) {
      onChange?.({ target: { value: nextIsoValue } } as ChangeEvent<HTMLInputElement>);
    }
  };

  return (
    <div>
      <div className="relative">
      <input
        {...inputProps}
        type="text"
        value={draft}
        name={controlled ? name : undefined}
        placeholder={placeholder ?? dateFormatLabel}
        inputMode="numeric"
        autoComplete="off"
        aria-invalid={invalid || undefined}
        className={className}
        onChange={(event) => {
          const nextDraft = formatDraft(event.target.value);
          setDraft(nextDraft);
          commitDisplayValue(nextDraft);
        }}
        onBlur={(event) => {
          inputProps.onBlur?.(event);
          if (draft && !parseDisplayDate(draft, settings)) {
            setInvalid(true);
          }
        }}
      />
      <input
        ref={nativeDateRef}
        type="date"
        value={isoValue}
        min={min}
        max={max}
        name={controlled ? undefined : name}
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute h-0 w-0 opacity-0"
        onChange={(event) => {
          const nextValue = event.target.value;
          setDraft(formatIsoDate(nextValue, settings));
          if (!controlled) {
            setInternalIsoValue(nextValue);
          }
          setInvalid(false);
          onChange?.(event);
        }}
      />
      <button
        type="button"
        aria-label={`Open ${dateFormatLabel} calendar`}
        className="absolute right-2 top-1/2 -translate-y-1/2 px-1 text-base text-[color:var(--text-muted)]"
        onClick={() => {
          const picker = nativeDateRef.current as (HTMLInputElement & { showPicker?: () => void }) | null;
          picker?.showPicker?.();
          picker?.focus();
        }}
      >
        ▣
      </button>
      </div>
      <DateInputAssist
        mode="date"
        value={value}
        settings={settings}
        showValue={false}
        className="mt-2 space-y-1 text-xs leading-5 text-[color:var(--text-muted)]"
      />
    </div>
  );
>>>>>>> Stashed changes
}
