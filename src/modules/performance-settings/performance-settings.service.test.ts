import {
  PerformanceReviewColumnDataType,
  PerformanceReviewColumnFilledBy,
  PerformanceReviewColumnType,
  PerformanceReviewComputedScope
} from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { performanceSettingsUtils } from '@/modules/performance-settings';

describe('performanceSettingsUtils', () => {
  it('accepts valid performance review ownership values', () => {
    expect(() =>
      performanceSettingsUtils.performanceReviewDefinitionSchema.parse({
        tenantId: 'tenant_1',
        name: 'Contribution',
        ownedBy: 'manager'
      })
    ).not.toThrow();

    expect(() =>
      performanceSettingsUtils.performanceReviewDefinitionSchema.parse({
        tenantId: 'tenant_1',
        name: 'Enhancement',
        ownedBy: 'hr'
      })
    ).not.toThrow();
  });

  it('rejects invalid performance review ownership values', () => {
    expect(() =>
      performanceSettingsUtils.performanceReviewDefinitionSchema.parse({
        tenantId: 'tenant_1',
        name: 'Alignment',
        ownedBy: 'employee'
      })
    ).toThrow();
  });

  it('marks only rating, number, and computed columns as scorable', () => {
    expect(
      performanceSettingsUtils.isScorableDataType(
        PerformanceReviewColumnDataType.rating
      )
    ).toBe(true);
    expect(
      performanceSettingsUtils.isScorableDataType(
        PerformanceReviewColumnDataType.number
      )
    ).toBe(true);
    expect(
      performanceSettingsUtils.isScorableDataType(
        PerformanceReviewColumnDataType.computed
      )
    ).toBe(true);
    expect(
      performanceSettingsUtils.isScorableDataType(
        PerformanceReviewColumnDataType.text
      )
    ).toBe(false);
  });

  it('accepts owner fixed, actor variable, and system computed combinations', () => {
    expect(() =>
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.text,
        filledBy: PerformanceReviewColumnFilledBy.owner,
        type: PerformanceReviewColumnType.fixed
      })
    ).not.toThrow();

    expect(() =>
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.number,
        filledBy: PerformanceReviewColumnFilledBy.employee,
        type: PerformanceReviewColumnType.variable
      })
    ).not.toThrow();

    expect(() =>
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.computed,
        filledBy: PerformanceReviewColumnFilledBy.system,
        type: PerformanceReviewColumnType.computed,
        computedOperation: 'sum',
        computedSourceColumnIds: ['col_1']
      })
    ).not.toThrow();
  });

  it('rejects invalid filledBy and type combinations', () => {
    expect(() =>
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.text,
        filledBy: PerformanceReviewColumnFilledBy.owner,
        type: PerformanceReviewColumnType.variable
      })
    ).toThrow();

    expect(() =>
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.number,
        filledBy: PerformanceReviewColumnFilledBy.system,
        type: PerformanceReviewColumnType.fixed
      })
    ).toThrow();
  });

  it('locks rating columns to the 1..5 contract', () => {
    expect(() =>
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.rating,
        filledBy: PerformanceReviewColumnFilledBy.manager,
        type: PerformanceReviewColumnType.variable,
        ratingMin: 1,
        ratingMax: 5
      })
    ).not.toThrow();

    expect(() =>
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.rating,
        filledBy: PerformanceReviewColumnFilledBy.manager,
        type: PerformanceReviewColumnType.variable,
        ratingMin: 0,
        ratingMax: 10
      })
    ).toThrow();
  });

  it('requires computed operation and source columns', () => {
    expect(() =>
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.computed,
        filledBy: PerformanceReviewColumnFilledBy.system,
        type: PerformanceReviewColumnType.computed,
        computedOperation: '',
        computedSourceColumnIds: [],
        computedScope: null
      })
    ).toThrow();
  });

  it('accepts only supported computed operations and defaults scope to per_row', () => {
    expect(
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.computed,
        filledBy: PerformanceReviewColumnFilledBy.system,
        type: PerformanceReviewColumnType.computed,
        computedOperation: 'average',
        computedSourceColumnIds: ['col_1'],
        computedScope: null
      }).computedScope
    ).toBe(PerformanceReviewComputedScope.per_row);

    expect(() =>
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.computed,
        filledBy: PerformanceReviewColumnFilledBy.system,
        type: PerformanceReviewColumnType.computed,
        computedOperation: 'multiply',
        computedSourceColumnIds: ['col_1', 'col_2'],
        computedScope: null
      })
    ).not.toThrow();

    expect(() =>
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.computed,
        filledBy: PerformanceReviewColumnFilledBy.system,
        type: PerformanceReviewColumnType.computed,
        computedOperation: 'median',
        computedSourceColumnIds: ['col_1'],
        computedScope: PerformanceReviewComputedScope.per_row
      })
    ).toThrow();
  });
});
