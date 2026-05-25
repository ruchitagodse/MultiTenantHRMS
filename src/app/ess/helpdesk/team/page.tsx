import { HelpdeskWorkspace } from '@/components/helpdesk/helpdesk-workspace';

export default function EssManagerHelpdeskPage() {
  return (
    <HelpdeskWorkspace
      mode="manager"
      title="Team Helpdesk Tickets"
      description="View and reply to tickets raised by your direct reports, with latest updates and activity history."
    />
  );
}
