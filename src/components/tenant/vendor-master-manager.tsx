'use client';

import type { ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import {
  FormLabel,
  HeadingWithInfo,
  SectionCard,
  StatCard
} from '@/components/ui/workspace-primitives';
import { buildCsv, triggerCsvDownload } from '@/components/tenant/master-export-utils';
import { VendorImportPanel } from '@/components/tenant/vendor-import-panel';

type Vendor = {
  id: string;
  tenantId: string;
  vendorName: string;
  vendorCode: string | null;
  serviceCategory: string | null;
  subCategory: string | null;
  ownerName: string | null;
  ownerNumber: string | null;
  contactPerson: string | null;
  email: string | null;
  phone: string | null;
  pocPhoneNumber: string | null;
  gstNumber: string | null;
  pan: string | null;
  bankAccountNo: string | null;
  accountName: string | null;
  ifscCode: string | null;
  paymentTerms: string | null;
  rateCardReference: string | null;
  tdsPercentageApplicable: number | null;
  billingAddress: string | null;
  currentCity: string | null;
  serviceLocation: string | null;
  establishedYear: number | null;
  vendorRating: number | null;
  introducedBy: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null;
  taxId: string | null;
  website: string | null;
  notes: string | null;
  remarks: string | null;
  isActive: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  usageCount: number;
};

type VendorFormState = {
  vendorCode: string;
  vendorName: string;
  serviceCategory: string;
  subCategory: string;
  ownerName: string;
  ownerNumber: string;
  contactPerson: string;
  email: string;
  pocPhoneNumber: string;
  gstNumber: string;
  pan: string;
  bankAccountNo: string;
  accountName: string;
  ifscCode: string;
  paymentTerms: string;
  rateCardReference: string;
  tdsPercentageApplicable: string;
  billingAddress: string;
  currentCity: string;
  serviceLocation: string;
  establishedYear: string;
  vendorRating: string;
  introducedBy: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  taxId: string;
  website: string;
  remarks: string;
};

type VendorMasterManagerProps = {
  initialVendors?: Vendor[];
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    if (typeof payload === 'object' && payload !== null) {
      const maybeError = payload as { error?: { message?: unknown } };
      if (typeof maybeError.error?.message === 'string') {
        throw new Error(maybeError.error.message);
      }
    }

    throw new Error('Request failed');
  }

  return payload as T;
};

const normalizeInput = (value: string) => value.trim().replace(/\s+/g, ' ');

const parseOptionalInteger = (
  value: string,
  label: string,
  min: number,
  max: number
) => {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${label} must be an integer between ${String(min)} and ${String(max)}.`);
  }

  return parsed;
};

const parseOptionalDecimal = (
  value: string,
  label: string,
  min: number,
  max: number
) => {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new Error(`${label} must be a number between ${String(min)} and ${String(max)}.`);
  }

  return parsed;
};

const createEmptyFormState = (): VendorFormState => ({
  vendorCode: '',
  vendorName: '',
  serviceCategory: '',
  subCategory: '',
  ownerName: '',
  ownerNumber: '',
  contactPerson: '',
  email: '',
  pocPhoneNumber: '',
  gstNumber: '',
  pan: '',
  bankAccountNo: '',
  accountName: '',
  ifscCode: '',
  paymentTerms: '',
  rateCardReference: '',
  tdsPercentageApplicable: '',
  billingAddress: '',
  currentCity: '',
  serviceLocation: '',
  establishedYear: '',
  vendorRating: '',
  introducedBy: '',
  phone: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  postalCode: '',
  country: '',
  taxId: '',
  website: '',
  remarks: ''
});

const buildFormStateFromVendor = (vendor: Vendor): VendorFormState => ({
  vendorCode: vendor.vendorCode ?? '',
  vendorName: vendor.vendorName,
  serviceCategory: vendor.serviceCategory ?? '',
  subCategory: vendor.subCategory ?? '',
  ownerName: vendor.ownerName ?? '',
  ownerNumber: vendor.ownerNumber ?? '',
  contactPerson: vendor.contactPerson ?? '',
  email: vendor.email ?? '',
  pocPhoneNumber: vendor.pocPhoneNumber ?? '',
  gstNumber: vendor.gstNumber ?? '',
  pan: vendor.pan ?? '',
  bankAccountNo: vendor.bankAccountNo ?? '',
  accountName: vendor.accountName ?? '',
  ifscCode: vendor.ifscCode ?? '',
  paymentTerms: vendor.paymentTerms ?? '',
  rateCardReference: vendor.rateCardReference ?? '',
  tdsPercentageApplicable:
    vendor.tdsPercentageApplicable === null ? '' : String(vendor.tdsPercentageApplicable),
  billingAddress: vendor.billingAddress ?? '',
  currentCity: vendor.currentCity ?? '',
  serviceLocation: vendor.serviceLocation ?? '',
  establishedYear: vendor.establishedYear === null ? '' : String(vendor.establishedYear),
  vendorRating: vendor.vendorRating === null ? '' : String(vendor.vendorRating),
  introducedBy: vendor.introducedBy ?? '',
  phone: vendor.phone ?? '',
  addressLine1: vendor.addressLine1 ?? '',
  addressLine2: vendor.addressLine2 ?? '',
  city: vendor.city ?? '',
  state: vendor.state ?? '',
  postalCode: vendor.postalCode ?? '',
  country: vendor.country ?? '',
  taxId: vendor.taxId ?? '',
  website: vendor.website ?? '',
  remarks: vendor.remarks ?? vendor.notes ?? ''
});

const formatVendorRating = (rating: number | null) => {
  if (rating === null) {
    return '-';
  }

  return `${String(rating)}/5`;
};

const VendorField = ({
  label,
  required,
  value,
  onChange,
  placeholder,
  type = 'text',
  min,
  max,
  step
}: {
  label: string;
  required?: boolean;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  min?: string | number;
  max?: string | number;
  step?: string;
}) => (
  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
    <FormLabel required={required}>{label}</FormLabel>
    <input
      type={type}
      value={value}
      onChange={(event) => {
        onChange(event.target.value);
      }}
      min={min}
      max={max}
      step={step}
      className="control-input"
      placeholder={placeholder}
    />
  </label>
);

const VendorTextareaField = ({
  label,
  value,
  onChange,
  placeholder
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) => (
  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
    <FormLabel>{label}</FormLabel>
    <textarea
      value={value}
      onChange={(event) => {
        onChange(event.target.value);
      }}
      className="control-input min-h-24"
      placeholder={placeholder}
    />
  </label>
);

const VendorSection = ({
  title,
  description,
  children
}: {
  title: string;
  description: string;
  children: ReactNode;
}) => (
  <section className="rounded-3xl border border-[color:var(--border)] bg-slate-50/70 p-4 shadow-sm">
    <div className="mb-4">
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 text-sm text-[color:var(--text-muted)]">{description}</p>
    </div>
    <div className="space-y-4">{children}</div>
  </section>
);

export function VendorMasterManager({ initialVendors = [] }: VendorMasterManagerProps) {
  const [vendors, setVendors] = useState<Vendor[]>(initialVendors);
  const [loaded, setLoaded] = useState(initialVendors.length > 0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingVendorId, setEditingVendorId] = useState<string | null>(null);
  const [form, setForm] = useState<VendorFormState>(createEmptyFormState());
  const [search, setSearch] = useState('');
  const [importDrawerOpen, setImportDrawerOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<Vendor | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const updateField = <K extends keyof VendorFormState>(key: K, value: VendorFormState[K]) => {
    setForm((current) => ({
      ...current,
      [key]: value
    }));
  };

  const loadVendors = useCallback(() => {
    startTransition(async () => {
      try {
        const response = await requestJson<{ vendors: Vendor[] }>(
          '/api/tenant/vendors?includeArchived=1'
        );
        setVendors(response.vendors);
        setLoaded(true);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load vendors');
      }
    });
  }, [startTransition]);

  useEffect(() => {
    if (!loaded) {
      loadVendors();
    }
  }, [loaded, loadVendors]);

  const resetForm = () => {
    setEditingVendorId(null);
    setForm(createEmptyFormState());
    setDrawerOpen(false);
  };

  const openCreateDrawer = () => {
    setStatusMessage(null);
    setError(null);
    setImportDrawerOpen(false);
    resetForm();
    setDrawerOpen(true);
  };

  const openImportDrawer = () => {
    setStatusMessage(null);
    setError(null);
    setDrawerOpen(false);
    setEditingVendorId(null);
    setImportDrawerOpen(true);
  };

  const openEditDrawer = (vendor: Vendor) => {
    setStatusMessage(null);
    setError(null);
    setImportDrawerOpen(false);
    if (vendor.archivedAt) {
      setError('Archived vendors are read-only. Restore the vendor before editing.');
      return;
    }

    setEditingVendorId(vendor.id);
    setForm(buildFormStateFromVendor(vendor));
    setDrawerOpen(true);
  };

  const submitVendor = () => {
    const vendorName = normalizeInput(form.vendorName);
    const vendorCode = normalizeInput(form.vendorCode);

    if (!vendorName) {
      setError('Vendor name is required.');
      return;
    }

    if (!vendorCode) {
      setError('Vendor ID is required.');
      return;
    }

    let establishedYear: number | null;
    let vendorRating: number | null;
    let tdsPercentageApplicable: number | null;

    try {
      establishedYear = parseOptionalInteger(
        form.establishedYear,
        'Established year',
        1900,
        new Date().getFullYear() + 1
      );
      vendorRating = parseOptionalInteger(form.vendorRating, 'Vendor rating', 1, 5);
      tdsPercentageApplicable = parseOptionalDecimal(
        form.tdsPercentageApplicable,
        'TDS percentage',
        0,
        100
      );
    } catch (validationError) {
      setError(validationError instanceof Error ? validationError.message : 'Invalid vendor data');
      return;
    }

    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const payload = {
          vendorName,
          vendorCode,
          serviceCategory: normalizeInput(form.serviceCategory) || null,
          subCategory: normalizeInput(form.subCategory) || null,
          ownerName: normalizeInput(form.ownerName) || null,
          ownerNumber: normalizeInput(form.ownerNumber) || null,
          contactPerson: normalizeInput(form.contactPerson) || null,
          email: normalizeInput(form.email) || null,
          phone: normalizeInput(form.phone) || null,
          pocPhoneNumber: normalizeInput(form.pocPhoneNumber) || null,
          gstNumber: normalizeInput(form.gstNumber) || null,
          pan: normalizeInput(form.pan) || null,
          bankAccountNo: normalizeInput(form.bankAccountNo) || null,
          accountName: normalizeInput(form.accountName) || null,
          ifscCode: normalizeInput(form.ifscCode) || null,
          paymentTerms: normalizeInput(form.paymentTerms) || null,
          rateCardReference: normalizeInput(form.rateCardReference) || null,
          tdsPercentageApplicable,
          billingAddress: normalizeInput(form.billingAddress) || null,
          currentCity: normalizeInput(form.currentCity) || null,
          serviceLocation: normalizeInput(form.serviceLocation) || null,
          establishedYear,
          vendorRating,
          introducedBy: normalizeInput(form.introducedBy) || null,
          addressLine1: normalizeInput(form.addressLine1) || null,
          addressLine2: normalizeInput(form.addressLine2) || null,
          city: normalizeInput(form.city) || null,
          state: normalizeInput(form.state) || null,
          postalCode: normalizeInput(form.postalCode) || null,
          country: normalizeInput(form.country) || null,
          taxId: normalizeInput(form.taxId) || null,
          website: normalizeInput(form.website) || null,
          notes: normalizeInput(form.remarks) || null,
          remarks: normalizeInput(form.remarks) || null
        };

        if (editingVendorId) {
          await requestJson<{ vendor: Vendor }>(`/api/tenant/vendors/${editingVendorId}`, {
            method: 'PATCH',
            body: JSON.stringify(payload)
          });
          setStatusMessage('Vendor updated.');
        } else {
          await requestJson<{ vendor: Vendor }>('/api/tenant/vendors', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          setStatusMessage('Vendor created.');
        }

        resetForm();
        loadVendors();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save vendor');
      }
    });
  };

  const openArchiveModal = (vendor: Vendor) => {
    setStatusMessage(null);
    setError(null);
    if (vendor.archivedAt) {
      setError('This vendor is already archived.');
      return;
    }

    setArchiveTarget(vendor);
  };

  const closeArchiveModal = () => {
    setArchiveTarget(null);
  };

  const archiveVendor = () => {
    if (!archiveTarget) {
      return;
    }

    const target = archiveTarget;
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await requestJson<{ vendor: Vendor }>(`/api/tenant/vendors/${target.id}`, {
          method: 'DELETE'
        });
        setStatusMessage('Vendor archived.');
        closeArchiveModal();
        loadVendors();
      } catch (archiveError) {
        setError(archiveError instanceof Error ? archiveError.message : 'Unable to archive vendor');
      }
    });
  };

  const restoreVendor = (vendorId: string) => {
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await requestJson<{ vendor: Vendor }>(`/api/tenant/vendors/${vendorId}/restore`, {
          method: 'POST'
        });
        setStatusMessage('Vendor restored.');
        loadVendors();
      } catch (restoreError) {
        setError(restoreError instanceof Error ? restoreError.message : 'Unable to restore vendor');
      }
    });
  };

  const filteredVendors = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    if (!normalizedSearch) {
      return vendors;
    }

    return vendors.filter((vendor) => {
      const haystack = [
        vendor.vendorCode,
        vendor.vendorName,
        vendor.serviceCategory,
        vendor.subCategory,
        vendor.ownerName,
        vendor.ownerNumber,
        vendor.contactPerson,
        vendor.email,
        vendor.phone,
        vendor.pocPhoneNumber,
        vendor.gstNumber,
        vendor.pan,
        vendor.currentCity,
        vendor.city,
        vendor.state,
        vendor.country,
        vendor.paymentTerms,
        vendor.rateCardReference,
        vendor.billingAddress,
        vendor.serviceLocation,
        vendor.introducedBy
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedSearch);
    });
  }, [search, vendors]);

  const activeCount = useMemo(
    () => vendors.filter((vendor) => vendor.isActive && !vendor.archivedAt).length,
    [vendors]
  );
  const archivedCount = useMemo(
    () => vendors.filter((vendor) => Boolean(vendor.archivedAt) || !vendor.isActive).length,
    [vendors]
  );

  const downloadVendorsCsv = () => {
    const csv = buildCsv(
      [
        'Vendor ID',
        'Vendor Name',
        'Service Category',
        'Sub category',
        'Owner Name',
        'Owner Number',
        'Contact Person',
        'Email',
        'POC Phone',
        'GST Number',
        'PAN',
        'Bank Account No.',
        'Account Name',
        'IFSC Code',
        'Payment Terms',
        'Rate Card Reference',
        'TDS Percentage Applicable',
        'Billing Address',
        'Current City',
        'Service Location',
        'Established Year',
        'Vendor Rating',
        'Introduced By',
        'Phone',
        'Address Line 1',
        'Address Line 2',
        'City',
        'State',
        'Postal Code',
        'Country',
        'Tax ID',
        'Website',
        'Remarks',
        'Usage Count',
        'Status'
      ],
      filteredVendors.map((vendor) => [
        vendor.vendorCode ?? '',
        vendor.vendorName,
        vendor.serviceCategory ?? '',
        vendor.subCategory ?? '',
        vendor.ownerName ?? '',
        vendor.ownerNumber ?? '',
        vendor.contactPerson ?? '',
        vendor.email ?? '',
        vendor.pocPhoneNumber ?? vendor.phone ?? '',
        vendor.gstNumber ?? '',
        vendor.pan ?? '',
        vendor.bankAccountNo ?? '',
        vendor.accountName ?? '',
        vendor.ifscCode ?? '',
        vendor.paymentTerms ?? '',
        vendor.rateCardReference ?? '',
        vendor.tdsPercentageApplicable === null ? '' : String(vendor.tdsPercentageApplicable),
        vendor.billingAddress ?? '',
        vendor.currentCity ?? vendor.city ?? '',
        vendor.serviceLocation ?? '',
        vendor.establishedYear === null ? '' : String(vendor.establishedYear),
        vendor.vendorRating === null ? '' : String(vendor.vendorRating),
        vendor.introducedBy ?? '',
        vendor.phone ?? '',
        vendor.addressLine1 ?? '',
        vendor.addressLine2 ?? '',
        vendor.city ?? '',
        vendor.state ?? '',
        vendor.postalCode ?? '',
        vendor.country ?? '',
        vendor.taxId ?? '',
        vendor.website ?? '',
        vendor.remarks ?? vendor.notes ?? '',
        String(vendor.usageCount),
        vendor.archivedAt ? 'Archived' : vendor.isActive ? 'Active' : 'Inactive'
      ])
    );

    triggerCsvDownload('vendors.csv', csv);
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-3">
        <StatCard
          label="Total vendors"
          value={vendors.length}
          hint="All vendor master records in this tenant."
          tone="brand"
        />
        <StatCard
          label="Active vendors"
          value={activeCount}
          hint="Available for new asset selection."
          tone="success"
        />
        <StatCard
          label="Archived vendors"
          value={archivedCount}
          hint="Kept for history and migration."
          tone="neutral"
        />
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      {importDrawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close import vendor drawer"
            className="app-drawer-backdrop"
            onClick={() => {
              setImportDrawerOpen(false);
            }}
          />
          <aside className="app-drawer-panel">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Vendor master</p>
                <h2 className="mt-1 text-xl font-semibold text-slate-950">Import Vendors</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setImportDrawerOpen(false);
                }}
                className="btn-secondary"
              >
                Close
              </button>
            </div>
            <VendorImportPanel
              variant="plain"
              onImported={() => {
                setStatusMessage('Vendor import completed.');
                loadVendors();
              }}
              onClose={() => {
                setImportDrawerOpen(false);
              }}
            />
          </aside>
        </>
      ) : null}

      <SectionCard
        title="Vendor master"
        description="Manage tenant-scoped vendor identity for asset records and future procurement workflows."
        descriptionDisplay="popover"
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={loadVendors} className="btn-secondary">
              Refresh
            </button>
            <button type="button" onClick={openImportDrawer} className="btn-secondary">
              Import
            </button>
            <button type="button" onClick={downloadVendorsCsv} className="btn-secondary">
              Export
            </button>
            <button type="button" onClick={openCreateDrawer} className="btn-primary">
              Add vendor
            </button>
          </div>
        }
      >
        {archivedCount > 0 ? (
          <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Warning: {archivedCount} archived vendor
            {archivedCount === 1 ? ' is' : 's are'} read-only and excluded from new asset
            selection by default.
          </div>
        ) : null}

        <div className="mb-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
            className="control-input"
            placeholder="Search vendors by ID, name, category, contact, GST, city, or service location"
          />
          <div className="rounded-xl border border-[color:var(--border)] bg-white px-4 py-3 text-sm text-[color:var(--text-muted)]">
            Showing {filteredVendors.length} of {vendors.length}
          </div>
        </div>

        <div className="table-shell max-h-[450px] overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Vendor ID</th>
                <th className="px-4 py-3 font-semibold">Vendor Name</th>
                <th className="px-4 py-3 font-semibold">Service Category</th>
                <th className="px-4 py-3 font-semibold">Contact</th>
                <th className="px-4 py-3 font-semibold">POC Phone</th>
                <th className="px-4 py-3 font-semibold">GST</th>
                <th className="px-4 py-3 font-semibold">City</th>
                <th className="px-4 py-3 font-semibold">Rating</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredVendors.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-6 text-[color:var(--text-muted)]">
                    No vendors found.
                  </td>
                </tr>
              ) : (
                filteredVendors.map((vendor) => (
                  <tr key={vendor.id} className="border-t border-[color:var(--border)]">
                    <td className="px-4 py-4">
                      <div className="font-medium text-slate-900">
                        {vendor.vendorCode ?? 'No ID'}
                      </div>
                      <div className="mt-1 text-xs text-[color:var(--text-muted)]">
                        {vendor.usageCount} linked asset{vendor.usageCount === 1 ? '' : 's'}
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="font-medium text-slate-900">{vendor.vendorName}</div>
                      <div className="mt-1 text-xs text-[color:var(--text-muted)]">
                        {vendor.serviceLocation ?? 'No service location'}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-[color:var(--text-muted)]">
                      <div>{vendor.serviceCategory ?? '-'}</div>
                      <div className="mt-1 text-xs">{vendor.subCategory ?? '-'}</div>
                    </td>
                    <td className="px-4 py-4 text-[color:var(--text-muted)]">
                      <div>{vendor.contactPerson ?? vendor.ownerName ?? '-'}</div>
                      <div className="mt-1 text-xs">{vendor.email ?? '-'}</div>
                    </td>
                    <td className="px-4 py-4 text-[color:var(--text-muted)]">
                      {vendor.pocPhoneNumber ?? vendor.phone ?? '-'}
                    </td>
                    <td className="px-4 py-4 text-[color:var(--text-muted)]">
                      {vendor.gstNumber ?? '-'}
                    </td>
                    <td className="px-4 py-4 text-[color:var(--text-muted)]">
                      {vendor.currentCity ?? vendor.city ?? '-'}
                    </td>
                    <td className="px-4 py-4">
                      {vendor.vendorRating === null ? (
                        <span className="status-pill-neutral">-</span>
                      ) : (
                        <span className="status-pill-success">{formatVendorRating(vendor.vendorRating)}</span>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      {vendor.archivedAt ? (
                        <span className="status-pill-neutral">Archived</span>
                      ) : vendor.isActive ? (
                        <span className="status-pill-success">Active</span>
                      ) : (
                        <span className="status-pill-neutral">Inactive</span>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap gap-2">
                        {vendor.archivedAt ? (
                          <button
                            type="button"
                            onClick={() => {
                              restoreVendor(vendor.id);
                            }}
                            className="btn-primary !rounded-full !px-4 !py-2"
                          >
                            Restore
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                openEditDrawer(vendor);
                              }}
                              className="btn-secondary !rounded-full !px-4 !py-2"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                openArchiveModal(vendor);
                              }}
                              className="btn-accent !rounded-full !px-4 !py-2"
                            >
                              Archive
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {drawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close vendor drawer"
            className="app-drawer-backdrop"
            onClick={resetForm}
          />
          <aside className="fixed inset-y-0 right-0 z-50 w-full max-w-4xl overflow-y-auto border-r bg-white px-6 py-6 shadow-2xl sm:px-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Vendor master</p>
                <HeadingWithInfo
                  title={editingVendorId ? 'Update vendor' : 'Add vendor'}
                  description="Keep tenant vendor identity consistent and safe for downstream references."
                  titleClassName="text-3xl font-semibold tracking-tight text-slate-900"
                  infoLabel="Show vendor form information"
                />
              </div>
              <button type="button" onClick={resetForm} className="btn-secondary !px-4 !py-2">
                Close
              </button>
            </div>

            <div className="mt-8 space-y-5">
              <VendorSection
                title="Identity"
                description="Vendor ID and the core profile fields that uniquely identify the supplier."
              >
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <VendorField
                    label="Vendor ID"
                    required
                    value={form.vendorCode}
                    onChange={(value) => {
                      updateField('vendorCode', value);
                    }}
                    placeholder="Enter vendor ID"
                  />
                  <VendorField
                    label="Vendor Name"
                    required
                    value={form.vendorName}
                    onChange={(value) => {
                      updateField('vendorName', value);
                    }}
                    placeholder="Enter vendor name"
                  />
                  <VendorField
                    label="Established Year"
                    type="number"
                    min={1900}
                    max={new Date().getFullYear() + 1}
                    value={form.establishedYear}
                    onChange={(value) => {
                      updateField('establishedYear', value);
                    }}
                    placeholder="Enter year"
                  />
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <VendorField
                    label="Service Category"
                    value={form.serviceCategory}
                    onChange={(value) => {
                      updateField('serviceCategory', value);
                    }}
                    placeholder="Enter service category"
                  />
                  <VendorField
                    label="Sub category"
                    value={form.subCategory}
                    onChange={(value) => {
                      updateField('subCategory', value);
                    }}
                    placeholder="Enter sub category"
                  />
                </div>
              </VendorSection>

              <VendorSection
                title="Contacts"
                description="Capture the main people and contact numbers used to coordinate work."
              >
                <div className="grid gap-4 md:grid-cols-2">
                  <VendorField
                    label="Owner Name"
                    value={form.ownerName}
                    onChange={(value) => {
                      updateField('ownerName', value);
                    }}
                    placeholder="Enter owner name"
                  />
                  <VendorField
                    label="Owner Number"
                    value={form.ownerNumber}
                    onChange={(value) => {
                      updateField('ownerNumber', value);
                    }}
                    placeholder="Enter phone number"
                  />
                  <VendorField
                    label="Contact Person"
                    value={form.contactPerson}
                    onChange={(value) => {
                      updateField('contactPerson', value);
                    }}
                    placeholder="Enter contact person"
                  />
                  <VendorField
                    label="Email"
                    type="email"
                    value={form.email}
                    onChange={(value) => {
                      updateField('email', value);
                    }}
                    placeholder="name@company.com"
                  />
                  <VendorField
                    label="POC Phone number"
                    value={form.pocPhoneNumber}
                    onChange={(value) => {
                      updateField('pocPhoneNumber', value);
                    }}
                    placeholder="Enter phone number"
                  />
                  <VendorField
                    label="Introduced by"
                    value={form.introducedBy}
                    onChange={(value) => {
                      updateField('introducedBy', value);
                    }}
                    placeholder="Enter referrer"
                  />
                  <VendorField
                    label="Phone"
                    value={form.phone}
                    onChange={(value) => {
                      updateField('phone', value);
                    }}
                    placeholder="Enter phone number"
                  />
                </div>
              </VendorSection>

              <VendorSection
                title="Compliance and Banking"
                description="Store tax and bank details needed for purchase and payment workflows."
              >
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <VendorField
                    label="GST Number"
                    value={form.gstNumber}
                    onChange={(value) => {
                      updateField('gstNumber', value);
                    }}
                    placeholder="Enter GST number"
                  />
                  <VendorField
                    label="PAN"
                    value={form.pan}
                    onChange={(value) => {
                      updateField('pan', value);
                    }}
                    placeholder="Enter PAN"
                  />
                  <VendorField
                    label="TDS Percentage Applicable"
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    value={form.tdsPercentageApplicable}
                    onChange={(value) => {
                      updateField('tdsPercentageApplicable', value);
                    }}
                    placeholder="Enter percentage"
                  />
                  <VendorField
                    label="Bank Account No."
                    value={form.bankAccountNo}
                    onChange={(value) => {
                      updateField('bankAccountNo', value);
                    }}
                    placeholder="Enter bank account number"
                  />
                  <VendorField
                    label="Account Name"
                    value={form.accountName}
                    onChange={(value) => {
                      updateField('accountName', value);
                    }}
                    placeholder="Enter account name"
                  />
                  <VendorField
                    label="IFSC Code"
                    value={form.ifscCode}
                    onChange={(value) => {
                      updateField('ifscCode', value);
                    }}
                    placeholder="Enter IFSC code"
                  />
                </div>
              </VendorSection>

              <VendorSection
                title="Service and Commercials"
                description="Define how the vendor is used and billed in operational workflows."
              >
                <div className="grid gap-4 md:grid-cols-2">
                  <VendorTextareaField
                    label="Billing Address"
                    value={form.billingAddress}
                    onChange={(value) => {
                      updateField('billingAddress', value);
                    }}
                    placeholder="Enter billing address"
                  />
                  <VendorField
                    label="Current City"
                    value={form.currentCity}
                    onChange={(value) => {
                      updateField('currentCity', value);
                    }}
                    placeholder="Enter city"
                  />
                  <VendorField
                    label="Service location"
                    value={form.serviceLocation}
                    onChange={(value) => {
                      updateField('serviceLocation', value);
                    }}
                    placeholder="Enter service location"
                  />
                  <VendorField
                    label="Payment Terms"
                    value={form.paymentTerms}
                    onChange={(value) => {
                      updateField('paymentTerms', value);
                    }}
                    placeholder="Enter payment terms"
                  />
                  <VendorField
                    label="Rate Card Reference"
                    value={form.rateCardReference}
                    onChange={(value) => {
                      updateField('rateCardReference', value);
                    }}
                    placeholder="Enter rate card reference"
                  />
                  <VendorField
                    label="Vendor Rating"
                    type="number"
                    min={1}
                    max={5}
                    step="1"
                    value={form.vendorRating}
                    onChange={(value) => {
                      updateField('vendorRating', value);
                    }}
                    placeholder="Enter rating"
                  />
                  <VendorField
                    label="Website"
                    value={form.website}
                    onChange={(value) => {
                      updateField('website', value);
                    }}
                    placeholder="Enter website URL"
                  />
                  <VendorField
                    label="Tax ID"
                    value={form.taxId}
                    onChange={(value) => {
                      updateField('taxId', value);
                    }}
                    placeholder="Enter tax ID"
                  />
                  <VendorField
                    label="Address line 1"
                    value={form.addressLine1}
                    onChange={(value) => {
                      updateField('addressLine1', value);
                    }}
                    placeholder="Enter address line 1"
                  />
                  <VendorField
                    label="Address line 2"
                    value={form.addressLine2}
                    onChange={(value) => {
                      updateField('addressLine2', value);
                    }}
                    placeholder="Enter address line 2"
                  />
                  <VendorField
                    label="State"
                    value={form.state}
                    onChange={(value) => {
                      updateField('state', value);
                    }}
                    placeholder="Enter state"
                  />
                  <VendorField
                    label="Postal code"
                    value={form.postalCode}
                    onChange={(value) => {
                      updateField('postalCode', value);
                    }}
                    placeholder="Enter postal code"
                  />
                  <VendorField
                    label="Country"
                    value={form.country}
                    onChange={(value) => {
                      updateField('country', value);
                    }}
                    placeholder="Enter country"
                  />
                </div>
              </VendorSection>

              <VendorSection
                title="Notes"
                description="Keep optional remarks about the vendor relationship."
              >
                <VendorTextareaField
                  label="Remarks"
                  value={form.remarks}
                  onChange={(value) => {
                    updateField('remarks', value);
                  }}
                  placeholder="Enter remarks"
                />
              </VendorSection>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={submitVendor}
                  disabled={pending}
                  className="btn-primary"
                >
                  {pending ? 'Saving...' : editingVendorId ? 'Update vendor' : 'Create vendor'}
                </button>
                <button type="button" onClick={resetForm} className="btn-secondary">
                  Cancel
                </button>
              </div>
            </div>
          </aside>
        </>
      ) : null}

      <ConfirmModal
        open={Boolean(archiveTarget)}
        title="Archive vendor"
        message={
          archiveTarget ? (
            <>
              This will archive <strong className="text-slate-900">{archiveTarget.vendorName}</strong>.
              Archived vendors stay visible for history but will not appear in new selection lists.
            </>
          ) : (
            ''
          )
        }
        confirmLabel={pending ? 'Archiving...' : 'Archive vendor'}
        confirmButtonClassName="btn-primary"
        pending={pending}
        onConfirm={archiveVendor}
        onCancel={closeArchiveModal}
      />
    </div>
  );
}
