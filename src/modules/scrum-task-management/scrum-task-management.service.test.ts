import { describe, expect, it } from 'vitest';
import { scrumTaskManagementUtils } from '@/modules/scrum-task-management';

describe('scrumTaskManagementUtils', () => {
  it('normalizes and validates project keys', () => {
    expect(scrumTaskManagementUtils.normalizeProjectKey(' hrms ')).toBe('HRMS');
    expect(scrumTaskManagementUtils.isValidProjectKey('HR')).toBe(true);
    expect(scrumTaskManagementUtils.isValidProjectKey('HRMS2026')).toBe(true);
    expect(scrumTaskManagementUtils.isValidProjectKey('h')).toBe(false);
    expect(scrumTaskManagementUtils.isValidProjectKey('hrms-project')).toBe(false);
  });

  it('enforces configured story point scales', () => {
    expect(scrumTaskManagementUtils.isAllowedStoryPoints('fibonacci', 13)).toBe(true);
    expect(scrumTaskManagementUtils.isAllowedStoryPoints('fibonacci', 4)).toBe(false);
    expect(scrumTaskManagementUtils.isAllowedStoryPoints('linear', 4)).toBe(true);
    expect(scrumTaskManagementUtils.isAllowedStoryPoints('linear', 8)).toBe(false);
  });

  it('identifies project lead roles separately from delivery roles', () => {
    expect(scrumTaskManagementUtils.isProjectLeadRole('product_owner')).toBe(true);
    expect(scrumTaskManagementUtils.isProjectLeadRole('scrum_master')).toBe(true);
    expect(scrumTaskManagementUtils.isProjectLeadRole('developer')).toBe(false);
  });

  it('counts working days while excluding holidays and leave dates', () => {
    const excluded = new Set(['2026-05-13']);
    expect(
      scrumTaskManagementUtils.countWorkingDays(
        new Date('2026-05-11T00:00:00.000Z'),
        new Date('2026-05-15T00:00:00.000Z'),
        ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
        excluded
      )
    ).toBe(4);
  });

  it('classifies due dates for board filtering', () => {
    const today = new Date('2026-05-14T10:00:00.000Z');
    expect(scrumTaskManagementUtils.getDueBucket(new Date('2026-05-14T18:00:00.000Z'), today)).toBe('today');
    expect(scrumTaskManagementUtils.getDueBucket(new Date('2026-05-13T18:00:00.000Z'), today)).toBe('overdue');
    expect(scrumTaskManagementUtils.getDueBucket(new Date('2026-05-15T18:00:00.000Z'), today)).toBe('upcoming');
  });
});
