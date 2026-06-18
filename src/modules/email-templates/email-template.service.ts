import {
  EmailTemplateCategory,
  EmailTemplateVariant
} from '@prisma/client';
import { z } from 'zod';
import type { PlatformAdminSession, TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { ForbiddenError, NotFoundError, ValidationError } from '@/shared/errors';

type TemplateContext = TenantScopedSession | PlatformAdminSession;

type TemplateCategoryKey =
  | 'tenant_onboarding'
  | 'employee'
  | 'leave_management'
  | 'helpdesk'
  | 'asset_management';
type TemplateVariantKey =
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
  | 'returned';

const CATEGORY_VARIANTS: Record<TemplateCategoryKey, TemplateVariantKey[]> = {
  tenant_onboarding: [],
  employee: [],
  leave_management: ['manager', 'hr', 'employee', 'cancelled'],
  helpdesk: [
    'ticket_created',
    'ticket_reply_added',
    'ticket_status_changed',
    'ticket_priority_changed',
    'ticket_closed'
  ],
  asset_management: ['allocated', 'replaced', 'returned']
};

const DEFAULT_TEMPLATE_SUBJECT: Record<TemplateCategoryKey, string> = {
  tenant_onboarding: 'Welcome to {{tenant_name}}',
  employee: 'Employee update',
  leave_management: 'Leave request update',
  helpdesk: 'Helpdesk ticket update',
  asset_management: 'Asset lifecycle update'
};

const DEFAULT_TEMPLATE_BODY: Record<TemplateCategoryKey, string> = {
  tenant_onboarding:
    '<p>Hello,</p><p>Your workspace for <strong>{{tenant_name}}</strong> is ready.</p><p>{{body}}</p>',
  employee: '<p>Hello,</p><p>{{body}}</p>',
  leave_management: '<p>Hello,</p><p>{{body}}</p>',
  helpdesk: '<p>Hello {{recipient_name}},</p><p>{{body}}</p>',
  asset_management:
    '<p>Hello {{employee_name}},</p><p>{{lifecycle_copy}}</p><p><strong>Asset:</strong> {{asset_name}} ({{asset_code}})</p><p><a href="{{action_url}}">View your assets</a></p>'
};

const templateCategorySchema = z.enum([
  'tenant_onboarding',
  'employee',
  'leave_management',
  'helpdesk',
  'asset_management'
]);

const templateVariantSchema = z.enum([
  'manager',
  'hr',
  'employee',
  'cancelled',
  'ticket_created',
  'ticket_reply_added',
  'ticket_status_changed',
  'ticket_priority_changed',
  'ticket_closed',
  'allocated',
  'replaced',
  'returned'
]);

const listTemplatesSchema = z.object({
  tenantId: z.string().min(1),
  category: templateCategorySchema
});

const updateTemplateSchema = z.object({
  tenantId: z.string().min(1),
  category: templateCategorySchema,
  variant: templateVariantSchema.optional().nullable(),
  subject: z.string().trim().min(1).max(200),
  bodyHtml: z.string().trim().min(1),
  isActive: z.boolean().default(true)
});

const ensureTenantAdminSession = (ctx: TemplateContext) => {
  if (ctx.scope !== 'tenant' || ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for email templates');
  }

  return ctx;
};

const ensureTenantScope = (tenantId: string, ctx: TemplateContext) => {
  if (ctx.scope !== 'tenant' || ctx.tenantId !== tenantId) {
    throw new NotFoundError('Email template');
  }
};

const getExpectedVariants = (category: TemplateCategoryKey) => CATEGORY_VARIANTS[category];

const seedCategoryTemplates = async (tenantId: string, category: TemplateCategoryKey) => {
  const expectedVariants = getExpectedVariants(category);
  const existingTemplates = await prisma.emailTemplate.findMany({
    where: {
      tenantId,
      category
    }
  });

  if (expectedVariants.length === 0) {
    if (existingTemplates.length === 0) {
      await prisma.emailTemplate.create({
        data: {
          tenantId,
          category,
          variant: null,
          subject: DEFAULT_TEMPLATE_SUBJECT[category],
          bodyHtml: DEFAULT_TEMPLATE_BODY[category],
          isActive: true
        }
      });
    }
    return;
  }

  const existingVariants = new Set(existingTemplates.map((template) => template.variant).filter(Boolean));

  for (const variant of expectedVariants) {
    if (!existingVariants.has(variant)) {
      await prisma.emailTemplate.create({
        data: {
          tenantId,
          category,
          variant,
          subject: DEFAULT_TEMPLATE_SUBJECT[category],
          bodyHtml: DEFAULT_TEMPLATE_BODY[category],
          isActive: true
        }
      });
    }
  }
};

const normalizeTemplate = (template: {
  id: string;
  category: EmailTemplateCategory;
  variant: EmailTemplateVariant | null;
  subject: string;
  bodyHtml: string;
  isActive: boolean;
  updatedAt: Date;
}) => ({
  id: template.id,
  category: template.category,
  variant: template.variant,
  subject: template.subject,
  bodyHtml: template.bodyHtml,
  isActive: template.isActive,
  updatedAt: template.updatedAt.toISOString()
});

export const listTenantEmailTemplates = async (
  input: z.input<typeof listTemplatesSchema>,
  ctx: TemplateContext
) => {
  const session = ensureTenantAdminSession(ctx);
  const parsedInput = listTemplatesSchema.parse(input);
  ensureTenantScope(parsedInput.tenantId, session);

  await seedCategoryTemplates(parsedInput.tenantId, parsedInput.category);

  const templates = await prisma.emailTemplate.findMany({
    where: {
      tenantId: parsedInput.tenantId,
      category: parsedInput.category
    },
    orderBy: [{ variant: 'asc' }, { createdAt: 'asc' }]
  });

  return {
    category: parsedInput.category,
    templates: templates.map(normalizeTemplate)
  };
};

export const updateTenantEmailTemplate = async (
  input: z.input<typeof updateTemplateSchema>,
  ctx: TemplateContext
) => {
  const session = ensureTenantAdminSession(ctx);
  const parsedInput = updateTemplateSchema.parse(input);
  ensureTenantScope(parsedInput.tenantId, session);

  const expectedVariants = getExpectedVariants(parsedInput.category);
  if (expectedVariants.length === 0 && parsedInput.variant !== null) {
    throw new ValidationError('This template category does not support variants');
  }

  if (expectedVariants.length > 0 && (!parsedInput.variant || !expectedVariants.includes(parsedInput.variant))) {
    throw new ValidationError('Select a valid template variant for this category');
  }

  const existing = await prisma.emailTemplate.findFirst({
    where: {
      tenantId: parsedInput.tenantId,
      category: parsedInput.category,
      variant: parsedInput.variant ?? null
    },
    select: {
      id: true
    }
  });

  const template = existing
    ? await prisma.emailTemplate.update({
        where: {
          id: existing.id
        },
        data: {
          subject: parsedInput.subject,
          bodyHtml: parsedInput.bodyHtml,
          isActive: parsedInput.isActive,
          updatedByMembershipId: session.membershipId
        }
      })
    : await prisma.emailTemplate.create({
        data: {
          tenantId: parsedInput.tenantId,
          category: parsedInput.category,
          variant: parsedInput.variant ?? null,
          subject: parsedInput.subject,
          bodyHtml: parsedInput.bodyHtml,
          isActive: parsedInput.isActive,
          updatedByMembershipId: session.membershipId
        }
      });

  return {
    template: normalizeTemplate(template)
  };
};

export const resolveEmailTemplate = async (
  tenantId: string,
  category: EmailTemplateCategory,
  variant?: EmailTemplateVariant | null
) => {
  const template = await prisma.emailTemplate.findFirst({
    where: {
      tenantId,
      category,
      variant: variant ?? null,
      isActive: true
    }
  });

  if (!template) {
    return null;
  }

  return {
    subject: template.subject,
    bodyHtml: template.bodyHtml
  };
};
