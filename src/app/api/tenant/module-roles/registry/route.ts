import { NextResponse } from 'next/server';
import { listModuleRoleRegistry } from '@/modules/module-access';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET() {
  try {
    return NextResponse.json(listModuleRoleRegistry());
  } catch (error) {
    return toErrorResponse(error);
  }
}
