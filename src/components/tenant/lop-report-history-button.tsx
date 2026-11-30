'use client';

import { useState } from 'react';

type Run = { id: string; periodYear: number; periodMonth: number; triggerType: string; status: string; recipientsTotal: number; recipientsSent: number; recipientsFailed: number; recipientsSkipped: number; startedAt: string };
type Recipient = { id: string; managerEmail: string; status: string; attemptCount: number | null; errorMessage: string | null };

export function LopReportHistoryButton() {
  const [runs, setRuns] = useState<Run[] | null>(null);
  const [recipients, setRecipients] = useState<Recipient[] | null>(null);
  const [open, setOpen] = useState(false);
  const load = async () => { const response = await fetch('/api/tenant/attendance/lop-report/history', { credentials: 'include' }); if (response.ok) { setRuns(await response.json()); setOpen(true); } };
  const loadRecipients = async (runId: string) => { const response = await fetch(`/api/tenant/attendance/lop-report/history?runId=${encodeURIComponent(runId)}`, { credentials: 'include' }); if (response.ok) setRecipients(await response.json()); };
  return <><button type="button" className="btn-secondary" onClick={() => void load()}>LOP History</button>{open ? <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/30 p-4"><div className="mx-auto max-w-3xl rounded-2xl bg-white p-6 shadow-2xl"><div className="flex justify-between gap-4"><h2 className="text-lg font-semibold">LOP report history</h2><button type="button" className="btn-secondary" onClick={() => { setOpen(false); setRecipients(null); }}>Close</button></div>{recipients ? <div className="mt-4 space-y-2">{recipients.map((item) => <div key={item.id} className="rounded-lg border p-3 text-sm"><strong>{item.managerEmail}</strong> · {item.status} · attempt {item.attemptCount ?? 1}{item.errorMessage ? <p className="mt-1 text-rose-700">{item.errorMessage}</p> : null}</div>)}</div> : <div className="mt-4 space-y-2">{runs?.map((run) => <button key={run.id} type="button" className="block w-full rounded-lg border p-3 text-left text-sm" onClick={() => void loadRecipients(run.id)}><strong>{run.periodYear}-{String(run.periodMonth).padStart(2, '0')}</strong> · {run.triggerType} · {run.status}<span className="block text-slate-500">{run.recipientsSent}/{run.recipientsTotal} accepted · {run.recipientsFailed} failed · {run.recipientsSkipped} skipped</span></button>)}</div>}</div></div> : null}</>;
}
