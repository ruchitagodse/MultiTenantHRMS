import { describe, expect, it } from 'vitest';
import { buildVendorImportSampleCsv, parseVendorImportCsv } from '@/modules/vendor-import';

describe('vendor import csv', () => {
  it('builds a sample csv with vendor headers', () => {
    const csv = buildVendorImportSampleCsv();
    expect(csv.startsWith('Vendor ID,Vendor Name,Service Category')).toBe(true);
  });

  it('parses rows from the upload csv', () => {
    const csv = [
      'Vendor ID,Vendor Name,Current City,Remarks',
      'V-100,Alpha Services,Delhi,Preferred vendor'
    ].join('\n');

    const rows = parseVendorImportCsv(Buffer.from(csv, 'utf8'));

    expect(rows).toHaveLength(1);
    expect(rows[0].rowNumber).toBe(2);
    expect(rows[0].values['Vendor ID']).toBe('V-100');
    expect(rows[0].values['Vendor Name']).toBe('Alpha Services');
    expect(rows[0].values['Current City']).toBe('Delhi');
    expect(rows[0].values.Remarks).toBe('Preferred vendor');
  });
});
