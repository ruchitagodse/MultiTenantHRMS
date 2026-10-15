import { BirthdayManager } from '@/components/tenant/birthday-manager';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import {
  listTenantBirthdays
} from '@/modules/birthdays';
import { getEmployeeEditorOptions } from '@/modules/employees';

export default async function TenantEmployeeBirthdaysPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const [birthdays, options] = await Promise.all([
    listTenantBirthdays(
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
      filters={{
        departments: options.departments
          .filter((department) => department.status === 'active')
          .map((department) => ({
          id: department.id,
          name: department.name
          })),
        offices: options.offices
          .filter((office) => office.status === 'active')
          .map((office) => office.name)
          .filter((office, index, offices) => office && offices.indexOf(office) === index),
        officeOptions: options.offices
          .filter((office) => office.status === 'active')
          .map((office) => ({ id: office.id, name: office.name })),
        jobTitles: options.jobTitles
          .map((jobTitle) => jobTitle.title)
          .filter((jobTitle, index, jobTitles) => jobTitle && jobTitles.indexOf(jobTitle) === index)
      }}
    />
  );
}
