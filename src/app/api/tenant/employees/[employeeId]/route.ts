import { NextRequest } from 'next/server';
import {
  handleEmployeeTabGet,
  type RouteParams
} from '@/app/api/tenant/employees/[employeeId]/tab-route-shared';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export function GET(request: NextRequest, routeParams: RouteParams) {
  return handleEmployeeTabGet(request, routeParams, 'general');
}

export async function PATCH() {
  return toErrorResponse(
    new ValidationError(
      'Use a tab-specific employee endpoint such as /general, /personal, /health, or /employment'
    )
  );
}
