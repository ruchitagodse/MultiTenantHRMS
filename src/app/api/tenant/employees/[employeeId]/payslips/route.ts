import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import { createEmployeePayslip, listEmployeePayslips } from '@/modules/employees';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';

type RouteParams = {
  params: Promise<{
    employeeId: string;
  }>;
};

const MAX_UPLOAD_SIZE_BYTES = 25 * 1024 * 1024;

const sanitizeFileName = (value: string) =>
  value
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .toLowerCase();

const readBoolean = (value: FormDataEntryValue | null, fallback: boolean) => {
  if (typeof value !== 'string') {
    return fallback;
  }

  if (value === 'true') {
    return true;
  }

  if (value === 'false') {
    return false;
  }

  return fallback;
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId } = await params;
    const payslips = await listEmployeePayslips(employeeId, tenant.tenantId, session);
    return NextResponse.json({ payslips });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId } = await params;
    const formData = await request.formData();
    const fileEntry = formData.get('file');

    if (!(fileEntry instanceof File)) {
      throw new ValidationError('Upload file is required');
    }

    if (fileEntry.size <= 0) {
      throw new ValidationError('Uploaded file is empty');
    }

    if (fileEntry.size > MAX_UPLOAD_SIZE_BYTES) {
      throw new ValidationError('File size exceeds 25 MB limit');
    }

    const originalName = fileEntry.name || 'payslip';
    const safeName = sanitizeFileName(originalName) || 'payslip';
    const storagePath = `tenants/${tenant.tenantId}/employees/${employeeId}/payslips/${String(Date.now())}-${safeName}`;
    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const bucket = getFirebaseAdminStorage().bucket();
    const storageFile = bucket.file(storagePath);

    await storageFile.save(buffer, {
      resumable: false,
      metadata: {
        contentType: fileEntry.type || 'application/octet-stream'
      }
    });

    const [fileUrl] = await storageFile.getSignedUrl({
      action: 'read',
      expires: '03-01-2500'
    });

    const payMonthValue = formData.get('payMonth');
    const payYearValue = formData.get('payYear');
    const titleValue = formData.get('title');
    const visibleToEmployee = readBoolean(formData.get('visibleToEmployee'), true);
    const title =
      typeof titleValue === 'string' && titleValue.trim().length > 0
        ? titleValue
        : originalName;
    const payMonth =
      typeof payMonthValue === 'string' ? Number(payMonthValue) : Number.NaN;
    const payYear =
      typeof payYearValue === 'string' ? Number(payYearValue) : Number.NaN;

    const payslip = await createEmployeePayslip(
      {
        tenantId: tenant.tenantId,
        employeeId,
        payMonth,
        payYear,
        title,
        fileName: originalName,
        fileUrl,
        visibleToEmployee
      },
      session
    );

    return NextResponse.json({ payslip });
  } catch (error) {
    return toErrorResponse(error);
  }
}
