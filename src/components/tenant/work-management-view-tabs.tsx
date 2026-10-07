'use client';

import { usePathname, useRouter } from 'next/navigation';

export type WorkManagementView = 'all' | 'compliance';

type WorkManagementViewTabsProps = {
  activeView: WorkManagementView;
  onChange: (view: WorkManagementView) => void;
};

export function WorkManagementViewTabs({ activeView, onChange }: WorkManagementViewTabsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const selectView = (view: WorkManagementView) => {
    onChange(view);
    const params = new URLSearchParams(window.location.search);
    params.set('tab', view === 'compliance' ? 'activity' : 'tasks');
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };
  return (
    <div className="-mx-4 border-b border-[#dce3ed] bg-[#f4f7fb] px-4 md:-mx-5 md:px-5">
      <div className="flex min-w-max items-stretch gap-1" role="tablist" aria-label="Work management views">
        <button
          type="button"
          role="tab"
          aria-selected={activeView === 'all'}
          className={activeView === 'all'
            ? 'border-b-2 border-slate-950 px-5 py-5 text-[1.05rem] font-semibold text-slate-950 transition'
            : 'border-b-2 border-transparent px-5 py-5 text-[1.05rem] font-semibold text-[#60738f] transition hover:border-slate-300 hover:text-slate-950'}
          onClick={() => { selectView('all'); }}
        >
          All Tasks
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeView === 'compliance'}
          className={activeView === 'compliance'
            ? 'border-b-2 border-slate-950 px-5 py-5 text-[1.05rem] font-semibold text-slate-950 transition'
            : 'border-b-2 border-transparent px-5 py-5 text-[1.05rem] font-semibold text-[#60738f] transition hover:border-slate-300 hover:text-slate-950'}
          onClick={() => { selectView('compliance'); }}
        >
          Team Activity Rings
        </button>
      </div>
    </div>
  );
}
