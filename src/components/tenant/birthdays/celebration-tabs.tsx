import type { CelebrationRow } from './birthday-types';
import { CelebrationTable } from './celebration-table';

export type CelebrationTab = 'today' | 'upcoming';

export function CelebrationTabs({
  activeTab,
  todayRows,
  upcomingRows,
  pending,
  onChange,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange
}: {
  activeTab: CelebrationTab;
  todayRows: CelebrationRow[];
  upcomingRows: CelebrationRow[];
  pending: boolean;
  onChange: (tab: CelebrationTab) => void;
  page: number;
  pageSize: 10 | 25 | 50;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: 10 | 25 | 50) => void;
}) {
  const isToday = activeTab === 'today';
  const rows = isToday ? todayRows : upcomingRows;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-2 border-b border-[color:var(--border)]">
        <button
          type="button"
          className={`border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${isToday ? 'border-slate-950 text-slate-950' : 'border-transparent text-[color:var(--text-muted)] hover:text-slate-900'}`}
          aria-selected={isToday}
          role="tab"
          onClick={() => { onChange('today'); }}
        >
          Today <span className="ml-1 text-xs text-[color:var(--text-muted)]">{todayRows.length}</span>
        </button>
        <button
          type="button"
          className={`border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${!isToday ? 'border-slate-950 text-slate-950' : 'border-transparent text-[color:var(--text-muted)] hover:text-slate-900'}`}
          aria-selected={!isToday}
          role="tab"
          onClick={() => { onChange('upcoming'); }}
        >
          Upcoming <span className="ml-1 text-xs text-[color:var(--text-muted)]">{upcomingRows.length}</span>
        </button>
      </div>
      <div role="tabpanel" aria-label={isToday ? 'Today celebrations' : 'Upcoming celebrations'}>
        <CelebrationTable
          rows={rows}
          pending={pending}
          page={page}
          pageSize={pageSize}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
          emptyText={isToday ? 'No birthdays or work anniversaries today.' : 'No upcoming birthdays or work anniversaries in this window.'}
        />
      </div>
    </div>
  );
}
