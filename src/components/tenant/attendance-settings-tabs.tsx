'use client';

import type { ReactNode } from 'react';
import { useState } from 'react';

type AttendanceSettingsTab = 'lop-report' | 'report-sync';

const tabs: Array<{ key: AttendanceSettingsTab; label: string }> = [
  { key: 'lop-report', label: 'LOP Report' },
  { key: 'report-sync', label: 'Attendance Report Sync' }
];

type AttendanceSettingsTabsProps = {
  lopReportPanel: ReactNode;
  reportSyncPanel: ReactNode;
};

export function AttendanceSettingsTabs({
  lopReportPanel,
  reportSyncPanel
}: AttendanceSettingsTabsProps) {
  const [activeTab, setActiveTab] = useState<AttendanceSettingsTab>('lop-report');

  return (
    <div className="space-y-6">
      <section className="surface-card p-4 sm:p-5">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Attendance job settings">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              aria-controls={`${tab.key}-panel`}
              id={`${tab.key}-tab`}
              onClick={() => setActiveTab(tab.key)}
              className={`tab-button ${activeTab === tab.key ? 'tab-button-active' : ''}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {activeTab === 'lop-report' ? (
        <section id="lop-report-panel" role="tabpanel" aria-labelledby="lop-report-tab">
          {lopReportPanel}
        </section>
      ) : null}

      {activeTab === 'report-sync' ? (
        <section id="report-sync-panel" role="tabpanel" aria-labelledby="report-sync-tab">
          {reportSyncPanel}
        </section>
      ) : null}
    </div>
  );
}
