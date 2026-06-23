'use client';

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import {
  FormLabel,
  HeadingWithInfo,
  SectionCard,
  StatCard
} from '@/components/ui/workspace-primitives';
import { buildCsv, triggerCsvDownload } from '@/components/tenant/master-export-utils';

type Vendor = {
  id: string;
  tenantId: string;
  vendorName: string;
  vendorCode: string | null;
  contactPerson: string | null;
  email: string | null;
  phone: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null;
  taxId: string | null;
  website: string | null;
  notes: string | null;
  isActive: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  usageCount: number;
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

export function VendorMasterManager({ initialVendors = [] }: VendorMasterManagerProps) {
  const [vendors, setVendors] = useState<Vendor[]>(initialVendors);
  const [loaded, setLoaded] = useState(initialVendors.length > 0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingVendorId, setEditingVendorId] = useState<string | null>(null);
  const [vendorName, setVendorName] = useState('');
  const [vendorCode, setVendorCode] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [country, setCountry] = useState('');
  const [taxId, setTaxId] = useState('');
  const [website, setWebsite] = useState('');
  const [notes, setNotes] = useState('');
  const [search, setSearch] = useState('');
  const [archiveTarget, setArchiveTarget] = useState<Vendor | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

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
    setVendorName('');
    setVendorCode('');
    setContactPerson('');
    setEmail('');
    setPhone('');
    setAddressLine1('');
    setAddressLine2('');
    setCity('');
    setState('');
    setPostalCode('');
    setCountry('');
    setTaxId('');
    setWebsite('');
    setNotes('');
    setDrawerOpen(false);
  };

  const openCreateDrawer = () => {
    setStatusMessage(null);
    setError(null);
    resetForm();
    setDrawerOpen(true);
  };

  const openEditDrawer = (vendor: Vendor) => {
    setStatusMessage(null);
    setError(null);
    if (vendor.archivedAt) {
      setError('Archived vendors are read-only. Restore the vendor before editing.');
      return;
    }

    setEditingVendorId(vendor.id);
    setVendorName(vendor.vendorName);
    setVendorCode(vendor.vendorCode ?? '');
    setContactPerson(vendor.contactPerson ?? '');
    setEmail(vendor.email ?? '');
    setPhone(vendor.phone ?? '');
    setAddressLine1(vendor.addressLine1 ?? '');
    setAddressLine2(vendor.addressLine2 ?? '');
    setCity(vendor.city ?? '');
    setState(vendor.state ?? '');
    setPostalCode(vendor.postalCode ?? '');
    setCountry(vendor.country ?? '');
    setTaxId(vendor.taxId ?? '');
    setWebsite(vendor.website ?? '');
    setNotes(vendor.notes ?? '');
    setDrawerOpen(true);
  };

  const submitVendor = () => {
    const name = normalizeInput(vendorName);
    if (!name) {
      setError('Vendor name is required.');
      return;
    }

    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        const payload = {
          vendorName: name,
          vendorCode: normalizeInput(vendorCode) || null,
          contactPerson: normalizeInput(contactPerson) || null,
          email: normalizeInput(email) || null,
          phone: normalizeInput(phone) || null,
          addressLine1: normalizeInput(addressLine1) || null,
          addressLine2: normalizeInput(addressLine2) || null,
          city: normalizeInput(city) || null,
          state: normalizeInput(state) || null,
          postalCode: normalizeInput(postalCode) || null,
          country: normalizeInput(country) || null,
          taxId: normalizeInput(taxId) || null,
          website: normalizeInput(website) || null,
          notes: normalizeInput(notes) || null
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
        vendor.vendorName,
        vendor.vendorCode,
        vendor.contactPerson,
        vendor.email,
        vendor.phone,
        vendor.city,
        vendor.state,
        vendor.country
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
      ['Vendor', 'Vendor Code', 'Contact Person', 'Email', 'Phone', 'Usage Count', 'Status'],
      filteredVendors.map((vendor) => [
        vendor.vendorName,
        vendor.vendorCode ?? '',
        vendor.contactPerson ?? '',
        vendor.email ?? '',
        vendor.phone ?? '',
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

      <SectionCard
        title="Vendor master"
        description="Manage tenant-scoped vendor identity for asset records and future procurement workflows."
        descriptionDisplay="popover"
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={loadVendors} className="btn-secondary">
              Refresh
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
            placeholder="Search vendors by name, code, contact, phone, or location"
          />
          <div className="rounded-xl border border-[color:var(--border)] bg-white px-4 py-3 text-sm text-[color:var(--text-muted)]">
            Showing {filteredVendors.length} of {vendors.length}
          </div>
        </div>

        <div className="table-shell max-h-[400px] overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Vendor</th>
                <th className="px-4 py-3 font-semibold">Contact</th>
                <th className="px-4 py-3 font-semibold">Email / Phone</th>
                <th className="px-4 py-3 font-semibold">Usage</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredVendors.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-[color:var(--text-muted)]">
                    No vendors found.
                  </td>
                </tr>
              ) : (
                filteredVendors.map((vendor) => (
                  <tr key={vendor.id} className="border-t border-[color:var(--border)]">
                    <td className="px-4 py-4">
                      <div className="font-medium text-slate-900">{vendor.vendorName}</div>
                      <div className="mt-1 text-xs text-[color:var(--text-muted)]">
                        {vendor.vendorCode ?? 'No code'}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-[color:var(--text-muted)]">
                      {vendor.contactPerson ?? '—'}
                    </td>
                    <td className="px-4 py-4 text-[color:var(--text-muted)]">
                      <div>{vendor.email ?? '—'}</div>
                      <div>{vendor.phone ?? '—'}</div>
                    </td>
                    <td className="px-4 py-4 text-slate-700">{vendor.usageCount}</td>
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
          <aside className="fixed inset-y-0 right-0 z-50 w-full max-w-2xl overflow-y-auto border-r bg-white px-6 py-6 shadow-2xl sm:px-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Vendor master</p>
                <HeadingWithInfo
                  title={editingVendorId ? 'Update vendor' : 'Add vendor'}
                  description="Keep tenant vendor identity consistent and safe for downstream asset references."
                  titleClassName="text-3xl font-semibold tracking-tight text-slate-900"
                  infoLabel="Show vendor form information"
                />
              </div>
              <button type="button" onClick={resetForm} className="btn-secondary !px-4 !py-2">
                Close
              </button>
            </div>

            <div className="mt-8 space-y-5">
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Vendor name</FormLabel>
                  <input
                    value={vendorName}
                    onChange={(event) => {
                      setVendorName(event.target.value);
                    }}
                    className="control-input"
                    placeholder="Shagoon Seating Chairs"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Vendor code
                  <input
                    value={vendorCode}
                    onChange={(event) => {
                      setVendorCode(event.target.value);
                    }}
                    className="control-input"
                    placeholder="SHA-001"
                  />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Contact person
                  <input
                    value={contactPerson}
                    onChange={(event) => {
                      setContactPerson(event.target.value);
                    }}
                    className="control-input"
                    placeholder="Name"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Email
                  <input
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                    }}
                    className="control-input"
                    placeholder="vendor@example.com"
                  />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Phone
                  <input
                    value={phone}
                    onChange={(event) => {
                      setPhone(event.target.value);
                    }}
                    className="control-input"
                    placeholder="+91 90000 00000"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Tax ID
                  <input
                    value={taxId}
                    onChange={(event) => {
                      setTaxId(event.target.value);
                    }}
                    className="control-input"
                    placeholder="GST / PAN / VAT"
                  />
                </label>
              </div>

              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Address line 1
                <input
                  value={addressLine1}
                  onChange={(event) => {
                    setAddressLine1(event.target.value);
                  }}
                  className="control-input"
                  placeholder="Street address"
                />
              </label>

              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Address line 2
                <input
                  value={addressLine2}
                  onChange={(event) => {
                    setAddressLine2(event.target.value);
                  }}
                  className="control-input"
                  placeholder="Suite, floor, or landmark"
                />
              </label>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  City
                  <input
                    value={city}
                    onChange={(event) => {
                      setCity(event.target.value);
                    }}
                    className="control-input"
                    placeholder="Mumbai"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  State
                  <input
                    value={state}
                    onChange={(event) => {
                      setState(event.target.value);
                    }}
                    className="control-input"
                    placeholder="Maharashtra"
                  />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Postal code
                  <input
                    value={postalCode}
                    onChange={(event) => {
                      setPostalCode(event.target.value);
                    }}
                    className="control-input"
                    placeholder="400001"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Country
                  <input
                    value={country}
                    onChange={(event) => {
                      setCountry(event.target.value);
                    }}
                    className="control-input"
                    placeholder="India"
                  />
                </label>
              </div>

              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Website
                <input
                  value={website}
                  onChange={(event) => {
                    setWebsite(event.target.value);
                  }}
                  className="control-input"
                  placeholder="https://vendor.example.com"
                />
              </label>

              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Notes
                <textarea
                  value={notes}
                  onChange={(event) => {
                    setNotes(event.target.value);
                  }}
                  className="control-input min-h-24"
                  placeholder="Optional notes about the vendor."
                />
              </label>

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
