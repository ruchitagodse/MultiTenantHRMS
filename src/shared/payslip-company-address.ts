export type PayslipOfficeAddress = {
  streetName?: string | null;
  landmark?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
};

const cleanAddressPart = (value: string | null | undefined) => value?.trim() || null;

export const formatPayslipOfficeAddressLines = (address: PayslipOfficeAddress): string[] => {
  const streetLine = [cleanAddressPart(address.streetName), cleanAddressPart(address.landmark)]
    .filter((part): part is string => Boolean(part))
    .join(', ');
  const cityAndState = [cleanAddressPart(address.city), cleanAddressPart(address.state)]
    .filter((part): part is string => Boolean(part))
    .join(', ');
  const postalCode = cleanAddressPart(address.postalCode);
  const localityWithPostalCode = postalCode
    ? cityAndState
      ? `${cityAndState} – ${postalCode}`
      : postalCode
    : cityAndState;
  const localityLine = [localityWithPostalCode, cleanAddressPart(address.country)]
    .filter((part): part is string => Boolean(part))
    .join(', ');

  return [streetLine, localityLine].filter(Boolean);
};
