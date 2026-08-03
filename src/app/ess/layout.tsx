import type { CSSProperties } from 'react';
import { redirect } from 'next/navigation';
import { EssShell } from '@/components/ess/ess-shell';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getTodayAttendance } from '@/modules/attendance';
import { getEssPortalContext } from '@/modules/ess-portal';
import { resolveHireCapabilities } from '@/modules/hire';
import { listScrumProjects } from '@/modules/scrum-task-management';
import { getBrandingForTenant, getTenantSettings } from '@/modules/tenant-settings';
import { NotFoundError } from '@/shared/errors';
import { buildTenantThemeVariables } from '@/shared/theme/tenant-theme';
import { canAccessWorkspaces as resolveCanAccessWorkspaces } from '@/modules/workspaces';

type EssLayoutProps = {
  children: React.ReactNode;
};

export const runtime = 'nodejs';

export default async function EssLayout({ children }: EssLayoutProps) {
  const session = await getCurrentServerSession();
  let tenantSession;

  try {
    tenantSession = assertTenantSession(session);
  } catch {
    redirect('/');
  }

  if (tenantSession.role !== 'employee') {
    redirect('/app');
  }

  let portalContext: Awaited<ReturnType<typeof getEssPortalContext>>;
  let attendance: Awaited<ReturnType<typeof getTodayAttendance>>;
  let settings: Awaited<ReturnType<typeof getTenantSettings>>;
  let canAccessProjects = false;
  let canAccessWorkspaces = false;
  let canAccessWorkManagement = false;
  let canAccessHire = false;
  let hireCaps: Awaited<ReturnType<typeof resolveHireCapabilities>> | null = null;
  let themeStyle: CSSProperties;

  try {
    const [
      resolvedPortalContext,
      resolvedAttendance,
      projects,
      hireCapabilities,
      branding,
      resolvedSettings,
      workspaceProjects
    ] = await Promise.all([
      getEssPortalContext(tenantSession),
      getTodayAttendance(tenantSession),
      listScrumProjects(tenantSession.tenantId, tenantSession),
      resolveHireCapabilities(tenantSession),
      getBrandingForTenant(tenantSession.tenantId),
      getTenantSettings(tenantSession.tenantId, tenantSession),
      resolveCanAccessWorkspaces(tenantSession)
    ]);
    portalContext = resolvedPortalContext;
    attendance = resolvedAttendance;
    canAccessProjects = projects.canCreateProject || projects.projects.length > 0;
    canAccessWorkspaces = workspaceProjects;
    canAccessWorkManagement = true;
    canAccessHire = hireCapabilities.canAccessHireOperations;
    hireCaps = hireCapabilities;
    themeStyle = buildTenantThemeVariables(branding) as CSSProperties;
    settings = resolvedSettings;
  } catch (error) {
    if (error instanceof NotFoundError) {
      redirect('/?tenantError=Employee%20access%20requires%20a%20linked%20HR%20employee%20record');
    }

    throw error;
  }

  return (
    <div style={themeStyle}>
      <EssShell
        user={{
          displayName: portalContext.displayName,
          email: portalContext.email,
          profilePhotoUrl: portalContext.profilePhotoUrl,
          designation: portalContext.designation,
          isManager: portalContext.isManager,
          directReportsCount: portalContext.directReportsCount,
          tenantId: tenantSession.tenantId,
          membershipId: tenantSession.membershipId,
          canAccessProjects,
          canAccessWorkspaces,
          canAccessWorkManagement,
          canAccessHire,
          hireCapabilities: hireCaps
            ? {
                canManageHireClients: hireCaps.canManageHireClients,
                canManageHireRecruitment: hireCaps.canManageHireRecruitment,
                canManageHireOnboarding: hireCaps.canManageHireOnboarding,
                canManageHireContracts: hireCaps.canManageHireContracts,
                canRunHireFinance: hireCaps.canRunHireFinance,
                canAccessHireOperations: hireCaps.canAccessHireOperations,
                canManageHireMasters: hireCaps.canManageHireMasters
              }
            : undefined
        }}
        initialAttendance={attendance}
        initialDateTimeSettings={{
          dateFormat: settings.dateFormat,
          timeFormat: settings.timeFormat
        }}
      >
        {children}
      </EssShell>
    </div>
  );
}
