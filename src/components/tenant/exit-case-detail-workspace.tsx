"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { PageHeader, SectionCard } from "@/components/ui/workspace-primitives";
import { formatDisplayDate, formatDisplayDateTime } from "@/shared/config/date-display";
import { ExitDocumentsWorkspace } from "@/components/tenant/exit-documents-workspace";
import { ExitSettlementWorkspace } from "@/components/tenant/exit-settlement-workspace";
import { ExitHandoverWorkspace, type HandoverReadiness } from "@/components/tenant/exit-handover-workspace";
import { exitReasonOptions, normalizeExitReason } from "@/modules/exit-cases/exit-reasons";

type ExitCase = {
  id: string;
  employee: { displayName: string; employeeCode: string | null };
  exitReason: string;
  resignationDate: string | null;
  noticePeriodDays: number | null;
  proposedLastWorkingDay: string | null;
  confirmedLastWorkingDay: string | null;
  caseOwnerMembershipId: string | null;
  caseOwner: { id: string; displayName: string | null } | null;
  remarks: string | null;
  retentionOutcome: "pending" | "retained" | "declined" | "not_applicable" | null;
  retentionCancellation?: { canCancel: boolean; blockers: string[] };
  retentionNotes: string | null;
  retentionAcknowledgedAt: string | null;
  resignationAcceptanceSentAt: string | null;
  clientNotifiedAt: string | null;
  clientInvolved: boolean;
  clientContactName: string | null;
  clientContactEmail: string | null;
  assetHandoverAt: string | null;
  exitInterviewAt: string | null;
  exitInterviewCompletedAt: string | null;
  exitInterviewNotes: string | null;
  exitProcessLocation: string | null;
  status: string;
  notes: Array<{
    id: string;
    body: string;
    author: { displayName: string | null } | null;
    createdAt: string;
  }>;
};
type AuditEvent = { id: string; module: string; action: string; summary: string; actorRole: string | null; createdAt: string; beforeData: unknown; afterData: unknown; metadata: unknown };
type ClearanceOverview = {
  status: string;
  assets: Array<{ id: string; status: string; isMandatory: boolean; allocation?: { asset: { assetName: string } } }>;
  departments: Array<{ id: string; status: string; departmentKey: string }>;
  accessItems: Array<{ id: string; status: string; isMandatory: boolean; systemKey: string }>;
};
const date = (value: string | null) => value?.slice(0, 10) ?? "";
const dateTime = (value: string | null) => value ? new Date(value).toISOString().slice(0, 16) : "";
const asIso = (value: string) => value ? new Date(value).toISOString() : null;
async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(
      typeof body === "object" &&
        body &&
        "error" in body &&
        typeof (body as { error?: { message?: unknown } }).error?.message ===
          "string"
        ? (body as { error: { message: string } }).error.message
        : "Request failed",
    );
  return body as T;
}

export function ExitCaseDetailWorkspace({
  initialCase,
  owners,
  initialTab = 'details',
  onCaseUpdated,
  onBack,
  onSaved,
}: {
  initialCase: ExitCase;
  owners: Array<{ id: string; label: string }>;
  initialTab?: 'details' | 'notes' | 'sop';
  onCaseUpdated?: (exitCase: ExitCase) => void;
  onBack?: () => void;
  onSaved?: () => void;
}) {
  const [exitCase, setExitCase] = useState(initialCase);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<'details' | 'notes' | 'sop' | 'handover' | 'clearance' | 'settlement' | 'documents' | 'audit'>(initialTab);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [handoverReadiness, setHandoverReadiness] = useState<HandoverReadiness>('pending');
  useEffect(() => {
    if (activeTab === 'handover') return;
    let disposed = false;
    request<{ complete: boolean; canCompleteExit: boolean }>(`/api/tenant/exit/cases/${exitCase.id}/handover`)
      .then((result) => { if (!disposed) setHandoverReadiness(result.complete ? 'complete' : result.canCompleteExit ? 'exception' : 'pending'); })
      .catch(() => { if (!disposed) setHandoverReadiness('pending'); });
    return () => { disposed = true; };
  }, [exitCase.id, activeTab]);
  const tabs = [
    { key: "details" as const, label: "Case details" },
    { key: "notes" as const, label: "Ownership and notes" },
    { key: "sop" as const, label: "SOP planning and communication" },
    { key: "handover" as const, label: "Work handover" },
    { key: "clearance" as const, label: "Clearance" },
    { key: "settlement" as const, label: "Settlement" },
    { key: "documents" as const, label: "Documents" },
    { key: "audit" as const, label: "Audit log" }
  ];
  useEffect(() => {
    if (activeTab !== 'audit') return;
    setAuditLoading(true);
    request<{ auditEvents: AuditEvent[] }>(`/api/tenant/exit/cases/${exitCase.id}/audit`)
      .then((result) => setAuditEvents(result.auditEvents))
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : 'Unable to load audit log.'))
      .finally(() => setAuditLoading(false));
  }, [activeTab, exitCase.id]);
  const [form, setForm] = useState({
    exitReason: normalizeExitReason(exitCase.exitReason) ?? exitCase.exitReason,
    resignationDate: date(exitCase.resignationDate),
    noticePeriodDays: exitCase.noticePeriodDays?.toString() ?? "",
    proposedLastWorkingDay: date(exitCase.proposedLastWorkingDay),
    remarks: exitCase.remarks ?? "",
    retentionOutcome: exitCase.retentionOutcome ?? "pending",
    retentionNotes: exitCase.retentionNotes ?? "",
    retentionAcknowledgedAt: dateTime(exitCase.retentionAcknowledgedAt),
    resignationAcceptanceSentAt: dateTime(exitCase.resignationAcceptanceSentAt),
    clientNotifiedAt: dateTime(exitCase.clientNotifiedAt),
    clientInvolved: exitCase.clientInvolved,
    clientContactName: exitCase.clientContactName ?? "",
    clientContactEmail: exitCase.clientContactEmail ?? "",
    assetHandoverAt: dateTime(exitCase.assetHandoverAt),
    exitInterviewAt: dateTime(exitCase.exitInterviewAt),
    exitInterviewCompletedAt: dateTime(exitCase.exitInterviewCompletedAt),
    exitInterviewNotes: exitCase.exitInterviewNotes ?? "",
    exitProcessLocation: exitCase.exitProcessLocation ?? "",
  });
  const retentionAvailable = form.exitReason.trim().toLowerCase() === "resignation";
  const effectiveRetentionOutcome = retentionAvailable ? form.retentionOutcome : "not_applicable";
  const retentionIsPending = effectiveRetentionOutcome === "pending";
  const retentionIsComplete = effectiveRetentionOutcome === "retained";
  const retentionCancellationBlocked = exitCase.retentionCancellation?.canCancel === false;
  const exitIsProceeding = effectiveRetentionOutcome === "declined" || effectiveRetentionOutcome === "not_applicable";
  const exitInterviewRequired = form.exitReason.trim().toLowerCase() === "resignation";
  const workflowSteps = ['Exit details', 'Work handover', 'Clearance', 'Settlement', 'Documents', 'Complete'];
  const workflowStepIndex = exitCase.status === 'completed' ? 5 : exitCase.status === 'pending_documents' ? 4 : exitCase.status === 'pending_settlement' ? 3 : exitCase.status === 'pending_clearance' ? 2 : exitCase.status === 'in_progress' ? (handoverReadiness === 'pending' ? 1 : 2) : 0;
  const update = () =>
    startTransition(async () => {
      setPendingAction('save_case');
      try {
        const result = await request<{ exitCase: ExitCase }>(
          `/api/tenant/exit/cases/${exitCase.id}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              ...form,
              noticePeriodDays: form.noticePeriodDays
                ? Number(form.noticePeriodDays)
                : null,
              resignationDate: form.resignationDate || null,
              proposedLastWorkingDay: form.proposedLastWorkingDay || null,
              remarks: form.remarks || null,
              retentionOutcome: retentionAvailable ? form.retentionOutcome : "not_applicable",
              retentionNotes: form.retentionNotes || null,
              retentionAcknowledgedAt: asIso(form.retentionAcknowledgedAt),
              resignationAcceptanceSentAt: asIso(form.resignationAcceptanceSentAt),
              clientNotifiedAt: asIso(form.clientNotifiedAt),
              clientInvolved: form.clientInvolved,
              clientContactName: form.clientInvolved ? form.clientContactName || null : null,
              clientContactEmail: form.clientInvolved ? form.clientContactEmail || null : null,
              assetHandoverAt: asIso(form.assetHandoverAt),
              exitInterviewAt: asIso(form.exitInterviewAt),
              exitInterviewCompletedAt: asIso(form.exitInterviewCompletedAt),
              exitInterviewNotes: form.exitInterviewNotes || null,
              exitProcessLocation: form.exitProcessLocation || null,
            }),
          },
        );
        setExitCase(result.exitCase);
        onCaseUpdated?.(result.exitCase);
        setNotice("Case details saved.");
        setError(null);
        onSaved?.();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unable to save case.");
      } finally {
        setPendingAction(null);
      }
    });
  const confirmLwd = () => {
    const value = form.proposedLastWorkingDay || form.resignationDate;
    if (!value) {
      setError("Enter a proposed or confirmed last working day first.");
      return;
    }
    startTransition(async () => {
      setPendingAction('confirm_lwd');
      try {
        const result = await request<{ exitCase: ExitCase }>(
          `/api/tenant/exit/cases/${exitCase.id}/lwd`,
          {
            method: "POST",
            body: JSON.stringify({ confirmedLastWorkingDay: value }),
          },
        );
        setExitCase(result.exitCase);
        setNotice("Last working day confirmed; case is now in progress.");
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unable to confirm LWD.");
      } finally {
        setPendingAction(null);
      }
    });
  };
  const assignOwner = (ownerMembershipId: string) =>
    startTransition(async () => {
      setPendingAction('assign_owner');
      try {
        const result = await request<{ exitCase: ExitCase }>(
          `/api/tenant/exit/cases/${exitCase.id}/owner`,
          { method: "POST", body: JSON.stringify({ ownerMembershipId }) },
        );
        setExitCase(result.exitCase);
        setNotice("Case owner updated.");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unable to assign owner.");
      } finally {
        setPendingAction(null);
      }
    });
  const addNote = () => {
    if (!note.trim()) return;
    startTransition(async () => {
      setPendingAction('add_note');
      try {
        await request(`/api/tenant/exit/cases/${exitCase.id}/notes`, {
          method: "POST",
          body: JSON.stringify({ body: note }),
        });
        const result = await request<{ exitCase: ExitCase }>(
          `/api/tenant/exit/cases/${exitCase.id}`,
        );
        setExitCase(result.exitCase);
        setNote("");
        setNotice("Internal note added.");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unable to add note.");
      } finally {
        setPendingAction(null);
      }
    });
  };
  const sendResignationAcceptance = () => startTransition(async () => {
    setPendingAction('send_acceptance');
    try {
      const result = await request<{ delivery: { status: string; errorMessage?: string } }>(`/api/tenant/exit/cases/${exitCase.id}/communications`, { method: 'POST', body: JSON.stringify({ action: 'send_resignation_acceptance' }) });
      if (result.delivery.status !== 'sent') throw new Error(result.delivery.errorMessage ?? 'Email delivery failed.');
      const refreshed = await request<{ exitCase: ExitCase }>(`/api/tenant/exit/cases/${exitCase.id}`);
      setExitCase(refreshed.exitCase);
      setNotice('Resignation acceptance email sent to the employee.');
      setError(null);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to send resignation acceptance.'); } finally { setPendingAction(null); }
  });
  const sendClientNotification = () => startTransition(async () => {
    setPendingAction('send_client_notification');
    try { const result = await request<{ delivery: { status: string; errorMessage?: string } }>(`/api/tenant/exit/cases/${exitCase.id}/communications`, { method: 'POST', body: JSON.stringify({ action: 'send_client_lwd_notification' }) }); if (result.delivery.status !== 'sent') throw new Error(result.delivery.errorMessage ?? 'Email delivery failed.'); const refreshed = await request<{ exitCase: ExitCase }>(`/api/tenant/exit/cases/${exitCase.id}`); setExitCase(refreshed.exitCase); setNotice('Client LWD notification sent.'); setError(null); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to send client notification.'); }
    finally { setPendingAction(null); }
  });
  return (
    <div className="space-y-6">
      <PageHeader
        label="Exit case"
        title={exitCase.employee.displayName}
        subtitle={`${exitCase.employee.employeeCode ?? "Employee"} · ${exitCase.status.replaceAll("_", " ")}`}
        actions={
          onBack ? (
            <button type="button" onClick={onBack} className="btn-secondary">
              Back to cases
            </button>
          ) : (
            <Link href="/app/exit/cases" className="btn-secondary no-underline">
              Back to cases
            </Link>
          )
        }
      />
      {notice ? <p className="feedback-success">{notice}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      {exitCase.status === 'cancelled' ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><span className="font-semibold">Exit case cancelled.</span> The employee was retained and no further exit steps are required.</div> : <div className="rounded-xl border border-[color:var(--border)] bg-white p-4"><p className="text-sm font-semibold text-slate-900">Exit workflow</p><ol className="mt-3 grid gap-2 md:grid-cols-6">{workflowSteps.map((step, index) => {
        const complete = step === 'Work handover' ? handoverReadiness === 'complete' : index < workflowStepIndex;
        const exception = step === 'Work handover' && handoverReadiness === 'exception';
        return <li key={step} className={`rounded-lg px-3 py-2 text-sm ${complete ? 'bg-emerald-50 font-medium text-emerald-800' : exception ? 'bg-amber-50 font-medium text-amber-800' : index === workflowStepIndex ? 'bg-blue-50 font-semibold text-blue-800 ring-1 ring-blue-200' : 'bg-slate-50 text-slate-500'}`}><span className="mr-1">{complete ? '✓' : `${index + 1}.`}</span>{step}{exception ? ' (exception)' : ''}</li>;
      })}</ol></div>}

      <div className="surface-card p-2 rounded-xl flex flex-wrap gap-2 border border-[color:var(--border)]">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`tab-button ${activeTab === tab.key ? 'tab-button-active' : ''}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'handover' && <ExitHandoverWorkspace exitCaseId={exitCase.id} onReadinessChange={setHandoverReadiness} />}
      {activeTab === "details" && (
        <SectionCard
          title="Case details"
          description="Update operational facts before downstream completion gates begin."
        >
          <div className="grid gap-4 max-w-2xl">
            <label className="grid gap-2 text-sm">
              Exit reason
              <select
                className="control-input"
                value={form.exitReason}
                onChange={(e) =>
                  setForm({ ...form, exitReason: e.target.value })
                }
              >
                {exitReasonOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            <label className="grid gap-2 text-sm">
              Resignation date
              <input
                type="date"
                className="control-input"
                value={form.resignationDate}
                onChange={(e) =>
                  setForm({ ...form, resignationDate: e.target.value })
                }
              />
            </label>
            <label className="grid gap-2 text-sm">
              Notice period (days)
              <input
                type="number"
                min="0"
                className="control-input"
                value={form.noticePeriodDays}
                onChange={(e) =>
                  setForm({ ...form, noticePeriodDays: e.target.value })
                }
              />
            </label>
            <label className="grid gap-2 text-sm">
              Proposed LWD
              <input
                type="date"
                className="control-input"
                min={form.resignationDate || undefined}
                value={form.proposedLastWorkingDay}
                onChange={(e) =>
                  setForm({ ...form, proposedLastWorkingDay: e.target.value })
                }
              />
            </label>
            <label className="grid gap-2 text-sm">
              Remarks
              <textarea
                className="control-input min-h-24"
                value={form.remarks}
                onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-primary"
                disabled={pending}
                onClick={update}
              >
                {pendingAction === 'save_case' ? 'Saving...' : 'Save case'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={pending || Boolean(exitCase.confirmedLastWorkingDay)}
                onClick={confirmLwd}
              >
                {exitCase.confirmedLastWorkingDay
                  ? "LWD confirmed"
                  : pendingAction === 'confirm_lwd' ? 'Confirming...' : "Confirm LWD"}
              </button>
            </div>
          </div>
        </SectionCard>
      )}

      {activeTab === "notes" && (
        <SectionCard
          title="Ownership and notes"
          description="Case owners and internal follow-up remain auditable."
        >
          <div className="grid gap-4 max-w-2xl">
            <label className="grid gap-2 text-sm">
              Case owner
              <select
                className="control-input"
                value={exitCase.caseOwnerMembershipId ?? ""}
                onChange={(e) => {
                  if (e.target.value) assignOwner(e.target.value);
                }}
              >
                <option value="">Unassigned</option>
                {exitCase.caseOwner && !owners.some((owner) => owner.id === exitCase.caseOwnerMembershipId) ? (
                  <option value={exitCase.caseOwnerMembershipId ?? ""}>
                    {exitCase.caseOwner.displayName ?? "Assigned owner"}
                  </option>
                ) : null}
                {owners.map((owner) => (
                  <option key={owner.id} value={owner.id}>
                    {owner.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="mt-2">
              <label className="grid gap-2 text-sm">
                Internal note
                <textarea
                  className="control-input min-h-24"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="btn-secondary mt-3"
                disabled={pending}
                onClick={addNote}
              >
                {pendingAction === 'add_note' ? 'Adding...' : 'Add note'}
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {exitCase.notes.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-[color:var(--border)] p-3"
                >
                  <p className="text-sm text-slate-800">{item.body}</p>
                  <p className="mt-2 text-xs text-[color:var(--text-muted)]">
                    {item.author?.displayName ?? "System"} ·{" "}
                    {formatDisplayDate(item.createdAt).replaceAll("-", "/")}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </SectionCard>
      )}

      {activeTab === "sop" && (
        <SectionCard
          title="SOP planning and communication"
          description={retentionAvailable ? "Record the retention decision, formal communication, and exit-day schedule before clearance starts." : "Record termination or absconding communication and exit-day schedule before clearance starts."}
        >
          <div className="grid gap-4 md:grid-cols-2">
            {retentionAvailable ? <label className="grid gap-2 text-sm">Retention outcome
              <select className="control-input" value={form.retentionOutcome} onChange={(e) => setForm({ ...form, retentionOutcome: e.target.value as typeof form.retentionOutcome })}>
                <option value="pending">Retention discussion pending</option><option value="retained">Employee retained</option><option value="declined">Employee declined retention</option><option value="not_applicable">Not applicable</option>
              </select>
            </label> : <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 md:col-span-2"><p className="font-semibold">Retention is not applicable</p><p className="mt-1">This is a {form.exitReason === "termination" ? "termination" : "absconding"} exit. Continue with communication, asset handover, access deprovision, settlement, and documents.</p></div>}
            {retentionIsComplete && retentionCancellationBlocked ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 md:col-span-2"><p className="font-semibold">This completed exit cannot be cancelled</p><p className="mt-1">{exitCase.retentionCancellation?.blockers.map((blocker) => ({ clearance_completed: 'clearance is completed', hrms_access_disabled: 'HRMS access is disabled', settlement_approved_or_paid: 'settlement is approved or paid', documents_issued: 'exit documents are issued' }[blocker] ?? blocker.replaceAll('_', ' '))).join(', ') ?? 'Final exit actions have already occurred'}.</p></div> : null}
            {retentionIsComplete && !retentionCancellationBlocked ? <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 md:col-span-2"><p className="font-semibold">Employee retained</p><p className="mt-1">Saving this decision cancels the exit case. No exit communication, handover, clearance, or interview is required.</p></div> : null}
            {retentionIsPending ? <><label className="grid gap-2 text-sm">Retention acknowledgement received<input type="datetime-local" className="control-input" value={form.retentionAcknowledgedAt} onChange={(e) => setForm({ ...form, retentionAcknowledgedAt: e.target.value })} /></label><label className="grid gap-2 text-sm md:col-span-2">Retention notes<textarea className="control-input min-h-24" value={form.retentionNotes} onChange={(e) => setForm({ ...form, retentionNotes: e.target.value })} placeholder="Discussion summary, employee response, and next steps" /></label></> : null}
            {exitIsProceeding ? <>
              <label className="grid gap-2 text-sm">Resignation acceptance sent<input type="datetime-local" className="control-input" value={form.resignationAcceptanceSentAt} onChange={(e) => setForm({ ...form, resignationAcceptanceSentAt: e.target.value })} /></label>
              <label className="flex items-center gap-2 text-sm md:col-span-2"><input type="checkbox" checked={form.clientInvolved} onChange={(e) => setForm({ ...form, clientInvolved: e.target.checked, clientContactName: e.target.checked ? form.clientContactName : "", clientContactEmail: e.target.checked ? form.clientContactEmail : "", clientNotifiedAt: e.target.checked ? form.clientNotifiedAt : "" })} /> This employee has a client relationship that needs exit communication/access removal.</label>
              {form.clientInvolved ? <><label className="grid gap-2 text-sm">Client contact name<input className="control-input" value={form.clientContactName} onChange={(e) => setForm({ ...form, clientContactName: e.target.value })} /></label><label className="grid gap-2 text-sm">Client contact email<input className="control-input" type="email" value={form.clientContactEmail} onChange={(e) => setForm({ ...form, clientContactEmail: e.target.value })} /></label><label className="grid gap-2 text-sm">Client notified<input type="datetime-local" className="control-input" value={form.clientNotifiedAt} onChange={(e) => setForm({ ...form, clientNotifiedAt: e.target.value })} /></label></> : null}
              <label className="grid gap-2 text-sm">Asset handover appointment<input type="datetime-local" className="control-input" value={form.assetHandoverAt} onChange={(e) => setForm({ ...form, assetHandoverAt: e.target.value })} /></label>
              {exitInterviewRequired ? <><label className="grid gap-2 text-sm">Exit interview appointment<input type="datetime-local" className="control-input" value={form.exitInterviewAt} onChange={(e) => setForm({ ...form, exitInterviewAt: e.target.value })} /></label><label className="grid gap-2 text-sm">Exit interview completed<input type="datetime-local" className="control-input" min={form.exitInterviewAt || undefined} value={form.exitInterviewCompletedAt} onChange={(e) => setForm({ ...form, exitInterviewCompletedAt: e.target.value })} /></label><label className="grid gap-2 text-sm md:col-span-2">Exit interview summary<textarea className="control-input min-h-24" value={form.exitInterviewNotes} onChange={(e) => setForm({ ...form, exitInterviewNotes: e.target.value })} placeholder="Key feedback, management discussion, and follow-up actions" /></label></> : null}
              <label className="grid gap-2 text-sm">Exit process location<input className="control-input" placeholder="UJustBe office or agreed location" value={form.exitProcessLocation} onChange={(e) => setForm({ ...form, exitProcessLocation: e.target.value })} /></label>
              <label className="grid gap-2 text-sm md:col-span-2">Exit communication notes<textarea className="control-input min-h-24" value={form.retentionNotes} onChange={(e) => setForm({ ...form, retentionNotes: e.target.value })} placeholder="Communication context and follow-up actions" /></label>
            </> : null}
          </div>
          <div className="mt-5 flex flex-wrap gap-3"><button type="button" className="btn-primary" disabled={pending || (retentionIsComplete && retentionCancellationBlocked)} onClick={update}>{pendingAction === 'save_case' ? 'Saving...' : retentionIsComplete ? (retentionCancellationBlocked ? "Exit cannot be cancelled" : "Save and cancel exit") : "Save SOP planning"}</button>{exitIsProceeding && retentionAvailable ? <button type="button" className="btn-secondary" disabled={pending} onClick={sendResignationAcceptance}>{pendingAction === 'send_acceptance' ? 'Sending...' : 'Send resignation acceptance'}</button> : null}{exitIsProceeding && form.clientInvolved ? <button type="button" className="btn-secondary" disabled={pending || !form.clientContactEmail} onClick={sendClientNotification}>{pendingAction === 'send_client_notification' ? 'Sending...' : 'Send client LWD notification'}</button> : null}</div>
        </SectionCard>
      )}

      {activeTab === "audit" && (
        <SectionCard title="Audit log" description="A complete case timeline across retention, acknowledgements, documents, clearance, settlement, and closure.">
          {auditLoading ? <p className="text-sm text-[color:var(--text-muted)]">Loading audit events...</p> : auditEvents.length ? <div className="space-y-3">{auditEvents.map((event) => <article key={event.id} className="rounded-xl border border-[color:var(--border)] p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-semibold text-slate-900">{event.summary}</p><p className="mt-1 text-sm text-[color:var(--text-muted)]">{event.action.replaceAll('.', ' · ').replaceAll('_', ' ')}</p></div><p className="text-sm text-[color:var(--text-muted)]">{formatDisplayDateTime(event.createdAt).replaceAll('-', '/')} · {event.actorRole?.replaceAll('_', ' ') ?? 'System'}</p></div></article>)}</div> : <p className="text-sm text-[color:var(--text-muted)]">No audit events have been recorded yet.</p>}
        </SectionCard>
      )}

      {activeTab === "clearance" && <ExitClearanceOverviewTab exitCaseId={exitCase.id} />}
      {activeTab === "settlement" && <ExitSettlementWorkspace exitCaseId={exitCase.id} />}
      {activeTab === "documents" && <ExitDocumentsWorkspace exitCaseId={exitCase.id} />}
    </div>
  );
}

function ExitClearanceOverviewTab({ exitCaseId }: { exitCaseId: string }) {
  const [clearance, setClearance] = useState<ClearanceOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    request<{ clearance: ClearanceOverview }>(`/api/tenant/exit/cases/${exitCaseId}/clearance`)
      .then((result) => setClearance(result.clearance))
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : 'Unable to load clearance.'));
  }, [exitCaseId]);
  if (error) return <p className="feedback-error">{error}</p>;
  if (!clearance) return <p className="text-sm text-[color:var(--text-muted)]">Loading clearance checklist...</p>;
  const groups = [
    ['Asset recovery', clearance.assets.map((item) => ({ label: item.allocation?.asset.assetName ?? 'Asset', status: item.status, required: item.isMandatory }))],
    ['Department no-dues', clearance.departments.map((item) => ({ label: item.departmentKey.replaceAll('_', ' '), status: item.status, required: true }))],
    ['Access deprovision', clearance.accessItems.map((item) => ({ label: item.systemKey.replaceAll('_', ' '), status: item.status, required: item.isMandatory }))]
  ];
  return <SectionCard title="Clearance" description={`Current clearance status: ${clearance.status.replaceAll('_', ' ')}.`}><div className="space-y-5">{groups.map(([title, items]) => <div key={title as string} className="rounded-xl border border-[color:var(--border)] p-4"><h3 className="font-semibold text-slate-900">{title as string}</h3><div className="mt-3 space-y-2">{(items as Array<{ label: string; status: string; required: boolean }>).map((item) => <div key={item.label} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm"><span className="capitalize text-slate-800">{item.label}{!item.required ? ' · optional' : ''}</span><span className={item.status === 'completed' ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-700'}>{item.status.replaceAll('_', ' ')}</span></div>)}</div></div>)}</div></SectionCard>;
}
