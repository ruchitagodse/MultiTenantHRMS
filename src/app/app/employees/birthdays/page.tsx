import { BirthdayManager } from '@/components/tenant/birthday-manager';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import {
  listTenantBirthdays,
  listTenantCelebrationReadiness
} from '@/modules/birthdays';
import { getEmployeeEditorOptions } from '@/modules/employees';

export default async function TenantEmployeeBirthdaysPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const [birthdays, readiness, options] = await Promise.all([
    listTenantBirthdays(
      {
        tenantId: session.tenantId
      },
      session
    ),
    listTenantCelebrationReadiness(
      {
        tenantId: session.tenantId
      },
      session
    ),
    getEmployeeEditorOptions(session.tenantId, session)
  ]);

  return (
    <BirthdayManager
      initialData={birthdays}
      initialReadiness={readiness}
      filters={{
        departments: options.departments.map((department) => ({
          id: department.id,
          name: department.name
        })),
        offices: options.offices
          .map((office) => office.name)
          .filter((office, index, offices) => office && offices.indexOf(office) === index),
        jobTitles: options.jobTitles
          .map((jobTitle) => jobTitle.title)
          .filter((jobTitle, index, jobTitles) => jobTitle && jobTitles.indexOf(jobTitle) === index)
      }}
    />
  );
}
