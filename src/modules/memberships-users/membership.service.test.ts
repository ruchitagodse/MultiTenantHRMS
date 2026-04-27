import { describe, expect, it } from 'vitest';
import { membershipUserUtils } from '@/modules/memberships-users';

describe('membershipUserUtils', () => {
  it('normalizes emails to lowercase and trimmed', () => {
    expect(membershipUserUtils.normalizeEmail(' Admin@Example.com ')).toBe(
      'admin@example.com'
    );
  });
});
