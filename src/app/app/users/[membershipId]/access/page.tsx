import { notFound } from 'next/navigation';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listMembershipsWithModuleRoles, listModuleRoleRegistry } from '@/modules/module-access';
import { MembershipAccessWorkspace } from '@/components/tenant/membership/membership-access-workspace';
import type { MembershipAccessTab } from '@/components/tenant/membership/membership-types';
import { isMembershipAccessTab } from '@/components/tenant/membership/membership-types';

type AccessPageProps = { params: Promise<{ membershipId: string }>; searchParams?: Promise<{ tab?: string }> };

const getTab = (value?: string): MembershipAccessTab =>
  isMembershipAccessTab(value) ? value : 'overview';

export default async function MembershipAccessPage({ params, searchParams }: AccessPageProps) {
  const session = assertTenantSession(await getCurrentServerSession());
  const { membershipId } = await params;
  const query = (await searchParams) ?? {};
  const [membershipData, registry] = await Promise.all([listMembershipsWithModuleRoles(session.tenantId, session), Promise.resolve(listModuleRoleRegistry())]);
  const membership = membershipData.memberships.find((item) => item.id === membershipId);
  if (!membership) notFound();
  return <MembershipAccessWorkspace initialMembership={membership} registry={registry} initialTab={getTab(query.tab)} />;
}
