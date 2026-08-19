import { redirect } from 'next/navigation';

export default function NewWorkspaceClientPage() {
  redirect('/app/workspaces/clients?drawer=add');
}
