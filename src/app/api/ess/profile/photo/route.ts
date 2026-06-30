import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  removeOwnEmployeeProfilePhoto,
  uploadOwnEmployeeProfilePhoto
} from '@/modules/employees';
import { toErrorResponse } from '@/shared/http/error-response';

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: { message: 'Profile photo file is required' } },
        { status: 400 }
      );
    }

    const employee = await uploadOwnEmployeeProfilePhoto(file, session);
    return NextResponse.json({ employee });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const employee = await removeOwnEmployeeProfilePhoto(session);
    return NextResponse.json({ employee });
  } catch (error) {
    return toErrorResponse(error);
  }
}
