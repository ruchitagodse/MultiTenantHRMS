'use client';

import type { ReactNode, RefObject } from 'react';
import { LoaderCircle } from 'lucide-react';

type TaskQueuePanelProps = {
  title: string;
  subtitle: ReactNode;
  count: number;
  canClear: boolean;
  loading: boolean;
  hasMore: boolean;
  remainingCount: number;
  scrollRef: RefObject<HTMLDivElement | null>;
  children: ReactNode;
  onClear: () => void;
  onLoadMore: () => void;
};

export function TaskQueuePanel({ title, subtitle, count, canClear, loading, hasMore, remainingCount, scrollRef, children, onClear, onLoadMore }: TaskQueuePanelProps) {
  return (
    <div className="w-full lg:w-[38%] flex flex-col gap-3">
      <div className="flex flex-col gap-1 px-1 border-b border-slate-100 pb-2">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold text-slate-800 uppercase tracking-wider">{title} ({count})</span>
          {canClear ? <button type="button" onClick={onClear} className="text-xs font-bold text-red-650 hover:underline uppercase tracking-wide">Clear Filters</button> : null}
        </div>
        <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">{subtitle}</span>
      </div>
      <div ref={scrollRef} className="flex h-[calc(100vh-18rem)] min-h-[24rem] flex-col gap-2 overflow-y-auto pr-1">
        {children}
        {loading ? <p className="flex items-center justify-center gap-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-400"><LoaderCircle className="h-3.5 w-3.5 animate-spin" />Loading more tasks…</p> : null}
        {hasMore ? <button type="button" onClick={onLoadMore} disabled={loading} className="btn-secondary mt-2 w-full shrink-0 justify-center !py-2 text-xs font-semibold disabled:cursor-wait disabled:opacity-60">{loading ? 'Loading…' : `Load more (${String(remainingCount)} remaining)`}</button> : null}
      </div>
    </div>
  );
}
