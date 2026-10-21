import { useEffect, useRef, useState } from 'react';

export type CheckboxDropdownOption = {
  value: string;
  label: string;
  secondaryLabel?: string;
  description?: string;
};

type CheckboxDropdownProps = {
  label: string;
  options: CheckboxDropdownOption[];
  selectedValues: string[];
  onChange: (values: string[]) => void;
  onViewOption?: (option: CheckboxDropdownOption) => void;
  placeholder?: string;
  clearable?: boolean;
  disabled?: boolean;
  emptyMeansAll?: boolean;
};

export function CheckboxDropdown({
  label,
  options,
  selectedValues,
  onChange,
  onViewOption,
  placeholder = 'Select options',
  clearable = false,
  disabled = false,
  emptyMeansAll = false
}: CheckboxDropdownProps) {
  const [open, setOpen] = useState(false);
  const [viewingOption, setViewingOption] = useState<CheckboxDropdownOption | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const toggleValue = (value: string) => {
    if (emptyMeansAll && selectedValues.length === 0) {
      onChange(options.filter((option) => option.value !== value).map((option) => option.value));
      return;
    }

    onChange(selectedValues.includes(value) ? selectedValues.filter((item) => item !== value) : [...selectedValues, value]);
  };

  // Filter dropdowns can opt into treating an empty selection as "all options".
  const allSelected = options.length > 0 && ((emptyMeansAll && selectedValues.length === 0) || options.every((option) => selectedValues.includes(option.value)));
  const selectedLabels = options.filter((option) => selectedValues.includes(option.value)).map((option) => option.label);

  return (
    <div ref={containerRef} className="relative min-w-0 w-full">
      <button type="button" className="input-field flex min-h-12 w-full items-center justify-between text-left disabled:cursor-not-allowed disabled:opacity-60" onClick={() => setOpen((current) => !current)} aria-expanded={open} disabled={disabled}>
        <span className={`min-w-0 truncate ${allSelected || selectedValues.length ? 'text-slate-800' : 'text-slate-400'}`}>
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
            <div key={option.value} className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-700 hover:bg-slate-50">
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                <input type="checkbox" checked={(emptyMeansAll && selectedValues.length === 0) || selectedValues.includes(option.value)} onChange={() => toggleValue(option.value)} className="h-4 w-4 shrink-0 rounded border-slate-300 text-[color:var(--brand)]" />
                <span className="min-w-0 truncate">
                  {option.label}
                  {option.secondaryLabel ? (
                    <span className="ml-2 text-xs text-slate-400">{option.secondaryLabel}</span>
                  ) : null}
                </span>
              </label>
              {onViewOption || option.description ? (
                <button
                  type="button"
                  className="shrink-0 text-xs font-semibold text-[color:var(--brand)] hover:underline"
                  onClick={() => {
                    setViewingOption(option);
                    onViewOption?.(option);
                  }}
                >
                  View
                </button>
              ) : null}
            </div>
          ))}
          {viewingOption ? (
            <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold text-slate-900">{viewingOption.label}</p>
                <button
                  type="button"
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900"
                  onClick={() => setViewingOption(null)}
                >
                  Close
                </button>
              </div>
              <p className="mt-1 text-xs leading-5 text-slate-600">
                {viewingOption.description || 'No additional details available.'}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
