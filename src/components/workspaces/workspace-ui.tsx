import Link from 'next/link';
/* eslint-disable @typescript-eslint/restrict-template-expressions -- UI count labels intentionally interpolate numeric API fields. */
import type { ReactNode } from 'react';
import { PageHeader, SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import type {
  WorkspaceActivityEvent,
  WorkspaceClientDetailResponse,
  WorkspaceClientSummary,
  WorkspaceDashboardResponse,
  WorkspaceProjectDetailResponse,
  WorkspaceProjectSummary
} from '@/modules/workspaces';

const date = (value: string | null) => value ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(value)) : 'Not set';
const dateTime = (value: string) => new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).format(new Date(value));
const words = (value: string) => value.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase());

const button = 'inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700';
const ghostButton = 'inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50';

function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'success' | 'warning' | 'brand' | 'neutral' }) {
  const style = tone === 'success' ? 'bg-emerald-50 text-emerald-700' : tone === 'warning' ? 'bg-amber-50 text-amber-700' : tone === 'brand' ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-600';
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>{children}</span>;
}

function ProjectStatus({ status }: { status: WorkspaceProjectSummary['status'] }) {
  return <Badge tone={status === 'active' ? 'success' : status === 'planned' ? 'brand' : status === 'on_hold' ? 'warning' : 'neutral'}>{words(status)}</Badge>;
}

function WorkspaceTabs({ active }: { active: 'dashboard' | 'clients' | 'projects' | 'activity' }) {
  const tabs = [['dashboard', 'Overview', '/app/workspaces'], ['clients', 'Clients', '/app/workspaces/clients'], ['projects', 'Projects', '/app/workspaces/projects']] as const;
  return <nav className="flex gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5">{tabs.map(([key, label, href]) => <Link key={key} href={href} className={`rounded-xl px-4 py-2 text-sm font-semibold ${active === key ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>{label}</Link>)}</nav>;
}

function ActivityList({ events }: { events: WorkspaceActivityEvent[] }) {
  return <div className="divide-y divide-slate-100">{events.map((event) => <article key={event.id} className="flex gap-4 py-4 first:pt-0 last:pb-0"><div className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-blue-500"/><div className="min-w-0 flex-1"><p className="font-semibold text-slate-900">{event.summary}</p><p className="mt-1 text-sm text-slate-500">{event.actor.displayName} · {dateTime(event.occurredAt)}</p>{event.project ? <Link href={`/app/workspaces/projects/${event.project.id}`} className="mt-2 inline-block text-sm font-semibold text-blue-700 hover:underline">{event.project.projectCode}</Link> : null}</div></article>)}</div>;
}

function ProjectRows({ projects }: { projects: WorkspaceProjectSummary[] }) {
  return <div className="table-shell"><table className="w-full min-w-[760px] text-left text-sm"><thead className="sticky top-0 z-20 bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500"><tr><th className="px-5 py-3 font-semibold">Project</th><th className="px-5 py-3 font-semibold">Client</th><th className="px-5 py-3 font-semibold">Target</th><th className="px-5 py-3 font-semibold">Members</th><th className="px-5 py-3 font-semibold">Status</th></tr></thead><tbody>{projects.map((project) => <tr key={project.id} className="border-t border-[color:var(--border)]"><td className="px-5 py-4"><Link className="font-semibold text-slate-900 hover:text-blue-700" href={`/app/workspaces/projects/${project.id}`}>{project.name}</Link><p className="mt-1 text-xs text-slate-500">{project.projectCode}</p></td><td className="px-5 py-4"><Link className="text-slate-700 hover:text-blue-700" href={`/app/workspaces/clients/${project.client.id}`}>{project.client.displayName}</Link></td><td className="px-5 py-4 text-slate-600">{date(project.targetDate)}</td><td className="px-5 py-4 text-slate-600">{project.memberCount}</td><td className="px-5 py-4"><ProjectStatus status={project.status}/></td></tr>)}</tbody></table></div>;
}

export function WorkspaceDashboard({ response }: { response: WorkspaceDashboardResponse }) {
  const { summary, projects, recentActivity } = response.data;
  return <div className="space-y-6"><WorkspaceTabs active="dashboard"/><PageHeader label="Workspaces" title="Client delivery at a glance" subtitle="Keep project-service clients, their projects, members, and activity in one place." actions={<><Link className={ghostButton} href="/app/workspaces/clients">View clients</Link><Link className={button} href="/app/workspaces/projects">View projects</Link></>}/><section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><StatCard label="Active clients" value={summary.activeClients} hint="Project-service relationships" tone="brand"/><StatCard label="Active projects" value={summary.activeProjects} hint="Currently in delivery" tone="success"/><StatCard label="Planned projects" value={summary.plannedProjects} hint="Ready for delivery setup" tone="warning"/><StatCard label="Project members" value={summary.teamMembers} hint="Unique members in this sample" tone="neutral"/></section><div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,.65fr)]"><SectionCard title="Projects" description="Current project portfolio using the future API response shape."><ProjectRows projects={projects}/></SectionCard><SectionCard title="Recent activity" description="Immutable workspace events from client and project changes."><ActivityList events={recentActivity}/></SectionCard></div></div>;
}

export function WorkspaceClients({ clients }: { clients: WorkspaceClientSummary[] }) {
  return <div className="space-y-6"><WorkspaceTabs active="clients"/><PageHeader label="Workspaces / Clients" title="Project clients" subtitle="Clients represented here purchase delivery services, not recruitment services." actions={<button className={button} type="button">Add client</button>}/><SectionCard title="Clients" description={`${clients.length} sample records shaped like GET /api/v1/workspaces/clients.`}><div className="grid gap-4 lg:grid-cols-2">{clients.map((client) => <Link key={client.id} href={`/app/workspaces/clients/${client.id}`} className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-sm"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold tracking-wider text-slate-500">{client.clientCode}</p><h3 className="mt-2 text-lg font-semibold text-slate-900">{client.displayName}</h3><p className="mt-1 text-sm text-slate-500">{client.industry ?? 'Industry not set'}</p></div><Badge tone={client.status === 'active' ? 'success' : client.status === 'prospect' ? 'brand' : 'neutral'}>{words(client.status)}</Badge></div><div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-sm"><div><p className="text-slate-500">Primary contact</p><p className="mt-1 font-semibold text-slate-800">{client.primaryContact?.name ?? 'Not added'}</p></div><div><p className="text-slate-500">Projects</p><p className="mt-1 font-semibold text-slate-800">{client.projectCount} total · {client.activeProjectCount} active</p></div></div></Link>)}</div></SectionCard></div>;
}

export function WorkspaceProjects({ projects }: { projects: WorkspaceProjectSummary[] }) {
  return <div className="space-y-6"><WorkspaceTabs active="projects"/><PageHeader label="Workspaces / Projects" title="Delivery projects" subtitle="Projects own their team, categories, and linked work items in one delivery workspace." actions={<button className={button} type="button">Add project</button>}/><SectionCard title="All projects" description={`${projects.length} project records.`}><ProjectRows projects={projects}/></SectionCard></div>;
}

export function WorkspaceActivity({ events }: { events: WorkspaceActivityEvent[] }) {
  return <div className="space-y-6"><WorkspaceTabs active="activity"/><PageHeader label="Workspaces / Activity" title="Workspace activity" subtitle="A chronological record of client, project, and member changes."/><SectionCard title="All activity" description="This view will later accept client, project, event type, and actor filters."><ActivityList events={events}/></SectionCard></div>;
}

export function WorkspaceClientDetail({ response }: { response: WorkspaceClientDetailResponse }) {
  const client = response.data;
  return <div className="space-y-6"><Link href="/app/workspaces/clients" className="text-sm font-semibold text-blue-700 hover:underline">← Back to clients</Link><PageHeader label={`Client · ${client.clientCode}`} title={client.displayName} subtitle={client.description ?? 'No description added.'} actions={<button type="button" className={ghostButton}>Edit client</button>}/><section className="grid gap-6 xl:grid-cols-3"><SectionCard title="Overview"><dl className="space-y-4 text-sm"><div><dt className="text-slate-500">Legal name</dt><dd className="mt-1 font-semibold text-slate-900">{client.legalName ?? 'Not set'}</dd></div><div><dt className="text-slate-500">Industry</dt><dd className="mt-1 font-semibold text-slate-900">{client.industry ?? 'Not set'}</dd></div><div><dt className="text-slate-500">Status</dt><dd className="mt-1"><Badge tone={client.status === 'active' ? 'success' : 'brand'}>{words(client.status)}</Badge></dd></div></dl></SectionCard><SectionCard title="Contacts"><div className="space-y-4">{client.contacts.length ? client.contacts.map((contact) => <div key={contact.id}><div className="flex items-center gap-2"><p className="font-semibold text-slate-900">{contact.name}</p>{contact.isPrimary ? <Badge tone="brand">Primary</Badge> : null}</div><p className="mt-1 text-sm text-slate-500">{contact.designation ?? 'Designation not set'}</p><p className="mt-2 text-sm text-slate-700">{contact.email ?? 'No email'} · {contact.phone ?? 'No phone'}</p></div>) : <p className="text-sm text-slate-500">No contacts added.</p>}</div></SectionCard><SectionCard title="Recent activity"><ActivityList events={client.activity.slice(0, 3)}/></SectionCard></section><SectionCard title="Projects" description="Projects belonging to this project-service client."><ProjectRows projects={client.projects}/></SectionCard></div>;
}

export function WorkspaceProjectDetail({ response }: { response: WorkspaceProjectDetailResponse }) {
  const project = response.data;
  return <div className="space-y-6"><Link href="/app/workspaces/projects" className="text-sm font-semibold text-blue-700 hover:underline">← Back to projects</Link><PageHeader label={`Project · ${project.projectCode}`} title={project.name} subtitle={project.description ?? 'No description added.'} actions={<button type="button" className={ghostButton}>Edit project</button>}/><section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]"><SectionCard title="Overview"><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[['Client', project.client.displayName], ['Type', project.projectType ?? 'Not set'], ['Delivery model', project.deliveryModel ?? 'Not set'], ['Start date', date(project.startDate)], ['Target date', date(project.targetDate)]].map(([label, value]) => <div key={label}><p className="text-sm text-slate-500">{label}</p><p className="mt-1 font-semibold text-slate-900">{value}</p></div>)}<div><p className="text-sm text-slate-500">Status</p><div className="mt-1"><ProjectStatus status={project.status}/></div></div></div></SectionCard><SectionCard title="Activity"><ActivityList events={project.activity}/></SectionCard></section><SectionCard title="Team" description="Members are intentionally simple in v1: employee plus an optional note." actions={<button type="button" className={button}>Add member</button>}><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{project.members.length ? project.members.map((member) => <article key={member.id} className="rounded-2xl border border-slate-200 p-5"><div className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 font-semibold text-blue-700">{member.employee.displayName.split(' ').map((part) => part[0]).join('').slice(0, 2)}</div><h3 className="mt-4 font-semibold text-slate-900">{member.employee.displayName}</h3><p className="mt-1 text-sm text-slate-500">{member.employee.jobTitle ?? member.employee.email}</p><div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm leading-6 text-slate-600">{member.note ?? 'No note added.'}</div><div className="mt-4 flex gap-3"><button type="button" className="text-sm font-semibold text-blue-700">Edit note</button><button type="button" className="text-sm font-semibold text-rose-600">Remove</button></div></article>) : <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-sm text-slate-500">No members have been added to this project.</div>}</div></SectionCard></div>;
}
