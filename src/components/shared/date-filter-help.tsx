'use client';

import { useId, useState } from 'react';
import { CenteredPopup } from '@/components/ui/centered-popup';

export type DateFilterHelpKind = 'startFrom' | 'startTo' | 'endFrom' | 'endTo';

const helpByKind: Record<DateFilterHelpKind, { label: string; explanation: string; example: string }> = {
  startFrom: {
    label: 'Explain Start date from',
    explanation: 'Shows tasks whose planned start date is on or after the date you choose.',
    example: 'Example: 01 Jan 2026 includes tasks starting on 01 Jan 2026 or later.'
  },
  startTo: {
    label: 'Explain Start date to',
    explanation: 'Shows tasks whose planned start date is on or before the date you choose.',
    example: 'Example: 01 Jan 2026 includes tasks starting on 01 Jan 2026 or earlier.'
  },
  endFrom: {
    label: 'Explain End date from',
    explanation: 'Shows tasks whose planned end date is on or after the date you choose.',
    example: 'Example: 01 Jan 2026 includes tasks ending on 01 Jan 2026 or later.'
  },
  endTo: {
    label: 'Explain End date to',
    explanation: 'Shows tasks whose planned end date is on or before the date you choose.',
    example: 'Example: 01 Jan 2026 includes tasks ending on 01 Jan 2026 or earlier.'
  }
};

export function DateFilterHelp({ kind }: { kind: DateFilterHelpKind }) {
  const help = helpByKind[kind];
  const [open, setOpen] = useState(false);
  const dialogId = useId();

  return (
    <>
      <button
        type="button"
        aria-label={help.label}
        aria-expanded={open}
        aria-controls={dialogId}
        onClick={() => {
          setOpen((current) => !current);
        }}
        className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-sm font-semibold normal-case tracking-normal text-[color:var(--text-muted)] transition hover:bg-[color:var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand)]"
      >
        i
      </button>
      <CenteredPopup
        open={open}
        title={help.label.replace('Explain ', '')}
        dialogId={dialogId}
        onClose={() => {
          setOpen(false);
        }}
      >
        <div className="space-y-3">
          <p>{help.explanation}</p>
          <p className="rounded-xl bg-slate-50 p-3 font-semibold text-slate-800">{help.example}</p>
        </div>
      </CenteredPopup>
    </>
  );
}
