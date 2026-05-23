import { HelpdeskWorkspace } from '@/components/helpdesk/helpdesk-workspace';

export default function EssHelpdeskPage() {
  return (
    <HelpdeskWorkspace
      mode="employee"
      title="My Helpdesk Tickets"
      description="Create and track your own support tickets, add replies, upload attachments, and close resolved requests."
    />
  );
}
