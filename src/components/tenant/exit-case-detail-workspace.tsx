"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { PageHeader, SectionCard } from "@/components/ui/workspace-primitives";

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
}: {
  initialCase: ExitCase;
  owners: Array<{ id: string; label: string }>;
  initialTab?: 'details' | 'notes' | 'sop';
  onCaseUpdated?: (exitCase: ExitCase) => void;
  onBack?: () => void;
}) {
  const [exitCase, setExitCase] = useState(initialCase);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<'details' | 'notes' | 'sop'>(initialTab);
  const tabs = [
    { key: "details" as const, label: "Case details" },
    { key: "notes" as const, label: "Ownership and notes" },
    { key: "sop" as const, label: "SOP planning and communication" }
  ];
  const [form, setForm] = useState({
    exitReason: exitCase.exitReason,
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
  const retentionIsPending = form.retentionOutcome === "pending";
  const retentionIsComplete = form.retentionOutcome === "retained";
  const exitIsProceeding = form.retentionOutcome === "declined" || form.retentionOutcome === "not_applicable";
  const update = () =>
    startTransition(async () => {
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
              retentionOutcome: form.retentionOutcome === "not_applicable" ? "not_applicable" : form.retentionOutcome,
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
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unable to save case.");
      }
    });
  const confirmLwd = () => {
    const value = form.proposedLastWorkingDay || form.resignationDate;
    if (!value) {
      setError("Enter a proposed or confirmed last working day first.");
      return;
    }
    startTransition(async () => {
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
      }
    });
  };
  const assignOwner = (ownerMembershipId: string) =>
    startTransition(async () => {
      try {
        const result = await request<{ exitCase: ExitCase }>(
          `/api/tenant/exit/cases/${exitCase.id}/owner`,
          { method: "POST", body: JSON.stringify({ ownerMembershipId }) },
        );
        setExitCase(result.exitCase);
        setNotice("Case owner updated.");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unable to assign owner.");
      }
    });
  const addNote = () => {
    if (!note.trim()) return;
    startTransition(async () => {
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
      }
    });
  };
  const sendResignationAcceptance = () => startTransition(async () => {
    try {
      const result = await request<{ delivery: { status: string; errorMessage?: string } }>(`/api/tenant/exit/cases/${exitCase.id}/communications`, { method: 'POST', body: JSON.stringify({ action: 'send_resignation_acceptance' }) });
      if (result.delivery.status !== 'sent') throw new Error(result.delivery.errorMessage ?? 'Email delivery failed.');
      const refreshed = await request<{ exitCase: ExitCase }>(`/api/tenant/exit/cases/${exitCase.id}`);
      setExitCase(refreshed.exitCase);
      setNotice('Resignation acceptance email sent to the employee.');
      setError(null);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to send resignation acceptance.'); }
  });
  const sendClientNotification = () => startTransition(async () => {
    try { const result = await request<{ delivery: { status: string; errorMessage?: string } }>(`/api/tenant/exit/cases/${exitCase.id}/communications`, { method: 'POST', body: JSON.stringify({ action: 'send_client_lwd_notification' }) }); if (result.delivery.status !== 'sent') throw new Error(result.delivery.errorMessage ?? 'Email delivery failed.'); const refreshed = await request<{ exitCase: ExitCase }>(`/api/tenant/exit/cases/${exitCase.id}`); setExitCase(refreshed.exitCase); setNotice('Client LWD notification sent.'); setError(null); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to send client notification.'); }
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

      {activeTab === "details" && (
        <SectionCard
          title="Case details"
          description="Update operational facts before downstream completion gates begin."
        >
          <div className="grid gap-4 max-w-2xl">
            <label className="grid gap-2 text-sm">
              Exit reason
              <input
                className="control-input"
                value={form.exitReason}
                onChange={(e) =>
                  setForm({ ...form, exitReason: e.target.value })
                }
              />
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
                Save case
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={pending || Boolean(exitCase.confirmedLastWorkingDay)}
                onClick={confirmLwd}
              >
                {exitCase.confirmedLastWorkingDay
                  ? "LWD confirmed"
                  : "Confirm LWD"}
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
                Add note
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
                    {date(item.createdAt)}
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
          description="Record the retention decision, formal communication, and exit-day schedule before clearance starts."
        >
          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-2 text-sm">Retention outcome
              <select className="control-input" value={form.retentionOutcome} onChange={(e) => setForm({ ...form, retentionOutcome: e.target.value as typeof form.retentionOutcome })}>
                <option value="pending">Retention discussion pending</option><option value="retained">Employee retained</option><option value="declined">Employee declined retention</option><option value="not_applicable">Not applicable</option>
              </select>
            </label>
            {retentionIsComplete ? <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 md:col-span-2"><p className="font-semibold">Employee retained</p><p className="mt-1">Saving this decision cancels the exit case. No exit communication, handover, clearance, or interview is required.</p></div> : null}
            {retentionIsPending ? <><label className="grid gap-2 text-sm">Retention acknowledgement received<input type="datetime-local" className="control-input" value={form.retentionAcknowledgedAt} onChange={(e) => setForm({ ...form, retentionAcknowledgedAt: e.target.value })} /></label><label className="grid gap-2 text-sm md:col-span-2">Retention notes<textarea className="control-input min-h-24" value={form.retentionNotes} onChange={(e) => setForm({ ...form, retentionNotes: e.target.value })} placeholder="Discussion summary, employee response, and next steps" /></label></> : null}
            {exitIsProceeding ? <><label className="grid gap-2 text-sm">Resignation acceptance sent<input type="datetime-local" className="control-input" value={form.resignationAcceptanceSentAt} onChange={(e) => setForm({ ...form, resignationAcceptanceSentAt: e.target.value })} /></label><label className="flex items-center gap-2 text-sm md:col-span-2"><input type="checkbox" checked={form.clientInvolved} onChange={(e) => setForm({ ...form, clientInvolved: e.target.checked, clientContactName: e.target.checked ? form.clientContactName : "", clientContactEmail: e.target.checked ? form.clientContactEmail : "", clientNotifiedAt: e.target.checked ? form.clientNotifiedAt : "" })} /> This employee has a client relationship that needs exit communication/access removal.</label>{form.clientInvolved ? <><label className="grid gap-2 text-sm">Client contact name<input className="control-input" value={form.clientContactName} onChange={(e) => setForm({ ...form, clientContactName: e.target.value })} /></label><label className="grid gap-2 text-sm">Client contact email<input className="control-input" type="email" value={form.clientContactEmail} onChange={(e) => setForm({ ...form, clientContactEmail: e.target.value })} /></label><label className="grid gap-2 text-sm">Client notified<input type="datetime-local" className="control-input" value={form.clientNotifiedAt} onChange={(e) => setForm({ ...form, clientNotifiedAt: e.target.value })} /></label></> : null}<label className="grid gap-2 text-sm">Asset handover appointment<input type="datetime-local" className="control-input" value={form.assetHandoverAt} onChange={(e) => setForm({ ...form, assetHandoverAt: e.target.value })} /></label><label className="grid gap-2 text-sm">Exit interview appointment<input type="datetime-local" className="control-input" value={form.exitInterviewAt} onChange={(e) => setForm({ ...form, exitInterviewAt: e.target.value })} /></label><label className="grid gap-2 text-sm">Exit process location<input className="control-input" placeholder="UJustBe office or agreed location" value={form.exitProcessLocation} onChange={(e) => setForm({ ...form, exitProcessLocation: e.target.value })} /></label><label className="grid gap-2 text-sm">Exit interview completed<input type="datetime-local" className="control-input" value={form.exitInterviewCompletedAt} onChange={(e) => setForm({ ...form, exitInterviewCompletedAt: e.target.value })} /></label><label className="grid gap-2 text-sm md:col-span-2">Exit interview summary<textarea className="control-input min-h-24" value={form.exitInterviewNotes} onChange={(e) => setForm({ ...form, exitInterviewNotes: e.target.value })} placeholder="Key feedback, management discussion, and follow-up actions" /></label><label className="grid gap-2 text-sm md:col-span-2">Exit communication notes<textarea className="control-input min-h-24" value={form.retentionNotes} onChange={(e) => setForm({ ...form, retentionNotes: e.target.value })} placeholder="Communication context and follow-up actions" /></label></> : null}
          </div>
          <div className="mt-5 flex flex-wrap gap-3"><button type="button" className="btn-primary" disabled={pending} onClick={update}>{retentionIsComplete ? "Save and cancel exit" : "Save SOP planning"}</button>{exitIsProceeding ? <button type="button" className="btn-secondary" disabled={pending} onClick={sendResignationAcceptance}>Send resignation acceptance</button> : null}{exitIsProceeding && form.clientInvolved ? <button type="button" className="btn-secondary" disabled={pending || !form.clientContactEmail} onClick={sendClientNotification}>Send client LWD notification</button> : null}</div>
        </SectionCard>
      )}
    </div>
  );
}
