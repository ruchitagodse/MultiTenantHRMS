import { describe, expect, it } from 'vitest';
import { workManagementUtils } from '@/modules/work-management';

describe('workManagementUtils', () => {
  it('treats only active employment as assignable', () => {
    expect(workManagementUtils.isActiveEmploymentStatus('active')).toBe(true);
    expect(workManagementUtils.isActiveEmploymentStatus('inactive')).toBe(false);
    expect(workManagementUtils.isActiveEmploymentStatus('terminated')).toBe(false);
  });

  it('grants creator edit access, assignee status access, and manager reassign access', () => {
    const permissions = workManagementUtils.computeTaskPermissions(
      {
        createdByMembershipId: 'creator-membership',
        assigneeMembershipId: 'assignee-membership',
        assigneeEmployeeId: 'employee-2',
        status: 'pending',
        archivedAt: null
      },
      {
        membershipId: 'creator-membership',
        employeeId: 'employee-1',
        directReportIds: ['employee-2'],
        isTenantAdmin: false
      }
    );

    expect(permissions.canEdit).toBe(true);
    expect(permissions.canArchive).toBe(true);
    expect(permissions.canUpdateStatus).toBe(false);
    expect(permissions.canReassign).toBe(true);
  });

  it('removes mutation permissions for archived tasks', () => {
    const permissions = workManagementUtils.computeTaskPermissions(
      {
        createdByMembershipId: 'creator-membership',
        assigneeMembershipId: 'assignee-membership',
        assigneeEmployeeId: 'employee-2',
        status: 'completed',
        archivedAt: new Date()
      },
      {
        membershipId: 'assignee-membership',
        employeeId: 'employee-2',
        directReportIds: [],
        isTenantAdmin: false
      }
    );

    expect(permissions.canEdit).toBe(false);
    expect(permissions.canArchive).toBe(false);
    expect(permissions.canUpdateStatus).toBe(false);
    expect(permissions.canLogTime).toBe(false);
    expect(permissions.canReassign).toBe(false);
  });

  it('allows category sharing only for managers with direct reports', () => {
    expect(workManagementUtils.canManagerShareCategory(2)).toBe(true);
    expect(workManagementUtils.canManagerShareCategory(0)).toBe(false);
    expect(workManagementUtils.resolveCategoryShareWithDirectReports(true, 2)).toBe(true);
    expect(workManagementUtils.resolveCategoryShareWithDirectReports(false, 2)).toBe(false);
    expect(workManagementUtils.resolveCategoryShareWithDirectReports(true, 0)).toBe(false);
    expect(workManagementUtils.resolveCategoryShareWithDirectReports(undefined, 0, true)).toBe(true);
  });

  it('includes reportee projects outside the manager project scope', () => {
    expect(workManagementUtils.mergeManagerTeamProjectIds(
      ['manager-project', null],
      ['reportee-project', 'manager-project', undefined]
    )).toEqual(['manager-project', 'reportee-project']);
  });

  it('requires the planned start date to be on or before the end date', () => {
    expect(() => workManagementUtils.validateTaskDateRange(new Date('2026-07-02'), new Date('2026-07-01'))).toThrow(
      'Start date cannot be after end date'
    );
    expect(() => workManagementUtils.validateTaskDateRange(new Date('2026-07-01'), new Date('2026-07-01'))).not.toThrow();
    expect(() => workManagementUtils.validateTaskDateRange(null, new Date('2026-07-01'))).not.toThrow();
  });

  it('allows time-log changes for the full calendar day after entry', () => {
    const createdAt = new Date('2026-10-08T15:00:00.000Z');

    expect(workManagementUtils.isTimeLogEditable(createdAt, new Date('2026-10-09T00:00:00.000Z'))).toBe(true);
    expect(workManagementUtils.isTimeLogEditable(createdAt, new Date('2026-10-09T23:59:59.999Z'))).toBe(true);
    expect(workManagementUtils.isTimeLogEditable(createdAt, new Date('2026-10-10T00:00:00.000Z'))).toBe(false);
  });

  it('uses the original entry timestamp, not the work date, for the deadline', () => {
    const createdAt = new Date('2026-10-08T15:00:00.000Z');
    const workDate = new Date('2026-10-02T10:00:00.000Z');

    expect(workManagementUtils.isTimeLogEditable(createdAt, new Date('2026-10-09T23:59:59.999Z'))).toBe(true);
    expect(workManagementUtils.isTimeLogEditable(createdAt, new Date('2026-10-10T00:00:00.000Z'))).toBe(false);
    expect(workDate.getTime()).toBeLessThan(createdAt.getTime());
  });

  it('uses the configured edit window and tenant timezone', () => {
    const createdAt = new Date('2026-10-08T23:30:00.000Z');

    expect(workManagementUtils.isTimeLogEditable(createdAt, new Date('2026-10-10T17:59:59.999Z'), 1, 'Asia/Calcutta')).toBe(true);
    expect(workManagementUtils.isTimeLogEditable(createdAt, new Date('2026-10-10T18:00:00.000Z'), 1, 'Asia/Calcutta')).toBe(false);
    expect(workManagementUtils.isTimeLogEditable(createdAt, new Date('2026-10-09T17:59:59.999Z'), 0, 'Asia/Calcutta')).toBe(true);
    expect(workManagementUtils.isTimeLogEditable(createdAt, new Date('2026-10-09T18:00:00.000Z'), 0, 'Asia/Calcutta')).toBe(false);
  });
});
