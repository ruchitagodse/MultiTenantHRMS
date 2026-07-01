import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  validatePhoneNumberLength,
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

export type InternationalPhoneLengthStatus = 'TOO_SHORT' | 'TOO_LONG' | null;

export const DEFAULT_PHONE_COUNTRY: CountryCode = 'IN';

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
    .sort((left, right) => left.label.localeCompare(right.label));

export const PHONE_COUNTRY_OPTIONS = buildPhoneCountryOptions();

const formatPhoneNumber = (countryCode: CountryCode, digits: string) =>
  `+${getCountryCallingCode(countryCode)}${digits}`;

export const getInternationalPhoneLengthStatus = (
  value: InternationalPhoneInputValue
): InternationalPhoneLengthStatus => {
  const digits = value.nationalNumber.replace(/\D/g, '');
  if (!digits) {
    return null;
  }

  const lengthResult = validatePhoneNumberLength(
    formatPhoneNumber(value.countryCode, digits),
    value.countryCode
  );

  if (lengthResult === 'TOO_SHORT') {
    return 'TOO_SHORT';
  }

  if (lengthResult === 'TOO_LONG') {
    return 'TOO_LONG';
  }

  return null;
};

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
  const lengthStatus = getInternationalPhoneLengthStatus(value);
  if (lengthStatus === 'TOO_SHORT') {
    return `Enter a longer phone number for country code ${value.countryCode}.`;
  }

  if (lengthStatus === 'TOO_LONG') {
    return `Enter a shorter phone number for country code ${value.countryCode}.`;
  }

  const digits = value.nationalNumber.replace(/\D/g, '');
  if (!digits) {
    return null;
  }

  const parsedPhoneNumber = parsePhoneNumberFromString(
    formatPhoneNumber(value.countryCode, digits)
  );

  if (!parsedPhoneNumber || !parsedPhoneNumber.isValid()) {
    return `Enter a valid phone number for country code ${value.countryCode}.`;
  }

  return null;
};

export const normalizeInternationalPhoneInput = (
  value: InternationalPhoneInputValue
): string | null => {
  const lengthStatus = getInternationalPhoneLengthStatus(value);
  if (lengthStatus === 'TOO_SHORT') {
    throw new Error(`Enter a longer phone number for country code ${value.countryCode}.`);
  }

  if (lengthStatus === 'TOO_LONG') {
    throw new Error(`Enter a shorter phone number for country code ${value.countryCode}.`);
  }

  const digits = value.nationalNumber.replace(/\D/g, '');
  if (!digits) {
    return null;
  }

  const parsedPhoneNumber = parsePhoneNumberFromString(
    formatPhoneNumber(value.countryCode, digits)
  );

  if (!parsedPhoneNumber || !parsedPhoneNumber.isValid()) {
    throw new Error(`Enter a valid phone number for country code ${value.countryCode}.`);
  }

  return parsedPhoneNumber.number;
};
