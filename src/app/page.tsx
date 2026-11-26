import { headers } from 'next/headers';
import { HomePortal } from '@/components/home-portal';
import { getBrandingForTenant } from '@/modules/tenant-settings';
import { resolveTenantByHost } from '@/modules/tenant-resolution';
import { buildTenantThemeVariables } from '@/shared/theme/tenant-theme';

type HomePageProps = {
  searchParams?: Promise<{
    tenantError?: string;
    returnTo?: string;
  }>;
};

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = (await searchParams) ?? {};
  const requestHeaders = await headers();
  const host =
    requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host') ?? '';
  const hostname = host.replace(/:\d+$/, '');

  let themeVariables: Record<string, string> | null = null;
  let tenantLogoUrl: string | null = null;

  try {
    const tenant = await resolveTenantByHost(hostname);

    if (tenant) {
      const branding = await getBrandingForTenant(tenant.tenantId);
      themeVariables = buildTenantThemeVariables(branding);
      tenantLogoUrl = branding.logoUrl ?? null;
    }
  } catch {
    themeVariables = null;
    tenantLogoUrl = null;
  }

  return (
    <HomePortal
      tenantErrorFromQuery={params.tenantError ?? null}
      returnToFromQuery={params.returnTo ?? null}
      themeVariables={themeVariables}
      tenantLogoUrl={tenantLogoUrl}
      initialHostLabel={host}
      initialHostname={hostname}
    />
  );
}
