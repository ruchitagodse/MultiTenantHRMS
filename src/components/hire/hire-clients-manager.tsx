'use client';

import { type Dispatch, type SetStateAction, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { FormLabel, SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type ClientStatus = 'active' | 'inactive' | 'archived';
type ChildStatus = 'active' | 'inactive';

type HireClient = {
  id: string;
  name: string;
  code: string;
  status: ClientStatus;
  gstin: string | null;
  accountOwnerMembershipId: string | null;
  isInternalOrg: boolean;
  locations?: HireClientLocation[];
  contacts?: HireClientContact[];
  billingConfig?: HireClientBillingConfig | null;
  roundConfigs?: HireClientRoundConfig[];
  _count?: {
    locations: number;
    contacts: number;
    roundConfigs: number;
  };
};

type HireClientLocation = {
  id: string;
  label: string;
  address: string | null;
  cityId: string | null;
  status: ChildStatus;
};

type HireClientContact = {
  id: string;
  name: string;
  roleTitle: string | null;
  email: string | null;
  phone: string | null;
  isPrimary: boolean;
  status: ChildStatus;
};

type HireClientBillingConfig = {
  defaultCommercialModel: string;
  defaultRateBasis: string | null;
  defaultRateValue: number | string | null;
  paymentTermsDays: number;
  conversionDefaultEligible: boolean;
  conversionDefaultWindowBasis: string | null;
  conversionDefaultWindowDays: number | null;
  conversionDefaultFeeBasis: string | null;
  conversionDefaultFeeValue: number | string | null;
  replacementGuaranteeDays: number;
  overheadPercent: number | string | null;
  gstin: string | null;
};

type HireClientRoundConfig = {
  id: string;
  roleFamilyId: string | null;
  orderedRounds: unknown;
  status: ChildStatus;
};

type HireRoundTypeOption = {
  id: string;
  name: string;
};

type HireRoleFamilyOption = {
  id: string;
  code: string;
  roleFamily: string;
};

type MembershipOption = {
  id: string;
  user: { displayName: string | null; email: string };
};

type ClientReferenceData = {
  roundTypes: HireRoundTypeOption[];
  roleFamilies: HireRoleFamilyOption[];
  memberships: MembershipOption[];
};

type RoundConfigRow = {
  roundTypeId: string;
  conductor: 'internal' | 'client';
  isCustom: boolean;
  customLabel: string;
};

type LoadingAction = 'load' | 'save' | 'archive' | 'internal' | 'child' | null;
type DrawerMode = 'create' | 'edit' | 'detail';
type ClientDetailTab = 'overview' | 'locations' | 'contacts' | 'billing' | 'rounds';

const clientDetailTabs: Array<{ value: ClientDetailTab; label: string }> = [
  { value: 'overview', label: 'Overview' },
  { value: 'locations', label: 'Locations' },
  { value: 'contacts', label: 'Contacts' },
  { value: 'billing', label: 'Billing' },
  { value: 'rounds', label: 'Rounds' }
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const getRequestErrorMessage = (body: unknown): string => {
  if (!isRecord(body)) {
    return 'Request failed';
  }

  const error = body.error;
  if (isRecord(error) && typeof error.message === 'string') {
    return error.message;
  }

  if (typeof body.message === 'string') {
    return body.message;
  }

  return 'Request failed';
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    cache: init?.cache ?? 'no-store',
    ...init,
    credentials: 'include',
    headers
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(getRequestErrorMessage(data));
  }

  return data as T;
};

const emptyClientForm = {
  name: '',
  code: '',
  gstin: '',
  status: 'active' as ClientStatus,
  accountOwnerMembershipId: ''
};

const emptyLocationForm = {
  label: '',
  address: '',
  cityId: '',
  status: 'active' as ChildStatus
};

const emptyContactForm = {
  name: '',
  roleTitle: '',
  email: '',
  phone: '',
  isPrimary: false,
  status: 'active' as ChildStatus
};

const emptyClientFilters = {
  status: '',
  clientType: '',
  commercialModel: ''
};

const emptyBillingForm = {
  defaultCommercialModel: 'commission_placement',
  defaultRateBasis: '',
  defaultRateValue: '',
  paymentTermsDays: '30',
  conversionDefaultEligible: false,
  conversionDefaultWindowBasis: '',
  conversionDefaultWindowDays: '',
  conversionDefaultFeeBasis: '',
  conversionDefaultFeeValue: '',
  replacementGuaranteeDays: '90',
  overheadPercent: '',
  gstin: ''
};

const gstinPattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const contactEmailError = (email: string) =>
  email.trim() && !emailPattern.test(email.trim()) ? 'Enter a valid email address.' : null;

const contactPhoneError = (phone: string) => {
  const trimmedPhone = phone.trim();
  const digits = trimmedPhone.replace(/\D/g, '');
  return trimmedPhone && (!/^\+?[0-9][0-9\s()-]*$/.test(trimmedPhone) || digits.length < 7 || digits.length > 15)
    ? 'Enter a valid phone number.'
    : null;
};

const overheadPercentError = (value: string) => {
  if (!value.trim()) {
    return null;
  }
  const percentage = Number(value);
  return !Number.isFinite(percentage) || percentage < 0 || percentage > 100
    ? 'Overhead percent must be between 0 and 100.'
    : null;
};

const rateBasisOptions = [
  { value: '', label: 'Rate basis not set' },
  { value: 'percent_annual_ctc', label: '% of annual CTC' },
  { value: 'monthly_margin', label: 'Monthly margin' },
  { value: 'fixed_per_resource', label: 'Fixed per resource' },
  { value: 'flat', label: 'Flat fee' }
];

const commercialModelOptions = [
  { value: 'commission_placement', label: 'Commission placement' },
  { value: 'contract_margin', label: 'Contract margin' },
  { value: 'contract_plus_conversion', label: 'Contract plus conversion' },
  { value: 'management_fee', label: 'Management fee' },
  { value: 'none', label: 'None' }
];

const commercialModelRules: Record<
  string,
  {
    rateBasisValues: string[];
    rateValueLabel: string;
    rateValuePlaceholder: string;
    showRate: boolean;
    showReplacement: boolean;
    showOverhead: boolean;
    showConversion: boolean;
    hint: string;
  }
> = {
  none: {
    rateBasisValues: [''],
    rateValueLabel: 'Rate value',
    rateValuePlaceholder: 'Not applicable',
    showRate: false,
    showReplacement: false,
    showOverhead: false,
    showConversion: false,
    hint: 'Use for internal hiring where there is no client billing.'
  },
  commission_placement: {
    rateBasisValues: ['percent_annual_ctc', 'flat'],
    rateValueLabel: 'Placement fee value',
    rateValuePlaceholder: 'Example: 8.33 for %, or 50000 flat',
    showRate: true,
    showReplacement: true,
    showOverhead: false,
    showConversion: false,
    hint: 'Candidate joins client payroll. Billing is usually a one-time placement fee.'
  },
  contract_margin: {
    rateBasisValues: ['monthly_margin', 'fixed_per_resource'],
    rateValueLabel: 'Monthly margin value',
    rateValuePlaceholder: 'Example: 25000',
    showRate: true,
    showReplacement: false,
    showOverhead: true,
    showConversion: false,
    hint: 'Candidate works at client while payroll stays with agency/us. Billing is recurring margin.'
  },
  contract_plus_conversion: {
    rateBasisValues: ['monthly_margin', 'fixed_per_resource'],
    rateValueLabel: 'Contract margin value',
    rateValuePlaceholder: 'Example: 25000',
    showRate: true,
    showReplacement: true,
    showOverhead: true,
    showConversion: true,
    hint: 'Starts as contract staffing and can later convert to client payroll with conversion fee.'
  },
  management_fee: {
    rateBasisValues: ['flat', 'fixed_per_resource'],
    rateValueLabel: 'Management fee value',
    rateValuePlaceholder: 'Example: 45000',
    showRate: true,
    showReplacement: false,
    showOverhead: true,
    showConversion: false,
    hint: 'Use when resources are managed for client/service work and billed as a management fee.'
  }
};

const getCommercialModelRules = (model: string) =>
  commercialModelRules[model] ?? commercialModelRules.commission_placement;

const getRateBasisOptionsForModel = (model: string) => {
  const allowedValues = new Set(getCommercialModelRules(model).rateBasisValues);
  return rateBasisOptions.filter((option) => allowedValues.has(option.value));
};

const labelFromOptions = (options: Array<{ value: string; label: string }>, value: string | null | undefined) =>
  options.find((option) => option.value === value)?.label ?? value?.replace(/_/g, ' ') ?? '-';

const commercialModelLabel = (value: string | null | undefined) =>
  labelFromOptions(commercialModelOptions, value);

const clientTypeLabel = (client: Pick<HireClient, 'isInternalOrg'>) =>
  client.isInternalOrg ? 'Internal organization' : 'External client';

const statusLabel = (value: string) => value.replace(/_/g, ' ');

const conversionWindowOptions = [
  { value: '', label: 'Window basis not set' },
  { value: 'joining_date', label: 'From joining date' },
  { value: 'contract_start', label: 'From contract start' },
  { value: 'offer_acceptance', label: 'From offer acceptance' }
];

const conversionFeeBasisOptions = [
  { value: '', label: 'Fee basis not set' },
  { value: 'percent_annual_ctc', label: '% of annual CTC' },
  { value: 'flat', label: 'Flat fee' }
];

const emptyRoundConfigForm = {
  roleFamilyId: '',
  status: 'active' as ChildStatus
};

const emptyRoundRow = (): RoundConfigRow => ({
  roundTypeId: '',
  conductor: 'internal',
  isCustom: false,
  customLabel: ''
});

const isRoundConfigRow = (value: unknown): value is RoundConfigRow =>
  isRecord(value) &&
  typeof value.roundTypeId === 'string' &&
  (value.conductor === 'internal' || value.conductor === 'client');

const parseRoundRows = (value: unknown): RoundConfigRow[] => {
  if (!Array.isArray(value)) {
    return [emptyRoundRow()];
  }

  const rows = value.filter(isRoundConfigRow).map((row) => ({
    roundTypeId: row.roundTypeId,
    conductor: row.conductor,
    isCustom: row.isCustom,
    customLabel: typeof row.customLabel === 'string' ? row.customLabel : ''
  }));

  return rows.length > 0 ? rows : [emptyRoundRow()];
};

const normalizeBillingFormForModel = (
  form: typeof emptyBillingForm,
  commercialModel = form.defaultCommercialModel
): typeof emptyBillingForm => {
  const rules = getCommercialModelRules(commercialModel);
  const rateBasis = rules.rateBasisValues.includes(form.defaultRateBasis)
    ? form.defaultRateBasis
    : rules.rateBasisValues[0] ?? '';

  return {
    ...form,
    defaultCommercialModel: commercialModel,
    defaultRateBasis: rules.showRate ? rateBasis : '',
    defaultRateValue: rules.showRate ? form.defaultRateValue : '',
    replacementGuaranteeDays: rules.showReplacement ? form.replacementGuaranteeDays : '0',
    overheadPercent: rules.showOverhead ? form.overheadPercent : '',
    conversionDefaultEligible: rules.showConversion ? form.conversionDefaultEligible : false,
    conversionDefaultWindowBasis: rules.showConversion ? form.conversionDefaultWindowBasis : '',
    conversionDefaultWindowDays: rules.showConversion ? form.conversionDefaultWindowDays : '',
    conversionDefaultFeeBasis: rules.showConversion ? form.conversionDefaultFeeBasis : '',
    conversionDefaultFeeValue: rules.showConversion ? form.conversionDefaultFeeValue : ''
  };
};

const InlineSpinner = () => (
  <span
    aria-hidden="true"
    className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent"
  />
);

export function HireClientsManager() {
  const [clients, setClients] = useState<HireClient[]>([]);
  const [selectedClient, setSelectedClient] = useState<HireClient | null>(null);
  const [drawerMode, setDrawerMode] = useState<DrawerMode>('create');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [search, setSearch] = useState('');
  const [clientFilters, setClientFilters] = useState(emptyClientFilters);
  const [clientForm, setClientForm] = useState(emptyClientForm);
  const [locationForm, setLocationForm] = useState(emptyLocationForm);
  const [contactForm, setContactForm] = useState(emptyContactForm);
  const [locationEdits, setLocationEdits] = useState<Record<string, typeof emptyLocationForm>>({});
  const [contactEdits, setContactEdits] = useState<Record<string, typeof emptyContactForm>>({});
  const [billingForm, setBillingForm] = useState(emptyBillingForm);
  const [roundConfigForm, setRoundConfigForm] = useState(emptyRoundConfigForm);
  const [roundRows, setRoundRows] = useState<RoundConfigRow[]>([emptyRoundRow()]);
  const [referenceData, setReferenceData] = useState<ClientReferenceData>({
    roundTypes: [],
    roleFamilies: [],
    memberships: []
  });
  const [archiveTarget, setArchiveTarget] = useState<HireClient | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingAction, setLoadingAction] = useState<LoadingAction>(null);
  const savingClientRef = useRef(false);
  const [, startTransition] = useTransition();

  const activeCount = clients.filter((client) => client.status === 'active').length;
  const archivedCount = clients.filter((client) => client.status === 'archived').length;
  const externalCount = clients.filter((client) => !client.isInternalOrg).length;

  const loadClients = (showSpinner = true) => {
    if (showSpinner) {
      setLoadingAction('load');
    }
    setError(null);

    startTransition(async () => {
      try {
        const params = new URLSearchParams();
        if (includeArchived) {
          params.set('includeArchived', 'true');
        }
        if (search.trim()) {
          params.set('search', search.trim());
        }
        const response = await requestJson<{ clients: HireClient[] }>(
          `/api/v1/hire/clients${params.size ? `?${params.toString()}` : ''}`
        );
        setClients(response.clients);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load clients');
      } finally {
        if (showSpinner) {
          setLoadingAction(null);
        }
      }
    });
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const query = params.get('search');
      if (query) {
        setSearch(query);
      }
    }
  }, []);

  useEffect(() => {
    loadClients(true);
  }, [includeArchived, search]);

  useEffect(() => {
    startTransition(async () => {
      try {
        const response = await requestJson<ClientReferenceData>('/api/v1/hire/clients/reference-data');
        setReferenceData(response);
      } catch {
        setReferenceData({ roundTypes: [], roleFamilies: [], memberships: [] });
      }
    });
  }, []);

  const resetForms = () => {
    setClientForm(emptyClientForm);
    setLocationForm(emptyLocationForm);
    setContactForm(emptyContactForm);
    setLocationEdits({});
    setContactEdits({});
    setBillingForm(emptyBillingForm);
    setRoundConfigForm(emptyRoundConfigForm);
    setRoundRows([emptyRoundRow()]);
  };

  const openCreate = () => {
    setSelectedClient(null);
    setDrawerMode('create');
    resetForms();
    setError(null);
    setStatusMessage(null);
    setDrawerOpen(true);
  };

  const openEdit = (client: HireClient) => {
    setSelectedClient(client);
    setDrawerMode('edit');
    setClientForm({
      name: client.name,
      code: client.code,
      gstin: client.gstin ?? '',
      status: client.status,
      accountOwnerMembershipId: client.accountOwnerMembershipId ?? ''
    });
    setError(null);
    setStatusMessage(null);
    setDrawerOpen(true);
  };

  const openDetail = (client: HireClient) => {
    setLoadingAction('load');
    setError(null);

    startTransition(async () => {
      try {
        const response = await requestJson<{ client: HireClient }>(
          `/api/v1/hire/clients/${client.id}`
        );
        setSelectedClient(response.client);
        setDrawerMode('detail');
        resetForms();
        setLocationEdits(
          Object.fromEntries(
            (response.client.locations ?? []).map((location) => [
              location.id,
              {
                label: location.label,
                address: location.address ?? '',
                cityId: location.cityId ?? '',
                status: location.status
              }
            ])
          )
        );
        setContactEdits(
          Object.fromEntries(
            (response.client.contacts ?? []).map((contact) => [
              contact.id,
              {
                name: contact.name,
                roleTitle: contact.roleTitle ?? '',
                email: contact.email ?? '',
                phone: contact.phone ?? '',
                isPrimary: contact.isPrimary,
                status: contact.status
              }
            ])
          )
        );
        if (response.client.billingConfig) {
          const billing = response.client.billingConfig;
          setBillingForm(normalizeBillingFormForModel({
            defaultCommercialModel: billing.defaultCommercialModel,
            defaultRateBasis: billing.defaultRateBasis ?? '',
            defaultRateValue: billing.defaultRateValue === null ? '' : String(billing.defaultRateValue),
            paymentTermsDays: String(billing.paymentTermsDays),
            conversionDefaultEligible: billing.conversionDefaultEligible,
            conversionDefaultWindowBasis: billing.conversionDefaultWindowBasis ?? '',
            conversionDefaultWindowDays:
              billing.conversionDefaultWindowDays === null
                ? ''
                : String(billing.conversionDefaultWindowDays),
            conversionDefaultFeeBasis: billing.conversionDefaultFeeBasis ?? '',
            conversionDefaultFeeValue:
              billing.conversionDefaultFeeValue === null
                ? ''
                : String(billing.conversionDefaultFeeValue),
            replacementGuaranteeDays: String(billing.replacementGuaranteeDays),
            overheadPercent:
              billing.overheadPercent === null ? '' : String(billing.overheadPercent),
            gstin: billing.gstin ?? ''
          }));
        }
        const firstRoundConfig = response.client.roundConfigs?.[0];
        if (firstRoundConfig) {
          setRoundConfigForm({
            roleFamilyId: firstRoundConfig.roleFamilyId ?? '',
            status: firstRoundConfig.status
          });
          setRoundRows(parseRoundRows(firstRoundConfig.orderedRounds));
        }
        setDrawerOpen(true);
      } catch (detailError) {
        setError(detailError instanceof Error ? detailError.message : 'Unable to load client');
      } finally {
        setLoadingAction(null);
      }
    });
  };

  const closeDrawer = () => {
    if (loadingAction === 'save' || loadingAction === 'child') {
      return;
    }
    setDrawerOpen(false);
    setSelectedClient(null);
    setStatusMessage(null);
    setError(null);
    resetForms();
  };

  const saveClient = () => {
    if (savingClientRef.current) {
      return;
    }
    savingClientRef.current = true;
    setLoadingAction('save');
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        const payload = {
          ...clientForm,
          gstin: clientForm.gstin || null,
          accountOwnerMembershipId: clientForm.accountOwnerMembershipId || null
        };
        if (drawerMode === 'edit' && selectedClient) {
          await requestJson<{ client: HireClient }>(`/api/v1/hire/clients/${selectedClient.id}`, {
            method: 'PATCH',
            body: JSON.stringify(payload)
          });
          setStatusMessage('Client updated.');
        } else {
          const response = await requestJson<{ client: HireClient }>('/api/v1/hire/clients', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          setSelectedClient(response.client);
          setDrawerMode('edit');
          setStatusMessage('Client created. You can now update its details.');
        }
        loadClients(false);
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save client');
      } finally {
        savingClientRef.current = false;
        setLoadingAction(null);
      }
    });
  };

  const ensureInternal = () => {
    setLoadingAction('internal');
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        const response = await requestJson<{ created: boolean }>('/api/v1/hire/clients/internal-org', {
          method: 'POST',
          body: JSON.stringify({})
        });
        setStatusMessage(
          response.created ? 'Internal organization client created.' : 'Internal organization client already exists.'
        );
        loadClients(false);
      } catch (internalError) {
        setError(
          internalError instanceof Error ? internalError.message : 'Unable to ensure internal client'
        );
      } finally {
        setLoadingAction(null);
      }
    });
  };

  const archiveClient = () => {
    if (!archiveTarget) {
      return;
    }
    const target = archiveTarget;
    setArchiveTarget(null);
    setLoadingAction('archive');
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        await requestJson<{ client: HireClient }>(`/api/v1/hire/clients/${target.id}`, {
          method: 'DELETE'
        });
        setStatusMessage('Client archived.');
        setDrawerOpen(false);
        setSelectedClient(null);
        resetForms();
        loadClients(false);
      } catch (archiveError) {
        setError(archiveError instanceof Error ? archiveError.message : 'Unable to archive client');
      } finally {
        setLoadingAction(null);
      }
    });
  };

  const refreshSelectedClient = () => {
    if (selectedClient) {
      openDetail(selectedClient);
    }
  };

  const addLocation = () => {
    if (!selectedClient) {
      return;
    }
    setLoadingAction('child');
    setError(null);

    startTransition(async () => {
      try {
        await requestJson<{ location: HireClientLocation }>(
          `/api/v1/hire/clients/${selectedClient.id}/locations`,
          {
            method: 'POST',
            body: JSON.stringify({
              ...locationForm,
              cityId: locationForm.cityId || null,
              address: locationForm.address || null
            })
          }
        );
        setLocationForm(emptyLocationForm);
        refreshSelectedClient();
      } catch (locationError) {
        setError(locationError instanceof Error ? locationError.message : 'Unable to add location');
      } finally {
        setLoadingAction(null);
      }
    });
  };

  const updateLocation = (locationId: string, statusOverride?: ChildStatus) => {
    if (!selectedClient) {
      return;
    }
    const form = locationEdits[locationId];
    if (!form) {
      return;
    }
    setLoadingAction('child');
    setError(null);

    startTransition(async () => {
      try {
        await requestJson<{ location: HireClientLocation }>(
          `/api/v1/hire/clients/${selectedClient.id}/locations/${locationId}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              ...form,
              status: statusOverride ?? form.status,
              cityId: form.cityId || null,
              address: form.address || null
            })
          }
        );
        setStatusMessage(statusOverride === 'inactive' ? 'Location removed.' : 'Location updated.');
        refreshSelectedClient();
      } catch (locationError) {
        setError(locationError instanceof Error ? locationError.message : 'Unable to update location');
      } finally {
        setLoadingAction(null);
      }
    });
  };

  const addContact = () => {
    if (!selectedClient || !contactForm.name.trim() || contactEmailError(contactForm.email) || contactPhoneError(contactForm.phone)) {
      return;
    }
    setLoadingAction('child');
    setError(null);

    startTransition(async () => {
      try {
        await requestJson<{ contact: HireClientContact }>(
          `/api/v1/hire/clients/${selectedClient.id}/contacts`,
          {
            method: 'POST',
            body: JSON.stringify({
              ...contactForm,
              roleTitle: contactForm.roleTitle || null,
              email: contactForm.email || null,
              phone: contactForm.phone || null
            })
          }
        );
        setContactForm(emptyContactForm);
        refreshSelectedClient();
      } catch (contactError) {
        setError(contactError instanceof Error ? contactError.message : 'Unable to add contact');
      } finally {
        setLoadingAction(null);
      }
    });
  };

  const updateContact = (contactId: string, statusOverride?: ChildStatus) => {
    if (!selectedClient) {
      return;
    }
    const form = contactEdits[contactId];
    if (!form || !form.name.trim() || contactEmailError(form.email) || contactPhoneError(form.phone)) {
      return;
    }
    setLoadingAction('child');
    setError(null);

    startTransition(async () => {
      try {
        await requestJson<{ contact: HireClientContact }>(
          `/api/v1/hire/clients/${selectedClient.id}/contacts/${contactId}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              ...form,
              status: statusOverride ?? form.status,
              roleTitle: form.roleTitle || null,
              email: form.email || null,
              phone: form.phone || null
            })
          }
        );
        setStatusMessage(statusOverride === 'inactive' ? 'Contact removed.' : 'Contact updated.');
        refreshSelectedClient();
      } catch (contactError) {
        setError(contactError instanceof Error ? contactError.message : 'Unable to update contact');
      } finally {
        setLoadingAction(null);
      }
    });
  };

  const saveBillingConfig = () => {
    if (!selectedClient) {
      return;
    }
    const normalizedBillingForm = normalizeBillingFormForModel(billingForm);
    if (
      (normalizedBillingForm.gstin && !gstinPattern.test(normalizedBillingForm.gstin)) ||
      overheadPercentError(normalizedBillingForm.overheadPercent)
    ) {
      return;
    }
    setLoadingAction('child');
    setError(null);

    startTransition(async () => {
      try {
        await requestJson<{ billingConfig: HireClientBillingConfig }>(
          `/api/v1/hire/clients/${selectedClient.id}/billing-config`,
          {
            method: 'PUT',
            body: JSON.stringify({
              ...normalizedBillingForm,
              defaultRateValue: normalizedBillingForm.defaultRateValue || null,
              conversionDefaultWindowDays: normalizedBillingForm.conversionDefaultWindowDays || null,
              conversionDefaultFeeValue: normalizedBillingForm.conversionDefaultFeeValue || null,
              overheadPercent: normalizedBillingForm.overheadPercent || null,
              defaultRateBasis: normalizedBillingForm.defaultRateBasis || null,
              conversionDefaultWindowBasis: normalizedBillingForm.conversionDefaultWindowBasis || null,
              conversionDefaultFeeBasis: normalizedBillingForm.conversionDefaultFeeBasis || null,
              gstin: normalizedBillingForm.gstin || null
            })
          }
        );
        setStatusMessage('Billing config saved.');
        refreshSelectedClient();
      } catch (billingError) {
        setError(billingError instanceof Error ? billingError.message : 'Unable to save billing config');
      } finally {
        setLoadingAction(null);
      }
    });
  };

  const saveRoundConfig = () => {
    if (!selectedClient) {
      return;
    }
    setLoadingAction('child');
    setError(null);

    startTransition(async () => {
      try {
        await requestJson<{ roundConfig: HireClientRoundConfig }>(
          `/api/v1/hire/clients/${selectedClient.id}/round-configs`,
          {
            method: 'PUT',
            body: JSON.stringify({
              roleFamilyId: roundConfigForm.roleFamilyId || null,
              status: roundConfigForm.status,
              orderedRounds: roundRows
                .filter((row) => row.roundTypeId)
                .map((row) => ({
                  roundTypeId: row.roundTypeId,
                  conductor: row.conductor,
                  isCustom: row.isCustom,
                  customLabel: row.customLabel || null
                }))
            })
          }
        );
        setRoundConfigForm(emptyRoundConfigForm);
        setRoundRows([emptyRoundRow()]);
        setStatusMessage('Round config saved.');
        refreshSelectedClient();
      } catch (roundError) {
        setError(roundError instanceof Error ? roundError.message : 'Unable to save round config');
      } finally {
        setLoadingAction(null);
      }
    });
  };

  const clientRows = useMemo(
    () =>
      clients.filter((client) => {
        const commercialModel = client.billingConfig?.defaultCommercialModel ?? '';
        return (
          (!clientFilters.status || client.status === clientFilters.status) &&
          (!clientFilters.clientType ||
            (clientFilters.clientType === 'internal' ? client.isInternalOrg : !client.isInternalOrg)) &&
          (!clientFilters.commercialModel || commercialModel === clientFilters.commercialModel)
        );
      }),
    [clientFilters, clients]
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-3">
        <StatCard label="External clients" value={externalCount} hint="Client accounts available for external hiring." tone="brand" />
        <StatCard label="Active" value={activeCount} hint="Clients currently selectable in Hire workflows." tone="success" />
        <StatCard label="Archived" value={archivedCount} hint="Retained for history and reports." tone="neutral" />
      </div>

      <SectionCard
        title="Client accounts"
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => { loadClients(true); }} disabled={Boolean(loadingAction)} className="btn-secondary inline-flex items-center gap-2">
              {loadingAction === 'load' ? <InlineSpinner /> : null}
              Refresh
            </button>
            <button type="button" onClick={ensureInternal} disabled={Boolean(loadingAction)} className="btn-secondary inline-flex items-center gap-2">
              {loadingAction === 'internal' ? <InlineSpinner /> : null}
              Ensure internal org
            </button>
            <button type="button" onClick={openCreate} disabled={Boolean(loadingAction)} className="btn-primary">
              Add client
            </button>
          </div>
        }
      >
        <div className="filter-bar mb-5">
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
            className="control-input min-w-[14rem]"
            placeholder="Search name or code"
          />
          <select
            value={clientFilters.clientType}
            onChange={(event) => { setClientFilters({ ...clientFilters, clientType: event.target.value }); }}
            className="control-input min-w-[12rem]"
          >
            <option value="">All client types</option>
            <option value="external">External clients</option>
            <option value="internal">Internal organization</option>
          </select>
          <select
            value={clientFilters.commercialModel}
            onChange={(event) => { setClientFilters({ ...clientFilters, commercialModel: event.target.value }); }}
            className="control-input min-w-[13rem]"
          >
            <option value="">All commercial models</option>
            {commercialModelOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
          <select
            value={clientFilters.status}
            onChange={(event) => { setClientFilters({ ...clientFilters, status: event.target.value }); }}
            className="control-input min-w-[10rem]"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="archived">Archived</option>
          </select>
          <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(event) => {
                setIncludeArchived(event.target.checked);
              }}
              className="h-4 w-4 rounded border-[color:var(--border)]"
            />
            Include archived
          </label>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setClientFilters(emptyClientFilters);
            }}
            className="btn-secondary lg:col-start-4"
          >
            Reset
          </button>
        </div>

        <div className="table-shell mt-5 overflow-x-auto">
          <div className="table-grid-header lg:grid-cols-[minmax(0,1.2fr)_0.8fr_1fr_0.7fr_7rem]">
            <span>Client</span>
            <span>Type</span>
            <span>Commercial</span>
            <span>Status</span>
            <span>Action</span>
          </div>
          {clientRows.length === 0 ? (
            <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
              {clients.length === 0 ? 'No clients found.' : 'No clients match the current filters.'}
            </div>
          ) : (
            clientRows.map((client) => (
              <div key={client.id} className="table-grid-row items-start lg:grid-cols-[minmax(0,1.2fr)_0.8fr_1fr_0.7fr_7rem]">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{client.name}</p>
                  <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                    {client.code}{client.isInternalOrg ? ' / internal org' : client.gstin ? ` / GSTIN ${client.gstin}` : ''}
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    {(client._count?.locations ?? 0)} locations / {(client._count?.contacts ?? 0)} contacts / {(client._count?.roundConfigs ?? 0)} round configs
                  </p>
                </div>
                <p className="text-sm font-medium text-slate-800">{clientTypeLabel(client)}</p>
                <div className="text-sm text-slate-700">
                  <p className="font-semibold text-slate-900">{commercialModelLabel(client.billingConfig?.defaultCommercialModel)}</p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                    {labelFromOptions(rateBasisOptions, client.billingConfig?.defaultRateBasis)}
                  </p>
                </div>
                <div>
                  <span className={client.status === 'active' ? 'status-pill-success' : 'status-pill-neutral'}>
                    {statusLabel(client.status)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => { openDetail(client); }} disabled={Boolean(loadingAction)} className="btn-secondary !px-4 !py-2">
                    View
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </SectionCard>

      <ConfirmModal
        open={Boolean(archiveTarget)}
        title="Archive client"
        message="This client will be hidden from normal Hire selections but retained for history."
        confirmLabel={loadingAction === 'archive' ? 'Archiving...' : 'Archive client'}
        confirmButtonClassName="btn-accent"
        pending={loadingAction === 'archive'}
        onConfirm={archiveClient}
        onCancel={() => { setArchiveTarget(null); }}
      />

      {drawerOpen ? (
        <>
          <button type="button" aria-label="Close client drawer" className="app-drawer-backdrop" onClick={closeDrawer} />
          <aside className="app-drawer-panel max-w-4xl">
            {drawerMode === 'detail' && selectedClient ? (
              <ClientDetailDrawer
                client={selectedClient}
                loading={loadingAction === 'child'}
                locationForm={locationForm}
                contactForm={contactForm}
                locationEdits={locationEdits}
                contactEdits={contactEdits}
                billingForm={billingForm}
                roundConfigForm={roundConfigForm}
                roundRows={roundRows}
                referenceData={referenceData}
                setLocationForm={setLocationForm}
                setContactForm={setContactForm}
                setLocationEdits={setLocationEdits}
                setContactEdits={setContactEdits}
                setBillingForm={setBillingForm}
                setRoundConfigForm={setRoundConfigForm}
                setRoundRows={setRoundRows}
                onClose={closeDrawer}
                onAddLocation={addLocation}
                onAddContact={addContact}
                onUpdateLocation={updateLocation}
                onUpdateContact={updateContact}
                onSaveBilling={saveBillingConfig}
                onSaveRoundConfig={saveRoundConfig}
                onEdit={() => { openEdit(selectedClient); }}
                onArchive={() => { setArchiveTarget(selectedClient); }}
                statusMessage={statusMessage}
                error={error}
              />
            ) : (
              <ClientFormDrawer
                mode={drawerMode}
                form={clientForm}
                memberships={referenceData.memberships}
                loading={loadingAction === 'save'}
                onFormChange={setClientForm}
                onClose={closeDrawer}
                onSave={saveClient}
                statusMessage={statusMessage}
                error={error}
              />
            )}
          </aside>
        </>
      ) : null}
    </div>
  );
}

function ClientFormDrawer({
  mode,
  form,
  memberships,
  loading,
  onFormChange,
  onClose,
  onSave,
  statusMessage,
  error
}: {
  mode: DrawerMode;
  form: typeof emptyClientForm;
  memberships: MembershipOption[];
  loading: boolean;
  onFormChange: (form: typeof emptyClientForm) => void;
  onClose: () => void;
  onSave: () => void;
  statusMessage: string | null;
  error: string | null;
}) {
  const nameError = form.name.trim() ? null : 'Client name is required.';
  const codeError = form.code.trim() ? null : 'Client code is required.';
  const gstinError = form.gstin && !gstinPattern.test(form.gstin)
    ? 'GSTIN must be a valid 15-character GSTIN.'
    : null;
  const canSave = !loading && !nameError && !codeError && !gstinError;
  const [touched, setTouched] = useState({ name: false, code: false, gstin: false });

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="section-label">Client</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
            {mode === 'edit' ? 'Edit client' : 'Add client'}
          </h2>
        </div>
        <button type="button" onClick={onClose} disabled={loading} className="btn-secondary !px-4 !py-2">
          Close
        </button>
      </div>
      {statusMessage ? <p className="feedback-success mt-5">{statusMessage}</p> : null}
      {error ? <p className="feedback-error mt-5">{error}</p> : null}
      <div className="mt-8 space-y-5">
        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
          <FormLabel required>Client name</FormLabel>
          <input value={form.name} onBlur={() => { setTouched((current) => ({ ...current, name: true })); }} onChange={(event) => { onFormChange({ ...form, name: event.target.value }); }} aria-invalid={touched.name && Boolean(nameError)} className="control-input" />
          {touched.name && nameError ? <span className="text-xs font-semibold text-red-600">{nameError}</span> : null}
        </label>
        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
          <FormLabel required>Client code</FormLabel>
          <input value={form.code} onBlur={() => { setTouched((current) => ({ ...current, code: true })); }} onChange={(event) => { onFormChange({ ...form, code: event.target.value }); }} aria-invalid={touched.code && Boolean(codeError)} className="control-input" />
          {touched.code && codeError ? <span className="text-xs font-semibold text-red-600">{codeError}</span> : <span className="text-xs text-slate-500">Use a short unique code, for example FLOW-CONV.</span>}
        </label>
        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
          GSTIN
          <input value={form.gstin} maxLength={15} onBlur={() => { setTouched((current) => ({ ...current, gstin: true })); }} onChange={(event) => { onFormChange({ ...form, gstin: event.target.value.toUpperCase() }); }} aria-invalid={touched.gstin && Boolean(gstinError)} className="control-input" />
          {touched.gstin && gstinError ? <span className="text-xs font-semibold text-red-600">{gstinError}</span> : null}
        </label>
        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
          Status
          <select value={form.status} onChange={(event) => { onFormChange({ ...form, status: event.target.value as ClientStatus }); }} className="control-input">
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="archived">Archived</option>
          </select>
        </label>
        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
          Account owner
          <select value={form.accountOwnerMembershipId} onChange={(event) => { onFormChange({ ...form, accountOwnerMembershipId: event.target.value }); }} className="control-input">
            <option value="">Unassigned</option>
            {memberships.map((membership) => (
              <option key={membership.id} value={membership.id}>
                {membership.user.displayName || membership.user.email}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={onSave} disabled={!canSave} className="btn-primary inline-flex items-center gap-2">
            {loading ? <InlineSpinner /> : null}
            {loading ? 'Saving...' : mode === 'edit' ? 'Update client' : 'Create client'}
          </button>
          <button type="button" onClick={onClose} disabled={loading} className="btn-secondary">
            Cancel
          </button>
        </div>
      </div>
    </>
  );
}

function ClientDetailDrawer({
  client,
  loading,
  locationForm,
  contactForm,
  locationEdits,
  contactEdits,
  billingForm,
  roundConfigForm,
  roundRows,
  referenceData,
  setLocationForm,
  setContactForm,
  setLocationEdits,
  setContactEdits,
  setBillingForm,
  setRoundConfigForm,
  setRoundRows,
  onClose,
  onAddLocation,
  onAddContact,
  onUpdateLocation,
  onUpdateContact,
  onSaveBilling,
  onSaveRoundConfig,
  onEdit,
  onArchive,
  statusMessage,
  error
}: {
  client: HireClient;
  loading: boolean;
  locationForm: typeof emptyLocationForm;
  contactForm: typeof emptyContactForm;
  locationEdits: Record<string, typeof emptyLocationForm>;
  contactEdits: Record<string, typeof emptyContactForm>;
  billingForm: typeof emptyBillingForm;
  roundConfigForm: typeof emptyRoundConfigForm;
  roundRows: RoundConfigRow[];
  referenceData: ClientReferenceData;
  setLocationForm: (form: typeof emptyLocationForm) => void;
  setContactForm: (form: typeof emptyContactForm) => void;
  setLocationEdits: (forms: Record<string, typeof emptyLocationForm>) => void;
  setContactEdits: (forms: Record<string, typeof emptyContactForm>) => void;
  setBillingForm: Dispatch<SetStateAction<typeof emptyBillingForm>>;
  setRoundConfigForm: (form: typeof emptyRoundConfigForm) => void;
  setRoundRows: (rows: RoundConfigRow[]) => void;
  onClose: () => void;
  onAddLocation: () => void;
  onAddContact: () => void;
  onUpdateLocation: (locationId: string, statusOverride?: ChildStatus) => void;
  onUpdateContact: (contactId: string, statusOverride?: ChildStatus) => void;
  onSaveBilling: () => void;
  onSaveRoundConfig: () => void;
  onEdit: () => void;
  onArchive: () => void;
  statusMessage: string | null;
  error: string | null;
}) {
  const [activeTab, setActiveTab] = useState<ClientDetailTab>('overview');
  const [isEditingBilling, setIsEditingBilling] = useState(false);
  const [locationLabelTouched, setLocationLabelTouched] = useState(false);
  const [contactNameTouched, setContactNameTouched] = useState(false);
  const [contactEmailTouched, setContactEmailTouched] = useState(false);
  const [contactPhoneTouched, setContactPhoneTouched] = useState(false);
  const [contactEditTouched, setContactEditTouched] = useState<Record<string, { name?: boolean; email?: boolean; phone?: boolean }>>({});
  const [billingGstinTouched, setBillingGstinTouched] = useState(false);
  const [billingOverheadTouched, setBillingOverheadTouched] = useState(false);
  const [prevClientId, setPrevClientId] = useState(client.id);

  if (client.id !== prevClientId) {
    setPrevClientId(client.id);
    setIsEditingBilling(false);
    setLocationLabelTouched(false);
    setContactNameTouched(false);
    setContactEmailTouched(false);
    setContactPhoneTouched(false);
    setContactEditTouched({});
    setBillingGstinTouched(false);
    setBillingOverheadTouched(false);
  }
  const billingRules = getCommercialModelRules(billingForm.defaultCommercialModel);
  const billingRateBasisOptions = getRateBasisOptionsForModel(billingForm.defaultCommercialModel);
  const updateBillingCommercialModel = (defaultCommercialModel: string) => {
    setBillingForm((current) => normalizeBillingFormForModel(current, defaultCommercialModel));
  };
  const canAddLocation = !loading && locationForm.label.trim().length > 0;
  const contactNameError = contactForm.name.trim() ? null : 'Contact name is required.';
  const newContactEmailError = contactEmailError(contactForm.email);
  const newContactPhoneError = contactPhoneError(contactForm.phone);
  const canAddContact = !loading && !contactNameError && !newContactEmailError && !newContactPhoneError;
  const billingGstinError = billingForm.gstin && !gstinPattern.test(billingForm.gstin)
    ? 'GSTIN must be a valid 15-character GSTIN.'
    : null;
  const billingOverheadError = overheadPercentError(billingForm.overheadPercent);
  const canSaveBilling = !loading && !billingGstinError && !billingOverheadError;

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="section-label">{client.code}</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">{client.name}</h2>
          <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
            Manage locations, SPOCs, billing defaults, and round configuration under this client.
          </p>
        </div>
        <button type="button" onClick={onClose} disabled={loading} className="btn-secondary !px-4 !py-2">
          Close
        </button>
      </div>

      {statusMessage ? <p className="feedback-success mt-5">{statusMessage}</p> : null}
      {error ? <p className="feedback-error mt-5">{error}</p> : null}

      <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Client details">
        {clientDetailTabs.map((tab) => (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.value}
            onClick={() => { setActiveTab(tab.value); }}
            className={`tab-button ${activeTab === tab.value ? 'tab-button-active' : ''}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-6">
        {activeTab === 'overview' ? (
          <div className="space-y-5">
            <dl className="grid gap-4 md:grid-cols-2">
              <div className="rounded-lg border border-[color:var(--border-soft)] bg-white p-4">
                <dt className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-muted)]">Client type</dt>
                <dd className="mt-2 text-sm font-semibold text-slate-900">{clientTypeLabel(client)}</dd>
              </div>
              <div className="rounded-lg border border-[color:var(--border-soft)] bg-white p-4">
                <dt className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-muted)]">Status</dt>
                <dd className="mt-2">
                  <span className={client.status === 'active' ? 'status-pill-success' : 'status-pill-neutral'}>
                    {statusLabel(client.status)}
                  </span>
                </dd>
              </div>
              <div className="rounded-lg border border-[color:var(--border-soft)] bg-white p-4">
                <dt className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-muted)]">Commercial default</dt>
                <dd className="mt-2 text-sm font-semibold text-slate-900">
                  {commercialModelLabel(client.billingConfig?.defaultCommercialModel)}
                </dd>
                <dd className="mt-1 text-xs text-[color:var(--text-muted)]">
                  {labelFromOptions(rateBasisOptions, client.billingConfig?.defaultRateBasis)}
                </dd>
              </div>
              <div className="rounded-lg border border-[color:var(--border-soft)] bg-white p-4">
                <dt className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-muted)]">Setup</dt>
                <dd className="mt-2 text-sm font-semibold text-slate-900">
                  {(client.locations ?? []).filter((item) => item.status === 'active').length} locations / {(client.contacts ?? []).filter((item) => item.status === 'active').length} contacts
                </dd>
                <dd className="mt-1 text-xs text-[color:var(--text-muted)]">
                  {(client.roundConfigs ?? []).length} round configs
                </dd>
              </div>
            </dl>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={onEdit} disabled={loading} className="btn-secondary">
                Edit client
              </button>
              {!client.isInternalOrg && client.status !== 'archived' ? (
                <button type="button" onClick={onArchive} disabled={loading} className="btn-accent">
                  Archive client
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {activeTab === 'locations' ? (
        <div className="space-y-4">
          <h3 className="text-lg font-semibold text-slate-900">Locations</h3>
          {(client.locations ?? [])
            .filter((location) => location.status === 'active')
            .map((location) => {
              const form = locationEdits[location.id] ?? {
                label: location.label,
                address: location.address ?? '',
                cityId: location.cityId ?? '',
                status: location.status
              };
              return (
                <div key={location.id} className="rounded-lg border border-[color:var(--border-soft)] bg-white p-3">
                  <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                    <input
                      value={form.label}
                      onChange={(event) =>
                        { setLocationEdits({
                          ...locationEdits,
                          [location.id]: { ...form, label: event.target.value }
                        }); }
                      }
                      className="control-input"
                      placeholder="Location label"
                    />
                    <input
                      value={form.address}
                      onChange={(event) =>
                        { setLocationEdits({
                          ...locationEdits,
                          [location.id]: { ...form, address: event.target.value }
                        }); }
                      }
                      className="control-input"
                      placeholder="Address"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => { onUpdateLocation(location.id); }}
                        disabled={!Boolean(locationEdits[location.id]) || loading}
                        className="btn-primary !px-3 !py-2"
                      >
                        Update
                      </button>
                      {locationEdits[location.id] ? (
                        <button
                          type="button"
                          onClick={() => {
                            const next = { ...locationEdits };
                            delete next[location.id];
                            setLocationEdits(next);
                          }}
                          disabled={loading}
                          className="btn-secondary !px-3 !py-2"
                        >
                          Cancel
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => { onUpdateLocation(location.id, 'inactive'); }}
                          disabled={loading}
                          className="btn-secondary !px-3 !py-2 text-red-700"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              <FormLabel required>Location label</FormLabel>
              <input value={locationForm.label} onChange={(event) => { setLocationForm({ ...locationForm, label: event.target.value }); }} onBlur={() => setLocationLabelTouched(true)} className="control-input" placeholder="Example: Chennai office" />
              {locationLabelTouched && !locationForm.label.trim() ? <span className="text-xs font-semibold text-red-600">Location label is required.</span> : null}
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Address
              <input value={locationForm.address} onChange={(event) => { setLocationForm({ ...locationForm, address: event.target.value }); }} className="control-input" placeholder="Address" />
            </label>
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => {
                setLocationLabelTouched(false);
                onAddLocation();
              }}
              disabled={!canAddLocation}
              className="btn-primary inline-flex items-center gap-2"
            >
              {loading ? <InlineSpinner /> : null}
              Add location
            </button>
            {locationForm.label.trim() || locationForm.address.trim() ? (
              <button
                type="button"
                onClick={() => {
                  setLocationForm(emptyLocationForm);
                  setLocationLabelTouched(false);
                }}
                disabled={loading}
                className="btn-secondary"
              >
                Cancel
              </button>
            ) : null}
          </div>
        </div>
        ) : null}

        {activeTab === 'contacts' ? (
        <div className="space-y-4">
          <h3 className="text-lg font-semibold text-slate-900">Contacts</h3>
          {(client.contacts ?? [])
            .filter((contact) => contact.status === 'active')
            .map((contact) => {
              const form = contactEdits[contact.id] ?? {
                name: contact.name,
                roleTitle: contact.roleTitle ?? '',
                email: contact.email ?? '',
                phone: contact.phone ?? '',
                isPrimary: contact.isPrimary,
                status: contact.status
              };
              const touched = contactEditTouched[contact.id] ?? {};
              const nameError = form.name.trim() ? null : 'Contact name is required.';
              const emailError = contactEmailError(form.email);
              const phoneError = contactPhoneError(form.phone);
              const canUpdateContact = Boolean(contactEdits[contact.id]) && !nameError && !emailError && !phoneError;
              return (
                <div key={contact.id} className="rounded-lg border border-[color:var(--border-soft)] bg-white p-3">
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="grid gap-2">
                      <input
                        value={form.name}
                        onBlur={() => setContactEditTouched((current) => ({ ...current, [contact.id]: { ...current[contact.id], name: true } }))}
                        onChange={(event) =>
                          { setContactEdits({
                            ...contactEdits,
                            [contact.id]: { ...form, name: event.target.value }
                          }); }
                        }
                        aria-invalid={touched.name && Boolean(nameError)}
                        className="control-input"
                        placeholder="Contact name"
                      />
                      {touched.name && nameError ? <span className="text-xs font-semibold text-red-600">{nameError}</span> : null}
                    </div>
                    <input
                      value={form.roleTitle}
                      onChange={(event) =>
                        { setContactEdits({
                          ...contactEdits,
                          [contact.id]: { ...form, roleTitle: event.target.value }
                        }); }
                      }
                      className="control-input"
                      placeholder="Role title"
                    />
                    <div className="grid gap-2">
                      <input
                        type="email"
                        value={form.email}
                        onBlur={() => setContactEditTouched((current) => ({ ...current, [contact.id]: { ...current[contact.id], email: true } }))}
                        onChange={(event) =>
                          { setContactEdits({
                            ...contactEdits,
                            [contact.id]: { ...form, email: event.target.value }
                          }); }
                        }
                        aria-invalid={touched.email && Boolean(emailError)}
                        className="control-input"
                        placeholder="Email"
                      />
                      {touched.email && emailError ? <span className="text-xs font-semibold text-red-600">{emailError}</span> : null}
                    </div>
                    <div className="grid gap-2">
                      <input
                        type="tel"
                        value={form.phone}
                        onBlur={() => setContactEditTouched((current) => ({ ...current, [contact.id]: { ...current[contact.id], phone: true } }))}
                        onChange={(event) =>
                          { setContactEdits({
                            ...contactEdits,
                            [contact.id]: { ...form, phone: event.target.value }
                          }); }
                        }
                        aria-invalid={touched.phone && Boolean(phoneError)}
                        className="control-input"
                        placeholder="Phone"
                      />
                      {touched.phone && phoneError ? <span className="text-xs font-semibold text-red-600">{phoneError}</span> : null}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={form.isPrimary}
                        onChange={(event) =>
                          { setContactEdits({
                            ...contactEdits,
                            [contact.id]: { ...form, isPrimary: event.target.checked }
                          }); }
                        }
                        className="h-4 w-4 rounded border-[color:var(--border)]"
                      />
                      Primary SPOC
                    </label>
                    <button
                      type="button"
                      onClick={() => { onUpdateContact(contact.id); }}
                      disabled={!canUpdateContact || loading}
                      className="btn-primary !px-3 !py-2"
                    >
                      Update
                    </button>
                    {contactEdits[contact.id] ? (
                      <button
                        type="button"
                        onClick={() => {
                          const next = { ...contactEdits };
                          delete next[contact.id];
                          setContactEdits(next);
                          const nextTouched = { ...contactEditTouched };
                          delete nextTouched[contact.id];
                          setContactEditTouched(nextTouched);
                        }}
                        disabled={loading}
                        className="btn-secondary !px-3 !py-2"
                      >
                        Cancel
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => { onUpdateContact(contact.id, 'inactive'); }}
                        disabled={loading}
                        className="btn-secondary !px-3 !py-2 text-red-700"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              <FormLabel required>Contact name</FormLabel>
              <input value={contactForm.name} onChange={(event) => { setContactForm({ ...contactForm, name: event.target.value }); }} onBlur={() => setContactNameTouched(true)} aria-invalid={contactNameTouched && Boolean(contactNameError)} className="control-input" placeholder="Contact name" />
              {contactNameTouched && contactNameError ? <span className="text-xs font-semibold text-red-600">{contactNameError}</span> : null}
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Role title
              <input value={contactForm.roleTitle} onChange={(event) => { setContactForm({ ...contactForm, roleTitle: event.target.value }); }} className="control-input" placeholder="Role title" />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Email
              <input type="email" value={contactForm.email} onChange={(event) => { setContactForm({ ...contactForm, email: event.target.value }); }} onBlur={() => setContactEmailTouched(true)} aria-invalid={contactEmailTouched && Boolean(newContactEmailError)} className="control-input" placeholder="Email" />
              {contactEmailTouched && newContactEmailError ? <span className="text-xs font-semibold text-red-600">{newContactEmailError}</span> : null}
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Phone
              <input type="tel" value={contactForm.phone} onChange={(event) => { setContactForm({ ...contactForm, phone: event.target.value }); }} onBlur={() => setContactPhoneTouched(true)} aria-invalid={contactPhoneTouched && Boolean(newContactPhoneError)} className="control-input" placeholder="Phone" />
              {contactPhoneTouched && newContactPhoneError ? <span className="text-xs font-semibold text-red-600">{newContactPhoneError}</span> : null}
            </label>
          </div>
          <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700">
            <input type="checkbox" checked={contactForm.isPrimary} onChange={(event) => { setContactForm({ ...contactForm, isPrimary: event.target.checked }); }} className="h-4 w-4 rounded border-[color:var(--border)]" />
            Primary SPOC
          </label>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => {
                setContactNameTouched(false);
                setContactEmailTouched(false);
                setContactPhoneTouched(false);
                onAddContact();
              }}
              disabled={!canAddContact}
              className="btn-primary inline-flex items-center gap-2"
            >
              {loading ? <InlineSpinner /> : null}
              Add contact
            </button>
            {contactForm.name.trim() || contactForm.roleTitle.trim() || contactForm.email.trim() || contactForm.phone.trim() || contactForm.isPrimary ? (
              <button
                type="button"
                onClick={() => {
                  setContactForm(emptyContactForm);
                  setContactNameTouched(false);
                  setContactEmailTouched(false);
                  setContactPhoneTouched(false);
                }}
                disabled={loading}
                className="btn-secondary"
              >
                Cancel
              </button>
            ) : null}
          </div>
        </div>
        ) : null}

        {activeTab === 'billing' ? (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">Billing config</h3>
              {!isEditingBilling && (
                <button
                  type="button"
                  onClick={() => {
                    setBillingGstinTouched(Boolean(billingForm.gstin && !gstinPattern.test(billingForm.gstin)));
                    setBillingOverheadTouched(Boolean(overheadPercentError(billingForm.overheadPercent)));
                    setIsEditingBilling(true);
                  }}
                  className="btn-secondary !px-4 !py-2"
                >
                  Configure billing
                </button>
              )}
            </div>

            {!isEditingBilling ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-[color:var(--border-soft)] bg-white p-4">
                  <dt className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-muted)]">Commercial model</dt>
                  <dd className="mt-2 text-sm font-semibold text-slate-900">
                    {commercialModelLabel(billingForm.defaultCommercialModel)}
                  </dd>
                </div>

                {billingRules.showRate ? (
                  <>
                    <div className="rounded-lg border border-[color:var(--border-soft)] bg-white p-4">
                      <dt className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-muted)]">Rate basis</dt>
                      <dd className="mt-2 text-sm font-semibold text-slate-900">
                        {labelFromOptions(rateBasisOptions, billingForm.defaultRateBasis)}
                      </dd>
                    </div>
                    <div className="rounded-lg border border-[color:var(--border-soft)] bg-white p-4">
                      <dt className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-muted)]">{billingRules.rateValueLabel}</dt>
                      <dd className="mt-2 text-sm font-semibold text-slate-900">
                        {billingForm.defaultRateValue ? (
                          billingForm.defaultRateBasis === 'percent_annual_ctc'
                            ? `${billingForm.defaultRateValue}%`
                            : `INR ${Number(billingForm.defaultRateValue).toLocaleString('en-IN')}`
                        ) : 'Not set'}
                      </dd>
                    </div>
                  </>
                ) : null}

                <div className="rounded-lg border border-[color:var(--border-soft)] bg-white p-4">
                  <dt className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-muted)]">Payment terms days</dt>
                  <dd className="mt-2 text-sm font-semibold text-slate-900">
                    {billingForm.paymentTermsDays ? `${billingForm.paymentTermsDays} days` : 'Immediate'}
                  </dd>
                </div>

                {billingRules.showReplacement ? (
                  <div className="rounded-lg border border-[color:var(--border-soft)] bg-white p-4">
                    <dt className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-muted)]">Replacement guarantee days</dt>
                    <dd className="mt-2 text-sm font-semibold text-slate-900">
                      {billingForm.replacementGuaranteeDays ? `${billingForm.replacementGuaranteeDays} days` : 'None'}
                    </dd>
                  </div>
                ) : null}

                {billingRules.showOverhead ? (
                  <div className="rounded-lg border border-[color:var(--border-soft)] bg-white p-4">
                    <dt className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-muted)]">Overhead percent</dt>
                    <dd className="mt-2 text-sm font-semibold text-slate-900">
                      {billingForm.overheadPercent ? `${billingForm.overheadPercent}%` : '0%'}
                    </dd>
                  </div>
                ) : null}

                <div className="rounded-lg border border-[color:var(--border-soft)] bg-white p-4 sm:col-span-2">
                  <dt className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-muted)]">Billing GSTIN</dt>
                  <dd className="mt-2 text-sm font-semibold text-slate-900">
                    {billingForm.gstin || 'Not set'}
                  </dd>
                </div>

                {billingRules.showConversion ? (
                  <div className="rounded-lg border border-[color:var(--border-soft)] bg-slate-50 p-4 sm:col-span-2 space-y-4">
                    <h4 className="text-sm font-semibold text-slate-700">Conversion terms</h4>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-muted)] block">Eligible</span>
                        <span className="mt-1 text-sm font-semibold text-slate-900 block">
                          {billingForm.conversionDefaultEligible ? 'Yes' : 'No'}
                        </span>
                      </div>
                      {billingForm.conversionDefaultEligible ? (
                        <>
                          <div>
                            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-muted)] block">Window basis</span>
                            <span className="mt-1 text-sm font-semibold text-slate-900 block">
                              {labelFromOptions(conversionWindowOptions, billingForm.conversionDefaultWindowBasis)}
                            </span>
                          </div>
                          <div>
                            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-muted)] block">Window days</span>
                            <span className="mt-1 text-sm font-semibold text-slate-900 block">
                              {billingForm.conversionDefaultWindowDays ? `${billingForm.conversionDefaultWindowDays} days` : '-'}
                            </span>
                          </div>
                          <div>
                            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-muted)] block">Fee basis</span>
                            <span className="mt-1 text-sm font-semibold text-slate-900 block">
                              {labelFromOptions(conversionFeeBasisOptions, billingForm.conversionDefaultFeeBasis)}
                            </span>
                          </div>
                          <div>
                            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-muted)] block">Fee value</span>
                            <span className="mt-1 text-sm font-semibold text-slate-900 block">
                              {billingForm.conversionDefaultFeeValue ? (
                                billingForm.conversionDefaultFeeBasis === 'percent_annual_ctc'
                                  ? `${billingForm.conversionDefaultFeeValue}%`
                                  : `INR ${Number(billingForm.conversionDefaultFeeValue).toLocaleString('en-IN')}`
                              ) : '-'}
                            </span>
                          </div>
                        </>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Commercial model
                    <select value={billingForm.defaultCommercialModel} onChange={(event) => { updateBillingCommercialModel(event.target.value); }} className="control-input">
                      {commercialModelOptions.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                  <p className="self-end rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-600">{billingRules.hint}</p>
                  {billingRules.showRate ? (
                    <>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Rate basis
                        <select value={billingForm.defaultRateBasis} onChange={(event) => { setBillingForm({ ...billingForm, defaultRateBasis: event.target.value }); }} className="control-input">
                          {billingRateBasisOptions.map((option) => (
                            <option key={option.value} value={option.value}>{option.label}</option>
                          ))}
                        </select>
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        {billingRules.rateValueLabel}
                        <input value={billingForm.defaultRateValue} onChange={(event) => { setBillingForm({ ...billingForm, defaultRateValue: event.target.value }); }} className="control-input" type="number" step="0.01" placeholder={billingRules.rateValuePlaceholder} />
                      </label>
                    </>
                  ) : null}
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Payment terms days
                    <input value={billingForm.paymentTermsDays} onChange={(event) => { setBillingForm({ ...billingForm, paymentTermsDays: event.target.value }); }} className="control-input" type="number" placeholder="Payment terms days" />
                  </label>
                  {billingRules.showReplacement ? (
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Replacement guarantee days
                      <input value={billingForm.replacementGuaranteeDays} onChange={(event) => { setBillingForm({ ...billingForm, replacementGuaranteeDays: event.target.value }); }} className="control-input" type="number" placeholder="Replacement guarantee days" />
                    </label>
                  ) : null}
                  {billingRules.showOverhead ? (
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Overhead percent
                      <input value={billingForm.overheadPercent} onChange={(event) => { setBillingForm({ ...billingForm, overheadPercent: event.target.value }); }} onBlur={() => setBillingOverheadTouched(true)} aria-invalid={billingOverheadTouched && Boolean(billingOverheadError)} className="control-input" type="number" min="0" max="100" step="0.01" placeholder="Overhead %" />
                      {billingOverheadTouched && billingOverheadError ? <span className="text-xs font-semibold text-red-600">{billingOverheadError}</span> : null}
                    </label>
                  ) : null}
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)] md:col-span-2">
                    Billing GSTIN
                    <input value={billingForm.gstin} maxLength={15} onBlur={() => setBillingGstinTouched(true)} onChange={(event) => { setBillingForm({ ...billingForm, gstin: event.target.value.toUpperCase() }); }} aria-invalid={billingGstinTouched && Boolean(billingGstinError)} className="control-input" placeholder="GSTIN used for hire billing" />
                    {billingGstinTouched && billingGstinError ? <span className="text-xs font-semibold text-red-600">{billingGstinError}</span> : null}
                  </label>
                </div>
                {billingRules.showConversion ? (
                  <div className="rounded-lg border border-[color:var(--border-soft)] bg-slate-50 p-4">
                    <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={billingForm.conversionDefaultEligible}
                        onChange={(event) => { setBillingForm({ ...billingForm, conversionDefaultEligible: event.target.checked }); }}
                        className="h-4 w-4 rounded border-[color:var(--border)]"
                      />
                      Conversion fee eligible
                    </label>
                    {billingForm.conversionDefaultEligible ? (
                      <div className="mt-4 grid gap-4 md:grid-cols-2">
                        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                          Conversion window basis
                          <select value={billingForm.conversionDefaultWindowBasis} onChange={(event) => { setBillingForm({ ...billingForm, conversionDefaultWindowBasis: event.target.value }); }} className="control-input">
                            {conversionWindowOptions.map((option) => (
                              <option key={option.value} value={option.value}>{option.label}</option>
                            ))}
                          </select>
                        </label>
                        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                          Conversion window days
                          <input value={billingForm.conversionDefaultWindowDays} onChange={(event) => { setBillingForm({ ...billingForm, conversionDefaultWindowDays: event.target.value }); }} className="control-input" type="number" placeholder="Window days" />
                        </label>
                        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                          Conversion fee basis
                          <select value={billingForm.conversionDefaultFeeBasis} onChange={(event) => { setBillingForm({ ...billingForm, conversionDefaultFeeBasis: event.target.value }); }} className="control-input">
                            {conversionFeeBasisOptions.map((option) => (
                              <option key={option.value} value={option.value}>{option.label}</option>
                            ))}
                          </select>
                        </label>
                        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                          Conversion fee value
                          <input value={billingForm.conversionDefaultFeeValue} onChange={(event) => { setBillingForm({ ...billingForm, conversionDefaultFeeValue: event.target.value }); }} className="control-input" type="number" step="0.01" placeholder="Fee value" />
                        </label>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      onSaveBilling();
                      setBillingOverheadTouched(false);
                      setIsEditingBilling(false);
                    }}
                    disabled={!canSaveBilling}
                    className="btn-primary inline-flex items-center gap-2"
                  >
                    {loading ? <InlineSpinner /> : null}
                    Save billing config
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (client.billingConfig) {
                        const billing = client.billingConfig;
                        setBillingForm(normalizeBillingFormForModel({
                          defaultCommercialModel: billing.defaultCommercialModel,
                          defaultRateBasis: billing.defaultRateBasis ?? '',
                          defaultRateValue: billing.defaultRateValue === null ? '' : String(billing.defaultRateValue),
                          paymentTermsDays: String(billing.paymentTermsDays),
                          conversionDefaultEligible: billing.conversionDefaultEligible,
                          conversionDefaultWindowBasis: billing.conversionDefaultWindowBasis ?? '',
                          conversionDefaultWindowDays:
                            billing.conversionDefaultWindowDays === null
                              ? ''
                              : String(billing.conversionDefaultWindowDays),
                          conversionDefaultFeeBasis: billing.conversionDefaultFeeBasis ?? '',
                          conversionDefaultFeeValue:
                            billing.conversionDefaultFeeValue === null
                              ? ''
                              : String(billing.conversionDefaultFeeValue),
                          replacementGuaranteeDays: String(billing.replacementGuaranteeDays),
                          overheadPercent:
                            billing.overheadPercent === null ? '' : String(billing.overheadPercent),
                          gstin: billing.gstin ?? ''
                        }));
                      } else {
                        setBillingForm(emptyBillingForm);
                      }
                      setBillingGstinTouched(false);
                      setBillingOverheadTouched(false);
                      setIsEditingBilling(false);
                    }}
                    disabled={loading}
                    className="btn-secondary"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : null}

        {activeTab === 'rounds' ? (
        <div className="space-y-4">
          <h3 className="text-lg font-semibold text-slate-900">Round config</h3>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Applies to role family
            <select
              value={roundConfigForm.roleFamilyId}
              onChange={(event) =>
                { setRoundConfigForm({ ...roundConfigForm, roleFamilyId: event.target.value }); }
              }
              className="control-input"
            >
              <option value="">All role families</option>
              {referenceData.roleFamilies.map((roleFamily) => (
                <option key={roleFamily.id} value={roleFamily.id}>
                  {roleFamily.roleFamily} ({roleFamily.code})
                </option>
              ))}
            </select>
          </label>
          <div className="space-y-3">
            {roundRows.map((row, index) => (
              <div
                key={`${index}-${row.roundTypeId}`}
                className="rounded-lg border border-[color:var(--border-soft)] bg-white p-3"
              >
                <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_9rem]">
                  <select
                    value={row.roundTypeId}
                    onChange={(event) => {
                      const nextRows = [...roundRows];
                      nextRows[index] = { ...row, roundTypeId: event.target.value };
                      setRoundRows(nextRows);
                    }}
                    className="control-input"
                  >
                    <option value="">Select round type</option>
                    {referenceData.roundTypes.map((roundType) => (
                      <option key={roundType.id} value={roundType.id}>
                        {roundType.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={row.conductor}
                    onChange={(event) => {
                      const nextRows = [...roundRows];
                      nextRows[index] = {
                        ...row,
                        conductor: event.target.value as RoundConfigRow['conductor']
                      };
                      setRoundRows(nextRows);
                    }}
                    className="control-input"
                  >
                    <option value="internal">Internal</option>
                    <option value="client">Client</option>
                  </select>
                </div>
                <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto]">
                  <input
                    value={row.customLabel}
                    onChange={(event) => {
                      const nextRows = [...roundRows];
                      nextRows[index] = {
                        ...row,
                        customLabel: event.target.value,
                        isCustom: event.target.value.trim().length > 0
                      };
                      setRoundRows(nextRows);
                    }}
                    className="control-input"
                    placeholder="Optional custom label"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (index === 0) {
                          return;
                        }
                        const nextRows = [...roundRows];
                        [nextRows[index - 1], nextRows[index]] = [nextRows[index], nextRows[index - 1]];
                        setRoundRows(nextRows);
                      }}
                      disabled={index === 0 || loading}
                      className="btn-secondary !px-3 !py-2"
                    >
                      Up
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (index === roundRows.length - 1) {
                          return;
                        }
                        const nextRows = [...roundRows];
                        [nextRows[index + 1], nextRows[index]] = [nextRows[index], nextRows[index + 1]];
                        setRoundRows(nextRows);
                      }}
                      disabled={index === roundRows.length - 1 || loading}
                      className="btn-secondary !px-3 !py-2"
                    >
                      Down
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRoundRows(
                          roundRows.length === 1
                            ? [emptyRoundRow()]
                            : roundRows.filter((_, rowIndex) => rowIndex !== index)
                        );
                      }}
                      disabled={loading}
                      className="btn-accent !px-3 !py-2"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => { setRoundRows([...roundRows, emptyRoundRow()]); }}
            disabled={loading}
            className="btn-secondary"
          >
            Add round
          </button>
          {(client.roundConfigs ?? []).map((config) => (
            <p key={config.id} className="rounded-lg border border-[color:var(--border-soft)] px-3 py-2 text-xs text-slate-700">
              {Array.isArray(config.orderedRounds)
                ? `${config.orderedRounds.length} configured rounds`
                : 'No rounds configured'} / {config.status}
            </p>
          ))}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onSaveRoundConfig}
              disabled={loading}
              className="btn-primary inline-flex items-center gap-2"
            >
              {loading ? <InlineSpinner /> : null}
              Save round config
            </button>
            <button
              type="button"
              onClick={() => {
                const firstRoundConfig = client.roundConfigs?.[0];
                if (firstRoundConfig) {
                  setRoundConfigForm({
                    roleFamilyId: firstRoundConfig.roleFamilyId ?? '',
                    status: firstRoundConfig.status
                  });
                  setRoundRows(parseRoundRows(firstRoundConfig.orderedRounds));
                } else {
                  setRoundConfigForm(emptyRoundConfigForm);
                  setRoundRows([emptyRoundRow()]);
                }
              }}
              disabled={loading}
              className="btn-secondary"
            >
              Cancel
            </button>
          </div>
        </div>
        ) : null}
      </div>
    </>
  );
}
