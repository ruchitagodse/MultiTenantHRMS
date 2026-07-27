import {
  Prisma,
  PerformanceReviewColumnDataType,
  PerformanceReviewColumnFilledBy,
  PerformanceReviewColumnType,
  PerformanceReviewComputedScope,
  PerformanceReviewOwner,
  PerformanceReviewTemplateCadence,
  PerformanceReviewTemplateStatus,
  Weekday
} from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { performanceSettingsUtils } from '@/modules/performance-settings';

describe('performanceSettingsUtils', () => {
  type FormatEmployeePerformanceReviewDetailInput = Parameters<
    typeof performanceSettingsUtils.formatEmployeePerformanceReviewDetail
  >[0];

  const tenantAdminContext = {
    scope: 'tenant' as const,
    userId: 'user_1',
    tenantId: 'tenant_1',
    membershipId: 'membership_1',
    role: 'tenant_admin' as const,
    email: 'hr@example.com',
    displayName: 'HR Admin',
    tenantStatus: 'active' as const,
    onboardingCompleted: true,
    onboardingState: 'active',
    onboardingAccessAllowed: true
  } as const;

  const managerEssContext = {
    scope: 'tenant' as const,
    userId: 'user_2',
    tenantId: 'tenant_1',
    membershipId: 'membership_2',
    role: 'employee' as const,
    email: 'manager@example.com',
    displayName: 'Reporting Manager',
    tenantStatus: 'active' as const,
    onboardingCompleted: true,
    onboardingState: 'active',
    onboardingAccessAllowed: true
  } as const;

  it('accepts valid performance review ownership values', () => {
    expect(() => {
      performanceSettingsUtils.performanceReviewDefinitionSchema.parse({
        tenantId: 'tenant_1',
        name: 'Contribution',
        ownedBy: 'manager'
      });
    }).not.toThrow();

    expect(() => {
      performanceSettingsUtils.performanceReviewDefinitionSchema.parse({
        tenantId: 'tenant_1',
        name: 'Enhancement',
        ownedBy: 'hr'
      });
    }).not.toThrow();
  });

  it('rejects invalid performance review ownership values', () => {
    expect(() => {
      performanceSettingsUtils.performanceReviewDefinitionSchema.parse({
        tenantId: 'tenant_1',
        name: 'Alignment',
        ownedBy: 'employee'
      });
    }).toThrow();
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
    expect(() => {
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.text,
        filledBy: PerformanceReviewColumnFilledBy.owner,
        type: PerformanceReviewColumnType.fixed
      });
    }).not.toThrow();

    expect(() => {
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.number,
        filledBy: PerformanceReviewColumnFilledBy.employee,
        type: PerformanceReviewColumnType.variable
      });
    }).not.toThrow();

    expect(() => {
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.computed,
        filledBy: PerformanceReviewColumnFilledBy.system,
        type: PerformanceReviewColumnType.computed,
        computedOperation: 'sum',
        computedSourceColumnIds: ['col_1']
      });
    }).not.toThrow();
  });

  it('rejects invalid filledBy and type combinations', () => {
    expect(() => {
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.text,
        filledBy: PerformanceReviewColumnFilledBy.owner,
        type: PerformanceReviewColumnType.variable
      });
    }).toThrow();

    expect(() => {
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.number,
        filledBy: PerformanceReviewColumnFilledBy.system,
        type: PerformanceReviewColumnType.fixed
      });
    }).toThrow();
  });

  it('locks rating columns to the 1..5 contract', () => {
    expect(() => {
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.rating,
        filledBy: PerformanceReviewColumnFilledBy.manager,
        type: PerformanceReviewColumnType.variable,
        ratingMin: 1,
        ratingMax: 5
      });
    }).not.toThrow();

    expect(() => {
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.rating,
        filledBy: PerformanceReviewColumnFilledBy.manager,
        type: PerformanceReviewColumnType.variable,
        ratingMin: 0,
        ratingMax: 10
      });
    }).toThrow();
  });

  it('requires computed operation and source columns', () => {
    expect(() => {
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.computed,
        filledBy: PerformanceReviewColumnFilledBy.system,
        type: PerformanceReviewColumnType.computed,
        computedOperation: '',
        computedSourceColumnIds: [],
        computedScope: null
      });
    }).toThrow();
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

    expect(() => {
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.computed,
        filledBy: PerformanceReviewColumnFilledBy.system,
        type: PerformanceReviewColumnType.computed,
        computedOperation: 'multiply',
        computedSourceColumnIds: ['col_1', 'col_2'],
        computedScope: null
      });
    }).not.toThrow();

    expect(() => {
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.computed,
        filledBy: PerformanceReviewColumnFilledBy.system,
        type: PerformanceReviewColumnType.computed,
        computedOperation: 'median',
        computedSourceColumnIds: ['col_1'],
        computedScope: PerformanceReviewComputedScope.per_row
      });
    }).toThrow();

    expect(
      performanceSettingsUtils.assertColumnCombination({
        dataType: PerformanceReviewColumnDataType.computed,
        filledBy: PerformanceReviewColumnFilledBy.system,
        type: PerformanceReviewColumnType.computed,
        computedOperation: 'sum',
        computedSourceColumnIds: ['col_1'],
        computedScope: PerformanceReviewComputedScope.down_rows
      }).computedScope
    ).toBe(PerformanceReviewComputedScope.down_rows);
  });

  it('accepts a valid HR-owned performance review template payload', () => {
    expect(() => {
      performanceSettingsUtils.performanceReviewTemplateSchema.parse({
        tenantId: 'tenant_1',
        ownerPath: 'hr',
        performanceReviewDefinitionId: 'review_1',
        templateName: 'FY26 H1 leadership review',
        description: 'Reusable template for the first half review cycle.',
        cycleName: 'H1 2026',
        cadence: PerformanceReviewTemplateCadence.quarterly,
        periodStart: '2026-01-01',
        periodEnd: '2026-06-30'
      });
    }).not.toThrow();
  });

  it('rejects a performance review template period when end comes before start', () => {
    expect(() => {
      performanceSettingsUtils.performanceReviewTemplateSchema.parse({
        tenantId: 'tenant_1',
        ownerPath: 'hr',
        performanceReviewDefinitionId: 'review_1',
        templateName: 'FY26 H1 leadership review',
        description: null,
        cycleName: 'H1 2026',
        cadence: PerformanceReviewTemplateCadence.quarterly,
        periodStart: '2026-06-30',
        periodEnd: '2026-01-01'
      });
    }).toThrow();
  });

  it('accepts valid performance review period settings', () => {
    expect(
      performanceSettingsUtils.performanceReviewPeriodSettingsSchema.parse({
        tenantId: 'tenant_1',
        weekStartsOn: Weekday.monday,
        fiscalYearStartMonth: 4
      })
    ).toEqual({
      tenantId: 'tenant_1',
      weekStartsOn: Weekday.monday,
      fiscalYearStartMonth: 4
    });
  });

  it('derives weekly periods from tenant week-start settings', () => {
    expect(
      performanceSettingsUtils.derivePeriodBounds({
        anchorDate: new Date('2026-06-24T00:00:00.000Z'),
        cadence: PerformanceReviewTemplateCadence.weekly,
        settings: {
          tenantId: 'tenant_1',
          weekStartsOn: Weekday.monday,
          fiscalYearStartMonth: 4,
          defaultTimezone: 'Asia/Calcutta'
        }
      })
    ).toEqual({
      periodStart: new Date('2026-06-22T00:00:00.000Z'),
      periodEnd: new Date('2026-06-28T00:00:00.000Z')
    });

    expect(
      performanceSettingsUtils.derivePeriodBounds({
        anchorDate: new Date('2026-06-24T00:00:00.000Z'),
        cadence: PerformanceReviewTemplateCadence.weekly,
        settings: {
          tenantId: 'tenant_1',
          weekStartsOn: Weekday.sunday,
          fiscalYearStartMonth: 4,
          defaultTimezone: 'Asia/Calcutta'
        }
      })
    ).toEqual({
      periodStart: new Date('2026-06-21T00:00:00.000Z'),
      periodEnd: new Date('2026-06-27T00:00:00.000Z')
    });
  });

  it('derives monthly periods with correct month-end and leap-year handling', () => {
    expect(
      performanceSettingsUtils.derivePeriodBounds({
        anchorDate: new Date('2026-04-10T00:00:00.000Z'),
        cadence: PerformanceReviewTemplateCadence.monthly,
        settings: {
          tenantId: 'tenant_1',
          weekStartsOn: Weekday.monday,
          fiscalYearStartMonth: 4,
          defaultTimezone: 'Asia/Calcutta'
        }
      })
    ).toEqual({
      periodStart: new Date('2026-04-01T00:00:00.000Z'),
      periodEnd: new Date('2026-04-30T00:00:00.000Z')
    });

    expect(
      performanceSettingsUtils.derivePeriodBounds({
        anchorDate: new Date('2028-02-12T00:00:00.000Z'),
        cadence: PerformanceReviewTemplateCadence.monthly,
        settings: {
          tenantId: 'tenant_1',
          weekStartsOn: Weekday.monday,
          fiscalYearStartMonth: 4,
          defaultTimezone: 'Asia/Calcutta'
        }
      })
    ).toEqual({
      periodStart: new Date('2028-02-01T00:00:00.000Z'),
      periodEnd: new Date('2028-02-29T00:00:00.000Z')
    });
  });

  it('derives fiscal quarter, half-year, and yearly periods from the configured fiscal start month', () => {
    expect(
      performanceSettingsUtils.derivePeriodBounds({
        anchorDate: new Date('2026-06-24T00:00:00.000Z'),
        cadence: PerformanceReviewTemplateCadence.quarterly,
        settings: {
          tenantId: 'tenant_1',
          weekStartsOn: Weekday.monday,
          fiscalYearStartMonth: 4,
          defaultTimezone: 'Asia/Calcutta'
        }
      })
    ).toEqual({
      periodStart: new Date('2026-04-01T00:00:00.000Z'),
      periodEnd: new Date('2026-06-30T00:00:00.000Z')
    });

    expect(
      performanceSettingsUtils.derivePeriodBounds({
        anchorDate: new Date('2026-06-24T00:00:00.000Z'),
        cadence: PerformanceReviewTemplateCadence.half_yearly,
        settings: {
          tenantId: 'tenant_1',
          weekStartsOn: Weekday.monday,
          fiscalYearStartMonth: 4,
          defaultTimezone: 'Asia/Calcutta'
        }
      })
    ).toEqual({
      periodStart: new Date('2026-04-01T00:00:00.000Z'),
      periodEnd: new Date('2026-09-30T00:00:00.000Z')
    });

    expect(
      performanceSettingsUtils.derivePeriodBounds({
        anchorDate: new Date('2026-06-24T00:00:00.000Z'),
        cadence: PerformanceReviewTemplateCadence.yearly,
        settings: {
          tenantId: 'tenant_1',
          weekStartsOn: Weekday.monday,
          fiscalYearStartMonth: 4,
          defaultTimezone: 'Asia/Calcutta'
        }
      })
    ).toEqual({
      periodStart: new Date('2026-04-01T00:00:00.000Z'),
      periodEnd: new Date('2027-03-31T00:00:00.000Z')
    });
  });

  it('shifts fiscal-quarter boundaries when the fiscal start month changes', () => {
    expect(
      performanceSettingsUtils.derivePeriodBounds({
        anchorDate: new Date('2026-06-24T00:00:00.000Z'),
        cadence: PerformanceReviewTemplateCadence.quarterly,
        settings: {
          tenantId: 'tenant_1',
          weekStartsOn: Weekday.monday,
          fiscalYearStartMonth: 1,
          defaultTimezone: 'Asia/Calcutta'
        }
      })
    ).toEqual({
      periodStart: new Date('2026-04-01T00:00:00.000Z'),
      periodEnd: new Date('2026-06-30T00:00:00.000Z')
    });
  });

  it('derives a strict next weekly period after a legacy partial-week template', () => {
    expect(
      performanceSettingsUtils.deriveStrictNextPeriodBounds({
        currentPeriodStart: new Date('2026-06-01T00:00:00.000Z'),
        currentPeriodEnd: new Date('2026-06-05T00:00:00.000Z'),
        cadence: PerformanceReviewTemplateCadence.weekly,
        settings: {
          tenantId: 'tenant_1',
          weekStartsOn: Weekday.monday,
          fiscalYearStartMonth: 4,
          defaultTimezone: 'Asia/Calcutta'
        }
      })
    ).toEqual({
      periodStart: new Date('2026-06-08T00:00:00.000Z'),
      periodEnd: new Date('2026-06-14T00:00:00.000Z')
    });
  });

  it('derives period boundaries from the tenant local calendar for non-UTC timezones', () => {
    expect(
      performanceSettingsUtils.derivePeriodBounds({
        anchorDate: new Date('2026-06-30T20:00:00.000Z'),
        cadence: PerformanceReviewTemplateCadence.monthly,
        settings: {
          tenantId: 'tenant_1',
          weekStartsOn: Weekday.monday,
          fiscalYearStartMonth: 4,
          defaultTimezone: 'Asia/Calcutta'
        }
      })
    ).toEqual({
      periodStart: new Date('2026-07-01T00:00:00.000Z'),
      periodEnd: new Date('2026-07-31T00:00:00.000Z')
    });
  });

  it('treats only active templates past period end as due for lifecycle', () => {
    expect(
      performanceSettingsUtils.isPerformanceReviewTemplateDueForLifecycle({
        status: PerformanceReviewTemplateStatus.active,
        periodEnd: new Date('2026-06-24T00:00:00.000Z'),
        now: new Date('2026-06-25T00:00:00.000Z'),
        timeZone: 'Asia/Calcutta'
      })
    ).toBe(true);

    expect(
      performanceSettingsUtils.isPerformanceReviewTemplateDueForLifecycle({
        status: PerformanceReviewTemplateStatus.closed,
        periodEnd: new Date('2026-06-24T00:00:00.000Z'),
        now: new Date('2026-06-25T00:00:00.000Z'),
        timeZone: 'Asia/Calcutta'
      })
    ).toBe(false);

    expect(
      performanceSettingsUtils.isPerformanceReviewTemplateDueForLifecycle({
        status: PerformanceReviewTemplateStatus.active,
        periodEnd: new Date('2026-06-25T00:00:00.000Z'),
        now: new Date('2026-06-25T00:00:00.000Z'),
        timeZone: 'Asia/Calcutta'
      })
    ).toBe(false);

    expect(
      performanceSettingsUtils.isPerformanceReviewTemplateDueForLifecycle({
        status: PerformanceReviewTemplateStatus.active,
        periodEnd: new Date('2026-06-24T00:00:00.000Z'),
        now: new Date('2026-06-24T12:00:00.000Z'),
        timeZone: 'Asia/Calcutta'
      })
    ).toBe(false);

    expect(
      performanceSettingsUtils.isPerformanceReviewTemplateDueForLifecycle({
        status: PerformanceReviewTemplateStatus.active,
        periodEnd: new Date('2026-06-24T00:00:00.000Z'),
        now: new Date('2026-06-24T19:00:00.000Z'),
        timeZone: 'Asia/Calcutta'
      })
    ).toBe(true);
  });

  it('resolves lifecycle action from auto-renew state', () => {
    expect(performanceSettingsUtils.resolvePerformanceReviewLifecycleAction(true)).toBe(
      'rolled_forward'
    );
    expect(performanceSettingsUtils.resolvePerformanceReviewLifecycleAction(false)).toBe(
      'closed_only'
    );
    expect(performanceSettingsUtils.resolvePerformanceReviewLifecycleAction(null)).toBe(
      'rolled_forward'
    );
  });

  it('builds employee dashboard summary from stored completion and score values', () => {
    expect(
      performanceSettingsUtils.buildEssPerformanceReviewDashboardSummary([
        {
          id: 'review_1',
          tenantId: 'tenant_1',
          performanceReviewTemplateId: 'template_1',
          performanceReviewDefinitionId: 'definition_1',
          seriesId: 'series_1',
          performanceReviewName: 'Alignment',
          performanceReviewOwnedBy: PerformanceReviewOwner.hr,
          templateName: 'FY26 Alignment',
          cycleName: 'H1',
          periodStart: '2026-01-01',
          periodEnd: '2026-06-30',
          templateStatus: PerformanceReviewTemplateStatus.active,
          filledByEmployee: 'complete',
          filledByManager: 'pending',
          filledByHr: 'na',
          workflowStatus: 'in_progress',
          currentStageRole: 'manager',
          finalScore: 4.2,
          finalScoreBand: {
            id: 'band_1',
            label: 'Very Good',
            color: '#22c55e'
          },
          finalScoreComputedAt: null,
          createdAt: new Date('2026-06-01T00:00:00.000Z').toISOString(),
          updatedAt: new Date('2026-06-01T00:00:00.000Z').toISOString()
        },
        {
          id: 'review_2',
          tenantId: 'tenant_1',
          performanceReviewTemplateId: 'template_2',
          performanceReviewDefinitionId: 'definition_2',
          seriesId: 'series_2',
          performanceReviewName: 'Contribution',
          performanceReviewOwnedBy: PerformanceReviewOwner.manager,
          templateName: 'Weekly Performance Review',
          cycleName: 'W-1',
          periodStart: '2026-06-01',
          periodEnd: '2026-06-05',
          templateStatus: PerformanceReviewTemplateStatus.active,
          filledByEmployee: 'pending',
          filledByManager: 'na',
          filledByHr: 'na',
          workflowStatus: 'in_progress',
          currentStageRole: 'employee',
          finalScore: null,
          finalScoreBand: null,
          finalScoreComputedAt: null,
          createdAt: new Date('2026-06-01T00:00:00.000Z').toISOString(),
          updatedAt: new Date('2026-06-01T00:00:00.000Z').toISOString()
        }
      ])
    ).toEqual({
      assignedReviews: 2,
      employeeCompleted: 1,
      employeePending: 1,
      averageScore: 4.2
    });
  });

  it('builds employee trend series with score gaps preserved', () => {
    expect(
      performanceSettingsUtils.buildEssPerformanceReviewTrendSeries([
        {
          id: 'review_1',
          tenantId: 'tenant_1',
          performanceReviewTemplateId: 'template_1',
          performanceReviewDefinitionId: 'definition_1',
          seriesId: 'series_1',
          performanceReviewName: 'Alignment',
          performanceReviewOwnedBy: PerformanceReviewOwner.hr,
          templateName: 'FY26 Alignment',
          cycleName: 'H1',
          periodStart: '2026-01-01',
          periodEnd: '2026-06-30',
          templateStatus: PerformanceReviewTemplateStatus.closed,
          filledByEmployee: 'complete',
          filledByManager: 'complete',
          filledByHr: 'complete',
          workflowStatus: 'finalized',
          currentStageRole: null,
          finalScore: 4.1,
          finalScoreBand: {
            id: 'band_1',
            label: 'Very Good',
            color: '#22c55e'
          },
          finalScoreComputedAt: null,
          createdAt: new Date('2026-06-01T00:00:00.000Z').toISOString(),
          updatedAt: new Date('2026-06-01T00:00:00.000Z').toISOString()
        },
        {
          id: 'review_2',
          tenantId: 'tenant_1',
          performanceReviewTemplateId: 'template_2',
          performanceReviewDefinitionId: 'definition_1',
          seriesId: 'series_1',
          performanceReviewName: 'Alignment',
          performanceReviewOwnedBy: PerformanceReviewOwner.hr,
          templateName: 'FY26 Alignment',
          cycleName: 'H2',
          periodStart: '2026-07-01',
          periodEnd: '2026-12-31',
          templateStatus: PerformanceReviewTemplateStatus.active,
          filledByEmployee: 'pending',
          filledByManager: 'na',
          filledByHr: 'na',
          workflowStatus: 'in_progress',
          currentStageRole: 'employee',
          finalScore: null,
          finalScoreBand: null,
          finalScoreComputedAt: null,
          createdAt: new Date('2026-07-01T00:00:00.000Z').toISOString(),
          updatedAt: new Date('2026-07-01T00:00:00.000Z').toISOString()
        }
      ])
    ).toEqual([
      {
        seriesId: 'series_1',
        seriesLabel: 'Alignment · FY26 Alignment',
        performanceReviewName: 'Alignment',
        points: [
          {
            employeePerformanceReviewId: 'review_1',
            cycleName: 'H1',
            periodStart: '2026-01-01',
            periodEnd: '2026-06-30',
            finalScore: 4.1,
            finalScoreBandLabel: 'Very Good',
            templateStatus: PerformanceReviewTemplateStatus.closed
          },
          {
            employeePerformanceReviewId: 'review_2',
            cycleName: 'H2',
            periodStart: '2026-07-01',
            periodEnd: '2026-12-31',
            finalScore: null,
            finalScoreBandLabel: null,
            templateStatus: PerformanceReviewTemplateStatus.active
          }
        ]
      }
    ]);
  });

  it('allows HR path only for HR-owned performance reviews in this phase', () => {
    expect(() => {
      performanceSettingsUtils.assertTemplateOwnerAccess({
        ownerPath: 'hr',
        performanceReviewOwnedBy: PerformanceReviewOwner.hr,
        ctx: tenantAdminContext
      });
    }).not.toThrow();

    expect(() => {
      performanceSettingsUtils.assertTemplateOwnerAccess({
        ownerPath: 'hr',
        performanceReviewOwnedBy: PerformanceReviewOwner.manager,
        ctx: tenantAdminContext
      });
    }).toThrow();

    expect(() => {
      performanceSettingsUtils.assertTemplateOwnerAccess({
        ownerPath: 'manager',
        performanceReviewOwnedBy: PerformanceReviewOwner.manager,
        ctx: managerEssContext
      });
    }).not.toThrow();

    expect(() => {
      performanceSettingsUtils.assertTemplateOwnerAccess({
        ownerPath: 'manager',
        performanceReviewOwnedBy: PerformanceReviewOwner.hr,
        ctx: managerEssContext
      });
    }).toThrow();
  });

  it('validates template list filter date ranges', () => {
    expect(() => {
      performanceSettingsUtils.performanceReviewTemplateFiltersSchema.parse({
        tenantId: 'tenant_1',
        ownerPath: 'hr',
        templateName: 'FY26',
        cycleName: 'H1',
        cadence: PerformanceReviewTemplateCadence.yearly,
        periodStartFrom: '2026-01-01',
        periodEndTo: '2026-12-31'
      });
    }).not.toThrow();

    expect(() => {
      performanceSettingsUtils.performanceReviewTemplateFiltersSchema.parse({
        tenantId: 'tenant_1',
        ownerPath: 'hr',
        periodStartFrom: '2026-12-31',
        periodEndTo: '2026-01-01'
      });
    }).toThrow();
  });

  it('allows only active to closed through the public status transition helper', () => {
    expect(() => {
      performanceSettingsUtils.assertTemplateStatusTransition({
        currentStatus: PerformanceReviewTemplateStatus.active,
        nextStatus: 'closed'
      });
    }).not.toThrow();

    expect(() => {
      performanceSettingsUtils.assertTemplateStatusTransition({
        currentStatus: PerformanceReviewTemplateStatus.draft,
        nextStatus: 'closed'
      });
    }).toThrow();

    expect(() => {
      performanceSettingsUtils.assertTemplateStatusTransition({
        currentStatus: PerformanceReviewTemplateStatus.closed,
        nextStatus: 'closed'
      });
    }).toThrow();
  });

  it('treats only owner fixed columns as editable in prepare', () => {
    expect(
      performanceSettingsUtils.isEditablePrepareColumn({
        id: 'col_1',
        tenantId: 'tenant_1',
        performanceReviewDefinitionId: 'review_1',
        columnName: 'Contribution area',
        dataType: PerformanceReviewColumnDataType.text,
        filledBy: PerformanceReviewColumnFilledBy.owner,
        columnType: PerformanceReviewColumnType.fixed,
        displayOrder: 1,
        ratingMin: null,
        ratingMax: null,
        computedOperation: null,
        computedScope: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        computedSources: []
      })
    ).toBe(true);

    expect(
      performanceSettingsUtils.isEditablePrepareColumn({
        id: 'col_2',
        tenantId: 'tenant_1',
        performanceReviewDefinitionId: 'review_1',
        columnName: 'Manager rating',
        dataType: PerformanceReviewColumnDataType.rating,
        filledBy: PerformanceReviewColumnFilledBy.manager,
        columnType: PerformanceReviewColumnType.variable,
        displayOrder: 2,
        ratingMin: 1,
        ratingMax: 5,
        computedOperation: null,
        computedScope: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        computedSources: []
      })
    ).toBe(false);
  });

  it('normalizes prepare values by data type and blocks non-editable cells', async () => {
    const numberColumn = {
      id: 'col_1',
      tenantId: 'tenant_1',
      performanceReviewDefinitionId: 'review_1',
      columnName: 'Weightage',
      dataType: PerformanceReviewColumnDataType.number,
      filledBy: PerformanceReviewColumnFilledBy.owner,
      columnType: PerformanceReviewColumnType.fixed,
      displayOrder: 1,
      ratingMin: null,
      ratingMax: null,
      computedOperation: null,
      computedScope: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      computedSources: []
    };

    const normalized = await performanceSettingsUtils.normalizePrepareCellValue({
      tenantId: 'tenant_1',
      column: numberColumn,
      rawValue: '12.5'
    });

    expect(normalized.hasValue).toBe(true);
    expect(normalized.persistedValue?.valueNumber?.equals(new Prisma.Decimal('12.5'))).toBe(
      true
    );

    await expect(
      performanceSettingsUtils.normalizePrepareCellValue({
        tenantId: 'tenant_1',
        column: {
          ...numberColumn,
          id: 'col_2',
          columnName: 'Score',
          dataType: PerformanceReviewColumnDataType.computed,
          filledBy: PerformanceReviewColumnFilledBy.system,
          columnType: PerformanceReviewColumnType.computed
        },
        rawValue: '20'
      })
    ).rejects.toThrow();

    await expect(
      performanceSettingsUtils.normalizePrepareCellValue({
        tenantId: 'tenant_1',
        column: {
          ...numberColumn,
          id: 'col_3',
          columnName: 'Review date',
          dataType: PerformanceReviewColumnDataType.date
        },
        rawValue: '2026-02-31'
      })
    ).rejects.toThrow();
  });

  it('keeps partial used rows in draft and marks fully completed used rows active-ready', async () => {
    const columns = [
      {
        id: 'col_1',
        tenantId: 'tenant_1',
        performanceReviewDefinitionId: 'review_1',
        columnName: 'Contribution area',
        dataType: PerformanceReviewColumnDataType.text,
        filledBy: PerformanceReviewColumnFilledBy.owner,
        columnType: PerformanceReviewColumnType.fixed,
        displayOrder: 1,
        ratingMin: null,
        ratingMax: null,
        computedOperation: null,
        computedScope: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        computedSources: []
      },
      {
        id: 'col_2',
        tenantId: 'tenant_1',
        performanceReviewDefinitionId: 'review_1',
        columnName: 'Weightage',
        dataType: PerformanceReviewColumnDataType.number,
        filledBy: PerformanceReviewColumnFilledBy.owner,
        columnType: PerformanceReviewColumnType.fixed,
        displayOrder: 2,
        ratingMin: null,
        ratingMax: null,
        computedOperation: null,
        computedScope: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        computedSources: []
      }
    ];

    const incompleteRows = Array.from({ length: 10 }, (_, index) => ({
      rowOrder: index + 1,
      cells:
        index === 0
          ? [
              { performanceReviewColumnId: 'col_1', value: 'Delivery Commitment' },
              { performanceReviewColumnId: 'col_2', value: '' }
            ]
          : [
              { performanceReviewColumnId: 'col_1', value: '' },
              { performanceReviewColumnId: 'col_2', value: '' }
            ]
    }));

    expect(
      (
        await performanceSettingsUtils.buildPreparedTemplateRows({
          tenantId: 'tenant_1',
          columns,
          rows: incompleteRows
        })
      ).isComplete
    ).toBe(false);

    const completeRows = Array.from({ length: 10 }, (_, index) => ({
      rowOrder: index + 1,
      cells:
        index === 0
          ? [
              { performanceReviewColumnId: 'col_1', value: 'Delivery Commitment' },
              { performanceReviewColumnId: 'col_2', value: '5' }
            ]
          : [
              { performanceReviewColumnId: 'col_1', value: '' },
              { performanceReviewColumnId: 'col_2', value: '' }
            ]
    }));

    expect(
      (
        await performanceSettingsUtils.buildPreparedTemplateRows({
          tenantId: 'tenant_1',
          columns,
          rows: completeRows
        })
      ).isComplete
    ).toBe(true);
  });

  it('blocks assignment until the Performance Review template is active', () => {
    expect(() => {
      performanceSettingsUtils.assertTemplateReadyForAssignment({
        id: 'template_1',
        tenantId: 'tenant_1',
        performanceReviewDefinitionId: 'review_1',
        templateName: 'FY26 Alignment',
        description: null,
        cycleName: 'FY26',
        cadence: PerformanceReviewTemplateCadence.yearly,
        periodStart: new Date('2026-01-01T00:00:00.000Z'),
        periodEnd: new Date('2026-12-31T00:00:00.000Z'),
        status: PerformanceReviewTemplateStatus.draft,
        createdAt: new Date(),
        updatedAt: new Date(),
        performanceReviewDefinition: {
          id: 'review_1',
          name: 'Alignment',
          ownedBy: PerformanceReviewOwner.hr
        },
        assignments: []
      });
    }).toThrow();

    expect(() => {
      performanceSettingsUtils.assertTemplateReadyForAssignment({
        id: 'template_1',
        tenantId: 'tenant_1',
        performanceReviewDefinitionId: 'review_1',
        templateName: 'FY26 Alignment',
        description: null,
        cycleName: 'FY26',
        cadence: PerformanceReviewTemplateCadence.yearly,
        periodStart: new Date('2026-01-01T00:00:00.000Z'),
        periodEnd: new Date('2026-12-31T00:00:00.000Z'),
        status: PerformanceReviewTemplateStatus.active,
        createdAt: new Date(),
        updatedAt: new Date(),
        performanceReviewDefinition: {
          id: 'review_1',
          name: 'Alignment',
          ownedBy: PerformanceReviewOwner.hr
        },
        assignments: []
      });
    }).not.toThrow();
  });

  it('maps stored employee, manager, and HR completion flags', () => {
    expect(
      performanceSettingsUtils.derivePerformanceReviewCompletionFlags({
        employeeCompletion: 'complete',
        managerCompletion: 'complete',
        hrCompletion: 'pending'
      })
    ).toEqual({
      filledByEmployee: 'complete',
      filledByManager: 'complete',
      filledByHr: 'pending'
    });

    expect(
      performanceSettingsUtils.derivePerformanceReviewCompletionFlags({
        employeeCompletion: 'complete',
        managerCompletion: 'na',
        hrCompletion: 'na'
      })
    ).toEqual({
      filledByEmployee: 'complete',
      filledByManager: 'na',
      filledByHr: 'na'
    });
  });

  it('hides unused template rows from employee, manager, and HR filling views', () => {
    const detail = performanceSettingsUtils.formatEmployeePerformanceReviewDetail({
      currentActor: 'employee',
      review: {
        id: 'review_record_1',
        tenantId: 'tenant_1',
        performanceReviewTemplateId: 'template_1',
        performanceReviewDefinitionId: 'definition_1',
        performanceReviewTemplateAssignmentId: 'assignment_1',
        employeeId: 'employee_1',
        employeeCompletion: 'pending',
        managerCompletion: 'na',
        hrCompletion: 'na',
        workflowStatus: 'in_progress',
        currentStageRole: 'employee',
        finalScore: null,
        finalScoreBandId: null,
        finalScoreComputedAt: null,
        createdAt: new Date('2026-06-01T00:00:00.000Z'),
        updatedAt: new Date('2026-06-01T00:00:00.000Z'),
        employee: {
          id: 'employee_1',
          displayName: 'Faisal',
          employeeCode: 'EMP001',
          email: 'faisal@example.com',
          designation: 'Engineer'
        },
        performanceReviewDefinition: {
          id: 'definition_1',
          columns: [
            {
              id: 'col_owner',
              filledBy: PerformanceReviewColumnFilledBy.owner,
              columnType: PerformanceReviewColumnType.fixed
            },
            {
              id: 'col_employee',
              filledBy: PerformanceReviewColumnFilledBy.employee,
              columnType: PerformanceReviewColumnType.variable
            }
          ]
        },
        performanceReviewTemplate: {
          id: 'template_1',
          tenantId: 'tenant_1',
          performanceReviewDefinitionId: 'definition_1',
          templateName: 'FY-26 Alignment',
          description: null,
          cycleName: 'FY-26',
          cadence: PerformanceReviewTemplateCadence.half_yearly,
          periodStart: new Date('2026-01-01T00:00:00.000Z'),
          periodEnd: new Date('2026-06-30T00:00:00.000Z'),
          status: PerformanceReviewTemplateStatus.active,
          performanceReviewDefinition: {
            id: 'definition_1',
            name: 'Contribution',
            ownedBy: PerformanceReviewOwner.hr,
            finalScoreEnabled: false,
            finalScoreColumnId: null,
            finalScoreWeightColumnId: null,
            finalScoreAggregation: null,
            columns: [
              {
                id: 'col_owner',
                tenantId: 'tenant_1',
                performanceReviewDefinitionId: 'definition_1',
                columnName: 'Contribution Area',
                dataType: PerformanceReviewColumnDataType.text,
                filledBy: PerformanceReviewColumnFilledBy.owner,
                columnType: PerformanceReviewColumnType.fixed,
                ratingMin: null,
                ratingMax: null,
                computedOperation: null,
                computedScope: null,
                displayOrder: 1,
                createdAt: new Date(),
                updatedAt: new Date(),
                computedSources: []
              },
              {
                id: 'col_employee',
                tenantId: 'tenant_1',
                performanceReviewDefinitionId: 'definition_1',
                columnName: 'Self Assessment',
                dataType: PerformanceReviewColumnDataType.text,
                filledBy: PerformanceReviewColumnFilledBy.employee,
                columnType: PerformanceReviewColumnType.variable,
                ratingMin: null,
                ratingMax: null,
                computedOperation: null,
                computedScope: null,
                displayOrder: 2,
                createdAt: new Date(),
                updatedAt: new Date(),
                computedSources: []
              }
            ]
          },
          rows: [
            {
              id: 'template_row_1',
              rowOrder: 1,
              cells: [
                {
                  id: 'template_cell_1',
                  performanceReviewDefinitionColumnId: 'col_owner',
                  valueText: 'Delivery Commitment',
                  valueNumber: null,
                  valueDate: null,
                  attachmentId: null
                }
              ]
            },
            {
              id: 'template_row_2',
              rowOrder: 2,
              cells: []
            }
          ]
        },
        rows: [],
        cells: [],
        stages: [
          {
            id: 'stage_1',
            role: 'employee',
            sequence: 1,
            status: 'pending',
            submittedByMembershipId: null,
            submittedAt: null
          }
        ]
      } as FormatEmployeePerformanceReviewDetailInput['review']
    } satisfies FormatEmployeePerformanceReviewDetailInput);

    expect(detail.rows).toHaveLength(1);
    expect(detail.rows[0]?.rowOrder).toBe(1);
  });

  it('derives per-row computed values from prepared and saved source cells', () => {
    const detail = performanceSettingsUtils.formatEmployeePerformanceReviewDetail({
      currentActor: 'manager',
      review: {
        id: 'review_record_2',
        tenantId: 'tenant_1',
        performanceReviewTemplateId: 'template_1',
        performanceReviewDefinitionId: 'definition_1',
        performanceReviewTemplateAssignmentId: 'assignment_2',
        employeeId: 'employee_1',
        employeeCompletion: 'pending',
        managerCompletion: 'pending',
        hrCompletion: 'na',
        workflowStatus: 'in_progress',
        currentStageRole: 'manager',
        finalScore: null,
        finalScoreBandId: null,
        finalScoreComputedAt: null,
        createdAt: new Date('2026-06-01T00:00:00.000Z'),
        updatedAt: new Date('2026-06-01T00:00:00.000Z'),
        employee: {
          id: 'employee_1',
          displayName: 'Faisal',
          employeeCode: 'EMP001',
          email: 'faisal@example.com',
          designation: 'Engineer'
        },
        performanceReviewDefinition: {
          id: 'definition_1',
          columns: [
            {
              id: 'col_weightage',
              filledBy: PerformanceReviewColumnFilledBy.owner,
              columnType: PerformanceReviewColumnType.fixed
            },
            {
              id: 'col_rating',
              filledBy: PerformanceReviewColumnFilledBy.manager,
              columnType: PerformanceReviewColumnType.variable
            },
            {
              id: 'col_score',
              filledBy: PerformanceReviewColumnFilledBy.system,
              columnType: PerformanceReviewColumnType.computed
            }
          ]
        },
        performanceReviewTemplate: {
          id: 'template_1',
          tenantId: 'tenant_1',
          performanceReviewDefinitionId: 'definition_1',
          templateName: 'FY-26 Alignment',
          description: null,
          cycleName: 'FY-26',
          cadence: PerformanceReviewTemplateCadence.half_yearly,
          periodStart: new Date('2026-01-01T00:00:00.000Z'),
          periodEnd: new Date('2026-06-30T00:00:00.000Z'),
          status: PerformanceReviewTemplateStatus.active,
          performanceReviewDefinition: {
            id: 'definition_1',
            name: 'Contribution',
            ownedBy: PerformanceReviewOwner.manager,
            finalScoreEnabled: false,
            finalScoreColumnId: null,
            finalScoreWeightColumnId: null,
            finalScoreAggregation: null,
            columns: [
              {
                id: 'col_weightage',
                tenantId: 'tenant_1',
                performanceReviewDefinitionId: 'definition_1',
                columnName: 'Weightage',
                dataType: PerformanceReviewColumnDataType.number,
                filledBy: PerformanceReviewColumnFilledBy.owner,
                columnType: PerformanceReviewColumnType.fixed,
                computedOperation: null,
                computedScope: null,
                displayOrder: 1,
                createdAt: new Date(),
                updatedAt: new Date(),
                computedSources: []
              },
              {
                id: 'col_rating',
                tenantId: 'tenant_1',
                performanceReviewDefinitionId: 'definition_1',
                columnName: 'Rating',
                dataType: PerformanceReviewColumnDataType.rating,
                filledBy: PerformanceReviewColumnFilledBy.manager,
                columnType: PerformanceReviewColumnType.variable,
                ratingMin: 1,
                ratingMax: 5,
                computedOperation: null,
                computedScope: null,
                displayOrder: 2,
                createdAt: new Date(),
                updatedAt: new Date(),
                computedSources: []
              },
              {
                id: 'col_score',
                tenantId: 'tenant_1',
                performanceReviewDefinitionId: 'definition_1',
                columnName: 'Score',
                dataType: PerformanceReviewColumnDataType.computed,
                filledBy: PerformanceReviewColumnFilledBy.system,
                columnType: PerformanceReviewColumnType.computed,
                ratingMin: null,
                ratingMax: null,
                computedOperation: 'multiply',
                computedScope: PerformanceReviewComputedScope.per_row,
                displayOrder: 3,
                createdAt: new Date(),
                updatedAt: new Date(),
                computedSources: [
                  {
                    id: 'source_1',
                    sourceColumnId: 'col_weightage',
                    sortOrder: 1,
                    sourceColumn: {
                      id: 'col_weightage',
                      columnName: 'Weightage'
                    }
                  },
                  {
                    id: 'source_2',
                    sourceColumnId: 'col_rating',
                    sortOrder: 2,
                    sourceColumn: {
                      id: 'col_rating',
                      columnName: 'Rating'
                    }
                  }
                ]
              }
            ]
          },
          rows: [
            {
              id: 'template_row_1',
              rowOrder: 1,
              cells: [
                {
                  id: 'template_cell_weightage_1',
                  performanceReviewDefinitionColumnId: 'col_weightage',
                  valueText: null,
                  valueNumber: new Prisma.Decimal('5'),
                  valueDate: null,
                  attachmentId: null
                }
              ]
            }
          ]
        },
        rows: [
          {
            id: 'employee_row_1',
            rowOrder: 1,
            performanceReviewTemplateRowId: 'template_row_1',
            cells: [
              {
                id: 'cell_rating_1',
                performanceReviewDefinitionColumnId: 'col_rating',
                valueText: null,
                valueNumber: new Prisma.Decimal('4'),
                valueDate: null,
                attachmentId: null
              }
            ]
          }
        ],
        cells: [
          {
            id: 'review_cell_rating_1',
            valueText: null,
            valueNumber: new Prisma.Decimal('4'),
            valueDate: null,
            attachmentId: null,
            performanceReviewDefinitionColumn: {
              id: 'col_rating',
              filledBy: PerformanceReviewColumnFilledBy.manager,
              columnType: PerformanceReviewColumnType.variable
            }
          }
        ],
        stages: []
      } as FormatEmployeePerformanceReviewDetailInput['review']
    } satisfies FormatEmployeePerformanceReviewDetailInput);

    const scoreCell = detail.rows[0]?.cells.find(
      (cell) => cell.performanceReviewColumnId === 'col_score'
    );

    expect(scoreCell?.value).toBe('20');
  });

  it('uses a down-rows final score source once instead of repeating it per used row', () => {
    const review = {
      id: 'review_record_3',
      tenantId: 'tenant_1',
      performanceReviewTemplateId: 'template_1',
      performanceReviewDefinitionId: 'definition_1',
      performanceReviewTemplateAssignmentId: 'assignment_3',
      employeeId: 'employee_1',
      finalScore: null,
      finalScoreBandId: null,
      finalScoreComputedAt: null,
      createdAt: new Date('2026-06-01T00:00:00.000Z'),
      updatedAt: new Date('2026-06-01T00:00:00.000Z'),
      employee: {
        id: 'employee_1',
        displayName: 'Faisal',
        employeeCode: 'EMP001',
        email: 'faisal@example.com',
        designation: 'Engineer'
      },
      employeeCompletion: 'pending',
      managerCompletion: 'pending',
      hrCompletion: 'na',
      workflowStatus: 'in_progress',
      currentStageRole: 'manager',
        performanceReviewDefinition: {
          id: 'definition_1',
          columns: [
            {
              id: 'col_owner',
              filledBy: PerformanceReviewColumnFilledBy.owner,
              columnType: PerformanceReviewColumnType.fixed
            },
            {
              id: 'col_rating',
              filledBy: PerformanceReviewColumnFilledBy.manager,
              columnType: PerformanceReviewColumnType.variable
          },
          {
            id: 'col_total_score',
            filledBy: PerformanceReviewColumnFilledBy.system,
            columnType: PerformanceReviewColumnType.computed
          }
        ]
      },
      performanceReviewTemplate: {
        id: 'template_1',
        tenantId: 'tenant_1',
        performanceReviewDefinitionId: 'definition_1',
        templateName: 'FY-26 Alignment',
        description: null,
        cycleName: 'FY-26',
        cadence: PerformanceReviewTemplateCadence.half_yearly,
        periodStart: new Date('2026-01-01T00:00:00.000Z'),
        periodEnd: new Date('2026-06-30T00:00:00.000Z'),
        status: PerformanceReviewTemplateStatus.active,
        performanceReviewDefinition: {
          id: 'definition_1',
          name: 'Contribution',
          ownedBy: PerformanceReviewOwner.manager,
          finalScoreEnabled: true,
          finalScoreColumnId: 'col_total_score',
          finalScoreWeightColumnId: null,
          finalScoreAggregation: 'sum',
          columns: [
            {
              id: 'col_owner',
              tenantId: 'tenant_1',
              performanceReviewDefinitionId: 'definition_1',
              columnName: 'Contribution area',
              dataType: PerformanceReviewColumnDataType.text,
              filledBy: PerformanceReviewColumnFilledBy.owner,
              columnType: PerformanceReviewColumnType.fixed,
              ratingMin: null,
              ratingMax: null,
              computedOperation: null,
              computedScope: null,
              displayOrder: 1,
              createdAt: new Date(),
              updatedAt: new Date(),
              computedSources: []
            },
            {
              id: 'col_rating',
              tenantId: 'tenant_1',
              performanceReviewDefinitionId: 'definition_1',
              columnName: 'Rating',
              dataType: PerformanceReviewColumnDataType.rating,
              filledBy: PerformanceReviewColumnFilledBy.manager,
              columnType: PerformanceReviewColumnType.variable,
              ratingMin: 1,
              ratingMax: 5,
              computedOperation: null,
              computedScope: null,
              displayOrder: 2,
              createdAt: new Date(),
              updatedAt: new Date(),
              computedSources: []
            },
            {
              id: 'col_total_score',
              tenantId: 'tenant_1',
              performanceReviewDefinitionId: 'definition_1',
              columnName: 'Total score',
              dataType: PerformanceReviewColumnDataType.computed,
              filledBy: PerformanceReviewColumnFilledBy.system,
              columnType: PerformanceReviewColumnType.computed,
              ratingMin: null,
              ratingMax: null,
              computedOperation: 'sum',
              computedScope: PerformanceReviewComputedScope.down_rows,
              displayOrder: 3,
              createdAt: new Date(),
              updatedAt: new Date(),
              computedSources: [
                {
                  id: 'source_1',
                  sourceColumnId: 'col_rating',
                  sortOrder: 1,
                  sourceColumn: {
                    id: 'col_rating',
                    columnName: 'Rating'
                  }
                }
              ]
            }
          ]
        },
        rows: [
            {
              id: 'template_row_1',
              rowOrder: 1,
              cells: [
                {
                  id: 'template_cell_owner_1',
                  performanceReviewDefinitionColumnId: 'col_owner',
                  valueText: 'Area 1',
                  valueNumber: null,
                  valueDate: null,
                  attachmentId: null
                },
                {
                  id: 'template_cell_rating_1',
                  performanceReviewDefinitionColumnId: 'col_rating',
                  valueText: null,
                  valueNumber: new Prisma.Decimal('4'),
                  valueDate: null,
                  attachmentId: null
                }
              ]
            },
             {
               id: 'template_row_2',
               rowOrder: 2,
              cells: [
                {
                  id: 'template_cell_owner_2',
                  performanceReviewDefinitionColumnId: 'col_owner',
                  valueText: 'Area 2',
                  valueNumber: null,
                  valueDate: null,
                  attachmentId: null
                },
                {
                  id: 'template_cell_rating_2',
                  performanceReviewDefinitionColumnId: 'col_rating',
                  valueText: null,
                  valueNumber: new Prisma.Decimal('5'),
                  valueDate: null,
                  attachmentId: null
                }
              ]
            }
          ]
        },
      rows: [
        {
          id: 'employee_row_1',
          rowOrder: 1,
          performanceReviewTemplateRowId: 'template_row_1',
          cells: [
            {
              id: 'cell_rating_1',
              performanceReviewDefinitionColumnId: 'col_rating',
              valueText: null,
              valueNumber: new Prisma.Decimal('4'),
              valueDate: null,
              attachmentId: null
            }
          ]
        },
        {
          id: 'employee_row_2',
          rowOrder: 2,
          performanceReviewTemplateRowId: 'template_row_2',
          cells: [
            {
              id: 'cell_rating_2',
              performanceReviewDefinitionColumnId: 'col_rating',
              valueText: null,
              valueNumber: new Prisma.Decimal('5'),
              valueDate: null,
              attachmentId: null
            }
          ]
        }
      ],
      cells: [
        {
          id: 'review_cell_rating_1',
          valueText: null,
          valueNumber: new Prisma.Decimal('4'),
          valueDate: null,
          attachmentId: null,
          performanceReviewDefinitionColumn: {
            id: 'col_rating',
            filledBy: PerformanceReviewColumnFilledBy.manager,
            columnType: PerformanceReviewColumnType.variable
          }
        },
        {
          id: 'review_cell_rating_2',
          valueText: null,
          valueNumber: new Prisma.Decimal('5'),
          valueDate: null,
          attachmentId: null,
          performanceReviewDefinitionColumn: {
            id: 'col_rating',
            filledBy: PerformanceReviewColumnFilledBy.manager,
            columnType: PerformanceReviewColumnType.variable
          }
        }
      ],
      finalScoreBand: null
      ,
      stages: []
    } as FormatEmployeePerformanceReviewDetailInput['review'];

    const detail = performanceSettingsUtils.formatEmployeePerformanceReviewDetail({
      currentActor: 'manager',
      review
    } satisfies FormatEmployeePerformanceReviewDetailInput);

    const usedRowOrders = detail.rows.map((row) => row.rowOrder);
    const scoredValues = performanceSettingsUtils.resolveFinalScoreSourceValues({
      review,
      sourceColumnId: 'col_total_score',
      usedRowOrders,
      resolveValue: (rowOrder, columnId, path) => {
        const reviewWithComputedValues = performanceSettingsUtils.formatEmployeePerformanceReviewDetail({
          currentActor: 'manager',
          review
        } satisfies FormatEmployeePerformanceReviewDetailInput);
        const cell = reviewWithComputedValues.rows
          .find((row) => row.rowOrder === rowOrder)
          ?.cells.find((entry) => entry.performanceReviewColumnId === columnId);

        if (!cell || !cell.value) {
          return null;
        }

        void path;
        return new Prisma.Decimal(cell.value);
      }
    });

    expect(scoredValues).toHaveLength(1);
    expect(scoredValues[0]?.toString()).toBe('9');
  });

  it('computes weighted-average final score across used rows', () => {
    const review = {
      id: 'review_record_weighted',
      tenantId: 'tenant_1',
      performanceReviewTemplateId: 'template_weighted',
      performanceReviewDefinitionId: 'definition_weighted',
      performanceReviewTemplateAssignmentId: 'assignment_weighted',
      employeeId: 'employee_1',
      finalScore: null,
      finalScoreBandId: null,
      finalScoreComputedAt: null,
      createdAt: new Date('2026-06-01T00:00:00.000Z'),
      updatedAt: new Date('2026-06-01T00:00:00.000Z'),
      employee: {
        id: 'employee_1',
        displayName: 'Faisal',
        employeeCode: 'EMP001',
        email: 'faisal@example.com',
        designation: 'Engineer'
      },
      employeeCompletion: 'complete',
      managerCompletion: 'complete',
      hrCompletion: 'na',
      workflowStatus: 'in_progress',
      currentStageRole: 'manager',
      performanceReviewDefinition: {
        id: 'definition_weighted',
        columns: [
          {
            id: 'col_weightage',
            filledBy: PerformanceReviewColumnFilledBy.owner,
            columnType: PerformanceReviewColumnType.fixed
          },
          {
            id: 'col_rating',
            filledBy: PerformanceReviewColumnFilledBy.manager,
            columnType: PerformanceReviewColumnType.variable
          }
        ]
      },
      performanceReviewTemplate: {
        id: 'template_weighted',
        tenantId: 'tenant_1',
        performanceReviewDefinitionId: 'definition_weighted',
        templateName: 'Weekly Performance Review',
        description: null,
        cycleName: 'Week 1',
        cadence: PerformanceReviewTemplateCadence.weekly,
        periodStart: new Date('2026-06-01T00:00:00.000Z'),
        periodEnd: new Date('2026-06-05T00:00:00.000Z'),
        status: PerformanceReviewTemplateStatus.active,
        performanceReviewDefinition: {
          id: 'definition_weighted',
          name: 'Contribution',
          ownedBy: PerformanceReviewOwner.manager,
          finalScoreEnabled: true,
          finalScoreColumnId: 'col_rating',
          finalScoreWeightColumnId: 'col_weightage',
          finalScoreAggregation: 'weighted_average',
          columns: [
            {
              id: 'col_weightage',
              tenantId: 'tenant_1',
              performanceReviewDefinitionId: 'definition_weighted',
              columnName: 'Weightage',
              dataType: PerformanceReviewColumnDataType.number,
              filledBy: PerformanceReviewColumnFilledBy.owner,
              columnType: PerformanceReviewColumnType.fixed,
              ratingMin: null,
              ratingMax: null,
              computedOperation: null,
              computedScope: null,
              displayOrder: 1,
              createdAt: new Date(),
              updatedAt: new Date(),
              computedSources: []
            },
            {
              id: 'col_rating',
              tenantId: 'tenant_1',
              performanceReviewDefinitionId: 'definition_weighted',
              columnName: 'Rating',
              dataType: PerformanceReviewColumnDataType.rating,
              filledBy: PerformanceReviewColumnFilledBy.manager,
              columnType: PerformanceReviewColumnType.variable,
              ratingMin: 1,
              ratingMax: 5,
              computedOperation: null,
              computedScope: null,
              displayOrder: 2,
              createdAt: new Date(),
              updatedAt: new Date(),
              computedSources: []
            }
          ]
        },
        rows: []
      },
      rows: [],
      cells: [],
      finalScoreBand: null,
      stages: []
    } as FormatEmployeePerformanceReviewDetailInput['review'];

    const finalScore = performanceSettingsUtils.computeWeightedPerformanceReviewFinalScore({
      review,
      usedRowOrders: [1, 2],
      valueColumnId: 'col_rating',
      weightColumnId: 'col_weightage',
      resolveValue: (rowOrder, columnId) => {
        const values: Partial<Record<number, Record<string, string>>> = {
          1: {
            col_rating: '4',
            col_weightage: '5'
          },
          2: {
            col_rating: '2',
            col_weightage: '3'
          }
        };

        const value = values[rowOrder]?.[columnId];
        return value ? new Prisma.Decimal(value) : null;
      }
    });

    expect(finalScore?.toString()).toBe('3.25');
  });

  it('validates employee Performance Review list date filters', () => {
    expect(() => {
      performanceSettingsUtils.performanceReviewRecordFiltersSchema.parse({
        tenantId: 'tenant_1',
        ownerPath: 'hr',
        performanceReviewTemplateId: 'template_1',
        employeeName: 'Faisal',
        createdFrom: '2026-01-01',
        createdTo: '2026-12-31'
      });
    }).not.toThrow();

    expect(() => {
      performanceSettingsUtils.performanceReviewRecordFiltersSchema.parse({
        tenantId: 'tenant_1',
        ownerPath: 'manager',
        performanceReviewTemplateId: 'template_1',
        createdFrom: '2026-12-31',
        createdTo: '2026-01-01'
      });
    }).toThrow();
  });

  it('groups HR employee rows to the latest current Performance Review per employee', () => {
    type HrEmployeeReview = Parameters<
      typeof performanceSettingsUtils.buildHrEmployeePerformanceRows
    >[0][number];

    const reviews: HrEmployeeReview[] = [
      {
        id: 'review_new',
        tenantId: 'tenant_1',
        performanceReviewTemplateId: 'template_new',
        performanceReviewDefinitionId: 'definition_1',
        seriesId: 'series_1',
        performanceReviewName: 'Contribution',
        performanceReviewOwnedBy: 'manager',
        templateName: 'FY26 Contribution',
        cycleName: 'WEEK-27',
        periodStart: '2026-06-29',
        periodEnd: '2026-07-04',
        templateStatus: 'active',
        filledByEmployee: 'complete',
        filledByManager: 'pending',
        filledByHr: 'na',
        workflowStatus: 'in_progress',
        currentStageRole: 'manager',
        finalScore: null,
        finalScoreBand: null,
        finalScoreComputedAt: null,
        createdAt: '2026-06-29T00:00:00.000Z',
        updatedAt: '2026-06-29T00:00:00.000Z',
        employee: {
          id: 'employee_1',
          displayName: 'Ruchita Godse',
          employeeCode: 'EMP-1',
          email: 'ruchita@example.com',
          designation: 'Engineer',
          managerEmployeeId: 'manager_1',
          lineManagerName: 'Faisal Ali Shaikh',
          department: {
            id: 'dept_eng',
            name: 'Engineering',
            code: 'ENG'
          }
        }
      },
      {
        id: 'review_old',
        tenantId: 'tenant_1',
        performanceReviewTemplateId: 'template_old',
        performanceReviewDefinitionId: 'definition_1',
        seriesId: 'series_1',
        performanceReviewName: 'Contribution',
        performanceReviewOwnedBy: 'manager',
        templateName: 'FY26 Contribution',
        cycleName: 'WEEK-26',
        periodStart: '2026-06-22',
        periodEnd: '2026-06-28',
        templateStatus: 'closed',
        filledByEmployee: 'complete',
        filledByManager: 'complete',
        filledByHr: 'na',
        workflowStatus: 'finalized',
        currentStageRole: null,
        finalScore: 3.2,
        finalScoreBand: {
          id: 'band_good',
          label: 'Good',
          color: '#16a34a'
        },
        finalScoreComputedAt: '2026-06-28T00:00:00.000Z',
        createdAt: '2026-06-22T00:00:00.000Z',
        updatedAt: '2026-06-28T00:00:00.000Z',
        employee: {
          id: 'employee_1',
          displayName: 'Ruchita Godse',
          employeeCode: 'EMP-1',
          email: 'ruchita@example.com',
          designation: 'Engineer',
          managerEmployeeId: 'manager_1',
          lineManagerName: 'Faisal Ali Shaikh',
          department: {
            id: 'dept_eng',
            name: 'Engineering',
            code: 'ENG'
          }
        }
      }
    ];

    const rows = performanceSettingsUtils.buildHrEmployeePerformanceRows(reviews);

    expect(rows).toHaveLength(1);
    expect(rows[0]?.employee.displayName).toBe('Ruchita Godse');
    expect(rows[0]?.latestReview?.id).toBe('review_new');
  });

  it('filters HR employee Performance Reviews by department, manager, and status', () => {
    type HrEmployeeReview = Parameters<
      typeof performanceSettingsUtils.filterHrEmployeePerformanceSummaries
    >[0][number];

    const reviews: HrEmployeeReview[] = [
      {
        id: 'review_1',
        tenantId: 'tenant_1',
        performanceReviewTemplateId: 'template_1',
        performanceReviewDefinitionId: 'definition_1',
        seriesId: 'series_1',
        performanceReviewName: 'Contribution',
        performanceReviewOwnedBy: 'manager',
        templateName: 'FY26 Contribution',
        cycleName: 'WEEK-27',
        periodStart: '2026-06-29',
        periodEnd: '2026-07-04',
        templateStatus: 'active',
        filledByEmployee: 'complete',
        filledByManager: 'pending',
        filledByHr: 'na',
        workflowStatus: 'in_progress',
        currentStageRole: 'manager',
        finalScore: null,
        finalScoreBand: null,
        finalScoreComputedAt: null,
        createdAt: '2026-06-29T00:00:00.000Z',
        updatedAt: '2026-06-29T00:00:00.000Z',
        employee: {
          id: 'employee_1',
          displayName: 'Ruchita Godse',
          employeeCode: 'EMP-1',
          email: 'ruchita@example.com',
          designation: 'Engineer',
          managerEmployeeId: 'manager_1',
          lineManagerName: 'Faisal Ali Shaikh',
          department: {
            id: 'dept_eng',
            name: 'Engineering',
            code: 'ENG'
          }
        }
      },
      {
        id: 'review_2',
        tenantId: 'tenant_1',
        performanceReviewTemplateId: 'template_2',
        performanceReviewDefinitionId: 'definition_2',
        seriesId: 'series_2',
        performanceReviewName: 'Alignment',
        performanceReviewOwnedBy: 'hr',
        templateName: 'FY26 Alignment',
        cycleName: 'Q1',
        periodStart: '2026-04-01',
        periodEnd: '2026-06-30',
        templateStatus: 'closed',
        filledByEmployee: 'complete',
        filledByManager: 'complete',
        filledByHr: 'complete',
        workflowStatus: 'finalized',
        currentStageRole: null,
        finalScore: 4.2,
        finalScoreBand: {
          id: 'band_vg',
          label: 'Very Good',
          color: '#0ea5e9'
        },
        finalScoreComputedAt: '2026-06-30T00:00:00.000Z',
        createdAt: '2026-04-01T00:00:00.000Z',
        updatedAt: '2026-06-30T00:00:00.000Z',
        employee: {
          id: 'employee_2',
          displayName: 'Khizar Shaikh',
          employeeCode: 'EMP-2',
          email: 'khizar@example.com',
          designation: 'Designer',
          managerEmployeeId: 'manager_2',
          lineManagerName: 'Rajeev Kumar',
          department: {
            id: 'dept_design',
            name: 'Design',
            code: 'DSN'
          }
        }
      }
    ];

    const filtered = performanceSettingsUtils.filterHrEmployeePerformanceSummaries(reviews, {
      departmentId: 'dept_eng',
      managerEmployeeId: 'manager_1',
      status: 'awaiting_manager'
    });

    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.employee.displayName).toBe('Ruchita Godse');
  });

  it('builds HR top performer cards from finalized scores only using period end windows', () => {
    type HrEmployeeReview = Parameters<
      typeof performanceSettingsUtils.buildHrEmployeeTopPerformerSummary
    >[0][number];

    const reviews: HrEmployeeReview[] = [
      {
        id: 'review_july_best',
        tenantId: 'tenant_1',
        performanceReviewTemplateId: 'template_1',
        performanceReviewDefinitionId: 'definition_1',
        seriesId: 'series_1',
        performanceReviewName: 'Contribution',
        performanceReviewOwnedBy: 'manager',
        templateName: 'FY26 Contribution',
        cycleName: 'WEEK-27',
        periodStart: '2026-06-29',
        periodEnd: '2026-07-04',
        templateStatus: 'closed',
        filledByEmployee: 'complete',
        filledByManager: 'complete',
        filledByHr: 'na',
        workflowStatus: 'finalized',
        currentStageRole: null,
        finalScore: 4.4,
        finalScoreBand: {
          id: 'band_vg',
          label: 'Very Good',
          color: '#0ea5e9'
        },
        finalScoreComputedAt: '2026-07-04T00:00:00.000Z',
        createdAt: '2026-06-29T00:00:00.000Z',
        updatedAt: '2026-07-04T00:00:00.000Z',
        employee: {
          id: 'employee_1',
          displayName: 'Ruchita Godse',
          employeeCode: 'EMP-1',
          email: 'ruchita@example.com',
          designation: 'Engineer',
          managerEmployeeId: 'manager_1',
          lineManagerName: 'Faisal Ali Shaikh',
          department: {
            id: 'dept_eng',
            name: 'Engineering',
            code: 'ENG'
          }
        }
      },
      {
        id: 'review_july_in_progress',
        tenantId: 'tenant_1',
        performanceReviewTemplateId: 'template_2',
        performanceReviewDefinitionId: 'definition_1',
        seriesId: 'series_1',
        performanceReviewName: 'Contribution',
        performanceReviewOwnedBy: 'manager',
        templateName: 'FY26 Contribution',
        cycleName: 'WEEK-28',
        periodStart: '2026-07-06',
        periodEnd: '2026-07-11',
        templateStatus: 'active',
        filledByEmployee: 'complete',
        filledByManager: 'pending',
        filledByHr: 'na',
        workflowStatus: 'in_progress',
        currentStageRole: 'manager',
        finalScore: 5,
        finalScoreBand: null,
        finalScoreComputedAt: null,
        createdAt: '2026-07-06T00:00:00.000Z',
        updatedAt: '2026-07-06T00:00:00.000Z',
        employee: {
          id: 'employee_2',
          displayName: 'Khizar Shaikh',
          employeeCode: 'EMP-2',
          email: 'khizar@example.com',
          designation: 'Designer',
          managerEmployeeId: 'manager_2',
          lineManagerName: 'Rajeev Kumar',
          department: {
            id: 'dept_design',
            name: 'Design',
            code: 'DSN'
          }
        }
      }
    ];

    const summary = performanceSettingsUtils.buildHrEmployeeTopPerformerSummary(
      reviews,
      '2026-07-15'
    );

    expect(summary.topPerformerThisMonth?.employeeName).toBe('Ruchita Godse');
    expect(summary.topPerformerThisMonth?.finalScore).toBe(4.4);
  });
});
