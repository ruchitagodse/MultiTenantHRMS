"use client";

import { useMemo, useState, useTransition, type ComponentProps, type ReactNode } from "react";
import Link from "next/link";
import { ExitSettlementWorkspace } from "@/components/tenant/exit-settlement-workspace";
import { ExitDocumentsWorkspace } from "@/components/tenant/exit-documents-workspace";
import { ExitCaseDetailWorkspace } from "@/components/tenant/exit-case-detail-workspace";
import { formatDisplayDate } from "@/shared/config/date-display";
import {
  PageHeader,
  SectionCard,
  StatCard,
} from "@/components/ui/workspace-primitives";

type ExitCase = {
  id: string;
  employeeId: string;
  employee: {
    displayName: string;
    employeeCode: string | null;
    department: { name: string } | null;
    officeRecord: { name: string } | null;
  };
  exitReason: string;
  resignationDate: string | null;
  noticePeriodDays: number | null;
  proposedLastWorkingDay: string | null;
  confirmedLastWorkingDay: string | null;
  caseOwner: { displayName: string | null } | null;
  status: string;
  retentionOutcome?: "pending" | "retained" | "declined" | "not_applicable" | null;
  remarks: string | null;
  createdAt: string;
};

type EmployeeOption = { id: string; name: string; email: string | null };
type ExitCaseDetail = ComponentProps<typeof ExitCaseDetailWorkspace>["initialCase"];
type ClearanceItem = {
  id: string;
  status: string;
  note?: string | null;
  recoveryNote?: string | null;
  departmentKey?: string;
  systemKey?: string;
  isMandatory?: boolean;
  allocation?: {
    status: string;
    allocationDate: string;
    expectedReturnDate: string | null;
    asset: { assetName: string; assetCode: string; assetTag: string | null; serialNumber: string | null; ownership: string; conditionStatus: string };
  };
  document?: { id: string; fileName: string; fileUrl: string } | null;
  evidence?: { id: string; document: { id: string; fileName: string; fileUrl: string } }[];
};
type Clearance = {
  id: string;
  exitCaseId: string;
  status: string;
  assets: ClearanceItem[];
  departments: ClearanceItem[];
  accessItems: ClearanceItem[];
  exitReason?: string;
};

const labels: Record<string, string> = {
  initiated: "Initiated",
  in_progress: "In progress",
  pending_clearance: "Pending clearance",
  pending_settlement: "Pending settlement",
  pending_documents: "Pending documents",
  completed: "Completed",
  cancelled: "Cancelled",
};

const exitStatusTone = (status: string) =>
  status === "completed" ? "status-pill-success" :
  status === "cancelled" ? "status-pill-danger" :
  status === "pending_clearance" || status === "pending_settlement" || status === "pending_documents" ? "status-pill-warning" :
  status === "in_progress" ? "status-pill-brand" : "status-pill-neutral";

const exitNextStep = (entry: ExitCase) => {
  if (entry.status === "initiated" && !["declined", "not_applicable"].includes(entry.retentionOutcome ?? "pending")) return "1. Retention decision";
  if (entry.status === "initiated") return "2. Confirm LWD";
  if (entry.status === "in_progress") return "3. Generate clearance";
  if (entry.status === "pending_clearance") return "4. Complete clearance";
  if (entry.status === "pending_settlement") return "5. Final settlement";
  if (entry.status === "pending_documents") return "6. Issue documents";
  return null;
};

const departmentNoDuesTips: Record<string, string> = {
  hr: "Confirm resignation records, notice-period decision, leave position, and required employee acknowledgements.",
  it: "Confirm device recovery where applicable and that required system-access requests have been completed.",
  admin: "Confirm ID card, keys, parking pass, office equipment, and other facilities items are returned or accounted for.",
  finance: "Confirm salary advances, loans, reimbursements, and any recoveries are included in final settlement.",
  reporting_manager: "Confirm work handover, knowledge transfer, client/project ownership, and outstanding deliverables."
};

const dateKey = (value: string | null) => value?.slice(0, 10) ?? "";
const displayDate = (value: string | null) => formatDisplayDate(value).replaceAll("-", "/");
const calculateProposedLwd = (resignationDate: string, noticePeriodDays: string) => {
  const days = Number(noticePeriodDays);
  if (!resignationDate || !Number.isInteger(days) || days < 0) return "";
  const date = new Date(`${resignationDate}T00:00:00`);
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      typeof data === "object" &&
      data &&
      "error" in data &&
      typeof (data as { error?: { message?: unknown } }).error?.message ===
        "string"
        ? (data as { error: { message: string } }).error.message
        : "Unable to complete the request.";
    throw new Error(message);
  }
  return data as T;
}

export function ExitCasesWorkspace({
  initialCases,
  employees,
}: {
  initialCases: ExitCase[];
  employees: EmployeeOption[];
}) {
  const [cases, setCases] = useState(initialCases);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [department, setDepartment] = useState("");
  const [office, setOffice] = useState("");
  const [owner, setOwner] = useState("");
  const [reason, setReason] = useState("");
  const [lwdFrom, setLwdFrom] = useState("");
  const [lwdTo, setLwdTo] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [initiateErrors, setInitiateErrors] = useState<Record<string, string>>({});
  const [caseErrors, setCaseErrors] = useState<Record<string, string>>({});
  const [activeClearanceTab, setActiveClearanceTab] = useState<'asset' | 'department' | 'access'>('asset');
  const [pending, startTransition] = useTransition();
  const [pendingCaseId, setPendingCaseId] = useState<string | null>(null);
  const [form, setForm] = useState({
    employeeId: "",
    exitReason: "",
    resignationDate: "",
    noticePeriodDays: "",
    proposedLastWorkingDay: "",
    noticeTreatment: "normal",
    earlyReleaseReason: "",
    remarks: "",
  });
  const [lwdDrafts, setLwdDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      initialCases.map((entry) => [
        entry.id,
        dateKey(
          entry.confirmedLastWorkingDay ?? entry.proposedLastWorkingDay,
        ) === "—"
          ? ""
          : dateKey(
              entry.confirmedLastWorkingDay ?? entry.proposedLastWorkingDay,
            ),
      ]),
    ),
  );
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [clearance, setClearance] = useState<Clearance | null>(null);
  const [clearanceError, setClearanceError] = useState<string | null>(null);
  const [uploadingEvidenceItemId, setUploadingEvidenceItemId] = useState<string | null>(null);
  const [clearanceUploadErrors, setClearanceUploadErrors] = useState<Record<string, string>>({});
  const [detailCase, setDetailCase] = useState<ExitCaseDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailInitialTab, setDetailInitialTab] = useState<'details' | 'notes' | 'sop'>('details');
  const [drawer, setDrawer] = useState<"details" | "clearance" | "settlement" | "documents" | null>(null);

  const filterOptions = useMemo(() => ({
    departments: [...new Set(cases.map((entry) => entry.employee.department?.name).filter((item): item is string => Boolean(item)))],
    offices: [...new Set(cases.map((entry) => entry.employee.officeRecord?.name).filter((item): item is string => Boolean(item)))],
    owners: [...new Set(cases.map((entry) => entry.caseOwner?.displayName).filter((item): item is string => Boolean(item)))],
    reasons: [...new Set(cases.map((entry) => entry.exitReason))]
  }), [cases]);
  const visibleCases = useMemo(
    () =>
      cases.filter((entry) => {
        const needle = search.trim().toLowerCase();
        const matchesSearch =
          !needle ||
          [
            entry.employee.displayName,
            entry.employee.employeeCode,
            entry.exitReason,
          ]
            .filter(Boolean)
            .some((value) => value!.toLowerCase().includes(needle));
        const lwd = dateKey(entry.confirmedLastWorkingDay ?? entry.proposedLastWorkingDay);
        return matchesSearch && (!status || entry.status === status) && (!department || entry.employee.department?.name === department) && (!office || entry.employee.officeRecord?.name === office) && (!owner || entry.caseOwner?.displayName === owner) && (!reason || entry.exitReason === reason) && (!lwdFrom || (lwd !== "â€”" && lwd >= lwdFrom)) && (!lwdTo || (lwd !== "â€”" && lwd <= lwdTo));
      }),
    [cases, search, status, department, office, owner, reason, lwdFrom, lwdTo],
  );
  const activeCount = cases.filter(
    (entry) => entry.status !== "completed",
  ).length;
  const pendingCount = cases.filter((entry) =>
    entry.status.startsWith("pending_"),
  ).length;
  const canCompleteClearance = Boolean(
    clearance &&
      clearance.assets.every((item) => item.isMandatory === false || item.status === "completed") &&
      clearance.departments.every((item) => item.status === "completed") &&
      clearance.accessItems.every((item) => item.isMandatory === false || item.status === "completed"),
  );
  const activeClearanceUploadError = Object.values(clearanceUploadErrors).find(Boolean) ?? null;

  const updateInitiateField = (field: keyof typeof form, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setInitiateErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const createCase = () => {
    setError(null);
    setNotice(null);
    const isAbsconding = form.exitReason === "absconding";
    const validationErrors: Record<string, string> = {};
    if (!form.employeeId) validationErrors.employeeId = "Select an employee.";
    if (!form.exitReason) validationErrors.exitReason = "Select an exit type.";
    if (!form.resignationDate) validationErrors.resignationDate = isAbsconding ? "Choose the last-contact date." : "Choose the date.";
    if (!isAbsconding && !form.noticePeriodDays) validationErrors.noticePeriodDays = "Enter the notice period, including 0 if waived.";
    if (!isAbsconding && !form.proposedLastWorkingDay) validationErrors.proposedLastWorkingDay = "Choose the proposed last working day.";
    if (!isAbsconding && form.noticeTreatment === "early_release" && !form.earlyReleaseReason.trim()) validationErrors.earlyReleaseReason = "Enter the early-release reason.";
    setInitiateErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      setError("Complete the highlighted required fields before creating the exit case.");
      return;
    }
    startTransition(async () => {
      try {
        const response = await requestJson<{ exitCase: ExitCase }>(
          "/api/tenant/exit/cases",
          {
            method: "POST",
            body: JSON.stringify({
              employeeId: form.employeeId,
              exitReason: form.exitReason,
              resignationDate: form.resignationDate || null,
              noticePeriodDays: isAbsconding ? null : form.noticePeriodDays
                ? Number(form.noticePeriodDays)
                : null,
              proposedLastWorkingDay: isAbsconding ? form.resignationDate || null : form.proposedLastWorkingDay || null,
              noticeTreatment: isAbsconding ? "waived" : form.noticeTreatment,
              earlyReleaseReason: !isAbsconding && form.noticeTreatment === "early_release" ? form.earlyReleaseReason || null : null,
              remarks: form.remarks || null,
            }),
          },
        );
        setCases((current) => [response.exitCase, ...current]);
        setForm({
          employeeId: "",
          exitReason: "",
          resignationDate: "",
          noticePeriodDays: "",
          proposedLastWorkingDay: "",
          noticeTreatment: "normal",
          earlyReleaseReason: "",
          remarks: "",
        });
        setShowForm(false);
        setNotice(
          "Exit case created. Confirm the last working day to begin the downstream workflow.",
        );
      } catch (requestError) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Unable to create exit case.",
        );
      }
    });
  };

  const confirmLwd = (exitCase: ExitCase) => {
    const confirmedLastWorkingDay = lwdDrafts[exitCase.id];
    setError(null);
    setNotice(null);
    setCaseErrors((current) => ({ ...current, [exitCase.id]: "" }));
    if (!confirmedLastWorkingDay) {
      setCaseErrors((current) => ({ ...current, [exitCase.id]: "Choose the employee’s confirmed last working day." }));
      return;
    }
    startTransition(async () => {
      try {
        const response = await requestJson<{ exitCase: ExitCase }>(
          `/api/tenant/exit/cases/${exitCase.id}/lwd`,
          { method: "POST", body: JSON.stringify({ confirmedLastWorkingDay }) },
        );
        setCases((current) =>
          current.map((entry) =>
            entry.id === exitCase.id ? response.exitCase : entry,
          ),
        );
        setNotice(
          "Last working day confirmed. The case is now in progress and the employee Exit tab is synchronized.",
        );
      } catch (requestError) {
        setCaseErrors((current) => ({
          ...current,
          [exitCase.id]:
            requestError instanceof Error
              ? requestError.message
              : "Unable to confirm the last working day.",
        }));
      }
    });
  };

  const loadClearance = async (exitCaseId: string) => {
    const response = await requestJson<{ clearance: Clearance }>(
      `/api/tenant/exit/cases/${exitCaseId}/clearance`,
    );
    setSelectedCaseId(exitCaseId);
    setClearance(response.clearance);
  };

  const openCaseDetails = (exitCaseId: string, initialTab: 'details' | 'notes' | 'sop' = 'details') => {
    setSelectedCaseId(exitCaseId);
    setDetailCase(null);
    setDetailLoading(true);
    setDetailInitialTab(initialTab);
    setDrawer("details");
    requestJson<{ exitCase: ExitCaseDetail }>(`/api/tenant/exit/cases/${exitCaseId}`)
      .then((response) => setDetailCase(response.exitCase))
      .catch((requestError) => setError(requestError instanceof Error ? requestError.message : "Unable to load exit case details."))
      .finally(() => setDetailLoading(false));
  };

  const generateClearance = (exitCase: ExitCase) => {
    setError(null);
    setNotice(null);
    setCaseErrors((current) => ({ ...current, [exitCase.id]: "" }));
    setPendingCaseId(exitCase.id);
    startTransition(async () => {
      try {
        const response = await requestJson<{ clearance: Clearance }>(
          `/api/tenant/exit/cases/${exitCase.id}/clearance`,
          { method: "POST", body: JSON.stringify({ action: "generate" }) },
        );
        setCases((current) =>
          current.map((entry) =>
            entry.id === exitCase.id
              ? { ...entry, status: "pending_clearance" }
              : entry,
          ),
        );
        setSelectedCaseId(exitCase.id);
        setClearance(response.clearance);
        setDrawer("clearance");
        setNotice(
          "Clearance checklist generated. Complete every mandatory item before moving to settlement.",
        );
      } catch (requestError) {
        setCaseErrors((current) => ({
          ...current,
          [exitCase.id]:
            requestError instanceof Error
              ? requestError.message
              : "Unable to generate clearance.",
        }));
      } finally { setPendingCaseId(null); }
    });
  };

  const updateClearanceItem = (
    action: "asset" | "department" | "access",
    id: string,
    status = "completed",
    note?: string,
  ) => {
    if (!selectedCaseId) return;
    setClearanceError(null);
    setNotice(null);
    startTransition(async () => {
      try {
        await requestJson(
          `/api/tenant/exit/cases/${selectedCaseId}/clearance`,
          {
            method: "POST",
            body: JSON.stringify({ action, id, status, note }),
          },
        );
        await loadClearance(selectedCaseId);
      } catch (requestError) {
        setClearanceError(
          requestError instanceof Error
            ? requestError.message
            : "Unable to update clearance.",
        );
      }
    });
  };

  const uploadClearanceEvidence = (
    action: "asset" | "department" | "access",
    itemId: string,
    file: File
  ) => {
    if (!selectedCaseId) return;
    setClearanceUploadErrors({});
    setNotice(null);
    setUploadingEvidenceItemId(itemId);
    startTransition(async () => {
      try {
        const form = new FormData();
        form.append('file', file);
        form.append('action', 'evidence');
        form.append('itemType', action);
        form.append('itemId', itemId);

        const response = await fetch(`/api/tenant/exit/cases/${selectedCaseId}/clearance`, {
          method: 'POST',
          credentials: 'include',
          body: form
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result?.error?.message ?? 'Upload failed');
        setNotice("Evidence uploaded successfully.");
        await loadClearance(selectedCaseId);
      } catch (uploadError) {
        setClearanceUploadErrors((current) => ({ ...current, [itemId]: uploadError instanceof Error ? uploadError.message : "Unable to upload evidence." }));
      } finally {
        setUploadingEvidenceItemId(null);
      }
    });
  };

  const deallocateClearanceAsset = (id: string, note: string) => {
    if (!selectedCaseId) return;
    setClearanceError(null);
    setNotice(null);
    startTransition(async () => {
      try {
        await requestJson(`/api/tenant/exit/cases/${selectedCaseId}/clearance`, { method: "POST", body: JSON.stringify({ action: "deallocate", id, note }) });
        setNotice("Asset deallocated and made available.");
        await loadClearance(selectedCaseId);
      } catch (requestError) {
        setClearanceError(requestError instanceof Error ? requestError.message : "Unable to deallocate asset.");
      }
    });
  };

  const completeClearance = () => {
    if (!selectedCaseId) return;
    setClearanceError(null);
    setNotice(null);
    startTransition(async () => {
      try {
        const response = await requestJson<{ clearance: Clearance }>(
          `/api/tenant/exit/cases/${selectedCaseId}/clearance`,
          { method: "POST", body: JSON.stringify({ action: "complete" }) },
        );
        setClearance(response.clearance);
        setCases((current) =>
          current.map((entry) =>
            entry.id === selectedCaseId
              ? { ...entry, status: "pending_settlement" }
              : entry,
          ),
        );
        setNotice(
          "Clearance completed. The exit case is ready for final-settlement approval.",
        );
      } catch (requestError) {
        setClearanceError(
          requestError instanceof Error
            ? requestError.message
            : "Clearance cannot be completed yet.",
        );
      }
    });
  };

  const completeCase = (exitCaseId: string) => {
    setError(null);
    setNotice(null);
    setCaseErrors((current) => ({ ...current, [exitCaseId]: "" }));
    setPendingCaseId(exitCaseId);
    startTransition(async () => {
      try {
        const response = await requestJson<{ exitCase: ExitCase }>(`/api/tenant/exit/cases/${exitCaseId}/complete`, { method: "POST" });
        setCases((current) => current.map((entry) => entry.id === exitCaseId ? response.exitCase : entry));
        setNotice("Exit case completed.");
      } catch (requestError) {
        setCaseErrors((current) => ({
          ...current,
          [exitCaseId]:
            requestError instanceof Error
              ? requestError.message
              : "Exit case cannot be completed yet.",
        }));
      } finally { setPendingCaseId(null); }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        label="Exit"
        title="Exit cases"
        subtitle="Manage employee separation cases from initiation through controlled closure. Dates are shown as DD/MM/YYYY."
        actions={
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              setShowForm(true);
              setError(null);
            }}
          >
            Initiate exit
          </button>
        }
      />
      {notice ? <p className="feedback-success">{notice}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          label="Open cases"
          value={activeCount}
          hint="Exit cases that have not completed."
        />
        <StatCard
          label="Awaiting a gate"
          value={pendingCount}
          hint="Cases waiting on a downstream Exit workspace."
          tone="warning"
        />
        <StatCard
          label="Completed"
          value={cases.length - activeCount}
          hint="Completed exit cases remain historical records."
          tone="success"
        />
      </div>
      {showForm ? (
        <ExitWorkflowDrawer title="Initiate exit case" onClose={() => setShowForm(false)}>
          <SectionCard
            title="Initiate exit case"
            description="This creates the operational case; it does not complete settlement or change asset history."
          >
          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-2 text-sm">
              Employee <span className="text-red-600">*</span>
              <select
                className={`control-input ${initiateErrors.employeeId ? "border-red-500" : ""}`}
                value={form.employeeId}
                aria-invalid={Boolean(initiateErrors.employeeId)}
                onChange={(event) => updateInitiateField("employeeId", event.target.value)}
              >
                <option value="">Select employee</option>
                {employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.name}
                    {employee.email ? ` — ${employee.email}` : ""}
                  </option>
                ))}
              </select>
              {initiateErrors.employeeId ? <span className="text-xs text-red-600">{initiateErrors.employeeId}</span> : null}
            </label>
            <label className="grid gap-2 text-sm">
              Exit type <span className="text-red-600">*</span>
              <select
                className={`control-input ${initiateErrors.exitReason ? "border-red-500" : ""}`}
                value={form.exitReason}
                aria-invalid={Boolean(initiateErrors.exitReason)}
                onChange={(event) => updateInitiateField("exitReason", event.target.value)}
              ><option value="">Select exit type</option><option value="resignation">Resignation</option><option value="termination">Termination</option><option value="absconding">Absconding</option></select>
              {initiateErrors.exitReason ? <span className="text-xs text-red-600">{initiateErrors.exitReason}</span> : null}
            </label>
            <label className="grid gap-2 text-sm">
              {form.exitReason === "termination" ? "Termination effective date" : form.exitReason === "absconding" ? "Absconding / last-contact date" : "Resignation date"} <span className="text-red-600">*</span>
              <input
                className={`control-input ${initiateErrors.resignationDate ? "border-red-500" : ""}`}
                type="date"
                value={form.resignationDate}
                aria-invalid={Boolean(initiateErrors.resignationDate)}
                onChange={(event) => updateInitiateField("resignationDate", event.target.value)}
              />
              {initiateErrors.resignationDate ? <span className="text-xs text-red-600">{initiateErrors.resignationDate}</span> : null}
            </label>
            {form.exitReason !== "absconding" ? <label className="grid gap-2 text-sm">
              Notice period (days) <span className="text-red-600">*</span>
              <input
                className={`control-input ${initiateErrors.noticePeriodDays ? "border-red-500" : ""}`}
                type="number"
                min="0"
                max="730"
                value={form.noticePeriodDays}
                aria-invalid={Boolean(initiateErrors.noticePeriodDays)}
                onChange={(event) => updateInitiateField("noticePeriodDays", event.target.value)}
              />
              {initiateErrors.noticePeriodDays ? <span className="text-xs text-red-600">{initiateErrors.noticePeriodDays}</span> : null}
            </label> : null}
            {form.exitReason !== "absconding" ? <label className="grid gap-2 text-sm">
              Proposed last working day <span className="text-red-600">*</span>
              <input
                className={`control-input ${initiateErrors.proposedLastWorkingDay ? "border-red-500" : ""}`}
                type="date"
                value={form.proposedLastWorkingDay}
                aria-invalid={Boolean(initiateErrors.proposedLastWorkingDay)}
                onChange={(event) => updateInitiateField("proposedLastWorkingDay", event.target.value)}
              />
              {initiateErrors.proposedLastWorkingDay ? <span className="text-xs text-red-600">{initiateErrors.proposedLastWorkingDay}</span> : null}
            </label> : null}
            {form.exitReason !== "absconding" ? <label className="grid gap-2 text-sm">Notice treatment<select className="control-input" value={form.noticeTreatment} onChange={(event) => setForm({ ...form, noticeTreatment: event.target.value, earlyReleaseReason: event.target.value === "early_release" ? form.earlyReleaseReason : "" })}><option value="normal">Normal notice</option><option value="early_release">Early release</option><option value="waived">Notice waived</option><option value="extended">Extended notice</option></select></label> : null}
            {form.exitReason !== "absconding" && form.noticeTreatment === "early_release" ? <label className="grid gap-2 text-sm md:col-span-2">Early release reason <span className="text-red-600">*</span><textarea className={`control-input min-h-20 ${initiateErrors.earlyReleaseReason ? "border-red-500" : ""}`} value={form.earlyReleaseReason} aria-invalid={Boolean(initiateErrors.earlyReleaseReason)} onChange={(event) => updateInitiateField("earlyReleaseReason", event.target.value)} placeholder="Reason for early release and approval context" />{initiateErrors.earlyReleaseReason ? <span className="text-xs text-red-600">{initiateErrors.earlyReleaseReason}</span> : null}</label> : null}
            <label className="grid gap-2 text-sm">
              Internal remarks
              <textarea
                className="control-input min-h-24"
                value={form.remarks}
                onChange={(event) =>
                  setForm({ ...form, remarks: event.target.value })
                }
              />
            </label>
          </div>
          <div className="mt-5">
            <button
              type="button"
              className="btn-primary"
              disabled={pending}
              onClick={createCase}
            >
              {pending ? "Creating..." : "Create exit case"}
            </button>
          </div>
          </SectionCard>
        </ExitWorkflowDrawer>
      ) : null}
      <SectionCard
        title="All exit cases"
        description="Cases are operational records. Clearance, settlement, and documents will join this workflow in the next slices."
      >
        <div className="mb-5 flex flex-wrap gap-3">
          <input
            className="control-input max-w-sm"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search employee, code, or reason"
          />
          <select
            className="control-input max-w-xs"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            {Object.entries(labels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select className="control-input max-w-xs" value={department} onChange={(event) => setDepartment(event.target.value)}><option value="">All departments</option>{filterOptions.departments.map((item) => <option key={item}>{item}</option>)}</select>
          <select className="control-input max-w-xs" value={office} onChange={(event) => setOffice(event.target.value)}><option value="">All offices</option>{filterOptions.offices.map((item) => <option key={item}>{item}</option>)}</select>
          <select className="control-input max-w-xs" value={owner} onChange={(event) => setOwner(event.target.value)}><option value="">All owners</option>{filterOptions.owners.map((item) => <option key={item}>{item}</option>)}</select>
          <select className="control-input max-w-xs" value={reason} onChange={(event) => setReason(event.target.value)}><option value="">All reasons</option>{filterOptions.reasons.map((item) => <option key={item}>{item}</option>)}</select>
          <input className="control-input max-w-xs" type="date" aria-label="Last working day from" value={lwdFrom} onChange={(event) => setLwdFrom(event.target.value)} />
          <input className="control-input max-w-xs" type="date" aria-label="Last working day to" value={lwdTo} onChange={(event) => setLwdTo(event.target.value)} />
        </div>
        <div className="table-shell overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">LWD</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {visibleCases.length ? (
                visibleCases.map((entry) => (
                  <tr
                    key={entry.id}
                    className="border-t border-[color:var(--border)]"
                  >
                    <td className="px-4 py-4">
                      <Link
                        href={`/app/exit/cases/${entry.id}`}
                        className="font-medium text-slate-900 no-underline hover:text-[color:var(--brand)]"
                      >
                        {entry.employee.displayName}
                      </Link>
                      <p className="text-xs text-[color:var(--text-muted)]">
                        {entry.employee.employeeCode ?? "No employee code"}
                      </p>
                    </td>
                    <td className="px-4 py-4 text-[color:var(--text-muted)]">
                      {entry.exitReason}
                    </td>
                    <td className="px-4 py-4 text-[color:var(--text-muted)]">
                      {displayDate(
                        entry.confirmedLastWorkingDay ??
                          entry.proposedLastWorkingDay,
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <span className={exitStatusTone(entry.status)}>
                        {labels[entry.status] ?? entry.status}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-[color:var(--text-muted)]">
                      {displayDate(entry.createdAt)}
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-col gap-1.5">
                        {exitNextStep(entry) ? <p className="text-xs font-medium text-[color:var(--text-muted)]">Next: {exitNextStep(entry)}</p> : null}
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            title="View case details"
                            aria-label={`View details for ${entry.employee.displayName}`}
                            className="btn-secondary no-underline flex size-9 items-center justify-center p-0 text-sm [&>span:last-child]:sr-only"
                            onClick={() => openCaseDetails(entry.id)}
                          >
                            <span>👁️</span> <span>View</span>
                          </button>
                          {entry.status === "initiated" && !["declined", "not_applicable"].includes(entry.retentionOutcome ?? "pending") ? (
                            <button type="button" className="btn-primary" onClick={() => openCaseDetails(entry.id, "sop")}>Continue exit setup</button>
                          ) : entry.status === "initiated" ? (
                            <div className="flex min-w-64 flex-wrap gap-2">
                              <input
                                aria-label={`Confirmed last working day for ${entry.employee.displayName}`}
                                className="control-input w-36"
                                type="date"
                                value={lwdDrafts[entry.id] ?? ""}
                                onChange={(event) =>
                                  setLwdDrafts((current) => ({
                                    ...current,
                                    [entry.id]: event.target.value,
                                  }))
                                }
                              />
                              <button
                                type="button"
                                className="btn-secondary"
                                disabled={pending}
                                onClick={() => confirmLwd(entry)}
                              >
                                {pending ? "Saving..." : "Confirm LWD"}
                              </button>
                            </div>
                          ) : entry.status === "in_progress" ? (
                            <button
                              type="button"
                              className="btn-secondary"
                              disabled={pending}
                              onClick={() => generateClearance(entry)}
                            >
                              {pending && pendingCaseId === entry.id ? "Generating..." : "Generate clearance"}
                            </button>
                          ) : entry.status === "pending_clearance" ? (
                            <button
                              type="button"
                              className="btn-secondary"
                              disabled={pending}
                              onClick={() => {
                                setSelectedCaseId(entry.id);
                                setClearanceError(null);
                                setCaseErrors((current) => ({ ...current, [entry.id]: "" }));
                                setDrawer("clearance");
                                void loadClearance(entry.id).catch((loadError) =>
                                  setCaseErrors((current) => ({
                                    ...current,
                                    [entry.id]:
                                      loadError instanceof Error
                                        ? loadError.message
                                        : "Unable to load clearance.",
                                  })),
                                );
                              }}
                            >
                              Open clearance
                            </button>
                          ) : entry.status === "pending_settlement" ? (
                            <button type="button" className="btn-secondary" onClick={() => { setSelectedCaseId(entry.id); setCaseErrors((current) => ({ ...current, [entry.id]: "" })); setDrawer("settlement"); }}>
                              Start settlement
                            </button>
                          ) : entry.status === "pending_documents" ? (
                            <div className="flex flex-wrap gap-2">
                              <button type="button" className="btn-secondary" onClick={() => { setSelectedCaseId(entry.id); setCaseErrors((current) => ({ ...current, [entry.id]: "" })); setDrawer("documents"); }}>Manage documents</button>
                              <button type="button" className="btn-primary" disabled={pending && pendingCaseId === entry.id} onClick={() => completeCase(entry.id)}>{pending && pendingCaseId === entry.id ? "Completing..." : "Complete exit"}</button>
                            </div>
                          ) : (
                            <span className="text-xs text-[color:var(--text-muted)]">
                              {labels[entry.status] ?? entry.status}
                            </span>
                          )}
                        </div>
                        {caseErrors[entry.id] && (
                          <div className="mt-1 max-w-xs rounded border border-red-200 bg-red-50 p-2 text-xs text-red-800 break-words leading-relaxed">
                            {caseErrors[entry.id]}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-[color:var(--text-muted)]"
                  >
                    No exit cases match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>
      {drawer === "details" ? (
        <ExitWorkflowDrawer title="Exit case details" onClose={() => setDrawer(null)}>
          {detailLoading ? <div className="flex min-h-48 items-center justify-center gap-3 text-sm text-[color:var(--text-muted)]" role="status"><span className="h-7 w-7 animate-spin rounded-full border-4 border-slate-200 border-t-[color:var(--brand)]" aria-hidden="true" />Loading case details...</div> : detailCase ? <ExitCaseDetailWorkspace initialCase={detailCase} owners={[]} initialTab={detailInitialTab} onCaseUpdated={(updated) => setCases((current) => current.map((entry) => entry.id === updated.id ? { ...entry, status: updated.status, retentionOutcome: updated.retentionOutcome } : entry))} onBack={() => setDrawer(null)} onSaved={() => setDrawer(null)} /> : <p className="feedback-error">Unable to load case details.</p>}
        </ExitWorkflowDrawer>
      ) : null}
      {drawer === "clearance" && clearance && selectedCaseId ? (
        <div className="fixed inset-0 z-50 bg-slate-950/20 p-3 sm:p-6" onClick={() => setDrawer(null)}>
          <aside className="ml-auto h-full w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6" role="dialog" aria-modal="true" aria-label="Exit clearance checklist" onClick={(event) => event.stopPropagation()}>
            <div className="mb-4 flex justify-end"><button type="button" className="btn-secondary" onClick={() => setDrawer(null)}>Close</button></div>
            <SectionCard
              title="Clearance checklist"
              description="Complete every mandatory recovery, department no-dues, and access deprovision step before final settlement."
            >
              <div className="space-y-4">
                {clearanceError ? <div className="feedback-error" role="alert">{clearanceError}</div> : null}
                <div className="surface-card p-2 rounded-xl flex flex-wrap gap-2 border border-[color:var(--border)] mb-4" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeClearanceTab === 'asset'}
                    onClick={() => setActiveClearanceTab('asset')}
                    className={`tab-button ${activeClearanceTab === 'asset' ? 'tab-button-active' : ''}`}
                  >
                    Asset recovery ({clearance.assets.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeClearanceTab === 'department'}
                    onClick={() => setActiveClearanceTab('department')}
                    className={`tab-button ${activeClearanceTab === 'department' ? 'tab-button-active' : ''}`}
                  >
                    Department no-dues ({clearance.departments.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeClearanceTab === 'access'}
                    onClick={() => setActiveClearanceTab('access')}
                    className={`tab-button ${activeClearanceTab === 'access' ? 'tab-button-active' : ''}`}
                  >
                    Access deprovision ({clearance.accessItems.length})
                  </button>
                </div>

                <div>
                  {activeClearanceTab === 'asset' && (
                    <ClearanceTable
                      title="Asset recovery"
                      items={clearance.assets}
                      action="asset"
                      pending={pending}
                      uploadingEvidenceItemId={uploadingEvidenceItemId}
                      uploadErrors={clearanceUploadErrors}
                      onComplete={updateClearanceItem}
                      onUploadEvidence={uploadClearanceEvidence}
                      onDeallocate={deallocateClearanceAsset}
                      allowNotApplicable={clearance.exitReason === 'absconding'}
                      renderLabel={(item) =>
                        `${item.allocation?.asset.assetName ?? "Asset"} (${item.allocation?.asset.ownership ?? "company"})${item.isMandatory ? "" : " — informational"}`
                      }
                    />
                  )}
                  {activeClearanceTab === 'department' && (
                    <ClearanceTable
                      title="Department no-dues"
                      items={clearance.departments}
                      action="department"
                      pending={pending}
                      uploadingEvidenceItemId={uploadingEvidenceItemId}
                      uploadErrors={clearanceUploadErrors}
                      onComplete={updateClearanceItem}
                      onUploadEvidence={uploadClearanceEvidence}
                      onDeallocate={deallocateClearanceAsset}
                      allowNotApplicable={clearance.exitReason === 'absconding'}
                      renderLabel={(item) =>
                        item.departmentKey?.replaceAll("_", " ") ?? "Department"
                      }
                    />
                  )}
                  {activeClearanceTab === 'access' && (
                    <ClearanceTable
                      title="Access deprovision"
                      items={clearance.accessItems}
                      action="access"
                      pending={pending}
                      uploadingEvidenceItemId={uploadingEvidenceItemId}
                      uploadErrors={clearanceUploadErrors}
                      onComplete={updateClearanceItem}
                      onUploadEvidence={uploadClearanceEvidence}
                      onDeallocate={deallocateClearanceAsset}
                      allowNotApplicable={clearance.exitReason === 'absconding'}
                      renderLabel={(item) =>
                        item.systemKey?.replaceAll("_", " ") ?? "Access"
                      }
                    />
                  )}
                </div>
              </div>
            </SectionCard>
            {canCompleteClearance ? (
              <div className="sticky bottom-0 mt-6 border-t border-[color:var(--border)] bg-white/95 py-4 backdrop-blur">
                <div className="flex justify-end">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={pending || clearance.status === "completed"}
                  onClick={completeClearance}
                >
                  {clearance.status === "completed"
                    ? "Clearance completed"
                    : pending
                      ? "Saving..."
                  : "Complete clearance"}
                </button>
                </div>
              </div>
            ) : null}
          </aside>
          {uploadingEvidenceItemId ? <div className="fixed bottom-6 right-6 z-[60] flex items-center gap-2 rounded-lg border border-blue-100 bg-white px-4 py-3 text-sm font-medium text-blue-800 shadow-lg" role="status"><span className="size-4 animate-spin rounded-full border-2 border-blue-200 border-t-blue-700" aria-hidden="true" />Uploading evidence file… Please wait.</div> : null}
          {activeClearanceUploadError ? <div className="fixed bottom-6 right-6 z-[60] max-w-md rounded-lg border border-red-200 bg-white px-4 py-3 text-sm text-red-800 shadow-lg" role="alert">{activeClearanceUploadError}</div> : null}
        </div>
      ) : null}
      {drawer === "settlement" && selectedCaseId ? (
        <ExitWorkflowDrawer title="Final settlement" onClose={() => setDrawer(null)}><ExitSettlementWorkspace exitCaseId={selectedCaseId} onSettlementApproved={() => setCases((current) => current.map((entry) => entry.id === selectedCaseId ? { ...entry, status: "pending_documents" } : entry))} /></ExitWorkflowDrawer>
      ) : null}
      {drawer === "documents" && selectedCaseId ? (
        <ExitWorkflowDrawer title="Exit documents" onClose={() => setDrawer(null)}><ExitDocumentsWorkspace exitCaseId={selectedCaseId} onBack={() => setDrawer(null)} /></ExitWorkflowDrawer>
      ) : null}
    </div>
  );
}

function ExitWorkflowDrawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return <div className="fixed inset-0 z-50 bg-slate-950/20 p-3 sm:p-6" onClick={onClose}><aside className="ml-auto h-full w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6" role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()}><div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-semibold text-slate-900">{title}</h2><button type="button" className="btn-secondary" onClick={onClose}>Close</button></div>{children}</aside></div>;
}

function ClearanceTable({
  title,
  items,
  action,
  pending,
  uploadingEvidenceItemId,
  uploadErrors,
  onComplete,
  onUploadEvidence,
  onDeallocate,
  allowNotApplicable = false,
  renderLabel,
}: {
  title: string;
  items: ClearanceItem[];
  action: "asset" | "department" | "access";
  pending: boolean;
  uploadingEvidenceItemId: string | null;
  uploadErrors: Record<string, string>;
  onComplete: (action: "asset" | "department" | "access", id: string, status?: string, note?: string) => void;
  onUploadEvidence: (action: "asset" | "department" | "access", id: string, file: File) => void;
  onDeallocate: (id: string, note: string) => void;
  allowNotApplicable?: boolean;
  renderLabel: (item: ClearanceItem) => string;
}) {
  if (action === "department") {
    return <DepartmentNoDuesCards items={items} pending={pending} uploadingEvidenceItemId={uploadingEvidenceItemId} uploadErrors={uploadErrors} onComplete={onComplete} onUploadEvidence={onUploadEvidence} renderLabel={renderLabel} />;
  }
  if (action === "access") {
    return <AccessDeprovisionCards items={items} pending={pending} uploadingEvidenceItemId={uploadingEvidenceItemId} uploadErrors={uploadErrors} onComplete={onComplete} onUploadEvidence={onUploadEvidence} renderLabel={renderLabel} />;
  }
  if (action === "asset") {
    return <AssetRecoveryCards items={items} pending={pending} uploadingEvidenceItemId={uploadingEvidenceItemId} uploadErrors={uploadErrors} onComplete={onComplete} onUploadEvidence={onUploadEvidence} onDeallocate={onDeallocate} renderLabel={renderLabel} />;
  }
  return (
    <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4">
      <h3 className="font-semibold text-slate-900">{title}</h3>
      {items.length ? (
        <div className="mt-3 overflow-x-auto">
          <table className="min-w-full border-separate border-spacing-0 text-left text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-600">
                {['Item', 'Details', 'Evidence', 'Note', 'Status', 'Actions'].map((heading, index) => <th key={heading} className={`${index === 0 ? 'rounded-l-lg' : ''} ${index === 5 ? 'rounded-r-lg' : ''} px-3 py-3 font-semibold`}>{heading}</th>)}
              </tr>
            </thead>
            <tbody>{items.map((item) => <ClearanceTableRow key={item.id} item={item} action={action} pending={pending} onComplete={onComplete} onUploadEvidence={onUploadEvidence} onDeallocate={onDeallocate} renderLabel={renderLabel} allowNotApplicable={allowNotApplicable} />)}</tbody>
          </table>
        </div>
      ) : <p className="mt-3 text-sm text-[color:var(--text-muted)]">No items found.</p>}
    </div>
  );
}

function DepartmentNoDuesCards({ items, pending, uploadingEvidenceItemId, uploadErrors, onComplete, onUploadEvidence, renderLabel }: Pick<Parameters<typeof ClearanceTable>[0], 'items' | 'pending' | 'uploadingEvidenceItemId' | 'uploadErrors' | 'onComplete' | 'onUploadEvidence' | 'renderLabel'>) {
  return <div className="space-y-4">{items.map((item) => <DepartmentNoDuesCard key={item.id} item={item} pending={pending} isUploading={uploadingEvidenceItemId === item.id} uploadError={uploadErrors[item.id]} onComplete={onComplete} onUploadEvidence={onUploadEvidence} renderLabel={renderLabel} />)}</div>;
}

function DepartmentNoDuesCard({ item, pending, isUploading, uploadError, onComplete, onUploadEvidence, renderLabel }: { item: ClearanceItem; pending: boolean; isUploading: boolean; uploadError?: string; onComplete: (action: "asset" | "department" | "access", id: string, status?: string, note?: string) => void; onUploadEvidence: (action: "asset" | "department" | "access", id: string, file: File) => void; renderLabel: (item: ClearanceItem) => string }) {
  const [note, setNote] = useState(item.note ?? '');
  const evidence = item.evidence ?? (item.document ? [{ id: item.document.id, document: item.document }] : []);
  const completed = item.status === 'completed';
  return <article className="rounded-xl border border-[color:var(--border)] bg-white p-5 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-base font-semibold capitalize text-slate-900">{renderLabel(item)}</h3><p className="mt-1 text-sm leading-6 text-[color:var(--text-muted)]">{item.departmentKey ? departmentNoDuesTips[item.departmentKey] ?? 'Confirm there are no pending obligations owned by this department.' : 'Confirm there are no pending obligations owned by this department.'}</p></div><span className={completed ? 'status-pill-success' : item.status === 'blocked' ? 'status-pill-danger' : 'status-pill-warning'}>{labels[item.status] ?? item.status.replaceAll('_', ' ')}</span></div><div className="mt-4 grid gap-4 md:grid-cols-[1fr_auto]"><div><p className="text-sm font-medium text-slate-800">Evidence</p>{evidence.length ? <div className="mt-1 space-y-1">{evidence.map((entry, index) => <a key={entry.id} href={entry.document.fileUrl} target="_blank" rel="noreferrer" className="block text-sm font-medium text-emerald-700 hover:underline">Evidence {index + 1}: {entry.document.fileName}</a>)}</div> : <p className="mt-1 text-sm text-slate-500">No evidence attached.</p>}<label className="mt-2 inline-block cursor-pointer text-sm font-semibold text-[color:var(--brand)] hover:underline">Attach file<input type="file" className="hidden" disabled={pending} onChange={(event) => { const file = event.target.files?.[0]; if (file) onUploadEvidence('department', item.id, file); }} /></label></div><button type="button" className="btn-primary self-end" disabled={pending || completed} onClick={() => onComplete('department', item.id, 'completed', note)}>{completed ? 'Completed' : 'Mark complete'}</button></div><label className="mt-4 grid gap-2 text-sm font-medium text-slate-800">Note<textarea aria-label={`Note for ${renderLabel(item)}`} value={note} onChange={(event) => setNote(event.target.value)} disabled={pending} rows={3} placeholder="Add a note" className="control-input text-sm" /></label><button type="button" className="mt-2 text-sm font-semibold text-[color:var(--brand)] hover:underline" disabled={pending} onClick={() => onComplete('department', item.id, item.status, note)}>Save note</button></article>;
}

function AccessDeprovisionCards({ items, pending, uploadingEvidenceItemId, uploadErrors, onComplete, onUploadEvidence, renderLabel }: Pick<Parameters<typeof ClearanceTable>[0], 'items' | 'pending' | 'uploadingEvidenceItemId' | 'uploadErrors' | 'onComplete' | 'onUploadEvidence' | 'renderLabel'>) {
  return <div className="space-y-4">{items.map((item) => <AccessDeprovisionCard key={item.id} item={item} pending={pending} isUploading={uploadingEvidenceItemId === item.id} uploadError={uploadErrors[item.id]} onComplete={onComplete} onUploadEvidence={onUploadEvidence} renderLabel={renderLabel} />)}</div>;
}

function AccessDeprovisionCard({ item, pending, isUploading, uploadError, onComplete, onUploadEvidence, renderLabel }: { item: ClearanceItem; pending: boolean; isUploading: boolean; uploadError?: string; onComplete: (action: "asset" | "department" | "access", id: string, status?: string, note?: string) => void; onUploadEvidence: (action: "asset" | "department" | "access", id: string, file: File) => void; renderLabel: (item: ClearanceItem) => string }) {
  const [note, setNote] = useState(item.note ?? '');
  const evidence = item.evidence ?? (item.document ? [{ id: item.document.id, document: item.document }] : []);
  const completed = item.status === 'completed';
  const details = item.systemKey === 'hrms_attendance' ? 'Mark complete to disable the employee’s HRMS login and attendance access.' : item.systemKey === 'client_system_access' ? 'Optional: confirm the client revoked the employee’s client-system access.' : item.systemKey === 'official_communication_groups' ? 'Optional: confirm removal from official communication groups.' : 'Confirm this system access has been removed.';
  return <article className="rounded-xl border border-[color:var(--border)] bg-white p-5 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-base font-semibold capitalize text-slate-900">{renderLabel(item)}</h3>{item.isMandatory === false ? <p className="mt-1 text-sm text-slate-500">Optional access item</p> : null}<p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">{details}</p></div><span className={completed ? 'status-pill-success' : item.status === 'blocked' ? 'status-pill-danger' : 'status-pill-warning'}>{labels[item.status] ?? item.status.replaceAll('_', ' ')}</span></div><div className="mt-4 grid gap-4 md:grid-cols-[1fr_auto]"><div><p className="text-sm font-medium text-slate-800">Evidence</p>{evidence.length ? <div className="mt-1 space-y-1">{evidence.map((entry, index) => <a key={entry.id} href={entry.document.fileUrl} target="_blank" rel="noreferrer" className="block text-sm font-medium text-emerald-700 hover:underline">Evidence {index + 1}: {entry.document.fileName}</a>)}</div> : <p className="mt-1 text-sm text-slate-500">No evidence attached.</p>}<label className="mt-2 inline-block cursor-pointer text-sm font-semibold text-[color:var(--brand)] hover:underline">Attach file<input type="file" className="hidden" disabled={pending} onChange={(event) => { const file = event.target.files?.[0]; if (file) onUploadEvidence('access', item.id, file); }} /></label></div><button type="button" className="btn-primary self-end" disabled={pending || completed} onClick={() => onComplete('access', item.id, 'completed', note)}>{completed ? 'Completed' : 'Mark complete'}</button></div><label className="mt-4 grid gap-2 text-sm font-medium text-slate-800">Note<textarea aria-label={`Note for ${renderLabel(item)}`} value={note} onChange={(event) => setNote(event.target.value)} disabled={pending} rows={3} placeholder="Add a note" className="control-input text-sm" /></label><button type="button" className="mt-2 text-sm font-semibold text-[color:var(--brand)] hover:underline" disabled={pending} onClick={() => onComplete('access', item.id, item.status, note)}>Save note</button></article>;
}

function AssetRecoveryCards({ items, pending, uploadingEvidenceItemId, uploadErrors, onComplete, onUploadEvidence, onDeallocate, renderLabel }: Pick<Parameters<typeof ClearanceTable>[0], 'items' | 'pending' | 'uploadingEvidenceItemId' | 'uploadErrors' | 'onComplete' | 'onUploadEvidence' | 'onDeallocate' | 'renderLabel'>) {
  return <div className="space-y-4">{items.map((item) => <AssetRecoveryCard key={item.id} item={item} pending={pending} isUploading={uploadingEvidenceItemId === item.id} uploadError={uploadErrors[item.id]} onComplete={onComplete} onUploadEvidence={onUploadEvidence} onDeallocate={onDeallocate} renderLabel={renderLabel} />)}</div>;
}

function AssetRecoveryCard({ item, pending, isUploading, uploadError, onComplete, onUploadEvidence, onDeallocate, renderLabel }: { item: ClearanceItem; pending: boolean; isUploading: boolean; uploadError?: string; onComplete: (action: "asset" | "department" | "access", id: string, status?: string, note?: string) => void; onUploadEvidence: (action: "asset" | "department" | "access", id: string, file: File) => void; onDeallocate: (id: string, note: string) => void; renderLabel: (item: ClearanceItem) => string }) {
  const [note, setNote] = useState(item.recoveryNote ?? item.note ?? '');
  const evidence = item.evidence ?? (item.document ? [{ id: item.document.id, document: item.document }] : []);
  const completed = item.status === 'completed';
  const deallocated = item.allocation?.status !== 'active';
  const asset = item.allocation?.asset;
  return <article className="rounded-xl border border-[color:var(--border)] bg-white p-5 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-base font-semibold text-slate-900">{renderLabel(item)}</h3>{asset ? <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">Code {asset.assetCode}{asset.assetTag ? ` · Tag ${asset.assetTag}` : ''}{asset.serialNumber ? ` · S/N ${asset.serialNumber}` : ''}<br />Allocated {displayDate(item.allocation?.allocationDate ?? null)} · Condition {asset.conditionStatus.replaceAll('_', ' ')}</p> : null}</div><span className={completed ? 'status-pill-success' : item.status === 'blocked' ? 'status-pill-danger' : 'status-pill-warning'}>{labels[item.status] ?? item.status.replaceAll('_', ' ')}</span></div><div className="mt-4 grid gap-4 md:grid-cols-[1fr_auto]"><div><p className="text-sm font-medium text-slate-800">Evidence</p>{evidence.length ? <div className="mt-1 space-y-1">{evidence.map((entry, index) => <a key={entry.id} href={entry.document.fileUrl} target="_blank" rel="noreferrer" className="block text-sm font-medium text-emerald-700 hover:underline">Evidence {index + 1}: {entry.document.fileName}</a>)}</div> : <p className="mt-1 text-sm text-slate-500">No evidence attached.</p>}<label className="mt-2 inline-block cursor-pointer text-sm font-semibold text-[color:var(--brand)] hover:underline">Attach file<input type="file" className="hidden" disabled={pending} onChange={(event) => { const file = event.target.files?.[0]; if (file) onUploadEvidence('asset', item.id, file); }} /></label></div><div className="flex flex-col items-start justify-end gap-2">{deallocated ? <span className="text-sm font-semibold text-emerald-700">Asset available</span> : <button type="button" className="btn-secondary" disabled={pending} onClick={() => onDeallocate(item.id, note)}>Deallocate asset</button>}<button type="button" className="btn-primary" disabled={pending || completed} onClick={() => onComplete('asset', item.id, 'completed', note)}>{completed ? 'Completed' : 'Mark complete'}</button></div></div><label className="mt-4 grid gap-2 text-sm font-medium text-slate-800">Note<textarea aria-label={`Note for ${renderLabel(item)}`} value={note} onChange={(event) => setNote(event.target.value)} disabled={pending} rows={3} placeholder="Add a note" className="control-input text-sm" /></label><button type="button" className="mt-2 text-sm font-semibold text-[color:var(--brand)] hover:underline" disabled={pending} onClick={() => onComplete('asset', item.id, item.status, note)}>Save note</button></article>;
}

function ClearanceTableRow({ item, action, pending, onComplete, onUploadEvidence, onDeallocate, renderLabel, allowNotApplicable }: { item: ClearanceItem; action: "asset" | "department" | "access"; pending: boolean; onComplete: (action: "asset" | "department" | "access", id: string, status?: string, note?: string) => void; onUploadEvidence: (action: "asset" | "department" | "access", id: string, file: File) => void; onDeallocate: (id: string, note: string) => void; renderLabel: (item: ClearanceItem) => string; allowNotApplicable: boolean }) {
  const [note, setNote] = useState(item.note ?? item.recoveryNote ?? '');
  const evidence = item.evidence ?? (item.document ? [{ id: item.document.id, document: item.document }] : []);
  const detail = item.allocation ? `Code ${item.allocation.asset.assetCode} · Allocated ${displayDate(item.allocation.allocationDate)} · Condition ${item.allocation.asset.conditionStatus.replaceAll('_', ' ')}` : action === 'access' && item.systemKey === 'hrms_attendance' ? 'Mark this row complete to disable the employee HRMS login and attendance access.' : action === 'department' && item.departmentKey ? departmentNoDuesTips[item.departmentKey] ?? 'Confirm there are no pending obligations owned by this department.' : 'Record the clearance outcome for this item.';
  const assetIsDeallocated = action === 'asset' && item.allocation?.status !== 'active';
  return <tr className="align-top text-slate-700"><td className="border-b border-slate-200 px-3 py-4 font-semibold text-slate-900"><p className="capitalize">{renderLabel(item)}</p>{item.isMandatory === false ? <p className="mt-1 font-normal text-slate-500">Optional</p> : null}</td><td className="min-w-56 border-b border-slate-200 px-3 py-4 leading-5 text-[color:var(--text-muted)]">{detail}</td><td className="min-w-44 border-b border-slate-200 px-3 py-4">{evidence.length ? <div className="space-y-1">{evidence.map((entry, index) => <a key={entry.id} href={entry.document.fileUrl} target="_blank" rel="noreferrer" className="block font-semibold text-emerald-700 hover:underline">Evidence {index + 1}: {entry.document.fileName}</a>)}</div> : <span className="text-slate-500">Not attached</span>}<label className="mt-2 block cursor-pointer font-medium text-[color:var(--brand)] hover:underline">Attach another file<input type="file" className="hidden" disabled={pending} onChange={(event) => { const file = event.target.files?.[0]; if (file) onUploadEvidence(action, item.id, file); }} /></label></td><td className="min-w-52 border-b border-slate-200 px-3 py-4"><textarea aria-label={`Note for ${renderLabel(item)}`} value={note} onChange={(event) => setNote(event.target.value)} disabled={pending} rows={3} placeholder="Add a note" className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-xs outline-none focus:border-[color:var(--brand)]" /><button type="button" className="mt-2 font-semibold text-[color:var(--brand)] hover:underline" disabled={pending} onClick={() => onComplete(action, item.id, item.status, note)}>Save note</button></td><td className="border-b border-slate-200 px-3 py-4"><span className={item.status === 'completed' ? 'font-semibold text-emerald-700' : item.status === 'blocked' ? 'font-semibold text-red-700' : 'font-semibold text-slate-600'}>{labels[item.status] ?? item.status.replaceAll('_', ' ')}</span></td><td className="border-b border-slate-200 px-3 py-4"><div className="flex flex-col items-start gap-2">{action === 'asset' ? assetIsDeallocated ? <span className="font-semibold text-emerald-700">Asset available</span> : <button type="button" className="btn-secondary whitespace-nowrap text-xs" disabled={pending} onClick={() => onDeallocate(item.id, note)}>Deallocate asset</button> : null}{item.status === 'completed' ? <span className="font-semibold text-emerald-700">Completed</span> : <><button type="button" className="btn-secondary whitespace-nowrap text-xs" disabled={pending} onClick={() => onComplete(action, item.id, 'completed', note)}>Mark complete</button>{allowNotApplicable ? <button type="button" className="text-xs font-semibold text-slate-600 underline" disabled={pending} onClick={() => { const reason = window.prompt('Reason this item is not applicable for the absconding case:'); if (reason?.trim()) onComplete(action, item.id, 'not_applicable', reason.trim()); }}>Not applicable</button> : null}</>}</div></td></tr>;
}

function LegacyClearanceTableRow({ item, action, pending, onComplete, onUploadEvidence, renderLabel }: { item: ClearanceItem; action: "asset" | "department" | "access"; pending: boolean; onComplete: (action: "asset" | "department" | "access", id: string, status?: string, note?: string) => void; onUploadEvidence: (action: "asset" | "department" | "access", id: string, file: File) => void; renderLabel: (item: ClearanceItem) => string }) {
  const [note, setNote] = useState(item.note ?? item.recoveryNote ?? '');
  const detail = item.allocation ? `Code ${item.allocation.asset.assetCode} · Allocated ${displayDate(item.allocation.allocationDate)} · Condition ${item.allocation.asset.conditionStatus.replaceAll('_', ' ')}` : action === 'department' && item.departmentKey ? departmentNoDuesTips[item.departmentKey] ?? 'Confirm there are no pending obligations owned by this department.' : 'Record the clearance outcome for this item.';
  return <tr className="align-top text-slate-700"><td className="border-b border-slate-200 px-3 py-4 font-semibold text-slate-900"><p className="capitalize">{renderLabel(item)}</p>{item.isMandatory === false ? <p className="mt-1 font-normal text-slate-500">Optional</p> : null}</td><td className="min-w-56 border-b border-slate-200 px-3 py-4 leading-5 text-[color:var(--text-muted)]">{detail}</td><td className="min-w-40 border-b border-slate-200 px-3 py-4">{item.document ? <a href={item.document.fileUrl} target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 hover:underline">View evidence</a> : <span className="text-slate-500">Not attached</span>}<label className="mt-2 block cursor-pointer font-medium text-[color:var(--brand)] hover:underline">Attach file<input type="file" className="hidden" disabled={pending} onChange={(event) => { const file = event.target.files?.[0]; if (file) onUploadEvidence(action, item.id, file); }} /></label></td><td className="min-w-52 border-b border-slate-200 px-3 py-4"><textarea aria-label={`Note for ${renderLabel(item)}`} value={note} onChange={(event) => setNote(event.target.value)} disabled={pending} rows={3} placeholder="Add a note" className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-xs outline-none focus:border-[color:var(--brand)]" /><button type="button" className="mt-2 font-semibold text-[color:var(--brand)] hover:underline" disabled={pending} onClick={() => onComplete(action, item.id, item.status, note)}>Save note</button></td><td className="border-b border-slate-200 px-3 py-4"><span className={item.status === 'completed' ? 'font-semibold text-emerald-700' : item.status === 'blocked' ? 'font-semibold text-red-700' : 'font-semibold text-slate-600'}>{labels[item.status] ?? item.status.replaceAll('_', ' ')}</span></td><td className="border-b border-slate-200 px-3 py-4">{item.status === 'completed' ? <span className="font-semibold text-emerald-700">Completed</span> : <button type="button" className="btn-secondary whitespace-nowrap text-xs" disabled={pending} onClick={() => onComplete(action, item.id, 'completed', note)}>Mark complete</button>}</td></tr>;
}

function LegacyClearanceTable({
  title,
  items,
  action,
  pending,
  onComplete,
  onUploadEvidence,
  renderLabel,
}: {
  title: string;
  items: ClearanceItem[];
  action: "asset" | "department" | "access";
  pending: boolean;
  onComplete: (action: "asset" | "department" | "access", id: string, status?: string, note?: string) => void;
  onUploadEvidence: (action: "asset" | "department" | "access", id: string, file: File) => void;
  renderLabel: (item: ClearanceItem) => string;
}) {
  const details = (item: ClearanceItem) => {
    if (item.allocation) {
      const asset = item.allocation.asset;
      return <><p>Code {asset.assetCode}{asset.assetTag ? ` · Tag ${asset.assetTag}` : ""}{asset.serialNumber ? ` · S/N ${asset.serialNumber}` : ""}</p><p className="mt-1">Allocated {displayDate(item.allocation.allocationDate)} · Condition {asset.conditionStatus.replaceAll("_", " ")}</p></>;
    }
    if (action === "department" && item.departmentKey) return <p>{departmentNoDuesTips[item.departmentKey] ?? "Confirm there are no pending obligations owned by this department."}</p>;
    if (action === "access" && item.systemKey === "hrms_attendance") return <p className="text-amber-700">Disables HRMS and attendance sign-in immediately.</p>;
    if (action === "access" && item.systemKey === "client_system_access") return <p>Confirm the client revoked all relevant access by the LWD.</p>;
    return <p>Record the clearance outcome for this item.</p>;
  };

  return <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4"><h3 className="font-semibold text-slate-900">{title}</h3>{items.length ? <div className="mt-3 overflow-x-auto"><table className="min-w-full border-separate border-spacing-0 text-left text-xs"><thead><tr className="bg-slate-100 text-slate-600"><th className="rounded-l-lg px-3 py-3 font-semibold">Item</th><th className="px-3 py-3 font-semibold">Details</th><th className="px-3 py-3 font-semibold">Evidence</th><th className="px-3 py-3 font-semibold">Note</th><th className="px-3 py-3 font-semibold">Status</th><th className="rounded-r-lg px-3 py-3 font-semibold">Actions</th></tr></thead><tbody>{items.map((item) => <tr key={item.id} className="align-top text-slate-700"><td className="border-b border-slate-200 px-3 py-4 font-semibold text-slate-900"><p className="capitalize">{renderLabel(item)}</p>{item.isMandatory === false ? <p className="mt-1 font-normal text-slate-500">Optional</p> : null}</td><td className="min-w-56 border-b border-slate-200 px-3 py-4 leading-5 text-[color:var(--text-muted)]">{details(item)}</td><td className="min-w-40 border-b border-slate-200 px-3 py-4">{item.document ? <a href={item.document.fileUrl} target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 hover:underline">View evidence</a> : <span className="text-slate-500">Not attached</span>}<label className="mt-2 block cursor-pointer font-medium text-[color:var(--brand)] hover:underline">Attach file<input type="file" className="hidden" disabled={pending} onChange={(event) => { const file = event.target.files?.[0]; if (file) onUploadEvidence(action, item.id, file); }} /></label></td><td className="min-w-44 border-b border-slate-200 px-3 py-4 leading-5 text-[color:var(--text-muted)]">{item.note ?? item.recoveryNote ?? "No note added."}</td><td className="border-b border-slate-200 px-3 py-4"><span className={item.status === "completed" ? "font-semibold text-emerald-700" : item.status === "blocked" ? "font-semibold text-red-700" : "font-semibold text-slate-600"}>{labels[item.status] ?? item.status.replaceAll("_", " ")}</span></td><td className="border-b border-slate-200 px-3 py-4">{item.status === "completed" ? <span className="font-semibold text-emerald-700">Completed</span> : <button type="button" className="btn-secondary whitespace-nowrap text-xs" disabled={pending} onClick={() => onComplete(action, item.id)}>Mark complete</button>}</td></tr>)}</tbody></table></div> : <p className="mt-3 text-sm text-[color:var(--text-muted)]">No items found.</p>}</div>;
}

function ClearanceGroup({
  title,
  items,
  action,
  pending,
  onComplete,
  onUploadEvidence,
  renderLabel,
}: {
  title: string;
  items: ClearanceItem[];
  action: "asset" | "department" | "access";
  pending: boolean;
  onComplete: (action: "asset" | "department" | "access", id: string) => void;
  onUploadEvidence: (action: "asset" | "department" | "access", id: string, file: File) => void;
  renderLabel: (item: ClearanceItem) => string;
}) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4">
      <h3 className="font-semibold text-slate-900">{title}</h3>
      <div className="mt-3 space-y-3">
        {items.length ? (
          items.map((item) => (
            <div key={item.id} className="rounded-xl bg-slate-50 p-3">
              <p className="capitalize text-sm font-medium text-slate-800">
                {renderLabel(item)}
              </p>
              <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Details</p>
              {item.allocation ? (
                <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                  Code {item.allocation.asset.assetCode}{item.allocation.asset.assetTag ? ` · tag ${item.allocation.asset.assetTag}` : ""}{item.allocation.asset.serialNumber ? ` · S/N ${item.allocation.asset.serialNumber}` : ""}
                  <br />
                  Allocated {displayDate(item.allocation.allocationDate)} · condition {item.allocation.asset.conditionStatus.replaceAll("_", " ")}
                  {item.allocation.expectedReturnDate ? ` · expected return ${displayDate(item.allocation.expectedReturnDate)}` : ""}
                </p>
              ) : null}
              {action === "access" && item.systemKey === "hrms_attendance" ? (
                <p className="mt-1 text-xs font-medium text-amber-700">Completing this disables the employee’s HRMS and attendance sign-in immediately.</p>
              ) : null}
              {action === "access" && item.systemKey === "client_system_access" ? (
                <p className="mt-1 text-xs text-[color:var(--text-muted)]">Optional: confirm the client revoked software, email, and portal access by the LWD.</p>
              ) : null}
              {action === "access" && item.systemKey === "official_communication_groups" ? (
                <p className="mt-1 text-xs text-[color:var(--text-muted)]">Optional: confirm removal from official WhatsApp and other communication groups.</p>
              ) : null}
              {action === "department" && item.departmentKey ? (
                <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                  Tip: {departmentNoDuesTips[item.departmentKey] ?? "Confirm there are no pending obligations owned by this department."}
                </p>
              ) : null}
              <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Evidence</p>
              {item.document ? (
                <p className="mt-1 text-xs">
                  <a href={item.document.fileUrl} target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 hover:underline">
                    📄 View Evidence ({item.document.fileName})
                  </a>
                </p>
              ) : null}
              <div className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Note</p>
                <p className="mt-1 text-xs text-[color:var(--text-muted)]">{item.note ?? item.recoveryNote ?? "No note added."}</p>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-xs text-[color:var(--text-muted)]">
                  <span className="mr-1 font-semibold uppercase tracking-wide text-slate-500">Status:</span>
                  {labels[item.status] ?? item.status.replaceAll("_", " ")}
                </span>
                {item.status === "completed" ? (
                  <span className="text-xs font-semibold text-emerald-700">
                    Completed
                  </span>
                ) : (
                  <div className="flex flex-col gap-2 w-full items-end">
                    <button
                      type="button"
                      className="btn-secondary text-xs"
                      disabled={pending}
                      onClick={() => onComplete(action, item.id)}
                    >
                      Mark complete
                    </button>
                    <label className="text-[10px] text-slate-500 cursor-pointer hover:text-brand flex flex-col items-end">
                      <span>Attach evidence file</span>
                      <input
                        type="file"
                        className="hidden"
                        disabled={pending}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) onUploadEvidence(action, item.id, file);
                        }}
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>
          ))
        ) : (
          <p className="text-sm text-[color:var(--text-muted)]">
            No items found.
          </p>
        )}
      </div>
    </div>
  );
}
