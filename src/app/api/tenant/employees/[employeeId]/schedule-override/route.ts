import { NextRequest } from 'next/server';
import {
  handleEmployeeTabGet,
  type RouteParams
} from '@/app/api/tenant/employees/[employeeId]/tab-route-shared';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export function GET(request: NextRequest, routeParams: RouteParams) {
  return handleEmployeeTabGet(request, routeParams, 'scheduleOverride');
}
