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
});
