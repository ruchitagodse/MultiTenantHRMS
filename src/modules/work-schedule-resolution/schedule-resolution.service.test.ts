import { describe, expect, it } from 'vitest';
import {
  buildScheduleResolutionLayers,
  resolveScheduleResolutionForDate,
  type ResolvedMonthScheduleAssignment,
  type WorkScheduleResolutionSnapshot
} from './schedule-resolution.service';

const employee = {
  id: 'employee-a',
  tenantId: 'tenant-a',
  departmentId: 'department-a',
  officeId: 'office-a',
  office: 'Head office'
};

const resolution = (source: WorkScheduleResolutionSnapshot['source']) =>
  ({
    source,
    sourceLabel: source,
    assignmentId: `${source}-assignment`,
    effectiveFrom: '2026-01-01T00:00:00.000Z',
    effectiveTo: null,
    workSchedule: { id: `${source}-schedule` }
  }) as unknown as WorkScheduleResolutionSnapshot;

const assignment = (
  source: ResolvedMonthScheduleAssignment['assigneeType'],
  assigneeId: string | null,
  effectiveFrom: string,
  effectiveTo: string | null = null
) =>
  ({
    id: `${source}-${effectiveFrom}`,
    assigneeType: source,
    assigneeId,
    effectiveFrom: new Date(effectiveFrom),
    effectiveTo: effectiveTo ? new Date(effectiveTo) : null,
    workSchedule: { id: `${source}-schedule` }
  }) as unknown as ResolvedMonthScheduleAssignment;

describe('work schedule resolution', () => {
  it('orders employee, department, office, and tenant schedule layers', () => {
    expect(buildScheduleResolutionLayers(employee, 'office-a')).toEqual([
      { assigneeType: 'employee', assigneeId: 'employee-a', label: 'Employee override' },
      {
        assigneeType: 'department',
        assigneeId: 'department-a',
        label: 'Department assignment'
      },
      { assigneeType: 'office', assigneeId: 'office-a', label: 'Office assignment' },
      { assigneeType: 'tenant', assigneeId: null, label: 'Tenant default schedule' }
    ]);
  });

  it('uses an effective employee assignment before lower-precedence assignments', () => {
    const result = resolveScheduleResolutionForDate({
      targetDate: new Date('2026-04-15T12:00:00.000Z'),
      layers: buildScheduleResolutionLayers(employee, 'office-a'),
      assignments: [
        assignment('tenant', null, '2026-01-01T00:00:00.000Z'),
        assignment('department', 'department-a', '2026-01-01T00:00:00.000Z'),
        assignment('employee', 'employee-a', '2026-04-01T00:00:00.000Z')
      ],
      fallbackResolution: resolution('tenant')
    });

    expect(result?.source).toBe('employee');
    expect(result?.assignmentId).toBe('employee-2026-04-01T00:00:00.000Z');
  });

  it('uses the default schedule only when no effective assignment can be resolved', () => {
    const result = resolveScheduleResolutionForDate({
      targetDate: new Date('2026-04-15T12:00:00.000Z'),
      layers: buildScheduleResolutionLayers(employee, 'office-a'),
      assignments: [
        assignment('employee', 'employee-a', '2026-01-01T00:00:00.000Z', '2026-03-31T00:00:00.000Z')
      ],
      fallbackResolution: resolution('tenant')
    });

    expect(result).toEqual(resolution('tenant'));
  });

  it('does not manufacture a schedule when neither assignments nor a default exist', () => {
    expect(
      resolveScheduleResolutionForDate({
        targetDate: new Date('2026-04-15T12:00:00.000Z'),
        layers: buildScheduleResolutionLayers(employee, 'office-a'),
        assignments: [],
        fallbackResolution: null
      })
    ).toBeNull();
  });
});
