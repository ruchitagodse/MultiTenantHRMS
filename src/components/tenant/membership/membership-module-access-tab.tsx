'use client';

import { useState, useTransition } from 'react';
import { updateModuleRoles } from './membership-api';
import { HireRoleGrid } from './hire-role-grid';
import { ModuleAccessCard } from './module-access-card';
import type { Membership, ModuleRoleRegistry } from './membership-types';

type MembershipModuleAccessTabProps = { membership: Membership; registry: ModuleRoleRegistry; onChanged: (changes: Partial<Membership>) => void };

export function MembershipModuleAccessTab({ membership, registry, onChanged }: MembershipModuleAccessTabProps) {
  const [selectedRoles, setSelectedRoles] = useState(membership.moduleRoles?.filter((role) => role.moduleKey === 'hire' && role.status === 'active').map((role) => role.roleKey) ?? []);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const hireModule = registry.modules.find((module) => module.key === 'hire');
  if (!hireModule) return <p className="text-sm text-[color:var(--text-muted)]">No modules are available.</p>;
  const save = () => { startTransition(async () => { try { const result = await updateModuleRoles(membership.id, 'hire', selectedRoles); setMessage('Hire access updated.'); onChanged({ moduleRoles: result.moduleRoles }); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to update module access'); } }); };
  return <div className="space-y-6"><ModuleAccessCard module={hireModule} membership={membership}><HireRoleGrid roles={hireModule.roles} selectedRoles={selectedRoles} onToggle={(roleKey, checked) => { setSelectedRoles((current) => checked ? [...new Set([...current, roleKey])] : current.filter((key) => key !== roleKey)); }} /><div className="mt-6 flex flex-wrap items-center gap-3"><button type="button" onClick={save} disabled={pending || membership.status !== 'active' || !membership.employee} className="btn-primary">{pending ? 'Saving...' : 'Save Hire access'}</button><span className="text-sm text-[color:var(--text-muted)]">{selectedRoles.length} of {hireModule.roles.length} roles selected</span></div></ModuleAccessCard>{message ? <p className="feedback-success">{message}</p> : null}{error ? <p className="feedback-error">{error}</p> : null}</div>;
}
