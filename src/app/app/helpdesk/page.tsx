import { HelpdeskWorkspace } from '@/components/helpdesk/helpdesk-workspace';

export default function TenantHelpdeskPage() {
  return (
    <HelpdeskWorkspace
      mode="tenant_admin"
      title="Helpdesk Queue"
      description="Review and manage all tenant helpdesk tickets, including replies, statuses, priorities, and activity timeline."
    />
  );
}
