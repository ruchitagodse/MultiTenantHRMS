'use client';

type ActionFeedbackModalProps = {
  open: boolean;
  kind: 'success' | 'error';
  title: string;
  message: string;
  onClose: () => void;
};

export function ActionFeedbackModal({
  open,
  kind,
  title,
  message,
  onClose
}: ActionFeedbackModalProps) {
  if (!open) {
    return null;
  }

  const isSuccess = kind === 'success';

  return (
    <>
      <button
        type="button"
        aria-label="Close action result"
        className="app-drawer-backdrop"
        onClick={onClose}
      />
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <section className="w-full max-w-md rounded-3xl border border-[color:var(--border)] bg-white p-6 shadow-xl">
          <div
            className={`flex h-12 w-12 items-center justify-center rounded-full text-xl font-bold ${
              isSuccess ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
            }`}
            aria-hidden="true"
          >
            {isSuccess ? '✓' : '!'}
          </div>
          <h2 className="mt-4 text-2xl font-semibold tracking-tight text-slate-900">{title}</h2>
          <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">{message}</p>
          <div className="mt-6 flex justify-end">
            <button type="button" className={isSuccess ? 'btn-primary' : 'btn-secondary'} onClick={onClose}>
              Close
            </button>
          </div>
        </section>
      </div>
    </>
  );
}
