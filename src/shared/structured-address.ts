export type StructuredAddressForm = {
  streetName: string;
  landmark: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
};

export type StructuredAddressValue = {
  streetName: string | null;
  landmark: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null;
};

export const createEmptyStructuredAddress = (): StructuredAddressForm => ({
  streetName: '',
  landmark: '',
  city: '',
  state: '',
  postalCode: '',
  country: ''
});

export const normalizeStructuredAddress = (
  value: StructuredAddressValue | null | undefined
): StructuredAddressForm => ({
  streetName: value?.streetName ?? '',
  landmark: value?.landmark ?? '',
  city: value?.city ?? '',
  state: value?.state ?? '',
  postalCode: value?.postalCode ?? '',
  country: value?.country ?? ''
});

export const parseLegacyAddressText = (
  value: string | null | undefined
): StructuredAddressForm => {
  const parts = (value ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  return {
    streetName: parts[0] ?? '',
    landmark: parts[1] ?? '',
    city: parts[2] ?? '',
    state: parts[3] ?? '',
    postalCode: parts[4] ?? '',
    country: parts[5] ?? ''
  };
};

export const formatStructuredAddressText = (
  value: StructuredAddressValue | null | undefined
) => {
  const parts = [
    value?.streetName,
    value?.landmark,
    value?.city,
    value?.state,
    value?.postalCode,
    value?.country
  ].filter((part): part is string => Boolean(part?.trim()));

  return parts.length ? parts.join(', ') : null;
};
