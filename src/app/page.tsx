import { HomePortal } from '@/components/home-portal';

type HomePageProps = {
  searchParams?: Promise<{
    tenantError?: string;
  }>;
};

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = (await searchParams) ?? {};

  return <HomePortal tenantErrorFromQuery={params.tenantError ?? null} />;
}
