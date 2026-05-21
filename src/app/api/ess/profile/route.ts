import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getEssProfileData, updateEssProfile } from '@/modules/ess-portal';
import { toErrorResponse } from '@/shared/http/error-response';

const updateEssProfileSchema = z.object({
  phone: z.string().trim().max(32).optional().nullable(),
  address: z.string().trim().max(240).optional().nullable()
});

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const data = await getEssProfileData(session);
    return NextResponse.json(data);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const payload = updateEssProfileSchema.parse(await request.json());
    const data = await updateEssProfile(payload, session);
    return NextResponse.json(data);
  } catch (error) {
    return toErrorResponse(error);
  }
}
