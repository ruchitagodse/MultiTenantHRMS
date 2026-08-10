import { ExitCaseDetailWorkspace } from "@/components/tenant/exit-case-detail-workspace";
import { assertTenantSession } from "@/modules/auth-session";
import { getCurrentServerSession } from "@/modules/auth-session/request";
import { getExitCaseById } from "@/modules/exit-cases";
import { prisma } from "@/shared/db/prisma";
import { NotFoundError } from "@/shared/errors";
import { notFound } from "next/navigation";

export default async function ExitCaseDetailPage({
  params,
}: {
  params: Promise<{ exitCaseId: string }>;
}) {
  const session = assertTenantSession(await getCurrentServerSession());
  const exitCaseId = (await params).exitCaseId;
  let exitCase;
  try {
    exitCase = await getExitCaseById(exitCaseId, session.tenantId, session);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  const owners = await prisma.membership.findMany({
    where: {
      tenantId: session.tenantId,
      role: "tenant_admin",
      status: "active",
      archivedAt: null,
    },
    select: {
      id: true,
      user: { select: { displayName: true, email: true } },
    },
    orderBy: { user: { displayName: "asc" } },
  });
  return (
    <ExitCaseDetailWorkspace
      initialCase={JSON.parse(JSON.stringify(exitCase))}
      owners={owners.map((owner) => ({
        id: owner.id,
        label: owner.user.displayName || owner.user.email,
      }))}
    />
  );
}
