import type { ReactNode } from 'react';

export function ExitWorkflowDrawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return <div className="fixed inset-0 z-50 bg-slate-950/20 p-3 sm:p-6" onClick={onClose}><aside className="ml-auto h-full w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6" role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()}><div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-semibold text-slate-900">{title}</h2><button type="button" className="btn-secondary" onClick={onClose}>Close</button></div>{children}</aside></div>;
}
