import {
  extractSubdomain
} from '@/modules/tenant-resolution/tenant-resolution.service';
import {
  isPlatformAdminPath,
  isPublicPath,
  shouldBypassTenantResolution
} from '@/modules/tenant-resolution/route-config';

describe('tenant resolution helpers', () => {
  it('extracts a tenant subdomain from localhost development hosts', () => {
    expect(extractSubdomain('acme.localhost:3000')).toBe('acme');
  });

  it('returns null for the bare base domain', () => {
    expect(extractSubdomain(process.env.APP_BASE_DOMAIN ?? 'localhost')).toBeNull();
  });

  it('rejects hosts outside the configured base domain', () => {
    expect(() => extractSubdomain('malicious.example.net')).toThrow();
  });

  it('identifies platform routes correctly', () => {
    expect(isPlatformAdminPath('/platform/tenants')).toBe(true);
    expect(isPlatformAdminPath('/employee/home')).toBe(false);
  });

  it('bypasses public routes only', () => {
    expect(isPublicPath('/')).toBe(true);
    expect(shouldBypassTenantResolution('/api/auth/platform/login')).toBe(true);
    expect(shouldBypassTenantResolution('/api/auth/tenant/login')).toBe(false);
    expect(shouldBypassTenantResolution('/tenant/dashboard')).toBe(false);
  });
});
