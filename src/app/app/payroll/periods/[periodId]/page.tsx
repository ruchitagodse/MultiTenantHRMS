import { PayrollPeriodDetailWorkspace } from '@/components/tenant/payroll-period-detail-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getPayrollPeriodDetail } from '@/modules/payroll-management';
import { prisma } from '@/shared/db/prisma';

type PayrollPeriodDetailPageProps = {
  params: Promise<{
    periodId: string;
  }>;
};

export default async function PayrollPeriodDetailPage({ params }: PayrollPeriodDetailPageProps) {
  const session = assertTenantSession(await getCurrentServerSession());
  const { periodId } = await params;
  const [initialData, employeeOptions] = await Promise.all([
    getPayrollPeriodDetail(periodId, session),
    prisma.employee.findMany({
      where: {
        tenantId: session.tenantId,
        employmentStatus: {
          not: 'terminated'
        }
      },
      select: {
        id: true,
        displayName: true
      },
      orderBy: {
        displayName: 'asc'
      }
    })
  ]);

  return (
    <PayrollPeriodDetailWorkspace
      periodId={periodId}
      initialData={initialData}
      employeeOptions={employeeOptions}
    />
  );
}
