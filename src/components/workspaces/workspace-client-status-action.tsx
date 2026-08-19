'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import type { WorkspaceClientStatus } from '@/modules/workspaces';

export function WorkspaceClientStatusAction({ clientId, status }: { clientId: string; status: WorkspaceClientStatus }) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const archived = status === 'archived';

  const changeStatus = async () => {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/tenant/workspaces/clients/${clientId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: archived ? 'active' : 'archived' })
      });
      const payload = await response.json().catch(() => null) as { error?: { message?: string } } | null;
      if (!response.ok) throw new Error(payload?.error?.message ?? `Unable to ${archived ? 'restore' : 'archive'} client`);
      setConfirmOpen(false);
      setMessage(archived ? 'Client restored as active.' : 'Client archived.');
      setPending(false);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : `Unable to ${archived ? 'restore' : 'archive'} client`);
      setPending(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-2">
      <button type="button" onClick={() => setConfirmOpen(true)} disabled={pending} className={archived ? 'btn-secondary' : 'btn-secondary text-rose-700'}>
        {pending ? (archived ? 'Restoring…' : 'Archiving…') : archived ? 'Restore client' : 'Archive client'}
      </button>
      {message ? <p role="status" className="text-xs font-medium text-emerald-700">{message}</p> : null}
      {error ? <p role="alert" className="max-w-xs text-right text-xs font-medium text-rose-700">{error}</p> : null}
      <ConfirmModal
        open={confirmOpen}
        title={archived ? 'Restore this client?' : 'Archive this client?'}
        message={archived ? 'This client will become active and available for new project creation.' : 'Archived clients are unavailable for new project creation until restored.'}
        confirmLabel={archived ? 'Restore client' : 'Archive client'}
        confirmButtonClassName={archived ? 'btn-primary' : 'btn-secondary text-rose-700'}
        pending={pending}
        onCancel={() => { if (!pending) setConfirmOpen(false); }}
        onConfirm={() => { void changeStatus(); }}
      />
    </div>
  );
}
