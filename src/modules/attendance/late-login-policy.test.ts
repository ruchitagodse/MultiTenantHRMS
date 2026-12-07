import { describe, expect, it } from 'vitest';
import { calculateLoginLateMinutes, validateLateLoginReason } from './late-login-policy';

const scheduledStartAt = new Date('2026-12-04T09:00:00+05:30');
const input = {
  scheduledStartAt,
  loginAt: new Date('2026-12-04T09:16:00+05:30'),
  enabled: true,
  graceMinutes: 15
};

describe('late-login reason policy', () => {
  it.each(['2026-12-04T08:59:00+05:30', '2026-12-04T09:15:00+05:30'])(
    'allows login without a reason before or at the cutoff (%s)', (time) => {
      expect(validateLateLoginReason({ ...input, loginAt: new Date(time) })).toBeNull();
    }
  );

  it.each([undefined, '', '  \n '])('requires a nonblank reason after the cutoff', (reason) => {
    expect(() => validateLateLoginReason({ ...input, reason })).toThrow(
      expect.objectContaining({ errorCode: 'LATE_LOGIN_REASON_REQUIRED' })
    );
  });

  it('requires a reason immediately after the cutoff and agrees with report minutes', () => {
    const loginAt = new Date('2026-12-04T09:15:00.001+05:30');
    expect(() => validateLateLoginReason({ ...input, loginAt })).toThrow();
    expect(calculateLoginLateMinutes(loginAt, scheduledStartAt)).toBe(16);
    expect(calculateLoginLateMinutes(new Date('2026-12-04T09:15:00+05:30'), scheduledStartAt)).toBe(15);
  });

  it('trims and accepts a submitted reason', () => {
    expect(validateLateLoginReason({ ...input, reason: '  Train delayed  ' })).toBe('Train delayed');
  });

  it('does not collect a reason when the late-mark policy is disabled or no start exists', () => {
    expect(validateLateLoginReason({ ...input, enabled: false })).toBeNull();
    expect(validateLateLoginReason({ ...input, scheduledStartAt: null })).toBeNull();
  });

  it('supports zero grace', () => {
    expect(() => validateLateLoginReason({
      ...input, graceMinutes: 0, loginAt: new Date(scheduledStartAt.getTime() + 1)
    })).toThrow();
  });

  it.each([123, {}, 'x'.repeat(501)])('rejects invalid or oversized reasons', (reason) => {
    expect(() => validateLateLoginReason({ ...input, reason })).toThrow();
  });

  it('allows the maximum reason length', () => {
    expect(validateLateLoginReason({ ...input, reason: 'x'.repeat(500) })).toHaveLength(500);
  });
});
