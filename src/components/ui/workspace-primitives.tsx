'use client';

import type { ReactNode } from 'react';

type PageHeaderProps = {
  label?: string;
  title: string;
  subtitle: string;
  actions?: ReactNode;
};

export function PageHeader({
  label,
  title,
  subtitle,
  actions
}: PageHeaderProps) {
  const hasTitle = title.trim().length > 0;
  const hasSubtitle = subtitle.trim().length > 0;

  return (
    <div className="surface-panel p-6 md:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-4xl space-y-3">
          {label ? <p className="section-label">{label}</p> : null}
          {hasTitle || hasSubtitle ? (
            <div>
              {hasTitle ? <h1 className="page-title">{title}</h1> : null}
              {hasSubtitle ? <p className="page-subtitle mt-3">{subtitle}</p> : null}
            </div>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
      </div>
    </div>
  );
}

type StatCardProps = {
  label: string;
  value: string | number;
  hint: string;
  tone?: 'brand' | 'success' | 'warning' | 'neutral';
};

export function StatCard({
  label,
  value,
  hint,
  tone = 'brand'
}: StatCardProps) {
  const pillClass =
    tone === 'success'
      ? 'status-pill-success'
      : tone === 'warning'
        ? 'status-pill-warning'
        : tone === 'neutral'
          ? 'status-pill-neutral'
          : 'status-pill-brand';

  return (
    <article className="kpi-card">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
            {label}
          </p>
          <p className="mt-4 text-3xl font-semibold tracking-tight text-slate-900">
            {value}
          </p>
        </div>
        <span className={pillClass}>{tone}</span>
      </div>
      <p className="mt-4 text-sm leading-6 text-[color:var(--text-muted)]">{hint}</p>
    </article>
  );
}

type SectionCardProps = {
  label?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
};

export function SectionCard({
  label,
  title,
  description,
  actions,
  children
}: SectionCardProps) {
  return (
    <section className="surface-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl">
          {label ? <p className="section-label">{label}</p> : null}
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {title}
          </h2>
          {description ? (
            <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}

type SplitPanelProps = {
  main: ReactNode;
  aside: ReactNode;
};

export function SplitPanel({ main, aside }: SplitPanelProps) {
  return (
    <section className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_24rem]">
      <div>{main}</div>
      <aside className="space-y-6">{aside}</aside>
    </section>
  );
}

type InfoCardProps = {
  label: string;
  children: ReactNode;
};

export function InfoCard({ label, children }: InfoCardProps) {
  return (
    <div className="surface-card p-5">
      <p className="section-label">{label}</p>
      <div className="mt-4 text-sm leading-7 text-[color:var(--text-muted)]">
        {children}
      </div>
    </div>
  );
}

type FormLabelProps = {
  children: ReactNode;
  required?: boolean;
};

export function FormLabel({ children, required = false }: FormLabelProps) {
  return (
    <span className="inline-flex items-center gap-1">
      <span>{children}</span>
      {required ? <span className="text-[color:var(--danger)]">*</span> : null}
    </span>
  );
}
