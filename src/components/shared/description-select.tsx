'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Info } from 'lucide-react';

export type DescriptionSelectOption = {
  value: string;
  label: string;
  description?: string | null;
};

type DescriptionSelectProps = {
  value: string;
  options: DescriptionSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
};

export function DescriptionSelect({
  value,
  options,
  onChange,
  placeholder = 'Choose an option',
  disabled = false,
  required = false
}: DescriptionSelectProps) {
  const [open, setOpen] = useState(false);
  const [viewingOption, setViewingOption] = useState<DescriptionSelectOption | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const selectedOption = options.find((option) => option.value === value) ?? null;

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setViewingOption(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, []);

  const selectOption = (option: DescriptionSelectOption) => {
    onChange(option.value);
    setViewingOption(null);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative min-w-0">
      <button
        type="button"
        className="input-field flex min-h-12 w-full items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-required={required}
        disabled={disabled}
        onClick={() => { setOpen((current) => !current); }}
      >
        <span className={`min-w-0 truncate ${selectedOption ? 'text-slate-800' : 'text-slate-400'}`}>
          {selectedOption?.label ?? placeholder}
        </span>
        <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />
      </button>

      {open ? (
        <div className="absolute left-0 z-40 mt-2 max-h-80 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-xl" role="listbox">
          <button
            type="button"
            className={`flex w-full items-center rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50 ${!value ? 'bg-slate-50 font-semibold text-slate-900' : 'text-slate-700'}`}
            onClick={() => { selectOption({ value: '', label: placeholder }); }}
          >
            {placeholder}
          </button>

          {options.map((option) => (
            <div key={option.value} className="mt-1 flex min-w-0 items-center gap-2 rounded-lg px-3 py-2 hover:bg-slate-50">
              <button
                type="button"
                role="option"
                aria-selected={option.value === value}
                className={`min-w-0 flex-1 truncate text-left text-sm ${option.value === value ? 'font-semibold text-slate-900' : 'text-slate-700'}`}
                onClick={() => { selectOption(option); }}
              >
                {option.label}
              </button>
              <button
                type="button"
                className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[color:var(--brand)] hover:underline"
                onClick={() => { setViewingOption(option); }}
              >
                <Info aria-hidden="true" className="h-3.5 w-3.5" />
                View
              </button>
            </div>
          ))}

          {viewingOption ? (
            <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm" role="status">
              <p className="font-semibold text-slate-900">{viewingOption.label}</p>
              <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-600">
                {viewingOption.description?.trim() || 'No description available.'}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
