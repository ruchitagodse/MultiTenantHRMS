import { ModulePlaceholder } from '@/components/ui/module-placeholder';

export default function TenantAttendancePage() {
  return (
    <ModulePlaceholder
      label="Attendance"
      title="Attendance operations"
      subtitle="Attendance will be implemented on top of the employee and timezone foundations already in place."
      nextStep="Use the new employee and department structure as the base for explicit attendance login, logout, and reporting."
      primaryHref="/app/employees"
      primaryLabel="Review employees"
    />
  );
}
