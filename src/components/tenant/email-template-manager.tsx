'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { SectionCard } from '@/components/ui/workspace-primitives';

type TemplateCategory =
  | 'tenant_onboarding'
  | 'employee'
  | 'leave_management'
  | 'helpdesk'
  | 'asset_management'
  | 'attendance';
type TemplateVariant =
  | 'manager'
  | 'hr'
  | 'employee'
  | 'cancelled'
  | 'ticket_created'
  | 'ticket_reply_added'
  | 'ticket_status_changed'
  | 'ticket_priority_changed'
  | 'ticket_closed'
  | 'allocated'
  | 'replaced'
  | 'returned';

type EmailTemplate = {
  id: string;
  category: TemplateCategory;
  variant: TemplateVariant | null;
  subject: string;
  bodyHtml: string;
  isActive: boolean;
  updatedAt: string;
};

type TemplatesResponse = {
  category: TemplateCategory;
  templates: EmailTemplate[];
};

type EmailTemplateManagerProps = {
  initialCategory?: TemplateCategory;
  initialTemplates?: EmailTemplate[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const getRequestErrorMessage = (body: unknown): string => {
  if (!isRecord(body)) {
    return 'Request failed';
  }

  const error = body.error;
  if (isRecord(error) && typeof error.message === 'string') {
    return error.message;
  }

  if (typeof body.message === 'string') {
    return body.message;
  }

  return 'Request failed';
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });

  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(getRequestErrorMessage(data));
  }

  return data as T;
};

const categories: Array<{ key: TemplateCategory; label: string }> = [
  { key: 'tenant_onboarding', label: 'Tenant Onboarding' },
  { key: 'employee', label: 'Employee' },
  { key: 'leave_management', label: 'Leave Management' },
  { key: 'helpdesk', label: 'Helpdesk' },
  { key: 'asset_management', label: 'Asset Management' },
  { key: 'attendance', label: 'Attendance / LOP' }
];

const leaveTabs: Array<{ key: TemplateVariant; label: string }> = [
  { key: 'manager', label: 'Manager' },
  { key: 'hr', label: 'HR' },
  { key: 'employee', label: 'Employee' },
  { key: 'cancelled', label: 'Cancelled Leave' }
];

const helpdeskTabs: Array<{ key: TemplateVariant; label: string }> = [
  { key: 'ticket_created', label: 'Ticket Created' },
  { key: 'ticket_reply_added', label: 'Reply Added' },
  { key: 'ticket_status_changed', label: 'Status Changed' },
  { key: 'ticket_priority_changed', label: 'Priority Changed' },
  { key: 'ticket_closed', label: 'Ticket Closed' }
];

const assetTabs: Array<{ key: TemplateVariant; label: string }> = [
  { key: 'allocated', label: 'Allocated' },
  { key: 'replaced', label: 'Replaced' },
  { key: 'returned', label: 'Returned' }
];

const createEmptyTemplate = (
  category: TemplateCategory,
  variant: TemplateVariant | null
): EmailTemplate => ({
  id: `${category}-${variant ?? 'default'}`,
  category,
  variant,
  subject: '',
  bodyHtml: '',
  isActive: true,
  updatedAt: new Date().toISOString()
});

export function EmailTemplateManager({
  initialCategory = 'tenant_onboarding',
  initialTemplates
}: EmailTemplateManagerProps) {
  const [category, setCategory] = useState<TemplateCategory>(initialCategory);
  const [activeLeaveTab, setActiveLeaveTab] = useState<TemplateVariant>(() => {
    if (initialCategory === 'helpdesk') {
      return 'ticket_created';
    }

    if (initialCategory === 'asset_management') {
      return 'allocated';
    }

    return 'manager';
  });
  const [templates, setTemplates] = useState<EmailTemplate[]>(initialTemplates ?? []);
  const [drafts, setDrafts] = useState<Record<string, { subject: string; bodyHtml: string }>>({});
  const [pending, startTransition] = useTransition();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editorSyncVersion, setEditorSyncVersion] = useState(0);
  const editorRef = useRef<HTMLDivElement | null>(null);
  const activeCategoryLabel =
    categories.find((item) => item.key === category)?.label ?? 'Template Editor';

  const loadCategory = (nextCategory: TemplateCategory) => {
    startTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<TemplatesResponse>(
          `/api/tenant/email-templates?category=${nextCategory}`
        );
        setTemplates(response.templates);
        setDrafts({});
        setEditorSyncVersion((current) => current + 1);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load templates');
      }
    });
  };

  useEffect(() => {
    if (initialTemplates && category === initialCategory) {
      return;
    }

    loadCategory(category);
  }, [category, initialCategory, initialTemplates]);

  const currentTemplate = useMemo(() => {
    if (category === 'leave_management') {
      return (
        templates.find((template) => template.variant === activeLeaveTab) ??
        createEmptyTemplate(category, activeLeaveTab)
      );
    }

    if (category === 'helpdesk') {
      return (
        templates.find((template) => template.variant === activeLeaveTab) ??
        createEmptyTemplate(category, activeLeaveTab)
      );
    }

    if (category === 'asset_management') {
      return (
        templates.find((template) => template.variant === activeLeaveTab) ??
        createEmptyTemplate(category, activeLeaveTab)
      );
    }

    if (category === 'attendance') {
      return (
        templates.find((template) => template.variant === 'manager') ??
        createEmptyTemplate(category, 'manager')
      );
    }

    return templates.find((template) => template.variant === null) ?? createEmptyTemplate(category, null);
  }, [activeLeaveTab, category, templates]);

  const templateKey = `${currentTemplate.category}:${currentTemplate.variant ?? 'default'}`;
  const currentDraft = drafts[templateKey] ?? {
    subject: currentTemplate.subject,
    bodyHtml: currentTemplate.bodyHtml
  };
  const editorBodyHtmlRef = useRef(currentDraft.bodyHtml);

  useEffect(() => {
    editorBodyHtmlRef.current = currentDraft.bodyHtml;
  }, [currentDraft.bodyHtml]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) {
      return;
    }

    editor.innerHTML = editorBodyHtmlRef.current;
  }, [editorSyncVersion, templateKey]);

  const setCurrentDraft = (next: { subject?: string; bodyHtml?: string }) => {
    setDrafts((prev) => ({
      ...prev,
      [templateKey]: {
        subject: next.subject ?? currentDraft.subject,
        bodyHtml: next.bodyHtml ?? currentDraft.bodyHtml
      }
    }));
  };

  const saveTemplate = () => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        await requestJson('/api/tenant/email-templates', {
          method: 'PUT',
          body: JSON.stringify({
            category,
            variant: currentTemplate.variant,
            subject: currentDraft.subject,
            bodyHtml: currentDraft.bodyHtml,
            isActive: true
          })
        });

        setStatusMessage('Template saved successfully.');
        loadCategory(category);
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save template');
      }
    });
  };

  const resetTemplate = () => {
    setDrafts((prev) => {
      const next = { ...prev };
      Reflect.deleteProperty(next, templateKey);
      return next;
    });
    setEditorSyncVersion((current) => current + 1);
  };

  const applyFormatting = (kind: 'bold' | 'italic' | 'list' | 'link') => {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) {
      return;
    }

    const range = selection.getRangeAt(0);
    if (range.collapsed) {
      return;
    }

    const fragment = range.extractContents();

    if (kind === 'bold') {
      const wrapper = document.createElement('strong');
      wrapper.append(fragment);
      range.insertNode(wrapper);
    } else if (kind === 'italic') {
      const wrapper = document.createElement('em');
      wrapper.append(fragment);
      range.insertNode(wrapper);
    } else if (kind === 'list') {
      const list = document.createElement('ul');
      const item = document.createElement('li');
      item.append(fragment);
      list.append(item);
      range.insertNode(list);
    } else {
      const link = window.prompt('Enter URL');
      if (!link) {
        range.insertNode(fragment);
        return;
      }

      const anchor = document.createElement('a');
      anchor.href = link;
      anchor.rel = 'noreferrer noopener';
      anchor.target = '_blank';
      anchor.append(fragment);
      range.insertNode(anchor);
    }

    selection.removeAllRanges();
    const editor = editorRef.current;
    if (editor) {
      setCurrentDraft({
        bodyHtml: editor.innerHTML
      });
    }
  };

  return (
    <div className="space-y-6">
      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <section className="grid gap-6 xl:grid-cols-[20rem_minmax(0,1fr)]">
        <div className="surface-card p-5">
          <p className="section-label">Templates</p>
          <div className="mt-4 space-y-3">
            {categories.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                  setCategory(item.key);
                  if (item.key === 'leave_management') {
                    setActiveLeaveTab('manager');
                  } else if (item.key === 'helpdesk') {
                    setActiveLeaveTab('ticket_created');
                  } else if (item.key === 'asset_management') {
                    setActiveLeaveTab('allocated');
                  }
                }}
                className={[
                  'w-full rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition',
                  item.key === category
                    ? 'border-[color:var(--brand)] bg-[color:var(--brand-soft)] text-[color:var(--brand-deep)]'
                    : 'border-[color:var(--border)] bg-white text-slate-900 hover:bg-[color:var(--surface-muted)]'
                ].join(' ')}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <SectionCard
          title={activeCategoryLabel}
          actions={
            <div className="flex gap-3">
              <button type="button" onClick={resetTemplate} className="btn-secondary" disabled={pending}>
                Reset Template
              </button>
              <button type="button" onClick={saveTemplate} className="btn-primary" disabled={pending}>
                Save Changes
              </button>
            </div>
          }
        >
          {category === 'leave_management' ? (
            <div className="mb-4 flex flex-wrap gap-3">
              {leaveTabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setActiveLeaveTab(tab.key);
                  }}
                  className={activeLeaveTab === tab.key ? 'btn-primary' : 'btn-secondary'}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          ) : null}

          {category === 'helpdesk' ? (
            <div className="mb-4 flex flex-wrap gap-3">
              {helpdeskTabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setActiveLeaveTab(tab.key);
                  }}
                  className={activeLeaveTab === tab.key ? 'btn-primary' : 'btn-secondary'}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          ) : null}

          {category === 'asset_management' ? (
            <div className="mb-4 flex flex-wrap gap-3">
              {assetTabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setActiveLeaveTab(tab.key);
                  }}
                  className={activeLeaveTab === tab.key ? 'btn-primary' : 'btn-secondary'}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          ) : null}

          <div className="grid gap-4">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Subject
              <input
                value={currentDraft.subject}
                onChange={(event) => {
                  setCurrentDraft({ subject: event.target.value });
                }}
                className="control-input"
                placeholder="Email subject"
              />
            </label>

            <div className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              <span>Body</span>
              <div className="flex flex-wrap gap-2 rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-2">
                <button
                  type="button"
                  className="btn-secondary !px-3 !py-1.5"
                  onClick={() => {
                    applyFormatting('bold');
                  }}
                >
                  B
                </button>
                <button
                  type="button"
                  className="btn-secondary !px-3 !py-1.5"
                  onClick={() => {
                    applyFormatting('italic');
                  }}
                >
                  <i>I</i>
                </button>
                <button
                  type="button"
                  className="btn-secondary !px-3 !py-1.5"
                  onClick={() => {
                    applyFormatting('list');
                  }}
                >
                  List
                </button>
                <button
                  type="button"
                  className="btn-secondary !px-3 !py-1.5"
                  onClick={() => {
                    applyFormatting('link');
                  }}
                >
                  Link
                </button>
              </div>
              <div
                ref={editorRef}
                key={`${templateKey}:${String(editorSyncVersion)}`}
                contentEditable
                suppressContentEditableWarning
                className="min-h-[16rem] rounded-2xl border border-[color:var(--border-strong)] bg-white px-4 py-3 text-sm text-slate-900 outline-none"
                onInput={(event) => {
                  setCurrentDraft({
                    bodyHtml: (event.currentTarget as HTMLDivElement).innerHTML
                  });
                }}
              />
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
            <p className="text-sm font-semibold text-slate-900">
              {category === 'attendance' ? 'LOP report variables' : 'EmailJS Variables'}
            </p>
            <p className="mt-2 text-sm text-[color:var(--text-muted)]">
              {category === 'attendance'
                ? [
                    '{{manager_name}}', '{{month_year}}', '{{start_date}}', '{{end_date}}',
                    '{{team_name}}', '{{total_count}}', '{{lop_employee_count}}',
                    '{{total_lop_days}}', '{{employee_lop_table}}', '{{cut_off_date}}',
                    '{{salary_month}}', '{{company_name}}', '{{hr_email}}'
                  ].join(', ')
                : ['{{subject}}', '{{body}}', '{{to_email}}', '{{from_name}}', '{{reply_email}}', '{{bcc_email}}'].join(', ')}
            </p>
          </div>
        </SectionCard>
      </section>
    </div>
  );
}
