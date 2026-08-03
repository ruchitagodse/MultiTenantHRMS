'use client';

import Image from 'next/image';
import { useRef } from 'react';

const getInitials = (displayName: string) => {
  const parts = displayName
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) {
    return 'E';
  }

  return parts
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
};

export function EmployeeAvatar({
  displayName,
  profilePhotoUrl,
  className = 'h-20 w-20 text-xl'
}: {
  displayName: string;
  profilePhotoUrl?: string | null;
  className?: string;
}) {
  return (
    <div
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-[color:var(--brand-soft)] font-semibold text-[color:var(--brand)] ${className}`}
      aria-label={`${displayName} profile photo`}
    >
      {profilePhotoUrl ? (
        <Image
          src={profilePhotoUrl}
          alt={`${displayName} profile photo`}
          fill
          sizes="96px"
          className="object-cover"
          unoptimized
        />
      ) : (
        <span>{getInitials(displayName)}</span>
      )}
    </div>
  );
}

export function EmployeePhotoUploader({
  displayName,
  profilePhotoUrl,
  pending,
  readOnly = false,
  onFileSelected,
  onRemove,
  onDownload,
  downloadPending = false,
  helperText = 'JPG, PNG, or WebP up to 5 MB.'
}: {
  displayName: string;
  profilePhotoUrl?: string | null;
  pending: boolean;
  readOnly?: boolean;
  onFileSelected: (file: File) => void;
  onRemove: () => void;
  onDownload?: () => void;
  downloadPending?: boolean;
  helperText?: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="rounded-2xl border border-[color:var(--border)] bg-white p-4">
      <div className="flex flex-wrap items-center gap-4">
        <EmployeeAvatar
          displayName={displayName}
          profilePhotoUrl={profilePhotoUrl}
          className="h-24 w-24 text-2xl"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">Profile photo</p>
          <p className="mt-1 text-xs leading-5 text-[color:var(--text-muted)]">
            {helperText}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-secondary !rounded-full !px-4 !py-2"
              disabled={pending || readOnly}
              onClick={() => {
                inputRef.current?.click();
              }}
            >
              {profilePhotoUrl ? 'Change photo' : 'Upload photo'}
            </button>
            {profilePhotoUrl ? (
              <>
                {onDownload ? (
                  <button
                    type="button"
                    className="btn-secondary !rounded-full !px-4 !py-2"
                    disabled={pending || downloadPending}
                    onClick={onDownload}
                  >
                    {downloadPending ? 'Downloading...' : 'Download'}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="btn-secondary !rounded-full !px-4 !py-2 text-red-700"
                  disabled={pending || readOnly}
                  onClick={onRemove}
                >
                  Remove
                </button>
              </>
            ) : null}
          </div>
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={readOnly}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0] ?? null;
          event.target.value = '';

          if (file) {
            onFileSelected(file);
          }
        }}
      />
    </div>
  );
}
