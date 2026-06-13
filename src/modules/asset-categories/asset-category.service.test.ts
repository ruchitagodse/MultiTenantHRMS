import { describe, expect, it } from 'vitest';
import { assetCategoryUtils } from '@/modules/asset-categories';

describe('assetCategoryUtils', () => {
  it('normalizes category codes and validates generation templates', () => {
    expect(assetCategoryUtils.normalizeCategoryCode(' it assets ')).toBe('ITASSETS');
    expect(() => {
      assetCategoryUtils.assertGenerationTemplate('{categoryCode}/{counter}');
    }).not.toThrow();
    expect(() => {
      assetCategoryUtils.assertGenerationTemplate('{categoryCode}');
    }).toThrow();
  });

  it('applies the generation template with zero padded counters', () => {
    expect(
      assetCategoryUtils.applyGenerationTemplate('{categoryCode}-{counter}', 'LAP', 7, 3)
    ).toBe('LAP-007');
  });

  it('derives the next generated asset code from the category snapshot', () => {
    expect(
      assetCategoryUtils.previewGeneratedAssetCategoryIdentifier({
        categoryCode: 'FLEET',
        generationTemplate: '{categoryCode}/{counter}',
        counterNextValue: 12,
        counterPadding: 4
      })
    ).toBe('FLEET/0012');
  });
});
