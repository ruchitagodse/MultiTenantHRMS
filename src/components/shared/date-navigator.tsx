import { useMemo, useState } from 'react';

const shiftDateKey = (dateKey: string, amount: number) => {
  const date = new Date(`${dateKey}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
};

type DateNavigatorProps = {
  value: string;
  todayValue: string;
  disabled?: boolean;
  formatHint?: string;
  formatValue: (value: string) => string;
  onChange: (value: string) => void;
  onClear?: () => void;
};

export function DateNavigator({
  value,
  todayValue,
  disabled = false,
  formatHint,
  formatValue,
  onChange,
  onClear,
}: DateNavigatorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(() => value.slice(0, 7) || todayValue.slice(0, 7));
  const canOpenCalendar = !disabled;
  const canNavigate = canOpenCalendar && Boolean(value);

  const calendarDays = useMemo(() => {
    const [year, month] = visibleMonth.split('-').map(Number);
    const firstDay = new Date(Date.UTC(year, month - 1, 1));
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const leadingDays = firstDay.getUTCDay();

    return Array.from({ length: leadingDays + daysInMonth }, (_, index) => {
      if (index < leadingDays) return null;
      const day = index - leadingDays + 1;
      return `${visibleMonth}-${String(day).padStart(2, '0')}`;
    });
  }, [visibleMonth]);

  const shiftMonth = (amount: number) => {
    const [year, month] = visibleMonth.split('-').map(Number);
    const nextMonth = new Date(Date.UTC(year, month - 1 + amount, 1));
    setVisibleMonth(`${nextMonth.getUTCFullYear()}-${String(nextMonth.getUTCMonth() + 1).padStart(2, '0')}`);
  };

  return (
    <div className="relative grid w-full grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-2 rounded-2xl border border-slate-200 bg-white p-1 shadow-sm" aria-label="Date navigator">
      <button
        type="button"
        className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-lg font-semibold text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
        aria-label="Show previous day"
        disabled={!canNavigate}
        onClick={() => {
          if (value) onChange(shiftDateKey(value, -1));
        }}
      >
        ‹
      </button>
      <div className="min-w-32 justify-self-center">
        <button
          type="button"
          className="w-full rounded-xl px-2 py-1 text-center hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Choose date"
          disabled={!canOpenCalendar}
          onClick={() => {
            setVisibleMonth(value.slice(0, 7) || todayValue.slice(0, 7));
            setIsOpen((open) => !open);
          }}
        >
          <span className="block text-sm font-semibold text-slate-900">
            {value === todayValue ? 'Today' : formatValue(value)}
          </span>
          {formatHint ? <span className="mt-0.5 block text-[9px] font-medium uppercase tracking-wide text-slate-400">{formatHint}</span> : null}
        </button>
        {isOpen && canOpenCalendar ? (
          <div className="absolute left-0 top-full z-10 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-xl">
            <div className="mb-2 flex items-center justify-between">
              <button type="button" className="rounded-lg px-2 py-1 text-slate-600 hover:bg-slate-100" aria-label="Previous month" onClick={() => shiftMonth(-1)}>‹</button>
              <p className="text-sm font-semibold text-slate-900">
                {new Date(`${visibleMonth}-01T12:00:00.000Z`).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })}
              </p>
              <button type="button" className="rounded-lg px-2 py-1 text-slate-600 hover:bg-slate-100" aria-label="Next month" onClick={() => shiftMonth(1)}>›</button>
            </div>
            <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-bold uppercase text-slate-400">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day) => <span key={day}>{day}</span>)}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((day, index) => day ? (
                <button
                  key={day}
                  type="button"
                  className={`h-8 rounded-lg text-xs ${day === value ? 'bg-slate-900 font-semibold text-white' : day === todayValue ? 'border border-slate-300 font-semibold text-slate-900' : 'text-slate-700 hover:bg-slate-100'}`}
                  onClick={() => {
                    onChange(day);
                    setIsOpen(false);
                  }}
                >
                  {Number(day.slice(-2))}
                </button>
              ) : <span key={`empty-${index}`} />)}
            </div>
          </div>
        ) : null}
      </div>
      <button
        type="button"
        className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-lg font-semibold text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
        aria-label="Show next day"
        disabled={!canNavigate}
        onClick={() => {
          if (value) onChange(shiftDateKey(value, 1));
        }}
      >
        ›
      </button>
      {onClear ? (
        <button
          type="button"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-lg font-semibold text-red-500 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Clear date"
          disabled={disabled || !value}
          onClick={() => {
            onClear();
            setVisibleMonth(todayValue.slice(0, 7));
            setIsOpen(true);
          }}
        >
          ×
        </button>
      ) : null}
    </div>
  );
}
