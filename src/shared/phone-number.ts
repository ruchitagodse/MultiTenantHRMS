import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode
} from 'libphonenumber-js';

export type InternationalPhoneInputValue = {
  countryCode: CountryCode;
  nationalNumber: string;
};

export type PhoneCountryOption = {
  countryCode: CountryCode;
  callingCode: string;
  label: string;
};

export const DEFAULT_PHONE_COUNTRY: CountryCode = 'IN';

const COUNTRY_LABELS: Partial<Record<CountryCode, string>> = {
  IN: 'India'
};

const getCountryLabel = (countryCode: CountryCode) =>
  COUNTRY_LABELS[countryCode] ?? countryCode;

const compareLabels = (left: string, right: string) => {
  const normalizedLeft = left.toLowerCase();
  const normalizedRight = right.toLowerCase();

  if (normalizedLeft < normalizedRight) {
    return -1;
  }

  if (normalizedLeft > normalizedRight) {
    return 1;
  }

  return 0;
};

const buildPhoneCountryOptions = (): PhoneCountryOption[] =>
  getCountries()
    .map((countryCode) => {
      const callingCode = getCountryCallingCode(countryCode);

      return {
        countryCode,
        callingCode,
        label: `${countryCode} (+${callingCode})`
      };
    })
    .sort((left, right) => compareLabels(left.label, right.label));

export const PHONE_COUNTRY_OPTIONS = buildPhoneCountryOptions();

export const createEmptyPhoneInputValue = (
  countryCode: CountryCode = DEFAULT_PHONE_COUNTRY
): InternationalPhoneInputValue => ({
  countryCode,
  nationalNumber: ''
});

export const parseStoredPhoneNumber = (
  value: string | null | undefined
): InternationalPhoneInputValue => {
  const trimmed = value?.trim();
  if (!trimmed) {
    return createEmptyPhoneInputValue();
  }

  const parsedPhoneNumber = trimmed.startsWith('+')
    ? parsePhoneNumberFromString(trimmed)
    : parsePhoneNumberFromString(trimmed, DEFAULT_PHONE_COUNTRY);

  if (parsedPhoneNumber?.country) {
    return {
      countryCode: parsedPhoneNumber.country,
      nationalNumber: parsedPhoneNumber.nationalNumber
    };
  }

  return {
    countryCode: DEFAULT_PHONE_COUNTRY,
    nationalNumber: trimmed.replace(/\D/g, '')
  };
};

export const validateInternationalPhoneInput = (
  value: InternationalPhoneInputValue
): string | null => {
  const digits = value.nationalNumber.replace(/\D/g, '');
  if (!digits) {
    return null;
  }

  const parsedPhoneNumber = parsePhoneNumberFromString(
    `+${getCountryCallingCode(value.countryCode)}${digits}`
  );

  if (!parsedPhoneNumber || !parsedPhoneNumber.isValid()) {
    const countryLabel = getCountryLabel(value.countryCode);
    return `Enter a valid phone number for ${countryLabel}.`;
  }

  return null;
};

export const normalizeInternationalPhoneInput = (
  value: InternationalPhoneInputValue
): string | null => {
  const digits = value.nationalNumber.replace(/\D/g, '');
  if (!digits) {
    return null;
  }

  const parsedPhoneNumber = parsePhoneNumberFromString(
    `+${getCountryCallingCode(value.countryCode)}${digits}`
  );

  if (!parsedPhoneNumber || !parsedPhoneNumber.isValid()) {
    const countryLabel = getCountryLabel(value.countryCode);
    throw new Error(`Enter a valid phone number for ${countryLabel}.`);
  }

  return parsedPhoneNumber.number;
};
