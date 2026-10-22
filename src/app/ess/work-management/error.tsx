'use client';

type WorkManagementErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function WorkManagementError({ error, reset }: WorkManagementErrorProps) {
  return (
    <main className="mx-auto flex min-h-80 max-w-2xl items-center justify-center p-6">
      <section className="surface-card w-full space-y-4 p-6" role="alert">
        <div>
          <p className="section-label">Work management</p>
          <h1 className="mt-2 text-2xl font-semibold text-slate-900">Unable to load your workspace</h1>
          <p className="mt-2 text-sm text-slate-600">
            Something went wrong while loading your tasks. Try again, and contact support if the problem continues.
          </p>
          {process.env.NODE_ENV === 'development' && error.message ? (
            <p className="mt-3 rounded-xl bg-red-50 p-3 text-xs text-red-700">{error.message}</p>
          ) : null}
        </div>
        <button type="button" className="btn-primary" onClick={reset}>
          Try again
        </button>
      </section>
    </main>
  );
}
