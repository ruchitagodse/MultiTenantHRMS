import Link from 'next/link';

type WorkspaceTab = 'dashboard' | 'clients' | 'projects' | 'activity';

const tabs = [
  ['dashboard', 'Overview', '/app/workspaces'],
  ['clients', 'Clients', '/app/workspaces/clients'],
  ['projects', 'Projects', '/app/workspaces/projects']
] as const;

export function WorkspaceTabs({ active }: { active: WorkspaceTab }) {
  return (
    <nav aria-label="Workspace navigation" className="-mx-4 -mt-4 border-b border-[#dce3ed] bg-[#f4f7fb] px-4 md:-mx-5 md:-mt-5 md:px-5">
      <div className="flex min-w-max items-stretch gap-1">
        {tabs.map(([key, label, href]) => (
          <Link
            key={key}
            href={href}
            aria-current={active === key ? 'page' : undefined}
            className={`border-b-2 px-5 py-5 text-[1.05rem] font-semibold transition ${active === key ? 'border-slate-950 text-slate-950' : 'border-transparent text-[#60738f] hover:border-slate-300 hover:text-slate-950'}`}
          >
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
