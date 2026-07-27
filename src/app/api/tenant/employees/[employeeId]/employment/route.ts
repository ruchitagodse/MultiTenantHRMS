import { NextRequest } from 'next/server';
import {
  handleEmployeeTabGet,
  handleEmployeeTabPatch,
  type RouteParams
} from '@/app/api/tenant/employees/[employeeId]/tab-route-shared';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export function GET(request: NextRequest, routeParams: RouteParams) {
  return handleEmployeeTabGet(request, routeParams, 'employment');
}

export function PATCH(request: NextRequest, routeParams: RouteParams) {
  return handleEmployeeTabPatch(request, routeParams, 'employment');
}

