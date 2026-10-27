'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

/* eslint-disable @typescript-eslint/no-deprecated, @typescript-eslint/no-misused-promises -- React form submit handlers await API requests and use the stable form event shape. */

import { useState, useEffect, useRef, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckboxDropdown } from '@/components/shared/checkbox-dropdown';
import { FormLabel, PageHeader } from '@/components/ui/workspace-primitives';
import { ConfirmModal } from '@/components/ui/confirm-modal';

type Option = { id: string; label: string };
const inputClass = 'mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-50';
const submitClass = 'rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-slate-200 disabled:cursor-not-allowed disabled:opacity-50';

async function send(url: string, payload: Record<string, unknown>) {
  const response = await fetch(url, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  const result = await response.json().catch(() => null) as { data?: { id?: string }; error?: { message?: string } } | null;
  if (!response.ok) throw new Error(result?.error?.message ?? 'Request failed');
  return result?.data;
}

function FormShell({ title, subtitle, children, unified = false }: { title: string; subtitle: string; children: React.ReactNode; unified?: boolean }) {
  if (unified) {
    return <div className="surface-card mx-auto max-w-5xl overflow-hidden">
      <div className="border-b border-slate-100 bg-slate-50/60 px-6 py-7 md:px-10 md:py-8">
        <p className="section-label">Workspaces</p>
        <h1 className="page-title mt-3">{title}</h1>
        <p className="page-subtitle mt-3">{subtitle}</p>
      </div>
      <div className="p-6 md:p-10">{children}</div>
    </div>;
  }

  return <div className="space-y-6"><PageHeader label="Workspaces" title={title} subtitle={subtitle} /><div className="surface-card mx-auto max-w-3xl p-6 md:p-8">{children}</div></div>;
}

export function CreateClientForm() {
  const router = useRouter(); const [pending, setPending] = useState(false); const [error, setError] = useState<string | null>(null);
  const onSubmit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setPending(true); setError(null); const form = new FormData(event.currentTarget); try { const row = await send('/api/tenant/workspaces/clients', { clientCode: form.get('clientCode'), displayName: form.get('displayName'), clientType: form.get('clientType'), legalName: form.get('legalName') || null, industry: form.get('industry') || null, primaryEmail: form.get('primaryEmail') || null, primaryPhone: form.get('primaryPhone') || null, description: form.get('description') || null }); router.push(`/app/workspaces/clients/${String(row?.id)}`); router.refresh(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Unable to create client'); } finally { setPending(false); } };
  return <FormShell unified title="Add project client" subtitle="Create a project-delivery client. This does not create a Hire client.">
    <form onSubmit={onSubmit} className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
      <label>
        <FormLabel required>Client name</FormLabel>
        <input name="displayName" required className={inputClass} />
      </label>
      <label>
        <FormLabel required>Client code</FormLabel>
        <input name="clientCode" required className={inputClass} placeholder="ACME" />
      </label>
      <label><FormLabel required>Client type</FormLabel><select name="clientType" required defaultValue="customer" className={inputClass}><option value="prospect">Prospect</option><option value="customer">Customer</option></select></label>
      <label><FormLabel>Legal name</FormLabel><input name="legalName" className={inputClass} /></label>
      <label><FormLabel>Industry</FormLabel><input name="industry" className={inputClass} /></label><label>
        <FormLabel>Primary email</FormLabel><input name="primaryEmail" type="email" className={inputClass} />
      </label><label><FormLabel>Primary phone</FormLabel><input name="primaryPhone" className={inputClass} /></label><label className="sm:col-span-2"><FormLabel>Description</FormLabel><textarea name="description" className={inputClass} rows={4} /></label>{error ? <p className="sm:col-span-2 text-sm text-rose-600">{error}</p> : null}<div className="sm:col-span-2 flex justify-end border-t border-slate-100 pt-6"><button disabled={pending} className={submitClass}>{pending ? 'Creating...' : 'Create client'}</button></div></form></FormShell>;
}

export function CreateProjectForm({ apiBase, returnBase, clients, managers, managerRequired }: { apiBase: string; returnBase: string; clients: Option[]; managers: Option[]; managerRequired: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeStage, setActiveStage] = useState(1);
  const [maxUnlockedStage, setMaxUnlockedStage] = useState(1);
  const [loadedManagers, setLoadedManagers] = useState<Option[]>(managers);
  const [managerVal, setManagerVal] = useState('');
  const [projectMemberEmployeeIds, setProjectMemberEmployeeIds] = useState<string[]>([]);
  const [currentEmployeeId, setCurrentEmployeeId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const formRef = useRef<HTMLFormElement | null>(null);
  const projectMemberCandidates = apiBase.startsWith('/api/ess')
    ? (currentEmployeeId ? loadedManagers.filter((item) => item.id !== currentEmployeeId) : [])
    : loadedManagers;

  useEffect(() => {
    if (apiBase.startsWith('/api/ess')) {
      void fetch('/api/ess/profile', { credentials: 'include' })
        .then((res) => res.ok ? res.json() as Promise<{ profile?: { employeeId?: string } }> : null)
        .then((result) => setCurrentEmployeeId(result?.profile?.employeeId ?? null))
        .catch(() => setCurrentEmployeeId(null));
    }
  }, [apiBase]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirty || pending) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [dirty, pending]);

  useEffect(() => {
    if (managers && managers.length > 0) {
      setLoadedManagers(managers);
      return;
    }
    let active = true;
    const fetchManagers = async () => {
      try {
        if (apiBase.startsWith('/api/ess')) {
          const res = await fetch('/api/ess/profile', { credentials: 'include' });
          if (!res.ok) return;
          const result = await res.json() as { profile?: { employeeId: string; displayName: string } };
          if (result?.profile && active) {
            setLoadedManagers([{ id: result.profile.employeeId, label: result.profile.displayName }]);
          }
        } else {
          const res = await fetch(`${apiBase}/employees`, { credentials: 'include' });
          if (!res.ok) return;
          const result = await res.json() as { data?: { id: string; displayName: string }[] };
          if (result?.data && active) {
            setLoadedManagers(result.data.map(emp => ({ id: emp.id, label: emp.displayName })));
          }
        }
      } catch (err) {
        console.error('Failed to fetch managers:', err);
      }
    };
    void fetchManagers();
    return () => {
      active = false;
    };
  }, [managers, apiBase]);

  const maxUnlockedStageRef = useRef(maxUnlockedStage);
  useEffect(() => {
    maxUnlockedStageRef.current = maxUnlockedStage;
  }, [maxUnlockedStage]);

  useEffect(() => {
    if (loadedManagers.length === 1 && !managerVal) {
      setManagerVal(loadedManagers[0].id);
    }
  }, [loadedManagers, managerVal]);

  useEffect(() => {
    const observerOptions = {
      root: null,
      rootMargin: '-30% 0px -50% 0px',
      threshold: 0.1,
    };

    const handleIntersection = (entries: IntersectionObserverEntry[]) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          if (entry.target.id === 'stage-1') {
            setActiveStage(1);
          } else if (entry.target.id === 'stage-2' && maxUnlockedStageRef.current >= 2) {
            setActiveStage(2);
          } else if (entry.target.id === 'stage-3' && maxUnlockedStageRef.current >= 3) {
            setActiveStage(3);
          }
        }
      });
    };

    const observer = new IntersectionObserver(handleIntersection, observerOptions);

    const s1 = document.getElementById('stage-1');
    const s2 = document.getElementById('stage-2');
    const s3 = document.getElementById('stage-3');

    if (s1) observer.observe(s1);
    if (s2) observer.observe(s2);
    if (s3) observer.observe(s3);

    return () => {
      observer.disconnect();
    };
  }, []);

  const scrollToSection = (id: string) => {
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleStepClick = (stepNum: number) => {
    if (stepNum <= maxUnlockedStage) {
      scrollToSection(`stage-${stepNum}`);
    }
  };

  const handleNextStage1 = () => {
    const clientIdSelect = document.getElementsByName('clientId')[0] as HTMLSelectElement | undefined;
    if (clientIdSelect && !clientIdSelect.value) {
      clientIdSelect.reportValidity();
      return;
    }
    setMaxUnlockedStage((prev) => Math.max(prev, 2));
    setTimeout(() => scrollToSection('stage-2'), 100);
  };

  const handleNextStage2 = () => {
    const nameInput = document.getElementsByName('name')[0] as HTMLInputElement | undefined;
    const codeInput = document.getElementsByName('projectCode')[0] as HTMLInputElement | undefined;

    if (nameInput && !nameInput.value.trim()) {
      nameInput.reportValidity();
      return;
    }
    if (codeInput && !codeInput.value.trim()) {
      codeInput.reportValidity();
      return;
    }
    setMaxUnlockedStage((prev) => Math.max(prev, 3));
    setTimeout(() => scrollToSection('stage-3'), 100);
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = {
      clientId: form.get('clientId'),
      projectCode: form.get('projectCode'),
      name: form.get('name'),
      description: form.get('description') || null,
      projectType: form.get('projectType') || null,
      deliveryModel: form.get('deliveryModel') || null,
      startDate: form.get('startDate') || null,
      targetDate: form.get('targetDate') || null,
      status: 'planned'
    };
    const finalManagerId = managerVal || form.get('managerEmployeeId');
    if (managerRequired || finalManagerId) {
      payload.managerEmployeeId = finalManagerId || null;
    }
    payload.projectMemberEmployeeIds = projectMemberEmployeeIds;
    try {
      const row = await send(`${apiBase}/projects`, payload);
      setDirty(false);
      const canOpenCreatedProject = !apiBase.startsWith('/api/ess') || currentEmployeeId === managerVal;
      router.push(canOpenCreatedProject ? `${returnBase}/projects/${String(row?.id)}` : `${returnBase}/projects`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to create project');
      setPending(false);
    }
  };

  const sectionBaseClass = 'surface-card p-6 md:p-8 transition-all duration-300 border-2';
  const getCardClass = (stageNum: number) => {
    if (maxUnlockedStage < stageNum) {
      return `${sectionBaseClass} border-slate-100 opacity-40 pointer-events-none bg-slate-50/50`;
    }
    if (activeStage === stageNum) {
      return `${sectionBaseClass} border-[color:var(--brand)] shadow-md opacity-100`;
    }
    return `${sectionBaseClass} border-[color:var(--border)] opacity-70`;
  };

  const getStepperButtonClass = (stepNum: number) => {
    const base = 'flex items-center gap-2 focus:outline-none transition duration-200';
    if (stepNum > maxUnlockedStage) {
      return `${base} cursor-not-allowed opacity-50`;
    }
    return `${base} cursor-pointer`;
  };

  const getStepperButtonClassDesktop = (stepNum: number) => {
    const base = 'relative flex items-center gap-4 p-3 rounded-xl transition text-left focus:outline-none w-full group';
    if (stepNum > maxUnlockedStage) {
      return `${base} cursor-not-allowed opacity-50`;
    }
    return `${base} cursor-pointer hover:bg-slate-100/70`;
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      <Link href={`${returnBase}/projects`} onClick={(event) => { if (dirty && !pending) { event.preventDefault(); setDiscardOpen(true); } }} className="inline-flex items-center text-sm font-semibold text-blue-700 hover:underline">← Back to projects</Link>
      <PageHeader
        label="Workspaces"
        title="Create project"
        subtitle="Create the delivery project, assign its manager, then add activities and members."
      />

      {/* Sticky top horizontal stepper for mobile viewports */}
      <div className="block md:hidden sticky top-[73px] z-20 bg-white/95 backdrop-blur border border-slate-200 rounded-2xl shadow-sm py-3 px-4">
        <div className="flex items-center justify-between max-w-md mx-auto">
          {/* Step 1 */}
          <button
            type="button"
            onClick={() => handleStepClick(1)}
            className={getStepperButtonClass(1)}
          >
            <div className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-xs font-bold transition-all duration-200 ${activeStage > 1
              ? 'bg-[color:var(--brand)] border-[color:var(--brand)] text-white'
              : activeStage === 1
                ? 'bg-white border-[color:var(--brand)] text-[color:var(--brand)] ring-2 ring-[color:var(--brand-soft)]'
                : 'bg-white border-slate-300 text-slate-400'
              }`}>
              {activeStage > 1 ? (
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              ) : '1'}
            </div>
            <span className={`text-xs font-semibold ${activeStage === 1 ? 'text-[color:var(--brand-deep)]' : 'text-slate-500'}`}>Client</span>
          </button>

          <div className="h-0.5 flex-1 mx-2 bg-slate-200" />

          {/* Step 2 */}
          <button
            type="button"
            disabled={maxUnlockedStage < 2}
            onClick={() => handleStepClick(2)}
            className={getStepperButtonClass(2)}
          >
            <div className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-xs font-bold transition-all duration-200 ${activeStage > 2
              ? 'bg-[color:var(--brand)] border-[color:var(--brand)] text-white'
              : activeStage === 2
                ? 'bg-white border-[color:var(--brand)] text-[color:var(--brand)] ring-2 ring-[color:var(--brand-soft)]'
                : 'bg-white border-slate-300 text-slate-400'
              }`}>
              {activeStage > 2 ? (
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              ) : '2'}
            </div>
            <span className={`text-xs font-semibold ${activeStage === 2 ? 'text-[color:var(--brand-deep)]' : 'text-slate-500'}`}>Details</span>
          </button>

          <div className="h-0.5 flex-1 mx-2 bg-slate-200" />

          {/* Step 3 */}
          <button
            type="button"
            disabled={maxUnlockedStage < 3}
            onClick={() => handleStepClick(3)}
            className={getStepperButtonClass(3)}
          >
            <div className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-xs font-bold transition-all duration-200 ${activeStage > 3
              ? 'bg-[color:var(--brand)] border-[color:var(--brand)] text-white'
              : activeStage === 3
                ? 'bg-white border-[color:var(--brand)] text-[color:var(--brand)] ring-2 ring-[color:var(--brand-soft)]'
                : 'bg-white border-slate-300 text-slate-400'
              }`}>
              {activeStage > 3 ? (
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              ) : '3'}
            </div>
            <span className={`text-xs font-semibold ${activeStage === 3 ? 'text-[color:var(--brand-deep)]' : 'text-slate-500'}`}>Owner</span>
          </button>
        </div>
      </div>

      <div className="grid gap-8 md:grid-cols-4 items-start">
        {/* Left Column: Desktop Sticky Timeline */}
        <div className="md:col-span-1 sticky top-24">
          <div className="space-y-6">
            <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 px-3">
              Project Steps
            </h3>
            <nav className="relative flex flex-col justify-start">
              {/* Vertical timeline connector line */}
              <div className="absolute left-6 top-5 bottom-5 w-0.5 bg-slate-200" />

              {/* Step 1 */}
              <button
                type="button"
                onClick={() => handleStepClick(1)}
                className={getStepperButtonClassDesktop(1)}
              >
                <div className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold transition-all duration-300 ${activeStage > 1
                  ? 'bg-[color:var(--brand)] border-[color:var(--brand)] text-white'
                  : activeStage === 1
                    ? 'bg-white border-[color:var(--brand)] text-[color:var(--brand)] ring-4 ring-[color:var(--brand-soft)]'
                    : 'bg-white border-slate-300 text-slate-400'
                  }`}>
                  {activeStage > 1 ? (
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  ) : '1'}
                </div>
                <div>
                  <p className={`text-sm font-semibold transition-colors duration-300 ${activeStage === 1
                    ? 'text-[color:var(--brand-deep)]'
                    : activeStage > 1
                      ? 'text-slate-700 font-medium'
                      : 'text-slate-400 font-normal'
                    }`}>Client Selection</p>
                  <p className="text-[11px] text-slate-400 font-medium mt-0.5">Select project client</p>
                </div>
              </button>

              {/* Step 2 */}
              <button
                type="button"
                disabled={maxUnlockedStage < 2}
                onClick={() => handleStepClick(2)}
                className={getStepperButtonClassDesktop(2)}
              >
                <div className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold transition-all duration-300 ${activeStage > 2
                  ? 'bg-[color:var(--brand)] border-[color:var(--brand)] text-white'
                  : activeStage === 2
                    ? 'bg-white border-[color:var(--brand)] text-[color:var(--brand)] ring-4 ring-[color:var(--brand-soft)]'
                    : 'bg-white border-slate-300 text-slate-400'
                  }`}>
                  {activeStage > 2 ? (
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  ) : '2'}
                </div>
                <div>
                  <p className={`text-sm font-semibold transition-colors duration-300 ${activeStage === 2
                    ? 'text-[color:var(--brand-deep)]'
                    : activeStage > 2
                      ? 'text-slate-700 font-medium'
                      : 'text-slate-400 font-normal'
                    }`}>Project Details</p>
                  <p className="text-[11px] text-slate-400 font-medium mt-0.5">Name, dates & settings</p>
                </div>
              </button>

              {/* Step 3 */}
              <button
                type="button"
                disabled={maxUnlockedStage < 3}
                onClick={() => handleStepClick(3)}
                className={getStepperButtonClassDesktop(3)}
              >
                <div className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold transition-all duration-300 ${activeStage > 3
                  ? 'bg-[color:var(--brand)] border-[color:var(--brand)] text-white'
                  : activeStage === 3
                    ? 'bg-white border-[color:var(--brand)] text-[color:var(--brand)] ring-4 ring-[color:var(--brand-soft)]'
                    : 'bg-white border-slate-300 text-slate-400'
                  }`}>
                  {activeStage > 3 ? (
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  ) : '3'}
                </div>
                <div>
                  <p className={`text-sm font-semibold transition-colors duration-300 ${activeStage === 3
                    ? 'text-[color:var(--brand-deep)]'
                    : activeStage > 3
                      ? 'text-slate-700 font-medium'
                      : 'text-slate-400 font-normal'
                    }`}>Owner Assignment</p>
                  <p className="text-[11px] text-slate-400 font-medium mt-0.5">Assign lead/manager</p>
                </div>
              </button>
            </nav>
          </div>
        </div>

        {/* Right Column: Scrollable Card Sections */}
        <div className="md:col-span-3">
          <form ref={formRef} onSubmit={onSubmit} onInput={() => { setDirty(true); }} className="space-y-8">
            {/* Stage 1: Client Selection */}
            <div id="stage-1" className={getCardClass(1)}>
              <div className="flex items-center gap-3 border-b border-slate-100 pb-4 mb-5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[color:var(--brand-soft)] text-[color:var(--brand)] font-bold text-sm">
                  1
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900">Client Selection</h3>
                  <p className="text-xs text-slate-500">Choose the workspace client for project allocation</p>
                </div>
              </div>

              <div className="space-y-6">
                <div>
                  <label>
                    <FormLabel required>Client</FormLabel>
                    <select name="clientId" required className={inputClass}>
                      <option value="">Select client</option>
                      {clients.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="flex justify-end pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={handleNextStage1}
                    className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 transition focus:outline-none"
                  >
                    Next Step
                  </button>
                </div>
              </div>
            </div>

            {/* Stage 2: Project Details */}
            <div id="stage-2" className={getCardClass(2)}>
              <div className="flex items-center gap-3 border-b border-slate-100 pb-4 mb-5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[color:var(--brand-soft)] text-[color:var(--brand)] font-bold text-sm">
                  2
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900">Project Details</h3>
                  <p className="text-xs text-slate-500">Identify the project and its timeline settings</p>
                </div>
              </div>

              <div className="space-y-6">
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label>
                      <FormLabel required>Project name</FormLabel>
                      <input name="name" required disabled={maxUnlockedStage < 2} className={inputClass} />
                    </label>
                  </div>
                  <div>
                    <label>
                      <FormLabel required>Project code</FormLabel>
                      <input
                        name="projectCode"
                        required
                        disabled={maxUnlockedStage < 2}
                        className={inputClass}
                        placeholder="ACME-WEB-01"
                      />
                    </label>
                  </div>

                  <div>
                    <label>
                      <FormLabel>Project type</FormLabel>
                      <input
                        name="projectType"
                        disabled={maxUnlockedStage < 2}
                        className={inputClass}
                        placeholder="Web development"
                      />
                    </label>
                  </div>
                  <div>
                    <label>
                      <FormLabel>Delivery model</FormLabel>
                      <input
                        name="deliveryModel"
                        disabled={maxUnlockedStage < 2}
                        className={inputClass}
                        placeholder="Fixed scope"
                      />
                    </label>
                  </div>

                  <div>
                    <label>
                      <FormLabel>Start date</FormLabel>
                      <FormattedDateInput name="startDate"disabled={maxUnlockedStage < 2} className={inputClass} />
                    </label>
                  </div>
                  <div>
                    <label>
                      <FormLabel>Target date</FormLabel>
                      <FormattedDateInput name="targetDate"disabled={maxUnlockedStage < 2} className={inputClass} />
                    </label>
                  </div>

                  <div className="sm:col-span-2">
                    <label>
                      <FormLabel>Description</FormLabel>
                      <textarea name="description" disabled={maxUnlockedStage < 2} className={inputClass} rows={4} />
                    </label>
                  </div>
                </div>

                <div className="flex justify-end pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={maxUnlockedStage < 2}
                    onClick={handleNextStage2}
                    className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 transition focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Next Step
                  </button>
                </div>
              </div>
            </div>

            {/* Stage 3: Owner Assignment */}
            <div id="stage-3" className={getCardClass(3)}>
              <div className="flex items-center gap-3 border-b border-slate-100 pb-4 mb-5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[color:var(--brand-soft)] text-[color:var(--brand)] font-bold text-sm">
                  3
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900">Owner Assignment</h3>
                  <p className="text-xs text-slate-500">Designate the lead Project Manager / Owner</p>
                </div>
              </div>

              <div>
                <label>
                  <FormLabel required>Project manager</FormLabel>
                  <select
                    name="managerEmployeeId"
                    value={managerVal}
                    onChange={(e) => setManagerVal(e.target.value)}
                    required
                    disabled={maxUnlockedStage < 3}
                    className={inputClass}
                  >
                    <option value="">Select manager</option>
                    {loadedManagers.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
                {loadedManagers.length === 0 && (
                  <p className="mt-2 text-xs text-slate-500 italic">
                    Loading manager profile details...
                  </p>
                )}
                <div className="mt-6">
                  <FormLabel>Project members</FormLabel>
                  <p className="mt-1 text-xs text-slate-500">Selected employees are added to this project. Their active line-manager chain is added automatically.</p>
                  <div className="mt-3">
                    <CheckboxDropdown
                      label="Project members"
                      placeholder="Select project members"
                      selectedValues={projectMemberEmployeeIds}
                      onChange={(employeeIds) => {
                        setProjectMemberEmployeeIds(employeeIds);
                        setDirty(true);
                      }}
                      options={projectMemberCandidates.map((item) => ({ value: item.id, label: item.label }))}
                      clearable
                      disabled={maxUnlockedStage < 3 || pending}
                    />
                    <p className="mt-2 text-xs text-slate-500">
                      {projectMemberEmployeeIds.length === 0
                        ? 'No additional members selected.'
                        : `${projectMemberEmployeeIds.length} member${projectMemberEmployeeIds.length === 1 ? '' : 's'} selected.`}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Error Message and Submission */}
            <div className={`surface-card p-6 md:p-8 border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 transition-opacity duration-300 ${maxUnlockedStage >= 3 ? 'opacity-100' : 'opacity-40 pointer-events-none'}`}>
              <div className="flex-1">
                {error ? (
                  <p className="text-sm text-rose-600 font-medium">{error}</p>
                ) : clients.length === 0 ? (
                  <p className="text-sm text-amber-700 font-medium">
                    A Workspace client must be created first.
                  </p>
                ) : (
                  <p className="text-xs text-slate-500">
                    Ensure all required fields marked with * are filled before submitting.
                  </p>
                )}
              </div>
              <button
                type="submit"
                disabled={pending || clients.length === 0 || maxUnlockedStage < 3}
                className={submitClass}
              >
                {pending ? 'Creating...' : 'Create project'}
              </button>
            </div>
          </form>
        </div>
      </div>
      <ConfirmModal open={discardOpen} title="Discard project changes?" message="Your unsaved project changes will be lost." confirmLabel="Discard changes" confirmButtonClassName="btn-secondary text-rose-700" onCancel={() => { setDiscardOpen(false); }} onConfirm={() => { setDiscardOpen(false); router.push(`${returnBase}/projects`); }} />
    </div>
  );
}

export function CreateCategoryForm({ apiBase, returnBase, projectId }: { apiBase: string; returnBase: string; projectId: string }) {
  const router = useRouter(); const [error, setError] = useState<string | null>(null); const [pending, setPending] = useState(false);
  const onSubmit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setPending(true); const form = new FormData(event.currentTarget); try { await send(`${apiBase}/projects/${projectId}/categories`, { name: form.get('name'), categoryColor: form.get('categoryColor') || '#ffffff', categoryType: form.get('categoryType'), description: form.get('description') || null }); router.push(`${returnBase}/projects/${projectId}#categories`); router.refresh(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Unable to create category'); setPending(false); } };
  return <FormShell title="Add work category" subtitle="Create the activity classification used by this project's work-management tasks."><form onSubmit={onSubmit} className="space-y-5"><label><FormLabel required>Name</FormLabel><input name="name" required className={inputClass} /></label><label><FormLabel required>Category type</FormLabel><select name="categoryType" defaultValue="work" className={inputClass}><option value="presales">Presales</option><option value="work">Work</option></select></label><label><FormLabel>Category background colour</FormLabel><span className="flex items-center gap-3"><input name="categoryColor" type="color" defaultValue="#ffffff" className="h-11 w-16 cursor-pointer rounded-lg border border-slate-200 bg-white p-1" /><span className="text-xs text-slate-500">White is the default.</span></span></label><label><FormLabel>Description or note</FormLabel><textarea name="description" rows={4} className={inputClass} /></label>{error ? <p className="text-sm text-rose-600">{error}</p> : null}<button disabled={pending} className={submitClass}>{pending ? 'Creating...' : 'Create category'}</button></form></FormShell>;
}

export function AddMemberForm({ apiBase, returnBase, projectId, employees }: { apiBase: string; returnBase: string; projectId: string; employees: Option[] }) {
  const router = useRouter(); const [error, setError] = useState<string | null>(null); const [pending, setPending] = useState(false);
  const onSubmit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setPending(true); const form = new FormData(event.currentTarget); try { await send(`${apiBase}/projects/${projectId}/members`, { employeeId: form.get('employeeId'), note: form.get('note') || null }); router.push(`${returnBase}/projects/${projectId}#team`); router.refresh(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Unable to add member'); setPending(false); } };
  return <FormShell title="Add project member" subtitle="Add an active employee with an optional project note."><form onSubmit={onSubmit} className="space-y-5"><label><FormLabel required>Employee</FormLabel><select name="employeeId" required className={inputClass}><option value="">Select employee</option>{employees.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label><label><FormLabel>Note</FormLabel><textarea name="note" rows={4} className={inputClass} /></label>{error ? <p className="text-sm text-rose-600">{error}</p> : null}<button disabled={pending} className={submitClass}>{pending ? 'Adding...' : 'Add member'}</button></form></FormShell>;
}
