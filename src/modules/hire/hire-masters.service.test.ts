import { describe, expect, it } from 'vitest';
import { hireMastersUtils, listHireMasterRegistry } from '@/modules/hire';
import { NotFoundError, ValidationError } from '@/shared/errors';

describe('hireMastersUtils', () => {
  it('registers independent Hire master lists', () => {
    const registry = listHireMasterRegistry();

    expect(registry.masters.map((master) => master.key)).toEqual([
      'cities',
      'designations',
      'roles',
      'skills',
      'internal-departments',
      'source-channels',
      'notice-periods',
      'round-types',
      'interview-modes',
      'reasons',
      'document-types',
      'letter-templates',
      'asset-access-types',
      'fee-types',
      'tax-configs',
      'payment-modes'
    ]);
  });

  it('exposes fields and unique keys for UI rendering', () => {
    const registry = listHireMasterRegistry();
    const reasons = registry.masters.find((master) => master.key === 'reasons');
    const taxConfigs = registry.masters.find((master) => master.key === 'tax-configs');

    expect(reasons?.uniqueFields).toEqual(['reasonKind', 'value']);
    expect(reasons?.fields).toContain('behaviorFlags');
    expect(reasons?.fieldDefinitions.find((field) => field.key === 'reasonKind')).toMatchObject({
      label: 'Reason kind',
      type: 'select'
    });
    expect(reasons?.fieldDefinitions.find((field) => field.key === 'behaviorFlags')).toMatchObject({
      label: 'Behavior flags',
      type: 'key_value'
    });
    expect(taxConfigs?.uniqueFields).toEqual(['state']);
    expect(taxConfigs?.fields).toContain('gstRate');
    expect(taxConfigs?.fieldDefinitions.find((field) => field.key === 'gstRate')).toMatchObject({
      label: 'GST rate',
      type: 'number'
    });
  });

  it('rejects protected attribute language in reason masters', () => {
    expect(() =>
      { hireMastersUtils.rejectProtectedReasonLanguage({
        category: 'Availability',
        value: 'Pregnancy related availability'
      }); }
    ).toThrow(ValidationError);
  });

  it('throws not found for unknown master keys', () => {
    expect(() => hireMastersUtils.getDefinition('unknown')).toThrow(NotFoundError);
  });
});
