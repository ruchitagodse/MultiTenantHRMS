import { Prisma } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { ValidationError } from '@/shared/errors';
import { hireFinanceUtils } from '@/modules/hire/hire-finance.service';

describe('hireFinanceUtils', () => {
  it('calculates percentage placement fees from annual ctc', () => {
    const amount = hireFinanceUtils.resolveRateAmountOrThrow(
      {
        rateBasis: 'percent_annual_ctc',
        rateValue: new Prisma.Decimal(8.33)
      },
      new Prisma.Decimal(1200000),
      'Placement fee'
    );

    expect(amount.toFixed(0)).toBe('99960');
  });

  it('returns fixed fees directly for flat or fixed-per-resource models', () => {
    const flatAmount = hireFinanceUtils.resolveRateAmountOrThrow(
      {
        rateBasis: 'flat',
        rateValue: new Prisma.Decimal(50000)
      },
      null,
      'Placement fee'
    );

    const fixedAmount = hireFinanceUtils.resolveRateAmountOrThrow(
      {
        rateBasis: 'fixed_per_resource',
        rateValue: new Prisma.Decimal(12000)
      },
      null,
      'Management fee'
    );

    expect(flatAmount.toFixed(0)).toBe('50000');
    expect(fixedAmount.toFixed(0)).toBe('12000');
  });

  it('pro-rates monthly margin using rate, cost, and overhead', () => {
    const amount = hireFinanceUtils.computeMonthlyMarginAmount({
      clientBillingRateMonthlyInr: new Prisma.Decimal(120000),
      candidateCostMonthlyInr: new Prisma.Decimal(90000),
      overheadPercent: new Prisma.Decimal(5),
      activeDays: 15,
      daysInPeriod: 30
    });

    expect(amount.toFixed(0)).toBe('12000');
  });

  it('rejects non-positive monthly margin calculations', () => {
    expect(() =>
      hireFinanceUtils.computeMonthlyMarginAmount({
        clientBillingRateMonthlyInr: new Prisma.Decimal(80000),
        candidateCostMonthlyInr: new Prisma.Decimal(78000),
        overheadPercent: new Prisma.Decimal(5),
        activeDays: 30,
        daysInPeriod: 30
      })
    ).toThrowError(ValidationError);
  });

  it('treats monthly_margin as a recurring margin basis', () => {
    expect(hireFinanceUtils.isRecurringMarginRateBasis('monthly_margin')).toBe(true);
    expect(hireFinanceUtils.isRecurringMarginRateBasis('margin')).toBe(true);
    expect(hireFinanceUtils.isRecurringMarginRateBasis('fixed_per_resource')).toBe(false);
  });

  it('requires annual ctc for percentage billing', () => {
    expect(() =>
      hireFinanceUtils.resolveRateAmountOrThrow(
        {
          rateBasis: 'percent_annual_ctc',
          rateValue: new Prisma.Decimal(8.33)
        },
        null,
        'Placement fee'
      )
    ).toThrowError(ValidationError);
  });
});
