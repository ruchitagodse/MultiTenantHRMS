import type { CSSProperties } from 'react';
import { redirect } from 'next/navigation';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { TenantShell } from '@/components/tenant/tenant-shell';
import { getBrandingForTenant, getTenantSettings } from '@/modules/tenant-settings';
import { buildTenantThemeVariables } from '@/shared/theme/tenant-theme';

type TenantLayoutProps = {
  children: React.ReactNode;
};

export const runtime = 'nodejs';

export default async function TenantLayout({ children }: TenantLayoutProps) {
  const session = await getCurrentServerSession();
  let tenantSession;

  try {
    tenantSession = assertTenantSession(session);
  } catch {
    redirect('/');
  }

  if (tenantSession.role !== 'tenant_admin') {
    redirect('/ess');
  }

  const [branding, settings] = await Promise.all([
    getBrandingForTenant(tenantSession.tenantId),
    getTenantSettings(tenantSession.tenantId, tenantSession)
  ]);
  const themeStyle = buildTenantThemeVariables(branding) as CSSProperties;

  return (
    <div style={themeStyle}>
      <TenantShell
        user={{
          displayName: tenantSession.displayName,
          email: tenantSession.email,
          tenantStatus: tenantSession.tenantStatus,
          onboardingCompleted: tenantSession.onboardingCompleted,
          tenantId: tenantSession.tenantId,
          membershipId: tenantSession.membershipId
        }}
        initialDateTimeSettings={{
          dateFormat: settings.dateFormat,
          timeFormat: settings.timeFormat
        }}
      >
        {children}
      </TenantShell>
    </div>
  );
}
