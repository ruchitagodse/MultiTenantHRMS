'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { PageHeader } from '@/components/ui/workspace-primitives';
import type { EssProfileData } from '@/modules/ess-portal';
import {
  normalizeInternationalPhoneInput,
  parseStoredPhoneNumber,
  type InternationalPhoneInputValue
} from '@/shared/phone-number';
import {
  AssetImageViewer,
  AssetsTab,
  DocumentsTab,
  EmploymentTab,
  PayslipsTab,
  ProfileOverviewTab,
  type EssAssetAllocation,
  type EssAssetFilterState,
  WorkScheduleTab
} from '@/components/ess/ess-profile-sections';

type EssProfileManagerProps = {
  initialData: EssProfileData;
  initialTab?: EssProfileTab;
};

const tabs = [
  { value: 'profile', label: 'Profile' },
  { value: 'employment', label: 'Employment' },
  { value: 'work-schedule', label: 'Work schedule' },
  { value: 'documents', label: 'Documents' },
  { value: 'assets', label: 'Assets' },
  { value: 'payslips', label: 'Payslips' }
] as const;

type EssProfileTab = (typeof tabs)[number]['value'];

const DEFAULT_ASSET_FILTERS: EssAssetFilterState = {
  search: '',
  status: 'all'
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const getErrorMessage = (data: unknown) => {
  if (isRecord(data) && isRecord(data.error) && typeof data.error.message === 'string') {
    return data.error.message;
  }

  return 'Request failed';
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(getErrorMessage(data));
  }

  return data as T;
};

const requestForm = async <T,>(input: RequestInfo, formData: FormData): Promise<T> => {
  const response = await fetch(input, {
    method: 'POST',
    body: formData,
    credentials: 'include'
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(getErrorMessage(data));
  }

  return data as T;
};

const filterAssetAllocations = (
  allocations: EssAssetAllocation[],
  filters: EssAssetFilterState,
  includeNotes = false
) => {
  const term = filters.search.trim().toLowerCase();

  return allocations.filter((allocation) => {
    if (filters.status !== 'all' && allocation.status !== filters.status) {
      return false;
    }

    if (!term) {
      return true;
    }

    const name = allocation.asset?.assetName.toLowerCase() ?? '';
    const code = allocation.asset?.assetCode.toLowerCase() ?? '';
    const category = allocation.asset?.assetCategory.toLowerCase() ?? '';
    const notes = includeNotes ? allocation.notes?.toLowerCase() ?? '' : '';

    return (
      name.includes(term) ||
      code.includes(term) ||
      category.includes(term) ||
      notes.includes(term)
    );
  });
};

export function EssProfileManager({ initialData, initialTab = 'profile' }: EssProfileManagerProps) {
  const [profileData, setProfileData] = useState(initialData);
  const [activeTab, setActiveTab] = useState<EssProfileTab>(initialTab);
  const [phone, setPhone] = useState<InternationalPhoneInputValue>(
    parseStoredPhoneNumber(initialData.profile.phone)
  );
  const [address, setAddress] = useState(initialData.profile.address ?? '');
  const [assets, setAssets] = useState<EssAssetAllocation[]>([]);
  const [assetHistory, setAssetHistory] = useState<EssAssetAllocation[]>([]);
  const [assetsLoaded, setAssetsLoaded] = useState(false);
  const [assetFilters, setAssetFilters] = useState<EssAssetFilterState>(DEFAULT_ASSET_FILTERS);
  const [assetDraftFilters, setAssetDraftFilters] =
    useState<EssAssetFilterState>(DEFAULT_ASSET_FILTERS);
  const [historyFilters, setHistoryFilters] = useState<EssAssetFilterState>(DEFAULT_ASSET_FILTERS);
  const [historyDraftFilters, setHistoryDraftFilters] =
    useState<EssAssetFilterState>(DEFAULT_ASSET_FILTERS);
  const [imageViewer, setImageViewer] = useState<{
    title: string;
    images: Array<{
      id: string;
      fileName: string;
      fileUrl: string;
    }>;
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const saveProfile = () => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const response = await requestJson<EssProfileData>('/api/ess/profile', {
          method: 'PATCH',
          body: JSON.stringify({
            phone: normalizeInternationalPhoneInput(phone),
            address
          })
        });

        setProfileData(response);
        setPhone(parseStoredPhoneNumber(response.profile.phone));
        setAddress(response.profile.address ?? '');
        setStatusMessage('Profile details updated.');
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to update profile');
      }
    });
  };

  const uploadProfilePhoto = (file: File) => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.set('file', file);
        const response = await requestForm<{
          employee: {
            profilePhotoUrl: string | null;
          };
        }>('/api/ess/profile/photo', formData);

        setProfileData((current) => ({
          ...current,
          profile: {
            ...current.profile,
            profilePhotoUrl: response.employee.profilePhotoUrl
          }
        }));
        setStatusMessage('Profile photo updated.');
      } catch (uploadError) {
        setError(uploadError instanceof Error ? uploadError.message : 'Unable to upload profile photo');
      }
    });
  };

  const removeProfilePhoto = () => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const response = await requestJson<{
          employee: {
            profilePhotoUrl: string | null;
          };
        }>('/api/ess/profile/photo', {
          method: 'DELETE'
        });

        setProfileData((current) => ({
          ...current,
          profile: {
            ...current.profile,
            profilePhotoUrl: response.employee.profilePhotoUrl
          }
        }));
        setStatusMessage('Profile photo removed.');
      } catch (removeError) {
        setError(removeError instanceof Error ? removeError.message : 'Unable to remove profile photo');
      }
    });
  };

  useEffect(() => {
    if (activeTab !== 'assets' || assetsLoaded) {
      return;
    }

    startTransition(async () => {
      try {
        const response = await requestJson<{
          activeAllocations: EssAssetAllocation[];
          historyAllocations: EssAssetAllocation[];
        }>('/api/ess/profile/assets');

        setAssets(response.activeAllocations);
        setAssetHistory(response.historyAllocations);
        setAssetsLoaded(true);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load assets');
      }
    });
  }, [activeTab, assetsLoaded]);

  const filteredAssets = useMemo(
    () => filterAssetAllocations(assets, assetFilters),
    [assetFilters, assets]
  );

  const filteredAssetHistory = useMemo(
    () => filterAssetAllocations(assetHistory, historyFilters, true),
    [assetHistory, historyFilters]
  );

  const applyAssetFilters = () => {
    setAssetFilters({
      search: assetDraftFilters.search,
      status: assetDraftFilters.status
    });
  };

  const resetAssetFilters = () => {
    setAssetDraftFilters(DEFAULT_ASSET_FILTERS);
    setAssetFilters(DEFAULT_ASSET_FILTERS);
  };

  const applyHistoryFilters = () => {
    setHistoryFilters({
      search: historyDraftFilters.search,
      status: historyDraftFilters.status
    });
  };

  const resetHistoryFilters = () => {
    setHistoryDraftFilters(DEFAULT_ASSET_FILTERS);
    setHistoryFilters(DEFAULT_ASSET_FILTERS);
  };

  const { profile, schedule, documents, payslips } = profileData;

  return (
    <div className="space-y-6">
      <PageHeader
        title="My profile"
        subtitle="Review your employee information, work schedule, documents, and payslips in one place."
      />

      <div className="surface-card p-2">
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setActiveTab(tab.value);
              }}
              className={
                activeTab === tab.value
                  ? 'btn-primary !rounded-full !px-5 !py-2'
                  : 'btn-secondary !rounded-full !px-5 !py-2'
              }
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'profile' ? (
        <ProfileOverviewTab
          profile={profile}
          phone={phone}
          address={address}
          currentAddress={profile.currentAddress}
          commuteAddress={profile.commuteAddress}
          commuteSameAsCurrent={profile.commuteSameAsCurrent}
          pending={pending}
          onPhoneChange={setPhone}
          onAddressChange={setAddress}
          onSave={saveProfile}
          onPhotoUpload={uploadProfilePhoto}
          onPhotoRemove={removeProfilePhoto}
        />
      ) : null}

      {activeTab === 'employment' ? <EmploymentTab profile={profile} /> : null}

      {activeTab === 'work-schedule' ? <WorkScheduleTab schedule={schedule} /> : null}

      {activeTab === 'documents' ? <DocumentsTab documents={documents} /> : null}

      {activeTab === 'assets' ? (
        <AssetsTab
          filteredAssets={filteredAssets}
          filteredAssetHistory={filteredAssetHistory}
          assetDraftFilters={assetDraftFilters}
          historyDraftFilters={historyDraftFilters}
          onAssetSearchChange={(value) => {
            setAssetDraftFilters((current) => ({ ...current, search: value }));
          }}
          onAssetStatusChange={(value) => {
            setAssetDraftFilters((current) => ({ ...current, status: value }));
          }}
          onAssetApply={applyAssetFilters}
          onAssetReset={resetAssetFilters}
          onHistorySearchChange={(value) => {
            setHistoryDraftFilters((current) => ({ ...current, search: value }));
          }}
          onHistoryStatusChange={(value) => {
            setHistoryDraftFilters((current) => ({ ...current, status: value }));
          }}
          onHistoryApply={applyHistoryFilters}
          onHistoryReset={resetHistoryFilters}
          onAcknowledgementSubmitted={() => {
            setAssetsLoaded(false);
          }}
          onOpenImages={setImageViewer}
        />
      ) : null}

      {activeTab === 'payslips' ? <PayslipsTab payslips={payslips} /> : null}

      <AssetImageViewer
        imageViewer={imageViewer}
        onClose={() => {
          setImageViewer(null);
        }}
      />

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}
    </div>
  );
}
