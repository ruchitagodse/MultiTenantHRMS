import {
  isPlatformAdminPath,
  isPublicPath,
  shouldBypassTenantResolution
} from '@/modules/tenant-resolution/route-config';

describe('tenant route config', () => {
  it('treats auth endpoints as public', () => {
    expect(isPublicPath('/api/auth/session')).toBe(true);
    expect(shouldBypassTenantResolution('/api/auth/logout')).toBe(true);
    expect(shouldBypassTenantResolution('/api/auth/platform/login')).toBe(true);
    expect(shouldBypassTenantResolution('/api/auth/tenant/login')).toBe(false);
  });

  it('treats platform routes as bypass paths', () => {
    expect(isPlatformAdminPath('/platform')).toBe(true);
    expect(shouldBypassTenantResolution('/platform/tenants')).toBe(true);
  });

  it('does not bypass tenant-protected employee paths', () => {
    expect(isPublicPath('/employee/home')).toBe(false);
    expect(shouldBypassTenantResolution('/employee/home')).toBe(false);
  });
});
