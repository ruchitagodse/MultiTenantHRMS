import Link from 'next/link';
import { InfoCard, PageHeader, SplitPanel } from '@/components/ui/workspace-primitives';

type ModulePlaceholderProps = {
  label: string;
  title: string;
  subtitle: string;
  nextStep: string;
  primaryHref?: string;
  primaryLabel?: string;
};

export function ModulePlaceholder({
  label,
  title,
  subtitle,
  nextStep,
  primaryHref,
  primaryLabel
}: ModulePlaceholderProps) {
  return (
    <div className="space-y-6">
      <PageHeader
        label={label}
        title={title}
        subtitle={subtitle}
        actions={
          primaryHref && primaryLabel ? (
            <Link href={primaryHref} className="btn-primary no-underline">
              {primaryLabel}
            </Link>
          ) : undefined
        }
      />

      <SplitPanel
        main={
          <section className="surface-card p-6">
            <p className="section-label">Module status</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
              This area is staged next in the build sequence
            </h2>
            <p className="mt-3 max-w-3xl text-sm leading-7 text-[color:var(--text-muted)]">
              The new shell and navigation are live, and this route is ready to receive its dedicated module implementation when we move into the next delivery slice.
            </p>
            <div className="mt-6 surface-muted p-5">
              <p className="text-sm font-semibold text-slate-900">Recommended next step</p>
              <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">
                {nextStep}
              </p>
            </div>
          </section>
        }
        aside={
          <InfoCard label="Why it exists now">
            <ul className="space-y-3 pl-4">
              <li>The navigation model stays complete and testable as the shell evolves.</li>
              <li>Users can see the product structure before each module is fully built.</li>
              <li>This route is already aligned to the new page and shell system.</li>
            </ul>
          </InfoCard>
        }
      />
    </div>
  );
}
