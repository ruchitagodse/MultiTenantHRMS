'use client';

import { useEffect, useState } from 'react';
import { MembershipAccessHeader } from './membership-access-header';
import {
  MembershipAccessTabs,
  type MembershipAccessTab
} from './membership-access-tabs';
import { MembershipLoginAccessTab } from './membership-login-access-tab';
import { MembershipModuleAccessTab } from './membership-module-access-tab';
import { MembershipOverviewTab } from './membership-overview-tab';
import { MembershipRoleTab } from './membership-role-tab';
import { isMembershipAccessTab } from './membership-types';
import type { EmployeeLoginSettings, Membership, ModuleRoleRegistry } from './membership-types';

type MembershipAccessWorkspaceProps = { initialMembership: Membership; registry: ModuleRoleRegistry; initialTab: MembershipAccessTab; employeeId: string | null; employeeSettings: EmployeeLoginSettings | null };

export function MembershipAccessWorkspace({ initialMembership, registry, initialTab, employeeId, employeeSettings }: MembershipAccessWorkspaceProps) {
  const [membership, setMembership] = useState(initialMembership);
  const [activeTab, setActiveTab] = useState<MembershipAccessTab>(initialTab);

  useEffect(() => {
    const handlePopState = () => {
      const tab = new URLSearchParams(window.location.search).get('tab');
      setActiveTab(isMembershipAccessTab(tab) ? tab : 'overview');
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  const changeTab = (tab: MembershipAccessTab) => {
    const url = new URL(window.location.href);
    url.searchParams.set('tab', tab);
    window.history.pushState({}, '', url);
    setActiveTab(tab);
  };

  const updateMembership = (changes: Partial<Membership>) => {
    setMembership((current) => ({ ...current, ...changes }));
  };

  return <div className="space-y-6"><MembershipAccessHeader membership={membership} /><MembershipAccessTabs activeTab={activeTab} onChange={changeTab} />{activeTab === 'overview' ? <MembershipOverviewTab membership={membership} registry={registry} /> : null}{activeTab === 'login' ? <MembershipLoginAccessTab membership={membership} employeeId={employeeId} employeeSettings={employeeSettings} onChanged={updateMembership} /> : null}{activeTab === 'role' ? <MembershipRoleTab membership={membership} onChanged={updateMembership} /> : null}{activeTab === 'hire' ? <MembershipModuleAccessTab membership={membership} registry={registry} onChanged={updateMembership} /> : null}</div>;
}
