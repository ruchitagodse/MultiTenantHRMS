'use client';

export type AttendanceReportTab = 'live' | 'report' | 'lop' | 'settings';

const tabs: Array<{ key: AttendanceReportTab; label: string }> = [
  { key: 'live', label: 'Live Report' }, { key: 'report', label: 'Report' }, { key: 'lop', label: 'LOP' }
];

export function AttendanceReportTabs({
  activeTab,
  onTabChange
}: {
  activeTab: AttendanceReportTab;
  onTabChange: (tab: AttendanceReportTab) => void;
}) {
  return (
    <section className="surface-card overflow-x-auto p-3">
      <div className="flex min-w-max gap-2" role="tablist" aria-label="Attendance workspace">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.key}
            aria-controls={`attendance-${tab.key}-panel`}
            onClick={() => { onTabChange(tab.key); }}
            className={`tab-button ${activeTab === tab.key ? 'tab-button-active' : ''}`}
          >
            {tab.label}
          </button>
        ))}
      </div>
    </section>
  );
}
