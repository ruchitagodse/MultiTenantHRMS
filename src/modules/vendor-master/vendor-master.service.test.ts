import { describe, expect, it } from 'vitest';
import { vendorMasterUtils } from '@/modules/vendor-master';

describe('vendorMasterUtils', () => {
  it('normalizes vendor names and optional text fields', () => {
    expect(vendorMasterUtils.normalizeVendorName('  Shagoon   Seating  Chairs  ')).toBe(
      'Shagoon Seating Chairs'
    );
    expect(vendorMasterUtils.normalizeVendorCode('  V-100  ')).toBe('V-100');
    expect(vendorMasterUtils.normalizeNullableText('   ')).toBeNull();
    expect(vendorMasterUtils.normalizeEmail('  Vendor@Example.Com  ')).toBe(
      'vendor@example.com'
    );
    expect(vendorMasterUtils.normalizeDecimal(12.5)?.toString()).toBe('12.5');
    expect(vendorMasterUtils.normalizeDecimal(null)).toBeNull();
  });
});
