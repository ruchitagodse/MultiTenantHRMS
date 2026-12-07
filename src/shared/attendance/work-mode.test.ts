import { describe, expect, it } from 'vitest';
import { getAllowedAttendanceWorkModes, getSelectedAttendanceWorkMode } from './work-mode';

describe('attendance work-mode selection', () => {
  it.each(['wfo', 'wfh'] as const)('shows and auto-selects the assigned %s mode', (assignment) => {
    const allowed = getAllowedAttendanceWorkModes(assignment);
    expect(allowed).toEqual([assignment]);
    expect(getSelectedAttendanceWorkMode(allowed, null)).toBe(assignment);
    expect(getSelectedAttendanceWorkMode(allowed, assignment === 'wfo' ? 'wfh' : 'wfo')).toBe(assignment);
  });

  it('offers both modes to hybrid employees and waits for their choice', () => {
    const allowed = getAllowedAttendanceWorkModes('hybrid');
    expect(allowed).toEqual(['wfh', 'wfo']);
    expect(getSelectedAttendanceWorkMode(allowed, null)).toBeNull();
    expect(getSelectedAttendanceWorkMode(allowed, 'wfh')).toBe('wfh');
    expect(getSelectedAttendanceWorkMode(allowed, 'wfo')).toBe('wfo');
  });

  it('preserves the existing unrestricted behavior when no assignment is configured', () => {
    expect(getAllowedAttendanceWorkModes(null)).toEqual(['wfh', 'wfo']);
    expect(getSelectedAttendanceWorkMode(getAllowedAttendanceWorkModes(null), null)).toBeNull();
  });
});
