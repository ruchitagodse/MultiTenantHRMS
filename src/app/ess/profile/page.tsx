import { ModulePlaceholder } from '@/components/ui/module-placeholder';

export default function EssProfilePage() {
  return (
    <ModulePlaceholder
      label="My profile"
      title="Employee profile self service"
      subtitle="ESS-safe profile review and updates will live here without exposing the full tenant-admin employee editor."
      nextStep="Build employee-safe profile sections after attendance and leave entry are stable."
      primaryHref="/ess"
      primaryLabel="Back to home"
    />
  );
}
