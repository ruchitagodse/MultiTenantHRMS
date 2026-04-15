import { InfoCard, SplitPanel } from '@/components/ui/workspace-primitives';

type SettingsPlaceholderProps = {
  moduleLabel: string;
  title: string;
  description: string;
  nextStep: string;
};

export function SettingsPlaceholder({
  moduleLabel,
  title,
  description,
  nextStep
}: SettingsPlaceholderProps) {
  return (
    <SplitPanel
      main={
        <section className="surface-card p-6">
          <p className="section-label">{moduleLabel}</p>
          <h3 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{title}</h3>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-[color:var(--text-muted)]">
            {description}
          </p>

          <div className="mt-6 surface-muted p-5">
            <p className="text-sm font-semibold text-slate-900">Next step</p>
            <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">{nextStep}</p>
          </div>
        </section>
      }
      aside={
        <InfoCard label="Workspace note">
          <ul className="space-y-2 pl-4">
            <li>This route is intentionally scaffolded before the module is implemented.</li>
            <li>The settings workspace is visible now, but module ownership remains separate.</li>
            <li>SSOT for this area should be locked before feature code starts.</li>
          </ul>
        </InfoCard>
      }
    />
  );
}
