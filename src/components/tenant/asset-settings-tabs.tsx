'use client';

import type { ComponentProps } from 'react';
import { useState } from 'react';
import { AssetCategoryMasterManager } from '@/components/tenant/asset-category-master-manager';
import { AssetMasterManager } from '@/components/tenant/asset-master-manager';
import { CommonSpaceManager } from '@/components/tenant/common-space-manager';
import { VendorMasterManager } from '@/components/tenant/vendor-master-manager';

type AssetSettingsTab = 'assets' | 'asset-categories' | 'common-spaces' | 'vendors';

const tabs: Array<{ key: AssetSettingsTab; label: string }> = [
  { key: 'assets', label: 'Asset Master' },
  { key: 'asset-categories', label: 'Asset Category Master' },
  { key: 'common-spaces', label: 'Common Space' },
  { key: 'vendors', label: 'Vendor Master' }
];

type AssetSettingsTabsProps = {
  initialAssets: ComponentProps<typeof AssetMasterManager>['initialResponse'];
  initialVendors: ComponentProps<typeof VendorMasterManager>['initialVendors'];
  initialCategories: ComponentProps<typeof AssetCategoryMasterManager>['initialCategories'];
  initialSpaces: ComponentProps<typeof CommonSpaceManager>['initialSpaces'];
};

export function AssetSettingsTabs({
  initialAssets,
  initialVendors,
  initialCategories,
  initialSpaces
}: AssetSettingsTabsProps) {
  const [activeTab, setActiveTab] = useState<AssetSettingsTab>('assets');

  return (
    <div className="space-y-6">
      <section className="surface-card p-4 sm:p-5">
        <div
          className="flex flex-wrap gap-2"
          role="tablist"
          aria-label="Asset settings masters"
        >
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
        id="assets-panel"
        role="tabpanel"
        aria-labelledby="assets-tab"
        hidden={activeTab !== 'assets'}
      >
        <AssetMasterManager initialResponse={initialAssets} />
      </section>

      <section
        id="asset-categories-panel"
        role="tabpanel"
        aria-labelledby="asset-categories-tab"
        hidden={activeTab !== 'asset-categories'}
      >
        <AssetCategoryMasterManager initialCategories={initialCategories} />
      </section>

      <section
        id="common-spaces-panel"
        role="tabpanel"
        aria-labelledby="common-spaces-tab"
        hidden={activeTab !== 'common-spaces'}
      >
        <CommonSpaceManager initialSpaces={initialSpaces} />
      </section>

      <section
        id="vendors-panel"
        role="tabpanel"
        aria-labelledby="vendors-tab"
        hidden={activeTab !== 'vendors'}
      >
        <VendorMasterManager initialVendors={initialVendors} />
      </section>
    </div>
  );
}
