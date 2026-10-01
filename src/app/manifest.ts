import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { resolveTenantBrandingFromHost } from '@/shared/pwa/tenant-branding';

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const requestHeaders = await headers();
  const hostHeader =
    requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host') ?? '';
  const branding = resolveTenantBrandingFromHost(hostHeader);

  return {
    name: branding.appName,
    short_name: branding.appName,
    id: '/',
    description: `Tenant-first HR SaaS platform for ${branding.appName}.`,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#0f172a',
    orientation: 'portrait',
    icons: [
      {
        src: branding.icon192Path,
        sizes: '192x192',
        type: 'image/png'
      },
      {
        src: branding.icon512Path,
        sizes: '512x512',
        type: 'image/png'
      },
      {
        src: branding.icon512Path,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable'
      }
    ]
  };
}
