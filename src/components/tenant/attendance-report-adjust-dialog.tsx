'use client';

import { useEffect, useState } from 'react';
import { requestReportJson, type AttendanceReportAdjustTarget } from './attendance-report-api';

const optionDescriptions: Record<string, string> = {
  full_day: 'The day pays as a full day and does not count as a late mark.',
  full_day_late_mark:
    'The day pays as a full day and counts as a late mark, so the monthly late-mark penalty can apply to it.',
  waive_late_mark:
    "The late mark is removed. The employee's later late marks are renumbered, so the penalty can move to another day."
};

const formatLongDate = (dateKey: string) =>
  new Date(`${dateKey}T00:00:00.000Z`).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

type AttendanceReportAdjustDialogProps = {
  target: AttendanceReportAdjustTarget | null;
  onClose: () => void;
  onDone: (message: string) => void;
};

export function AttendanceReportAdjustDialog({
  target,
  onClose,
  onDone
}: AttendanceReportAdjustDialogProps) {
  if (!target) {
    return null;
  }

  // The form remounts for every employee/date, so its state always starts clean.
  return (
    <AdjustDialogForm
      key={`${target.employeeId}:${target.dateKey}`}
      target={target}
      onClose={onClose}
      onDone={onDone}
    />
  );
}

function AdjustDialogForm({
  target,
  onClose,
  onDone
}: {
  target: AttendanceReportAdjustTarget;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  // When only one adjustment fits the day it is already chosen.
  const [selectedType, setSelectedType] = useState(
    target.options.length === 1 ? target.options[0].type : ''
  );
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (submitting) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [submitting, onClose]);

  const selectedOption = target.options.find((option) => option.type === selectedType) ?? null;
  const canSubmit = selectedOption !== null && reason.trim().length >= 3 && !submitting;
  // A day that can have its late mark waived is a late-marked day; P / LM is the penalised one.
  const isLateMark = target.options.some((option) => option.type === 'waive_late_mark');
  const isPenalty = target.currentCode === 'P / LM';

  const submit = async () => {
    if (!selectedOption) {
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await requestReportJson('/api/tenant/attendance/report/adjustments', {
        method: 'POST',
        body: JSON.stringify({
          employeeId: target.employeeId,
          date: target.dateKey,
          type: selectedOption.type,
          reason: reason.trim()
        })
      });
      onDone(`${target.employeeName}: ${selectedOption.label} on ${target.dateKey}.`);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to save the adjustment');
      setSubmitting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        aria-label="Close adjustment dialog"
        className="app-drawer-backdrop !z-[90]"
        onClick={submitting ? undefined : onClose}
      />
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center px-4 py-6"
        role="dialog"
        aria-modal="true"
        aria-label="Adjust attendance"
        onClick={submitting ? undefined : onClose}
      >
        <section
          className="flex max-h-[calc(100vh-3rem)] w-full max-w-xl flex-col overflow-y-auto rounded-3xl border border-[color:var(--border)] bg-white p-6 text-left shadow-xl"
          onClick={(event) => {
            event.stopPropagation();
          }}
        >
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">Adjust attendance</h2>
          <p className="mt-3 text-base font-semibold text-slate-900">{target.employeeName}</p>
          <p className="mt-1 text-sm text-slate-600">{formatLongDate(target.dateKey)}</p>

          {target.times ? (
            <dl className="mt-3 grid grid-cols-3 gap-3 rounded-2xl border border-[color:var(--border)] bg-slate-50 px-3 py-2 text-sm">
              <div>
                <dt className="text-xs text-[color:var(--text-muted)]">Login</dt>
                <dd className="font-semibold text-slate-900">{target.times.login}</dd>
              </div>
              <div>
                <dt className="text-xs text-[color:var(--text-muted)]">Logout</dt>
                <dd className="font-semibold text-slate-900">{target.times.logout}</dd>
              </div>
              <div>
                <dt className="text-xs text-[color:var(--text-muted)]">Worked</dt>
                <dd className="font-semibold text-slate-900">{target.times.worked}</dd>
              </div>
            </dl>
          ) : null}

          {isLateMark ? (
            <p className="mt-3 rounded-2xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
              Late mark{isPenalty ? ' - penalty applied' : ''}
            </p>
          ) : null}

          <fieldset className="mt-4">
            <legend className="sr-only">Adjustment</legend>
            <div className={`grid gap-3 ${target.options.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
              {target.options.map((option) => (
                <label
                  key={option.type}
                  className={`flex cursor-pointer items-start gap-3 rounded-2xl border px-3 py-3 text-sm ${
                    selectedType === option.type
                      ? 'border-[color:var(--brand)] bg-slate-50'
                      : 'border-[color:var(--border)] bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="adjustment-type"
                    className="mt-1"
                    checked={selectedType === option.type}
                    disabled={submitting}
                    onChange={() => {
                      setSelectedType(option.type);
                    }}
                  />
                  <span>
                    <span className="block font-semibold text-slate-900">{option.label}</span>
                    <span className="mt-1 block text-xs leading-5 text-[color:var(--text-muted)]">
                      {optionDescriptions[option.type] ?? ''}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <label className="mt-4 block space-y-2 text-sm font-medium text-slate-800">
            <span>Reason (required)</span>
            <textarea
              className="control-input min-h-24 w-full"
              maxLength={500}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
              }}
              placeholder="Why is this being adjusted?"
            />
          </label>

          {error ? <p className="mt-3 text-sm font-medium text-rose-700">{error}</p> : null}

          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <button type="button" className="btn-secondary" disabled={submitting} onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="btn-primary" disabled={!canSubmit} onClick={() => void submit()}>
              {submitting ? 'Saving...' : 'Save adjustment'}
            </button>
          </div>
        </section>
      </div>
    </>
  );
}
