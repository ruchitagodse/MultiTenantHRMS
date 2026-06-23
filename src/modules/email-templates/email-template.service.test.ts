/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-redundant-type-constituents */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const prisma = {
    emailTemplate: {
      findMany: vi.fn<() => Promise<unknown[]>>(),
      create: vi.fn<() => Promise<unknown>>(),
      findFirst: vi.fn<() => Promise<unknown | null>>(),
      update: vi.fn<() => Promise<unknown>>()
    }
  };

  return {
    prisma
  };
});

vi.mock('@/shared/db/prisma', () => ({
  prisma: mocks.prisma
}));

import {
  listTenantEmailTemplates,
  resolveEmailTemplate
} from '@/modules/email-templates';

const emailTemplateRepo = mocks.prisma.emailTemplate;

const tenantAdminSession = {
  scope: 'tenant' as const,
  userId: 'user_1',
  tenantId: 'tenant_1',
  membershipId: 'membership_1',
  role: 'tenant_admin' as const,
  email: 'admin@example.com',
  displayName: 'Admin User',
  tenantStatus: 'active' as const,
  onboardingCompleted: true,
  onboardingState: 'active' as const,
  onboardingAccessAllowed: true
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('email template service', () => {
  it('seeds the asset management template variants', async () => {
    emailTemplateRepo.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: 'template_1',
          tenantId: 'tenant_1',
          category: 'asset_management',
          variant: 'allocated',
          subject: 'Allocated subject',
          bodyHtml: '<p>Allocated body</p>',
          isActive: true,
          updatedAt: new Date('2026-06-18T00:00:00.000Z')
        },
        {
          id: 'template_2',
          tenantId: 'tenant_1',
          category: 'asset_management',
          variant: 'replaced',
          subject: 'Replaced subject',
          bodyHtml: '<p>Replaced body</p>',
          isActive: true,
          updatedAt: new Date('2026-06-18T00:00:00.000Z')
        },
        {
          id: 'template_3',
          tenantId: 'tenant_1',
          category: 'asset_management',
          variant: 'returned',
          subject: 'Returned subject',
          bodyHtml: '<p>Returned body</p>',
          isActive: true,
          updatedAt: new Date('2026-06-18T00:00:00.000Z')
        }
      ] as never);
    emailTemplateRepo.create.mockResolvedValue({
      id: 'created_template',
      tenantId: 'tenant_1',
      category: 'asset_management',
      variant: 'allocated',
      subject: 'Asset lifecycle update',
      bodyHtml: '<p>Hello {{employee_name}}</p>',
      isActive: true,
      updatedAt: new Date('2026-06-18T00:00:00.000Z')
    } as never);

    const response = await listTenantEmailTemplates(
      {
        tenantId: 'tenant_1',
        category: 'asset_management' as never
      },
      tenantAdminSession
    );

    expect(response.category).toBe('asset_management');
    expect(response.templates).toHaveLength(3);
    expect(emailTemplateRepo.create).toHaveBeenCalledTimes(3);
    expect(emailTemplateRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          category: 'asset_management',
          variant: 'allocated'
        })
      })
    );
  });

  it('resolves the allocated asset lifecycle template', async () => {
    emailTemplateRepo.findFirst.mockResolvedValue({
      id: 'template_1',
      tenantId: 'tenant_1',
      category: 'asset_management',
      variant: 'allocated',
      subject: 'Allocated subject',
      bodyHtml: '<p>Allocated body</p>',
      isActive: true,
      updatedAt: new Date('2026-06-18T00:00:00.000Z')
    });

    const template = await resolveEmailTemplate(
      'tenant_1',
      'asset_management' as never,
      'allocated' as never
    );

    expect(template).toEqual({
      subject: 'Allocated subject',
      bodyHtml: '<p>Allocated body</p>'
    });
  });

  it('resolves the replaced asset lifecycle template', async () => {
    emailTemplateRepo.findFirst.mockResolvedValue({
      id: 'template_1',
      tenantId: 'tenant_1',
      category: 'asset_management',
      variant: 'replaced',
      subject: 'Replaced subject',
      bodyHtml: '<p>Replaced body</p>',
      isActive: true,
      updatedAt: new Date('2026-06-18T00:00:00.000Z')
    });

    const template = await resolveEmailTemplate(
      'tenant_1',
      'asset_management' as never,
      'replaced' as never
    );

    expect(template).toEqual({
      subject: 'Replaced subject',
      bodyHtml: '<p>Replaced body</p>'
    });
  });

  it('resolves the returned asset lifecycle template', async () => {
    emailTemplateRepo.findFirst.mockResolvedValue({
      id: 'template_1',
      tenantId: 'tenant_1',
      category: 'asset_management',
      variant: 'returned',
      subject: 'Returned subject',
      bodyHtml: '<p>Returned body</p>',
      isActive: true,
      updatedAt: new Date('2026-06-18T00:00:00.000Z')
    });

    const template = await resolveEmailTemplate(
      'tenant_1',
      'asset_management' as never,
      'returned' as never
    );

    expect(template).toEqual({
      subject: 'Returned subject',
      bodyHtml: '<p>Returned body</p>'
    });
  });
});
