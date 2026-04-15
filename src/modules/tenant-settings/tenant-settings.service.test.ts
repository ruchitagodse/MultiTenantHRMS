import { tenantSettingsUtils } from '@/modules/tenant-settings';

describe('tenant-settings utilities', () => {
  it('accepts a valid IANA timezone', () => {
    expect(() =>
      tenantSettingsUtils.assertValidTimezone('Asia/Calcutta')
    ).not.toThrow();
  });

  it('rejects an invalid timezone', () => {
    expect(() =>
      tenantSettingsUtils.assertValidTimezone('Mars/OlympusMons')
    ).toThrow();
  });

  it('exposes the default timezone', () => {
    expect(tenantSettingsUtils.DEFAULT_TIMEZONE).toBe('Asia/Calcutta');
  });

  it('requires the full onboarding field set', () => {
    expect(
      tenantSettingsUtils.areRequiredOnboardingFieldsComplete({
        legalCompanyName: 'UJustBe Private Limited',
        industryType: 'IT Services',
        companySize: '1-50',
        registeredAddress: 'Kolkata, India',
        adminMobileNumber: '9999999999',
        defaultTimezone: 'Asia/Calcutta'
      })
    ).toBe(true);

    expect(
      tenantSettingsUtils.areRequiredOnboardingFieldsComplete({
        legalCompanyName: 'UJustBe Private Limited',
        industryType: null,
        companySize: '1-50',
        registeredAddress: 'Kolkata, India',
        adminMobileNumber: '9999999999',
        defaultTimezone: 'Asia/Calcutta'
      })
    ).toBe(false);
  });
});
