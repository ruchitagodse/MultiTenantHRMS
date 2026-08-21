'use client';

export default function WorkspaceClientsError({ reset }: { reset: () => void }) {
  return (
    <section className="surface-card p-6 text-center">
      <p className="section-label">Clients</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">Unable to load clients</h1>
      <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-[color:var(--text-muted)]">The client list could not be loaded. Please try again.</p>
      <button type="button" onClick={reset} className="btn-primary mt-5">Try again</button>
    </section>
  );
}
