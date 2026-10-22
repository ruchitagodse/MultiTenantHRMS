'use client';

import type { ReactNode } from 'react';
import { ArrowLeft, ClipboardList, LoaderCircle } from 'lucide-react';

type TaskFocusPanelProps = { loading: boolean; hasTask: boolean; children: ReactNode };

export function TaskFocusPanel({ loading, hasTask, children }: TaskFocusPanelProps) {
  return <div className="w-full lg:w-[62%]"><div className="border border-[color:var(--border)] rounded-3xl bg-white shadow-sm h-full flex flex-col min-h-[500px]">{loading ? <div className="flex-1 flex flex-col items-center justify-center p-12 text-slate-500 gap-3"><LoaderCircle aria-hidden="true" className="h-8 w-8 animate-spin text-[color:var(--brand)]" /><span className="text-sm font-medium">Loading details...</span></div> : !hasTask ? <div className="flex-1 flex flex-col items-center justify-center p-12 text-center gap-4 bg-slate-50/50 rounded-3xl h-full min-h-[500px]"><div className="p-4 rounded-full bg-slate-100 text-slate-400 animate-pulse"><ClipboardList aria-hidden="true" className="h-10 w-10" /></div><div className="max-w-xs"><p className="text-base font-bold text-slate-800">No Task Selected</p><p className="text-xs text-slate-500 mt-1.5 leading-relaxed">Select an active task from the list on the left to view detailed requirements, log time, or update progress.</p></div><div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[color:var(--brand)]"><ArrowLeft aria-hidden="true" className="h-4 w-4" /><span>Choose a task to get started</span></div></div> : <div className="p-6 md:p-8 flex flex-col gap-6">{children}</div>}</div></div>;
}
