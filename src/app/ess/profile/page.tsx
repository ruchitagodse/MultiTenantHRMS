import { EssProfileManager } from '@/components/ess/ess-profile-manager';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssProfileData } from '@/modules/ess-portal';

type EssProfilePageProps = {
  searchParams?: Promise<{
    tab?: string;
  }>;
};

export default async function EssProfilePage({ searchParams }: EssProfilePageProps) {
  const session = assertTenantSession(await getCurrentServerSession());
  const params = (await searchParams) ?? {};
  const data = await getEssProfileData(session);

  return (
    <EssProfileManager
      initialData={data}
      initialTab={
        params.tab === 'assets'
          ? 'assets'
          : params.tab === 'employment'
            ? 'employment'
            : params.tab === 'work-schedule'
              ? 'work-schedule'
              : params.tab === 'documents'
                ? 'documents'
                : params.tab === 'payslips'
                  ? 'payslips'
                  : 'profile'
      }
    />
  );
}
