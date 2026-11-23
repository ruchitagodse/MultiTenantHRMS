import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  listTenantEmailTemplates,
  updateTenantEmailTemplate
} from '@/modules/email-templates';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type UpdateTemplateBody = {
  category?: 'tenant_onboarding' | 'employee' | 'leave_management' | 'helpdesk' | 'asset_management' | 'attendance';
  variant?:
    | 'manager'
    | 'hr'
    | 'employee'
    | 'cancelled'
    | 'ticket_created'
    | 'ticket_reply_added'
    | 'ticket_status_changed'
    | 'ticket_priority_changed'
    | 'ticket_closed'
    | 'allocated'
    | 'replaced'
    | 'returned'
    | null;
  subject?: string;
  bodyHtml?: string;
  isActive?: boolean;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const category = (request.nextUrl.searchParams.get('category') ?? '') as
      | 'tenant_onboarding'
      | 'employee'
      | 'leave_management'
      | 'helpdesk'
      | 'asset_management'
      | 'attendance';

    const payload = await listTenantEmailTemplates(
      {
        tenantId: tenant.tenantId,
        category
      },
      session
    );

    return NextResponse.json(payload);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as UpdateTemplateBody;
    const payload = await updateTenantEmailTemplate(
      {
        tenantId: tenant.tenantId,
        category: body.category ?? 'tenant_onboarding',
        variant: body.variant ?? null,
        subject: body.subject ?? '',
        bodyHtml: body.bodyHtml ?? '',
        isActive: body.isActive ?? true
      },
      session
    );

    return NextResponse.json(payload);
  } catch (error) {
    return toErrorResponse(error);
  }
}
