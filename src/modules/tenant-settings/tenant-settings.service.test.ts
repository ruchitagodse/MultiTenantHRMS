import { tenantSettingsUtils } from '@/modules/tenant-settings';
import { buildTenantThemeVariables } from '@/shared/theme/tenant-theme';

describe('tenant-settings utilities', () => {
  it('accepts a valid IANA timezone', () => {
    expect(() => {
      tenantSettingsUtils.assertValidTimezone('Asia/Calcutta');
    }).not.toThrow();
  });

  it('rejects an invalid timezone', () => {
    expect(() => {
      tenantSettingsUtils.assertValidTimezone('Mars/OlympusMons');
    }).toThrow();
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
        officeAddress: {
          streetName: '12 Park Street',
          landmark: '',
          city: 'Kolkata',
          state: '',
          postalCode: '',
          country: 'India'
        },
        adminMobileNumber: '9999999999',
        defaultTimezone: 'Asia/Calcutta',
        dateFormat: 'dd-mmm-yyyy',
        timeFormat: '12h'
      })
    ).toBe(true);

    expect(
      tenantSettingsUtils.areRequiredOnboardingFieldsComplete({
        legalCompanyName: 'UJustBe Private Limited',
        industryType: null,
        companySize: '1-50',
        officeAddress: {
          streetName: '12 Park Street',
          landmark: '',
          city: 'Kolkata',
          state: '',
          postalCode: '',
          country: 'India'
        },
        adminMobileNumber: '9999999999',
        defaultTimezone: 'Asia/Calcutta',
        dateFormat: 'dd-mmm-yyyy',
        timeFormat: '12h'
      })
    ).toBe(false);
  });

  it('builds tenant theme variables from saved branding', () => {
    const theme = buildTenantThemeVariables({
      primaryColor: '#336699',
      secondaryColor: '#ff8800'
    });

    expect(theme['--brand']).toBe('#336699');
    expect(theme['--accent']).toBe('#ff8800');
    expect(theme['--brand-deep']).toMatch(/^#/);
    expect(theme['--brand-soft']).toMatch(/^#/);
    expect(theme['--brand-ring']).toContain('rgba(');
  });

  it('falls back to default theme colors when branding is missing', () => {
    const theme = buildTenantThemeVariables({
      primaryColor: null,
      secondaryColor: null
    });

    expect(theme['--brand']).toBe('#0b6e69');
    expect(theme['--accent']).toBe('#f97316');
  });
});
