import { ModulePlaceholder } from '@/components/ui/module-placeholder';

export default function TenantDocumentsPage() {
  return (
    <ModulePlaceholder
      label="Documents"
      title="Document management"
      subtitle="The workspace route is ready for employee and tenant document flows as soon as that module is pulled into implementation."
      nextStep="Use the employee foundation and tenant branding patterns already established when document management is implemented."
      primaryHref="/app/settings/organization"
      primaryLabel="Review organization settings"
    />
  );
}
