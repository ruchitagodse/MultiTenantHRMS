import { AppError, ValidationError } from '@/shared/errors';

// Round upwards so even one millisecond after an integer-minute grace cutoff is late.
export const calculateLoginLateMinutes = (loginAt: Date, scheduledStartAt: Date) =>
  Math.max(0, Math.ceil((loginAt.getTime() - scheduledStartAt.getTime()) / 60_000));

export class LateLoginReasonRequiredError extends AppError {
  readonly statusCode = 400;
  readonly errorCode = 'LATE_LOGIN_REASON_REQUIRED';

  constructor() {
    super('You are logging in late. Please enter a reason.');
  }
}

export const validateLateLoginReason = (input: {
  loginAt: Date;
  scheduledStartAt: Date | null;
  enabled: boolean;
  graceMinutes: number;
  reason?: unknown;
}): string | null => {
  if (
    !input.enabled ||
    !input.scheduledStartAt ||
    input.loginAt.getTime() <= input.scheduledStartAt.getTime() + input.graceMinutes * 60_000
  ) {
    return null;
  }

  if (input.reason != null && typeof input.reason !== 'string') {
    throw new ValidationError('Late-login reason must be text');
  }
  const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
  if (!reason) throw new LateLoginReasonRequiredError();
  if (reason.length > 500) {
    throw new ValidationError('Late-login reason must be 500 characters or fewer');
  }
  return reason;
};
