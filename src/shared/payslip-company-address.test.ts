import { describe, expect, it } from 'vitest';
import { formatPayslipOfficeAddressLines } from './payslip-company-address';

describe('formatPayslipOfficeAddressLines', () => {
  it('formats the office address into two compact payslip lines', () => {
    expect(
      formatPayslipOfficeAddressLines({
        streetName: '123 Business Park',
        landmark: 'Near Central Mall',
        city: 'Mumbai',
        state: 'Maharashtra',
        postalCode: '400001',
        country: 'India'
      })
    ).toEqual([
      '123 Business Park, Near Central Mall',
      'Mumbai, Maharashtra – 400001, India'
    ]);
  });

  it('omits empty fields without leaving punctuation behind', () => {
    expect(
      formatPayslipOfficeAddressLines({
        city: 'Mumbai',
        postalCode: '400001'
      })
    ).toEqual(['Mumbai – 400001']);
  });
});
