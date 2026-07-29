import { describe, expect, it } from 'vitest';
import {
  listModuleRoleRegistry,
  moduleAccessUtils
} from '@/modules/module-access';

describe('moduleAccessUtils', () => {
  it('registers the Hire module roles', () => {
    const registry = listModuleRoleRegistry();
    const hireModule = registry.modules.find((module) => module.key === 'hire');

    expect(hireModule?.roles.map((role) => role.key)).toEqual([
      'recruiter',
      'ta_lead',
      'hiring_manager',
      'account_manager',
      'hr_manager',
      'finance',
      'hire_admin',
      'management'
    ]);
  });

  it('deduplicates role keys while preserving order', () => {
    expect(moduleAccessUtils.uniqueRoleKeys(['recruiter', 'finance', 'recruiter'])).toEqual([
      'recruiter',
      'finance'
    ]);
  });

  it('rejects invalid module and role keys', () => {
    expect(() => moduleAccessUtils.getModuleDefinition('unknown')).toThrow('Unknown module');
    expect(() =>
      { moduleAccessUtils.assertRoleKeysBelongToModule('hire', ['recruiter', 'unknown']); }
    ).toThrow('Unknown role');
  });
});
