const PUBLIC_PATH_PREFIXES = [
  '/',
  '/login',
  '/public',
  '/api/auth/platform',
  '/api/auth/logout',
  '/api/auth/session',
  '/api/public',
  '/_next',
  '/favicon.ico'
];

const PLATFORM_ADMIN_PATH_PREFIXES = ['/platform'];

export const isPlatformAdminPath = (pathname: string) =>
  PLATFORM_ADMIN_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix));

export const isPublicPath = (pathname: string) =>
  PUBLIC_PATH_PREFIXES.some((prefix) =>
    prefix === '/' ? pathname === '/' : pathname.startsWith(prefix)
  );

export const shouldBypassTenantResolution = (pathname: string) =>
  isPlatformAdminPath(pathname) || isPublicPath(pathname);
