'use client';

import type { ScrumReportSection, ScrumReportSectionId } from './report-types';

type ReportNavProps = {
  activeSection: ScrumReportSectionId;
  onSelect: (section: ScrumReportSectionId) => void;
  sections: ScrumReportSection[];
};

export function ReportNav({ activeSection, onSelect, sections }: ReportNavProps) {
  return (
    <div className="surface-card p-6">
      <div className="space-y-2">
        {sections.map((section) => (
          <button
            key={section.id}
            type="button"
            className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition ${
              activeSection === section.id
                ? 'border-[color:var(--brand)] bg-[color:var(--brand-soft)] text-[color:var(--brand-deep)]'
                : 'border-[color:var(--border)] bg-white text-[color:var(--text-muted)] hover:bg-slate-50'
            }`}
            onClick={() => { onSelect(section.id); }}
          >
            <span>{section.label}</span>
            <span aria-hidden="true">&gt;</span>
          </button>
        ))}
      </div>
    </div>
  );
}
