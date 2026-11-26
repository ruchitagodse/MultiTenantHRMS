import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { resolveTenantBrandingFromHost } from '@/shared/pwa/tenant-branding';
import { SessionExpiryRedirector } from '@/components/shared/session-expiry-redirector';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const hostHeader =
    requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host') ?? '';
  const branding = resolveTenantBrandingFromHost(hostHeader);

  return {
    title: branding.appName,
    description: 'Tenant-first HR SaaS platform for platform admins, tenant admins, and employees.',
    manifest: `/manifest.webmanifest?tenant=${branding.tenantKey}`,
    appleWebApp: {
      capable: true,
      statusBarStyle: 'default',
      title: branding.appName
    },
    icons: {
      icon: [
        { url: '/favicon.ico', sizes: 'any' },
        { url: `${branding.faviconPath}?v=${branding.tenantKey}`, type: 'image/png' }
      ],
      shortcut: `/favicon.ico?v=${branding.tenantKey}`,
      apple: `${branding.appleIconPath}?v=${branding.tenantKey}`
    }
  };
}

export const viewport: Viewport = {
  themeColor: '#0f172a'
};

type RootLayoutProps = {
  children: React.ReactNode;
};

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="en">
      <body suppressHydrationWarning>
        <SessionExpiryRedirector />
        {children}
      </body>
    </html>
  );
}
