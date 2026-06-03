'use client';

import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

type ConfirmModalProps = {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmButtonClassName?: string;
  pending?: boolean;
  closeOnEsc?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  confirmButtonClassName = 'btn-primary',
  pending = false,
  closeOnEsc = true,
  onConfirm,
  onCancel
}: ConfirmModalProps) {
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open || !closeOnEsc || pending) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCancel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, closeOnEsc, pending, onCancel]);

  useEffect(() => {
    if (!open || pending) {
      return;
    }

    if (cancelButtonRef.current) {
      cancelButtonRef.current.focus();
    }
  }, [open, pending]);

  if (!open) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        aria-label="Close confirmation dialog"
        className="app-drawer-backdrop"
        onClick={onCancel}
      />
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <section className="w-full max-w-xl rounded-3xl border border-[color:var(--border)] bg-white p-6 shadow-xl">
          <div>
            <p className="section-label">Warning</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{title}</h2>
            <div className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">{message}</div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              ref={cancelButtonRef}
              type="button"
              onClick={onCancel}
              disabled={pending}
              className="btn-secondary"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={pending}
              className={confirmButtonClassName}
            >
              {confirmLabel}
            </button>
          </div>
        </section>
      </div>
    </>
  );
}
