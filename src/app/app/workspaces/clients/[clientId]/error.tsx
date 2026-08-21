'use client';

import Link from 'next/link';

export default function WorkspaceClientDetailError({ reset }: { reset: () => void }) {
  return (
    <section className="surface-card p-6 text-center">
      <p className="section-label">Client details</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">Unable to load this client</h1>
      <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-[color:var(--text-muted)]">Please try again, or return to the client list.</p>
      <div className="mt-5 flex justify-center gap-3"><button type="button" onClick={reset} className="btn-primary">Try again</button><Link href="/app/workspaces/clients" className="btn-secondary">Back to clients</Link></div>
    </section>
  );
}
