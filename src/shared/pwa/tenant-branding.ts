const DEFAULT_TENANT_KEY = 'default';

const normalizeHostname = (hostname: string) => hostname.trim().toLowerCase().replace(/:\d+$/, '');

const getTenantKeyFromHost = (host: string) => {
  const normalized = normalizeHostname(host);

  if (!normalized || normalized === 'localhost' || normalized === '127.0.0.1') {
    return DEFAULT_TENANT_KEY;
  }

  if (normalized.endsWith('.localhost')) {
    const labels = normalized.split('.');
    if (labels.length === 2 && labels[0]) {
      return labels[0];
    }
  }

  return normalized.split('.')[0] || DEFAULT_TENANT_KEY;
};

const toTitle = (value: string) =>
  value
    .split(/[-_]/g)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

const knownTenantKeys = new Set(['ujustbe', 'karuyaki']);

export const resolveTenantBrandingFromHost = (host: string) => {
  const extractedKey = getTenantKeyFromHost(host);
  const tenantKey = knownTenantKeys.has(extractedKey) ? extractedKey : DEFAULT_TENANT_KEY;
  const appName = tenantKey === DEFAULT_TENANT_KEY ? 'UJustGrow' : `${toTitle(tenantKey)} HRMS`;
  const iconRoot = `/icons/${tenantKey}`;

  return {
    tenantKey,
    appName,
    icon192Path: `${iconRoot}/icon-192x192.png`,
    icon512Path: `${iconRoot}/icon-512x512.png`,
    faviconPath: `${iconRoot}/favicon.png`,
    appleIconPath: `${iconRoot}/apple-touch-icon.png`
  };
};
