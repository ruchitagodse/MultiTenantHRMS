'use client';

import type { ComponentProps } from 'react';
import { useState } from 'react';
import { PayrollAssignedEmployeesTab } from '@/components/tenant/payroll-assigned-employees-tab';
import { PayrollComponentsManager } from '@/components/tenant/payroll-components-manager';
import { PayrollStructuresManager } from '@/components/tenant/payroll-structures-manager';

type PayrollSettingsTab = 'salary-components' | 'salary-structures' | 'employees-assigned';

const tabs: Array<{ key: PayrollSettingsTab; label: string }> = [
  { key: 'salary-components', label: 'Salary Components' },
  { key: 'salary-structures', label: 'Salary Structures' },
  { key: 'employees-assigned', label: 'Employees Assigned' }
];

type PayrollSettingsTabsProps = {
  initialComponents: ComponentProps<typeof PayrollComponentsManager>['initialData'];
  initialStructures: ComponentProps<typeof PayrollStructuresManager>['initialStructures'];
  initialStructureComponents: ComponentProps<typeof PayrollStructuresManager>['initialComponents'];
  initialAssignments: ComponentProps<typeof PayrollAssignedEmployeesTab>['initialAssignments'];
};

export function PayrollSettingsTabs({
  initialComponents,
  initialStructures,
  initialStructureComponents,
  initialAssignments
}: PayrollSettingsTabsProps) {
  const [activeTab, setActiveTab] = useState<PayrollSettingsTab>('salary-components');

  return (
    <div className="space-y-6">
      <section className="surface-card p-4 sm:p-5">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Payroll settings tabs">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              aria-controls={`${tab.key}-panel`}
              id={`${tab.key}-tab`}
              onClick={() => {
                setActiveTab(tab.key);
              }}
              className={`tab-button ${activeTab === tab.key ? 'tab-button-active' : ''}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      <section
        id="salary-components-panel"
        role="tabpanel"
        aria-labelledby="salary-components-tab"
        hidden={activeTab !== 'salary-components'}
      >
        <PayrollComponentsManager initialData={initialComponents} />
      </section>

      <section
        id="salary-structures-panel"
        role="tabpanel"
        aria-labelledby="salary-structures-tab"
        hidden={activeTab !== 'salary-structures'}
      >
        <PayrollStructuresManager
          initialStructures={initialStructures}
          initialComponents={initialStructureComponents}
        />
      </section>

      <section
        id="employees-assigned-panel"
        role="tabpanel"
        aria-labelledby="employees-assigned-tab"
        hidden={activeTab !== 'employees-assigned'}
      >
        <PayrollAssignedEmployeesTab initialAssignments={initialAssignments} />
      </section>
    </div>
  );
}
