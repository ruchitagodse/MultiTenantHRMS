'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

type WorkspaceMemberActionsProps = {
  apiBase: string;
  projectId: string;
  memberId: string;
  memberName: string;
};

export function WorkspaceMemberActions({
  apiBase,
  projectId,
  memberId,
  memberName
}: WorkspaceMemberActionsProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const removeMember = async () => {
    if (!window.confirm(`Remove ${memberName} from this project?`)) {
      return;
    }

    setPending(true);
    setError(null);

    try {
      const response = await fetch(
        `${apiBase}/projects/${projectId}/members/${memberId}`,
        {
          method: 'DELETE',
          credentials: 'include'
        }
      );
      const payload = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;

      if (!response.ok) {
        throw new Error(payload?.error?.message ?? 'Unable to remove project member');
      }

      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to remove project member');
      setPending(false);
    }
  };

  return (
    <div className="mt-4">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          void removeMember();
        }}
        className="text-sm font-semibold text-rose-600 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? 'Removing...' : 'Remove'}
      </button>
      {error ? <p className="mt-2 text-xs leading-5 text-rose-600">{error}</p> : null}
    </div>
  );
}
