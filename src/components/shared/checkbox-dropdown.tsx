import { useEffect, useRef, useState } from 'react';

type CheckboxDropdownOption = { value: string; label: string; secondaryLabel?: string };

type CheckboxDropdownProps = {
  label: string;
  options: CheckboxDropdownOption[];
  selectedValues: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  clearable?: boolean;
  disabled?: boolean;
};

export function CheckboxDropdown({
  label,
  options,
  selectedValues,
  onChange,
  placeholder = 'Select options',
  clearable = false,
  disabled = false
}: CheckboxDropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const toggleValue = (value: string) => {
    onChange(selectedValues.includes(value) ? selectedValues.filter((item) => item !== value) : [...selectedValues, value]);
  };

  const allSelected = options.length > 0 && options.every((option) => selectedValues.includes(option.value));
  const selectedLabels = options.filter((option) => selectedValues.includes(option.value)).map((option) => option.label);

  return (
    <div ref={containerRef} className="relative min-w-0 w-full">
      <button type="button" className="input-field flex min-h-12 w-full items-center justify-between text-left disabled:cursor-not-allowed disabled:opacity-60" onClick={() => setOpen((current) => !current)} aria-expanded={open} disabled={disabled}>
        <span className={`min-w-0 truncate ${selectedValues.length ? 'text-slate-800' : 'text-slate-400'}`}>
          {allSelected ? 'All' : selectedLabels.length ? selectedLabels.join(', ') : placeholder}
        </span>
        <span className="text-slate-400">⌄</span>
      </button>
      {clearable && selectedValues.length ? (
        <button
          type="button"
          className="absolute right-8 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          aria-label={`Clear ${label}`}
          disabled={disabled}
          onClick={(event) => {
            event.stopPropagation();
            onChange([]);
            setOpen(false);
          }}
        >
          ×
        </button>
      ) : null}
      {open ? (
        <div className="absolute left-0 z-30 mt-2 max-h-64 w-full max-w-full overflow-x-hidden overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
          <p className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">{label}</p>
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border-b border-slate-100 px-2 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={() => onChange(allSelected ? [] : options.map((option) => option.value))}
              className="h-4 w-4 rounded border-slate-300 text-[color:var(--brand)]"
            />
            <span>All</span>
          </label>
          {options.map((option) => (
            <label key={option.value} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-700 hover:bg-slate-50">
              <input type="checkbox" checked={selectedValues.includes(option.value)} onChange={() => toggleValue(option.value)} className="h-4 w-4 rounded border-slate-300 text-[color:var(--brand)]" />
              <span className="min-w-0 truncate">
                {option.label}
                {option.secondaryLabel ? (
                  <span className="ml-2 text-xs text-slate-400">{option.secondaryLabel}</span>
                ) : null}
              </span>
            </label>
          ))}
        </div>
      ) : null}
    </div>
  );
}
