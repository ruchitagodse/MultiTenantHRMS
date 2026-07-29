import { describe, expect, it } from 'vitest';
import { hireOnboardingUtils } from '@/modules/hire/hire-onboarding.service';

describe('hireOnboardingUtils', () => {
  it('derives full track for our payroll categories', () => {
    expect(hireOnboardingUtils.resolveOnboardingTrack('internal_on_roll', 'internal')).toBe('full');
    expect(hireOnboardingUtils.resolveOnboardingTrack('contractor', 'agency_payroll_at_client')).toBe('full');
    expect(hireOnboardingUtils.resolveOnboardingTrack('managed_on_roll', 'internal')).toBe('full');
  });

  it('derives light track for client payroll commission placements', () => {
    expect(hireOnboardingUtils.resolveOnboardingTrack('commission_placement', 'client_payroll')).toBe('light');
  });

  it('builds D-7, D-3, and D-1 joining reminders', () => {
    const reminders = hireOnboardingUtils.buildReminderSchedule(new Date('2026-08-10T00:00:00.000Z'));

    expect(reminders.map((item) => item.label)).toEqual(['D-7', 'D-3', 'D-1']);
    expect(reminders.every((item) => item.status === 'pending')).toBe(true);
  });

  it('marks cases ready to join when joining date is confirmed and BGV is cleared', () => {
    expect(
      hireOnboardingUtils.resolvePrejoiningProgress({
        confirmedJoiningDate: new Date('2026-08-10T00:00:00.000Z'),
        bgvRequired: true,
        bgvStatus: 'cleared'
      })
    ).toEqual({
      overallStatus: 'ready_to_join',
      prejoiningStatus: 'ready_to_join'
    });
  });

  it('keeps full-track cases in pre-joining while BGV is still running', () => {
    expect(
      hireOnboardingUtils.resolvePrejoiningProgress({
        confirmedJoiningDate: new Date('2026-08-10T00:00:00.000Z'),
        bgvRequired: true,
        bgvStatus: 'in_progress'
      })
    ).toEqual({
      overallStatus: 'pre_joining',
      prejoiningStatus: 'bgv_in_progress'
    });
  });

  it('marks withdrawn cases correctly', () => {
    expect(
      hireOnboardingUtils.resolvePrejoiningProgress({
        confirmedJoiningDate: new Date('2026-08-10T00:00:00.000Z'),
        bgvRequired: false,
        bgvStatus: 'not_required',
        withdrawn: true
      })
    ).toEqual({
      overallStatus: 'withdrawn',
      prejoiningStatus: 'withdrawn'
    });
  });

  it('requires induction only for internal and managed on-roll categories', () => {
    expect(hireOnboardingUtils.requiresInductionForCategory('internal_on_roll')).toBe(true);
    expect(hireOnboardingUtils.requiresInductionForCategory('managed_on_roll')).toBe(true);
    expect(hireOnboardingUtils.requiresInductionForCategory('contractor')).toBe(false);
    expect(hireOnboardingUtils.requiresInductionForCategory('commission_placement')).toBe(false);
  });

  it('skips asset allocation only for commission placements', () => {
    expect(hireOnboardingUtils.supportsAssetAllocationForCategory('internal_on_roll')).toBe(true);
    expect(hireOnboardingUtils.supportsAssetAllocationForCategory('managed_on_roll')).toBe(true);
    expect(hireOnboardingUtils.supportsAssetAllocationForCategory('contractor')).toBe(true);
    expect(hireOnboardingUtils.supportsAssetAllocationForCategory('commission_placement')).toBe(false);
  });

  it('triggers payroll only for internal and managed on-roll categories', () => {
    expect(hireOnboardingUtils.shouldTriggerPayrollForCategory('internal_on_roll')).toBe(true);
    expect(hireOnboardingUtils.shouldTriggerPayrollForCategory('managed_on_roll')).toBe(true);
    expect(hireOnboardingUtils.shouldTriggerPayrollForCategory('contractor')).toBe(false);
    expect(hireOnboardingUtils.shouldTriggerPayrollForCategory('commission_placement')).toBe(false);
  });

  it('derives acknowledged asset status from timestamps when not explicitly provided', () => {
    expect(
      hireOnboardingUtils.resolveAssetAllocationStatus({
        issuedAt: new Date('2026-08-10T00:00:00.000Z'),
        acknowledgedAt: new Date('2026-08-11T00:00:00.000Z')
      })
    ).toBe('acknowledged');

    expect(
      hireOnboardingUtils.resolveAssetAllocationStatus({
        issuedAt: new Date('2026-08-10T00:00:00.000Z'),
        acknowledgedAt: null
      })
    ).toBe('allocated');
  });

  it('marks full-track onboarding as completed only when all closure criteria except HR close are satisfied', () => {
    expect(
      hireOnboardingUtils.buildCompletionSnapshot({
        track: 'full',
        mandatoryDocsComplete: true,
        joinedComplete: true,
        inductionApplicable: true,
        inductionComplete: true,
        assetsApplicable: true,
        assetsAcknowledged: true,
        managerOrSpocConfirmed: true,
        hrClosed: false
      })
    ).toMatchObject({
      mandatoryDocsComplete: true,
      joinedComplete: true,
      inductionComplete: true,
      assetsAcknowledged: true,
      managerOrSpocConfirmed: true,
      hrClosed: false,
      status: 'completed'
    });
  });

  it('keeps full-track onboarding pending while manager or SPOC confirmation is missing', () => {
    expect(
      hireOnboardingUtils.buildCompletionSnapshot({
        track: 'full',
        mandatoryDocsComplete: true,
        joinedComplete: true,
        inductionApplicable: true,
        inductionComplete: true,
        assetsApplicable: true,
        assetsAcknowledged: true,
        managerOrSpocConfirmed: false,
        hrClosed: false
      }).status
    ).toBe('pending_activities');
  });

  it('keeps onboarding in progress until joining is recorded', () => {
    expect(
      hireOnboardingUtils.buildCompletionSnapshot({
        track: 'full',
        mandatoryDocsComplete: true,
        joinedComplete: false,
        inductionApplicable: true,
        inductionComplete: true,
        assetsApplicable: true,
        assetsAcknowledged: true,
        managerOrSpocConfirmed: true,
        hrClosed: false
      }).status
    ).toBe('in_progress');
  });

  it('marks onboarding closed after HR closure is recorded', () => {
    expect(
      hireOnboardingUtils.buildCompletionSnapshot({
        track: 'full',
        mandatoryDocsComplete: true,
        joinedComplete: true,
        inductionApplicable: true,
        inductionComplete: true,
        assetsApplicable: true,
        assetsAcknowledged: true,
        managerOrSpocConfirmed: true,
        hrClosed: true
      }).status
    ).toBe('closed');
  });

  it('treats light-track onboarding as complete once joining is done', () => {
    expect(
      hireOnboardingUtils.buildCompletionSnapshot({
        track: 'light',
        mandatoryDocsComplete: false,
        joinedComplete: true,
        inductionApplicable: false,
        inductionComplete: false,
        assetsApplicable: false,
        assetsAcknowledged: false,
        managerOrSpocConfirmed: false,
        hrClosed: false
      })
    ).toMatchObject({
      mandatoryDocsComplete: true,
      inductionComplete: true,
      assetsAcknowledged: true,
        managerOrSpocConfirmed: true,
        status: 'completed'
      });
  });

  it('keeps light-track onboarding in progress until joining is done', () => {
    expect(
      hireOnboardingUtils.buildCompletionSnapshot({
        track: 'light',
        mandatoryDocsComplete: false,
        joinedComplete: false,
        inductionApplicable: false,
        inductionComplete: false,
        assetsApplicable: false,
        assetsAcknowledged: false,
        managerOrSpocConfirmed: false,
        hrClosed: false
      }).status
    ).toBe('in_progress');
  });

  it('marks light-track onboarding closed after HR closure', () => {
    expect(
      hireOnboardingUtils.buildCompletionSnapshot({
        track: 'light',
        mandatoryDocsComplete: false,
        joinedComplete: true,
        inductionApplicable: false,
        inductionComplete: false,
        assetsApplicable: false,
        assetsAcknowledged: false,
        managerOrSpocConfirmed: false,
        hrClosed: true
      }).status
    ).toBe('closed');
  });
});
