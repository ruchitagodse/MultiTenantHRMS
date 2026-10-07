'use client';

import Link from 'next/link';
import { ChangeEvent, useMemo, useTransition } from 'react';
import type { ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { SectionCard } from '@/components/ui/workspace-primitives';
import { WorkspaceMemberActions } from '@/components/workspaces/workspace-member-actions';
import { EditMemberNoteDrawerButton } from '@/components/workspaces/workspace-project-drawers';
import { WorkspaceProjectFilterControls } from '@/components/workspaces/workspace-project-filter-controls';
import type { WorkspaceProjectMember } from '@/modules/workspaces';

const formatMinutes = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder === 0 ? `${String(hours)}h` : `${String(hours)}h ${String(remainder)}m`;
};

type WorkspaceProjectMembersSectionProps = {
  apiBase: string;
  actions?: ReactNode;
  basePath: string;
  canManage: boolean;
  currentEmployeeId?: string;
  currentEndDate?: string;
  currentStartDate?: string;
  managerEmployeeId: string;
  members: WorkspaceProjectMember[];
  projectId: string;
};

export function WorkspaceProjectMembersSection({
  apiBase,
  actions,
  basePath,
  canManage,
  currentEmployeeId = '',
  currentEndDate = '',
  currentStartDate = '',
  managerEmployeeId,
  members,
  projectId
}: WorkspaceProjectMembersSectionProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const currentMembers = useMemo(
    () => members.filter((member) => member.removedAt === null && member.employee.employmentStatus === 'active'),
    [members]
  );
  const pastMembers = useMemo(
    () => members.filter((member) => member.removedAt !== null || member.employee.employmentStatus !== 'active'),
    [members]
  );

  const filteredMembers = useMemo(
    () =>
      currentEmployeeId
        ? currentMembers.filter((member) => member.employee.id === currentEmployeeId)
        : currentMembers,
    [currentEmployeeId, currentMembers]
  );

  const pushParams = (params: URLSearchParams) => {
    const query = params.toString();
    startTransition(() => {
      router.push(query ? `${pathname}?${query}#team` : `${pathname}#team`);
    });
  };

  const updateFilters = (updates: { employeeId?: string; startDate?: string; endDate?: string; clear?: boolean }) => {
    const params = new URLSearchParams(searchParams.toString());

    if (updates.clear) {
      params.delete('memberEmployeeId');
      params.delete('memberStartDate');
      params.delete('memberEndDate');
    } else {
      if (updates.employeeId !== undefined) {
        if (updates.employeeId) {
          params.set('memberEmployeeId', updates.employeeId);
        } else {
          params.delete('memberEmployeeId');
        }
      }

      if (updates.startDate !== undefined) {
        if (updates.startDate) {
          params.set('memberStartDate', updates.startDate);
        } else {
          params.delete('memberStartDate');
        }
      }

      if (updates.endDate !== undefined) {
        if (updates.endDate) {
          params.set('memberEndDate', updates.endDate);
        } else {
          params.delete('memberEndDate');
        }
      }
    }

    pushParams(params);
  };

  const handleMemberChange = (event: ChangeEvent<HTMLSelectElement>) => {
    updateFilters({ employeeId: event.target.value });
  };

  const handleStartDateChange = (event: ChangeEvent<HTMLInputElement>) => {
    updateFilters({ startDate: event.target.value });
  };

  const handleEndDateChange = (event: ChangeEvent<HTMLInputElement>) => {
    updateFilters({ endDate: event.target.value });
  };

  return (
    <div className="space-y-6">
    <SectionCard
      title="Members"
      description="Add employees involved in this project and review their project permissions."
      actions={actions}
    >
      <WorkspaceProjectFilterControls
        currentEmployeeId={currentEmployeeId}
        currentEndDate={currentEndDate}
        currentStartDate={currentStartDate}
        disabled={pending}
        idPrefix="member"
        loadingLabel="Loading..."
        members={currentMembers}
        onClear={() => { updateFilters({ clear: true }); }}
        onEndDateChange={handleEndDateChange}
        onMemberChange={handleMemberChange}
        onStartDateChange={handleStartDateChange}
      />

      <div className="table-shell relative">
        {pending ? (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/70 backdrop-blur-[1px]">
            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm">
              Loading members...
            </div>
          </div>
        ) : null}

        <table className={`w-full min-w-[1100px] text-left text-sm transition-opacity ${pending ? 'opacity-40' : 'opacity-100'}`}>
          <thead className="sticky top-0 z-20 bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
            <tr>
              <th className="px-5 py-3 font-semibold">Member</th>
              <th className="px-5 py-3 font-semibold">Email</th>
              <th className="px-5 py-3 font-semibold">Permissions</th>
              <th className="px-5 py-3 font-semibold">Hours</th>
              <th className="px-5 py-3 font-semibold">Note</th>
               <th className="px-5 py-3 text-center font-semibold">Details{canManage ? ' / Action' : ''}</th>
            </tr>
          </thead>
          <tbody>
            {filteredMembers.map((member) => (
              <tr key={member.id} className="border-t border-[color:var(--border)]">
                <td className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 font-semibold text-blue-700">
                      {member.employee.displayName
                        .split(' ')
                        .map((part) => part[0])
                        .join('')
                        .slice(0, 2)}
                    </div>
                    <div>
                      <p className="font-semibold text-slate-900">{member.employee.displayName}</p>
                      <p className="mt-1 text-xs text-slate-500">{member.employee.jobTitle ?? 'Job title not set'}</p>
                    </div>
                  </div>
                </td>
                <td className="px-5 py-4 text-slate-600">{member.employee.email}</td>
                <td className="px-5 py-4">
                  <div className="flex min-w-52 flex-wrap gap-1.5">
                    {member.employee.id === managerEmployeeId ? <span className="status-pill-brand">Project manager</span> : null}
                    {member.isDefaultMember ? <span className="status-pill-success">Default task member</span> : null}
                    {member.canManageCategories ? <span className="status-pill-warning">Can manage categories</span> : null}
                    {member.employee.id !== managerEmployeeId && !member.isDefaultMember && !member.canManageCategories ? <span className="status-pill-neutral">Standard member</span> : null}
                  </div>
                </td>
                <td className="whitespace-nowrap px-5 py-4 font-semibold text-slate-700">
                  {formatMinutes(member.totalTimeLoggedMinutes ?? 0)}
                </td>
                <td className="max-w-80 px-5 py-4 leading-6 text-slate-600">{member.note ?? 'No note added.'}</td>
                <td className="px-5 py-4 text-center">
                  <div className="flex items-start justify-center gap-4">
                    <Link
                      href={`${basePath}/projects/${projectId}/members/${member.employee.id}`}
                      className="text-sm font-semibold text-blue-700 hover:underline"
                    >
                      View details
                    </Link>
                    {canManage ? (
                      <>
                        <EditMemberNoteDrawerButton
                          projectId={projectId}
                          apiBase={apiBase}
                          member={member}
                          isProjectManager={member.employee.id === managerEmployeeId}
                        />
                        <WorkspaceMemberActions
                          apiBase={apiBase}
                          projectId={projectId}
                          memberId={member.id}
                          memberName={member.employee.displayName}
                        />
                      </>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {filteredMembers.length === 0 ? (
          <p className="py-8 text-sm text-slate-500">
            {pending ? 'Loading members...' : 'No members match the current filters.'}
          </p>
        ) : null}
      </div>
    </SectionCard>

      <SectionCard
        title="Past members"
        description="Employees previously related to this project who were removed or are no longer actively employed."
      >
        {pastMembers.length ? (
          <div className="table-shell">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                <tr>
                  <th className="px-5 py-3">Member</th>
                  <th className="px-5 py-3">Employment status</th>
                  <th className="px-5 py-3">Project membership</th>
                  <th className="px-5 py-3">Hours</th>
                  <th className="px-5 py-3 text-center">Details</th>
                </tr>
              </thead>
              <tbody>
                {pastMembers.map((member) => (
                  <tr key={member.id} className="border-t border-[color:var(--border)]">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-900">{member.employee.displayName}</p>
                      <p className="mt-1 text-xs text-slate-500">{member.employee.email}</p>
                    </td>
                    <td className="px-5 py-4 capitalize text-slate-600">{member.employee.employmentStatus.replaceAll('_', ' ')}</td>
                    <td className="px-5 py-4 text-slate-600">{member.removedAt ? 'Removed from project' : 'Still linked to project'}</td>
                    <td className="px-5 py-4 font-semibold text-slate-700">{formatMinutes(member.totalTimeLoggedMinutes ?? 0)}</td>
                    <td className="px-5 py-4 text-center">
                      <Link href={`${basePath}/projects/${projectId}/members/${member.employee.id}`} className="text-sm font-semibold text-blue-700 hover:underline">View details</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-slate-500">No past members.</p>
        )}
      </SectionCard>
    </div>
  );
}
