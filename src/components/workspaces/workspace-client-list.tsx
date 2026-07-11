import Link from 'next/link';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import type { WorkspaceClientSummary } from '@/modules/workspaces';

export function WorkspaceClients({ clients }: { clients: WorkspaceClientSummary[] }) {
  return <div className="space-y-6">
    <nav className="flex gap-1 rounded-2xl border border-slate-200 bg-white p-1.5"><Link href="/app/workspaces" className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600">Overview</Link><Link href="/app/workspaces/clients" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Clients</Link><Link href="/app/workspaces/projects" className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600">Projects</Link></nav>
    <PageHeader label="Workspaces / Clients" title="Project clients" subtitle="Clients represented here purchase delivery services, not recruitment services." actions={<Link href="/app/workspaces/clients/new" className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">Add client</Link>}/>
    <SectionCard title="Clients" description={`${String(clients.length)} clients`}>
      {clients.length ? <div className="grid gap-4 lg:grid-cols-2">{clients.map((client) => <Link key={client.id} href={`/app/workspaces/clients/${client.id}`} className="rounded-2xl border border-slate-200 p-5 hover:border-blue-300"><div className="flex items-start justify-between"><div><p className="text-xs font-semibold text-slate-500">{client.clientCode}</p><h2 className="mt-2 text-lg font-semibold text-slate-900">{client.displayName}</h2><p className="mt-1 text-sm text-slate-500">{client.industry ?? 'Industry not set'}</p></div><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">{client.status}</span></div><div className="mt-5 grid grid-cols-2 border-t border-slate-100 pt-4 text-sm"><div><p className="text-slate-500">Primary contact</p><p className="mt-1 font-semibold">{client.primaryContact?.name ?? 'Not added'}</p></div><div><p className="text-slate-500">Projects</p><p className="mt-1 font-semibold">{client.projectCount}</p></div></div></Link>)}</div> : <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center"><p className="font-semibold text-slate-800">No Workspace clients yet</p><Link href="/app/workspaces/clients/new" className="mt-4 inline-flex rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Create first client</Link></div>}
    </SectionCard>
  </div>;
}
