import { redirect } from 'next/navigation';
import { assertPlatformSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { PlatformShell } from '@/components/platform/platform-shell';

type PlatformLayoutProps = {
  children: React.ReactNode;
};

export default async function PlatformLayout({
  children
}: PlatformLayoutProps) {
  const session = await getCurrentServerSession();

  try {
    const platformSession = assertPlatformSession(session);

    return (
      <PlatformShell
        user={{
          displayName: platformSession.displayName,
          email: platformSession.email
        }}
      >
        {children}
      </PlatformShell>
    );
  } catch {
    redirect('/');
  }
}
