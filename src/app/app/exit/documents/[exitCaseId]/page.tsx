import { ExitDocumentsWorkspace } from '@/components/tenant/exit-documents-workspace';
export default async function ExitDocumentsPage({ params }: { params: Promise<{ exitCaseId: string }> }) { return <ExitDocumentsWorkspace exitCaseId={(await params).exitCaseId} />; }
