import { redirect } from 'next/navigation';

export default function TenantSettingsIndexPage() {
  redirect('/app/settings/company');
}
