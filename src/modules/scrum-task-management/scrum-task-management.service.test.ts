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

  it('sanitizes rich-text HTML to an allowlist and strips attributes', () => {
    expect(scrumTaskManagementUtils.sanitizeRichTextHtml(null)).toBeNull();
    // Formatting tags survive but lose all attributes.
    expect(
      scrumTaskManagementUtils.sanitizeRichTextHtml('<p class="x" onclick="evil()">Hi <strong>there</strong></p>')
    ).toBe('<p>Hi <strong>there</strong></p>');
    // Dangerous tags are removed entirely (script/style blocks drop their content too).
    expect(scrumTaskManagementUtils.sanitizeRichTextHtml('<img src=x onerror="alert(1)">text')).toBe('text');
    expect(scrumTaskManagementUtils.sanitizeRichTextHtml('<script>alert(1)</script><p>safe</p>')).toBe('<p>safe</p>');
    // javascript: links cannot survive because anchors are not in the allowlist.
    expect(scrumTaskManagementUtils.sanitizeRichTextHtml('<a href="javascript:alert(1)">click</a>')).toBe('click');
  });
});
