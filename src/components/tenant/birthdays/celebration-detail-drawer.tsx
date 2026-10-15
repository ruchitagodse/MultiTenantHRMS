import { useEffect } from 'react';
import type { CelebrationReadinessRecord } from '@/modules/birthdays';
import { StatusPill } from './readiness-table';
import type { CelebrationAssetType } from './birthday-types';
import { ImagePlus, LoaderCircle } from 'lucide-react';

export function CelebrationDetailDrawer({ row, mode, pendingAssetKey, pendingAction, pendingProgress, onClose, onRequestClose, onUpload, onRemove }: { row: CelebrationReadinessRecord; mode: 'view' | 'manage'; pendingAssetKey: string | null; pendingAction: 'upload' | 'remove' | null; pendingProgress: number | null; onClose: () => void; onRequestClose: () => void; onUpload: (employeeId: string, assetType: CelebrationAssetType, file: File) => void; onRemove: (employeeId: string, assetType: CelebrationAssetType, label: string) => void }) {
  useEffect(() => { const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape' && !pendingAssetKey) onClose(); }; window.addEventListener('keydown', onKeyDown); return () => { window.removeEventListener('keydown', onKeyDown); }; }, [onClose, pendingAssetKey]);

  const renderAsset = (assetType: CelebrationAssetType) => {
    const asset = assetType === 'birthday_card' ? row.birthdayCard : row.anniversaryCard;
    const key = `${row.employeeId}:${assetType}`;
    const isBusy = pendingAssetKey === key;
    const isUploading = isBusy && pendingAction === 'upload';
    const title = assetType === 'birthday_card' ? 'Birthday card' : 'Anniversary card';
    return (
      <section className="rounded-2xl border border-[color:var(--border)] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-900">{title}</p>
            <p className="mt-1 text-xs text-[color:var(--text-muted)]">{mode === 'manage' ? 'JPG, PNG, or WebP · up to 10 MB' : 'Current celebration card status.'}</p>
          </div>
          {isUploading ? <span className="status-pill-brand">Uploading</span> : <StatusPill complete={Boolean(asset)} completeLabel="Uploaded" missingLabel="Missing" />}
        </div>

        {asset ? (
          <div className="relative mt-4 overflow-hidden rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)]">
            <a href={asset.fileUrl} target="_blank" rel="noreferrer" className="block no-underline" aria-label={`Open ${title.toLowerCase()} for ${row.displayName}`}>
              <span className="block h-56 w-full bg-cover bg-center" style={{ backgroundImage: `url(${asset.fileUrl})` }} />
            </a>
            {isUploading ? <UploadProgress progress={pendingProgress} title={title} /> : null}
          </div>
        ) : isUploading ? (
          <div className="relative mt-4 h-32 overflow-hidden rounded-2xl border border-dashed border-[color:var(--brand)] bg-[color:var(--brand-soft)]">
            <UploadProgress progress={pendingProgress} title={title} />
          </div>
        ) : (
          <div className="mt-4 flex h-32 flex-col items-center justify-center rounded-2xl border border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 text-center">
            <ImagePlus className="h-6 w-6 text-slate-400" aria-hidden="true" />
            <p className="mt-2 text-sm text-[color:var(--text-muted)]">No {title.toLowerCase()} uploaded yet.</p>
          </div>
        )}

        {mode === 'manage' ? <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className="btn-primary inline-flex cursor-pointer items-center gap-2 disabled:cursor-not-allowed disabled:opacity-60">
            {isBusy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="h-4 w-4" aria-hidden="true" />}
            {isUploading ? 'Uploading image…' : pendingAction === 'remove' && isBusy ? 'Removing image…' : asset ? 'Replace image' : 'Upload image'}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={isBusy || pendingAssetKey !== null} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) onUpload(row.employeeId, assetType, file); }} />
          </label>
          {asset ? <><a href={asset.fileUrl} target="_blank" rel="noreferrer" className="btn-secondary no-underline">Preview</a><button type="button" className="btn-secondary text-rose-700" disabled={isBusy || pendingAssetKey !== null} onClick={() => { onRemove(row.employeeId, assetType, title); }}>Remove</button></> : null}
        </div> : null}
      </section>
    );
  };

  return <><button type="button" aria-label="Close celebration detail drawer" className="app-drawer-backdrop" disabled={Boolean(pendingAssetKey)} onClick={pendingAssetKey ? undefined : mode === 'manage' ? onRequestClose : onClose} /><aside className="app-drawer-panel !fixed relative"><div className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] pb-4"><div className="min-w-0"><p className="section-label">{mode === 'manage' ? 'Manage celebration assets' : 'Employee celebration details'}</p><h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">{row.displayName}</h2><p className="mt-2 text-sm text-[color:var(--text-muted)]">{[row.jobTitle, row.department?.name, row.office].filter(Boolean).join(' / ') || 'Work context not set'}</p>{row.employeeCode ? <p className="mt-1 text-xs text-[color:var(--text-muted)]">{row.employeeCode}</p> : null}</div><button type="button" className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[color:var(--border)] bg-white text-xl text-slate-500 disabled:cursor-not-allowed disabled:opacity-50" aria-label="Close celebration detail" disabled={Boolean(pendingAssetKey)} onClick={onClose}>×</button></div><div className="mt-5 grid gap-3"><div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4"><p className="text-sm font-semibold text-slate-900">Profile readiness</p><div className="mt-3 flex flex-wrap gap-2"><StatusPill complete={row.hasProfilePhoto} completeLabel="Photo added" missingLabel="Missing photo" /><StatusPill complete={row.hasBirthday} completeLabel="DOB added" missingLabel="Missing DOB" /><StatusPill complete={row.hasJoinDate} completeLabel="Join date added" missingLabel="Missing join date" /></div></div>{renderAsset('birthday_card')}{renderAsset('work_anniversary_card')}</div></aside></>;
}

function UploadProgress({ progress, title }: { progress: number | null; title: string }) {
  const value = progress ?? 0;

  return <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/55 px-6 text-center text-white" role="status" aria-live="polite"><LoaderCircle className="h-7 w-7 animate-spin" aria-hidden="true" /><p className="mt-3 text-sm font-semibold">Uploading {title.toLowerCase()}…</p><p className="mt-1 text-xs text-white/80">Please keep this panel open.</p><div className="mt-4 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-white/30"><div className="h-full rounded-full bg-white transition-[width] duration-200" style={{ width: `${value}%` }} /></div><span className="mt-2 text-xs font-semibold tabular-nums">{value}%</span></div>;
}
