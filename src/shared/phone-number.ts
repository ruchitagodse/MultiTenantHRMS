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

const countryNameFormatter = new Intl.DisplayNames(['en'], {
  type: 'region'
});

const buildPhoneCountryOptions = (): PhoneCountryOption[] =>
  getCountries()
    .map((countryCode) => {
      const countryLabel = countryNameFormatter.of(countryCode) ?? countryCode;

      return {
        countryCode,
        callingCode: getCountryCallingCode(countryCode),
        label: `${countryLabel} (+${getCountryCallingCode(countryCode)})`
      };
    })
    .sort((left, right) => left.label.localeCompare(right.label));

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
    const countryLabel = countryNameFormatter.of(value.countryCode) ?? value.countryCode;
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
    const countryLabel = countryNameFormatter.of(value.countryCode) ?? value.countryCode;
    throw new Error(`Enter a valid phone number for ${countryLabel}.`);
  }

  return parsedPhoneNumber.number;
};
