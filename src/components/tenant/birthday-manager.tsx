'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { SectionCard } from '@/components/ui/workspace-primitives';
import type { BirthdayPagination, BirthdaySummary, CelebrationReadinessRecord } from '@/modules/birthdays';
import { BirthdaySummaryCards } from './birthdays/birthday-summary-cards';
import type { BirthdayKpi } from './birthdays/birthday-summary-cards';
import { BirthdayFilters } from './birthdays/birthday-filters';
import { BirthdaySettingsForm } from './birthdays/birthday-settings';
import { CelebrationDetailDrawer } from './birthdays/celebration-detail-drawer';
import { CelebrationTabs, type CelebrationTab } from './birthdays/celebration-tabs';
import { BirthdaySectionTabs, type BirthdaySectionTab } from './birthdays/birthday-section-tabs';
import { ReadinessTable } from './birthdays/readiness-table';
import { OfficeEvents } from './birthdays/office-events';
import type { BirthdayManagerProps, CelebrationAssetType, SettingsForm } from './birthdays/birthday-types';

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');
  const response = await fetch(input, { ...init, credentials: 'include', headers });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    if (typeof data === 'object' && data !== null && 'message' in data) throw new Error(String((data as { message: unknown }).message));
    throw new Error('Request failed');
  }
  return data as T;
};

const requestFormWithProgress = <T,>(input: string, formData: FormData, onProgress: (progress: number) => void): Promise<T> => new Promise((resolve, reject) => {
  const xhr = new XMLHttpRequest();
  xhr.open('POST', input);
  xhr.withCredentials = true;
  xhr.upload.onprogress = (event) => {
    if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
  };
  xhr.onerror = () => { reject(new Error('Request failed')); };
  xhr.onload = () => {
    const data: unknown = JSON.parse(xhr.responseText || 'null');
    if (xhr.status < 200 || xhr.status >= 300) {
      if (typeof data === 'object' && data !== null && 'message' in data) reject(new Error(String((data as { message: unknown }).message)));
      else reject(new Error('Request failed'));
      return;
    }
    resolve(data as T);
  };
  xhr.send(formData);
});

const toSettingsForm = (settings: BirthdaySummary['settings']): SettingsForm => ({
  enabled: settings.enabled,
  employeeVisibility: settings.employeeVisibility,
  hrVisibilityEnabled: settings.hrVisibilityEnabled,
  upcomingDays: settings.upcomingDays,
  inAppNotificationsEnabled: settings.inAppNotificationsEnabled,
  emailGreetingsEnabled: settings.emailGreetingsEnabled
});

type FilterValues = { search: string; departmentId: string; office: string; jobTitle: string };

export function BirthdayManager({ initialData, filters }: BirthdayManagerProps) {
  const [data, setData] = useState(initialData);
  const [readinessRows, setReadinessRows] = useState<CelebrationReadinessRecord[]>([]);
  const [settingsForm, setSettingsForm] = useState(() => toSettingsForm(initialData.settings));
  const [filterValues, setFilterValues] = useState<FilterValues>({ search: '', departmentId: '', office: '', jobTitle: '' });
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingAssetKey, setPendingAssetKey] = useState<string | null>(null);
  const [pendingAssetAction, setPendingAssetAction] = useState<'upload' | 'remove' | null>(null);
  const [pendingAssetProgress, setPendingAssetProgress] = useState<number | null>(null);
  const [selectedReadiness, setSelectedReadiness] = useState<CelebrationReadinessRecord | null>(null);
  const [confirmRemoval, setConfirmRemoval] = useState<{ employeeId: string; assetType: CelebrationAssetType; label: string } | null>(null);
  const [drawerCloseConfirmationOpen, setDrawerCloseConfirmationOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<'view' | 'manage'>('view');
  const [activeCelebrationTab, setActiveCelebrationTab] = useState<CelebrationTab>('today');
  const [selectedCelebrationKpi, setSelectedCelebrationKpi] = useState<BirthdayKpi | null>(null);
  const [celebrationPage, setCelebrationPage] = useState(1);
  const [celebrationPageSize, setCelebrationPageSize] = useState<10 | 25 | 50>(10);
  const [activeSectionTab, setActiveSectionTab] = useState<BirthdaySectionTab>('celebrations');
  const [readinessLoaded, setReadinessLoaded] = useState(false);
  const [readinessPagination, setReadinessPagination] = useState<BirthdayPagination>({ page: 1, pageSize: 10, totalCount: 0, totalPages: 1 });
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [isPending, startTransition] = useTransition();
  const latestRefreshRequest = useRef(0);
  const celebrationsSectionRef = useRef<HTMLDivElement | null>(null);
  const readinessSectionRef = useRef<HTMLDivElement | null>(null);
  const settingsSectionRef = useRef<HTMLDivElement | null>(null);

  const todayCelebrations = useMemo(() => [...data.today, ...data.anniversariesToday], [data.anniversariesToday, data.today]);
  const upcomingCelebrations = useMemo(() => [...data.upcoming, ...data.anniversariesUpcoming], [data.anniversariesUpcoming, data.upcoming]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedTab = params.get('celebrationTab');
    const requestedSection = params.get('sectionTab');
    if (requestedSection === 'celebrations' || requestedSection === 'readiness' || requestedSection === 'settings') {
      setActiveSectionTab(requestedSection);
    }
    if (requestedTab === 'today' || requestedTab === 'upcoming') {
      setActiveCelebrationTab(requestedTab);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      const requestedSection = params.get('sectionTab');
      const requestedCelebration = params.get('celebrationTab');
      if (requestedSection === 'celebrations' || requestedSection === 'readiness' || requestedSection === 'settings') {
        setActiveSectionTab(requestedSection);
      }
      if (requestedCelebration === 'today' || requestedCelebration === 'upcoming') {
        setActiveCelebrationTab(requestedCelebration);
        setSelectedCelebrationKpi(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => { window.removeEventListener('popstate', onPopState); };
  }, []);

  const openCelebrationTab = (tab: CelebrationTab) => {
    setActiveSectionTab('celebrations');
    setActiveCelebrationTab(tab);
    setCelebrationPage(1);
    const url = new URL(window.location.href);
    url.searchParams.set('celebrationTab', tab);
    window.history.pushState({ celebrationTab: tab }, '', url);
    window.requestAnimationFrame(() => {
      celebrationsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const selectCelebrationTab = (tab: CelebrationTab) => {
    setSelectedCelebrationKpi(null);
    openCelebrationTab(tab);
  };

  const selectCelebrationKpi = (kpi: BirthdayKpi) => {
    setSelectedCelebrationKpi(kpi);
    openCelebrationTab(kpi.startsWith('today') ? 'today' : 'upcoming');
  };

  const loadCelebrations = (nextFilters: FilterValues = filterValues) => {
    const requestId = latestRefreshRequest.current + 1;
    latestRefreshRequest.current = requestId;
    startTransition(async () => {
      setError(null);
      const params = new URLSearchParams({ view: 'celebrations' });
      if (nextFilters.search.trim()) params.set('search', nextFilters.search.trim());
      if (nextFilters.departmentId) params.set('departmentId', nextFilters.departmentId);
      if (nextFilters.office) params.set('office', nextFilters.office);
      if (nextFilters.jobTitle) params.set('jobTitle', nextFilters.jobTitle);
      try {
        const response = await requestJson<{ birthdays: BirthdaySummary }>(`/api/tenant/birthdays?${params.toString()}`);
        if (requestId !== latestRefreshRequest.current) return;
        setData(response.birthdays);
        setCelebrationPage(1);
      } catch (loadError) {
        if (requestId !== latestRefreshRequest.current) return;
        setError(loadError instanceof Error ? loadError.message : 'Unable to load celebrations');
      }
    });
  };

  const loadReadiness = (nextFilters: FilterValues = filterValues, nextPage = 1, nextPageSize = readinessPagination.pageSize) => {
    const requestId = latestRefreshRequest.current + 1;
    latestRefreshRequest.current = requestId;
    startTransition(async () => {
      setError(null);
      const params = new URLSearchParams({ view: 'readiness' });
      if (nextFilters.search.trim()) params.set('search', nextFilters.search.trim());
      if (nextFilters.departmentId) params.set('departmentId', nextFilters.departmentId);
      if (nextFilters.office) params.set('office', nextFilters.office);
      if (nextFilters.jobTitle) params.set('jobTitle', nextFilters.jobTitle);
      params.set('page', String(nextPage));
      params.set('pageSize', String(nextPageSize));
      try {
        const response = await requestJson<{ readiness: CelebrationReadinessRecord[]; readinessPagination: BirthdayPagination }>(`/api/tenant/birthdays?${params.toString()}`);
        if (requestId !== latestRefreshRequest.current) return;
        setReadinessRows(response.readiness);
        setReadinessPagination(response.readinessPagination);
        setReadinessLoaded(true);
      } catch (loadError) {
        if (requestId !== latestRefreshRequest.current) return;
        setError(loadError instanceof Error ? loadError.message : 'Unable to load employee readiness');
      }
    });
  };

  const loadSettings = () => {
    startTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<{ settings: BirthdaySummary['settings'] }>('/api/tenant/birthday-settings');
        setSettingsForm(toSettingsForm(response.settings));
        setData((current) => ({ ...current, settings: response.settings }));
        setSettingsLoaded(true);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load celebration settings');
      }
    });
  };

  const handleSectionChange = (tab: BirthdaySectionTab) => {
    setActiveSectionTab(tab);
    const url = new URL(window.location.href);
    url.searchParams.set('sectionTab', tab);
    window.history.pushState({ sectionTab: tab }, '', url);
    window.requestAnimationFrame(() => {
      const sectionRef = tab === 'celebrations'
        ? celebrationsSectionRef
        : tab === 'readiness'
          ? readinessSectionRef
          : settingsSectionRef;
      sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  useEffect(() => {
    if (activeSectionTab === 'readiness' && !readinessLoaded) {
      loadReadiness();
    }
    if (activeSectionTab === 'settings' && !settingsLoaded) {
      loadSettings();
    }
    // These loaders are intentionally triggered only when the selected top-level tab changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSectionTab]);

  const updateReadinessRow = (row: CelebrationReadinessRecord) => {
    setReadinessRows((current) => current.map((item) => item.employeeId === row.employeeId ? row : item));
    setSelectedReadiness((current) => current?.employeeId === row.employeeId ? row : current);
  };

  const uploadCelebrationAsset = (employeeId: string, assetType: CelebrationAssetType, file: File) => {
    setPendingAssetKey(`${employeeId}:${assetType}`);
    setPendingAssetAction('upload');
    setPendingAssetProgress(0);
    startTransition(async () => {
      setError(null);
      setMessage(null);
      try {
        const formData = new FormData();
        formData.set('employeeId', employeeId);
        formData.set('assetType', assetType);
        formData.set('file', file);
        const response = await requestFormWithProgress<{ readiness: CelebrationReadinessRecord }>('/api/tenant/birthdays/assets', formData, setPendingAssetProgress);
        updateReadinessRow(response.readiness);
        setMessage('Celebration card uploaded.');
      } catch (uploadError) {
        setError(uploadError instanceof Error ? uploadError.message : 'Unable to upload celebration card');
      } finally {
        setPendingAssetKey(null);
        setPendingAssetAction(null);
        setPendingAssetProgress(null);
      }
    });
  };

  const removeCelebrationAsset = (employeeId: string, assetType: CelebrationAssetType) => {
    setPendingAssetKey(`${employeeId}:${assetType}`);
    setPendingAssetAction('remove');
    setPendingAssetProgress(null);
    startTransition(async () => {
      setError(null);
      setMessage(null);
      try {
        const response = await requestJson<{ readiness: CelebrationReadinessRecord }>('/api/tenant/birthdays/assets', { method: 'DELETE', body: JSON.stringify({ employeeId, assetType }) });
        updateReadinessRow(response.readiness);
        setMessage('Celebration card removed.');
      } catch (removeError) {
        setError(removeError instanceof Error ? removeError.message : 'Unable to remove celebration card');
      } finally {
        setPendingAssetKey(null);
        setPendingAssetAction(null);
      }
    });
  };

  const saveSettings = () => {
    startTransition(async () => {
      setError(null);
      setMessage(null);
      try {
        const response = await requestJson<{ settings: BirthdaySummary['settings'] }>('/api/tenant/birthday-settings', { method: 'PATCH', body: JSON.stringify({ birthdayFeatureEnabled: settingsForm.enabled, birthdayEmployeeVisibility: settingsForm.employeeVisibility, birthdayHrVisibilityEnabled: settingsForm.hrVisibilityEnabled, birthdayUpcomingDays: settingsForm.upcomingDays, birthdayInAppNotificationsEnabled: settingsForm.inAppNotificationsEnabled, birthdayEmailGreetingsEnabled: settingsForm.emailGreetingsEnabled }) });
        setData((current) => ({ ...current, settings: response.settings }));
        setMessage('Birthday settings saved.');
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save settings');
      }
    });
  };

  const updateFilter = (field: keyof FilterValues, value: string) => { setFilterValues((current) => ({ ...current, [field]: value })); };
  const resetFilters = () => {
    const emptyFilters: FilterValues = { search: '', departmentId: '', office: '', jobTitle: '' };
    setFilterValues(emptyFilters);
    if (activeSectionTab === 'readiness') {
      loadReadiness(emptyFilters, 1, readinessPagination.pageSize);
    } else if (activeSectionTab === 'celebrations') {
      loadCelebrations(emptyFilters);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6">
      <BirthdaySectionTabs activeTab={activeSectionTab} pending={isPending} onChange={handleSectionChange} />

      {activeSectionTab === 'celebrations' ? <>
        <BirthdaySummaryCards data={data} selected={selectedCelebrationKpi} onSelect={selectCelebrationKpi} />
        <div ref={celebrationsSectionRef} id="celebrations-section" className="scroll-mt-6">
        <section className="surface-card p-6">
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(20rem,0.8fr)_minmax(0,2fr)]">
            <aside className="rounded-2xl border border-[color:var(--border)] bg-slate-50/70 p-4">
              <OfficeEvents compact events={[...data.eventsToday, ...data.eventsUpcoming]} filters={filters} onChanged={() => { loadCelebrations(); }} />
            </aside>
            <div className="min-w-0">
              <div className="flex items-center justify-between gap-3"><div><p className="text-sm font-semibold text-slate-900">Birthdays & anniversaries</p><p className="mt-1 text-sm text-[color:var(--text-muted)]">Automatic employee celebrations.</p></div></div>
              <div className="mt-5">
          <BirthdayFilters filters={filters} values={filterValues} pending={isPending} onChange={updateFilter} onApply={() => { loadCelebrations(); }} onReset={resetFilters} />
              </div>
          <div className="mt-5 overflow-x-auto">
          <CelebrationTabs
            activeTab={activeCelebrationTab}
            todayRows={selectedCelebrationKpi === 'todayBirthdays' ? data.today : selectedCelebrationKpi === 'todayAnniversaries' ? data.anniversariesToday : todayCelebrations}
            upcomingRows={selectedCelebrationKpi === 'upcomingBirthdays' ? data.upcoming : selectedCelebrationKpi === 'upcomingAnniversaries' ? data.anniversariesUpcoming : upcomingCelebrations}
            pending={isPending}
            page={celebrationPage}
            pageSize={celebrationPageSize}
            onChange={selectCelebrationTab}
            onPageChange={setCelebrationPage}
            onPageSizeChange={(pageSize) => { setCelebrationPageSize(pageSize); setCelebrationPage(1); }}
          />
          </div>
          </div>
          </div>
        </section>
        </div>
      </> : null}

      {activeSectionTab === 'settings' ? <div ref={settingsSectionRef} id="celebration-settings-section" className="scroll-mt-6"><SectionCard title="Celebration Settings" description="Control how celebrations appear in ESS and whether automated greetings are generated.">
        {!settingsLoaded && isPending ? <div className="rounded-lg border border-dashed border-[color:var(--border)] px-4 py-10 text-center text-sm text-[color:var(--text-muted)]">Loading settings...</div> : <BirthdaySettingsForm value={settingsForm} pending={isPending} message={message} error={error} onChange={setSettingsForm} onSave={saveSettings} />}
      </SectionCard></div> : null}

      {activeSectionTab === 'readiness' ? <div ref={readinessSectionRef} id="employee-readiness-section" className="scroll-mt-6"><section className="surface-panel p-6">
        <h2 className="text-lg font-semibold text-slate-900">Employee readiness</h2>
        <div className="mt-5"><BirthdayFilters compact filters={filters} values={filterValues} pending={isPending} onChange={updateFilter} onApply={() => { loadReadiness(); }} onReset={resetFilters} /></div>
        <div className="mt-5"><ReadinessTable rows={readinessRows} onManage={(row) => { setDrawerMode('manage'); setSelectedReadiness(row); }} pending={isPending} pagination={readinessPagination} onPageChange={(page) => { loadReadiness(filterValues, page); }} onPageSizeChange={(pageSize) => { loadReadiness(filterValues, 1, pageSize); }} /></div>
        {message ? <p className="mt-4 text-sm text-emerald-700">{message}</p> : null}
        {error ? <p className="mt-4 text-sm text-rose-700">{error}</p> : null}
      </section></div> : null}

      {selectedReadiness ? <CelebrationDetailDrawer row={selectedReadiness} mode={drawerMode} pendingAssetKey={pendingAssetKey} pendingAction={pendingAssetAction} pendingProgress={pendingAssetProgress} onClose={() => { setSelectedReadiness(null); }} onRequestClose={() => { setDrawerCloseConfirmationOpen(true); }} onUpload={uploadCelebrationAsset} onRemove={(employeeId, assetType, label) => { setConfirmRemoval({ employeeId, assetType, label }); }} /> : null}
      <ConfirmModal open={Boolean(confirmRemoval)} title="Remove celebration card?" message={confirmRemoval ? `Remove the ${confirmRemoval.label.toLowerCase()} for this employee?` : ''} confirmLabel="Remove card" confirmButtonClassName="btn-secondary text-rose-700" pending={isPending} onCancel={() => { setConfirmRemoval(null); }} onConfirm={() => { if (!confirmRemoval) return; const removal = confirmRemoval; setConfirmRemoval(null); removeCelebrationAsset(removal.employeeId, removal.assetType); }} />
      <ConfirmModal open={drawerCloseConfirmationOpen} title="Close celebration details?" message="Are you sure you want to close this drawer?" confirmLabel="Close drawer" onCancel={() => { setDrawerCloseConfirmationOpen(false); }} onConfirm={() => { setDrawerCloseConfirmationOpen(false); setSelectedReadiness(null); }} />
    </div>
  );
}
