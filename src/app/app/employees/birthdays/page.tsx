import { redirect } from 'next/navigation';

type TenantEmployeeBirthdaysPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function TenantEmployeeBirthdaysPage({ searchParams }: TenantEmployeeBirthdaysPageProps) {
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(await searchParams)) {
    if (Array.isArray(value)) {
      value.forEach((item) => query.append(key, item));
    } else if (value) {
      query.set(key, value);
    }
  }

  redirect(`/app/employees/events${query.size ? `?${query.toString()}` : ''}`);
}
