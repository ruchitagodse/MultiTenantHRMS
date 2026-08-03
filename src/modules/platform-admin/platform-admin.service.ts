import { z } from 'zod';
import type {
  MembershipRole,
  MembershipStatus,
  OnboardingInviteDeliveryStatus,
  TenantStatus
} from '@prisma/client';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';
import type { PlatformAdminSession } from '@/modules/auth-session/types';
import {
  writeMembershipAccessState,
  writeTenantAccessState
} from '@/modules/auth-session/session-access-state';
import { sendTenantOnboardingInviteEmail } from '@/modules/email/tenant-onboarding-email';
import { getEnv } from '@/shared/config/env';
import { deriveTenantOnboardingState } from '@/modules/tenant-onboarding';

const createTenantSchema = z.object({
  name: z.string().min(2).max(120),
  slug: z.string().min(2).max(63).regex(/^[a-z0-9-]+$/),
  subdomain: z.string().min(2).max(63).regex(/^[a-z0-9-]+$/),
  initialAdminName: z.string().trim().min(2).max(120),
  initialAdminEmail: z.string().email()
});

const updateTenantStatusSchema = z.object({
  tenantId: z.string().min(1),
  status: z.enum(['draft', 'active', 'suspended'])
});

const updateTenantSchema = z.object({
  tenantId: z.string().min(1),
  name: z.string().min(2).max(120),
  slug: z.string().min(2).max(63).regex(/^[a-z0-9-]+$/),
  subdomain: z.string().min(2).max(63).regex(/^[a-z0-9-]+$/),
  initialAdminName: z.string().trim().min(2).max(120),
  initialAdminEmail: z.string().email()
});

const assignInitialTenantAdminSchema = z.object({
  tenantId: z.string().min(1),
  email: z.string().email()
});

const listTenantsFilterSchema = z
  .object({
    status: z.enum(['draft', 'active', 'suspended']).optional(),
    search: z.string().min(1).optional()
  })
  .optional();

const normalizeKey = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');

const getTenantHostUrl = (subdomain: string) => {
  const { APP_URL } = getEnv();

  const appUrl = new URL(APP_URL);

  const protocol = appUrl.protocol;
  const hostname = appUrl.hostname;
  const port = appUrl.port ? `:${appUrl.port}` : "";

  // localhost handling
  if (hostname === "localhost") {
    return `${protocol}//${subdomain}.localhost${port}`;
  }

  // Split hostname parts
  const parts = hostname.split(".");

  // Remove existing subdomain if present
  const baseDomain =
    parts.length > 2 ? parts.slice(1).join(".") : hostname;

  return `${protocol}//${subdomain}.${baseDomain}${port}`;
};

const serializeTenantOnboarding = ({
  status,
  inviteDeliveryStatus,
  inviteClaimedAt,
  onboardingCompleted
}: {
  status: TenantStatus;
  inviteDeliveryStatus?: OnboardingInviteDeliveryStatus | null;
  inviteClaimedAt?: Date | null;
  onboardingCompleted?: boolean | null;
}) =>
  deriveTenantOnboardingState({
    tenantStatus: status,
    inviteDeliveryStatus,
    inviteClaimedAt,
    onboardingCompleted
  });

const logAuditEvent = (
  message: string,
  payload: Record<string, unknown>
) => {
  logger.info({
    service: 'platform-admin',
    auditEvent: true,
    message,
    ...payload
  });
};

const assertInitialAdminEmailIsUnique = async (
  email: string,
  options?: {
    excludeTenantId?: string;
  }
) => {
  const normalizedEmail = email.trim().toLowerCase();
  const existingInvite = await prisma.tenantOnboardingInvite.findFirst({
    where: {
      initialAdminEmail: normalizedEmail,
      tenantId: options?.excludeTenantId
        ? {
          not: options.excludeTenantId
        }
        : undefined
    },
    select: {
      tenantId: true
    }
  });

  if (existingInvite) {
    throw new ConflictError('Initial admin email is already used by another tenant');
  }
};

const deliverTenantOnboardingInvite = async (input: {
  tenantId: string;
  tenantName: string;
  tenantSubdomain: string;
  initialAdminEmail: string;
  initialAdminName: string | null;
}) => {
  const delivery = await sendTenantOnboardingInviteEmail({
    tenantId: input.tenantId,
    tenantName: input.tenantName,
    tenantHostUrl: getTenantHostUrl(input.tenantSubdomain),
    initialAdminEmail: input.initialAdminEmail,
    initialAdminName: input.initialAdminName
  });

  const updatedInvite = await prisma.tenantOnboardingInvite.update({
    where: {
      tenantId: input.tenantId
    },
    data: {
      deliveryStatus: delivery.status,
      emailSentAt: delivery.status === 'sent' ? new Date() : null,
      lastDeliveryError: delivery.errorMessage ?? null
    }
  });

  return { delivery, updatedInvite };
};

export const createTenant = async (
  input: z.input<typeof createTenantSchema>,
  ctx: PlatformAdminSession
) => {
  const parsedInput = createTenantSchema.parse({
    ...input,
    slug: normalizeKey(input.slug),
    subdomain: normalizeKey(input.subdomain)
  });
  await assertInitialAdminEmailIsUnique(parsedInput.initialAdminEmail);

  try {
    const { tenant, invite } = await prisma.$transaction(async (transaction) => {
      const createdTenant = await transaction.tenant.create({
        data: {
          name: input.name.trim(),
          slug: parsedInput.slug,
          subdomain: parsedInput.subdomain,
          status: 'draft'
        }
      });

      const createdInvite = await transaction.tenantOnboardingInvite.create({
        data: {
          tenantId: createdTenant.id,
          initialAdminName: parsedInput.initialAdminName.trim(),
          initialAdminEmail: parsedInput.initialAdminEmail.toLowerCase()
        }
      });

      return {
        tenant: createdTenant,
        invite: createdInvite
      };
    });

    const { updatedInvite } = await deliverTenantOnboardingInvite({
      tenantId: tenant.id,
      tenantName: tenant.name,
      tenantSubdomain: tenant.subdomain,
      initialAdminEmail: invite.initialAdminEmail,
      initialAdminName: invite.initialAdminName
    });

    logAuditEvent('Tenant created', {
      actorUserId: ctx.userId,
      tenantId: tenant.id,
      status: tenant.status,
      inviteDeliveryStatus: updatedInvite.deliveryStatus
    });

    return {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      subdomain: tenant.subdomain,
      status: tenant.status,
      createdAt: tenant.createdAt,
      onboardingStatus: serializeTenantOnboarding({
        status: tenant.status,
        inviteDeliveryStatus: updatedInvite.deliveryStatus,
        inviteClaimedAt: updatedInvite.claimedAt,
        onboardingCompleted: false
      }),
      invite: {
        initialAdminName: updatedInvite.initialAdminName,
        initialAdminEmail: updatedInvite.initialAdminEmail,
        deliveryStatus: updatedInvite.deliveryStatus,
        emailSentAt: updatedInvite.emailSentAt,
        lastDeliveryError: updatedInvite.lastDeliveryError
      }
    };
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      error.code === 'P2002'
    ) {
      throw new ConflictError('Tenant slug or subdomain already exists');
    }

    throw error;
  }
};

export const updateTenantStatus = async (
  input: z.input<typeof updateTenantStatusSchema>,
  ctx: PlatformAdminSession
) => {
  const parsedInput = updateTenantStatusSchema.parse(input);
  const tenant = await prisma.tenant.findUnique({
    where: {
      id: parsedInput.tenantId
    },
    include: {
      settings: true,
      onboardingInvite: true
    }
  });

  if (!tenant) {
    throw new NotFoundError('Tenant', parsedInput.tenantId);
  }

  if (
    parsedInput.status === 'active' &&
    !tenant.settings?.onboardingCompleted
  ) {
    throw new ValidationError(
      'Tenant can only be activated after required onboarding is completed'
    );
  }

  const updatedTenant = await prisma.tenant.update({
    where: {
      id: parsedInput.tenantId
    },
    data: {
      status: parsedInput.status
    }
  });

  await writeTenantAccessState({
    tenantId: updatedTenant.id,
    status: updatedTenant.status
  });

  logAuditEvent(
    parsedInput.status === 'active' ? 'Tenant activated' : 'Tenant status changed',
    {
      actorUserId: ctx.userId,
      tenantId: updatedTenant.id,
      status: updatedTenant.status
    }
  );

  return updatedTenant;
};

export const getTenantById = async (
  tenantId: string
) => {
  const tenant = await prisma.tenant.findUnique({
    where: {
      id: tenantId
    },
    include: {
      onboardingInvite: true,
      settings: true
    }
  });

  if (!tenant) {
    throw new NotFoundError('Tenant', tenantId);
  }

  return {
    id: tenant.id,
    name: tenant.name,
    slug: tenant.slug,
    subdomain: tenant.subdomain,
    status: tenant.status,
    createdAt: tenant.createdAt,
    onboardingStatus: serializeTenantOnboarding({
      status: tenant.status,
      inviteDeliveryStatus: tenant.onboardingInvite?.deliveryStatus,
      inviteClaimedAt: tenant.onboardingInvite?.claimedAt,
      onboardingCompleted: tenant.settings?.onboardingCompleted
    }),
    invite: tenant.onboardingInvite
      ? {
        initialAdminName: tenant.onboardingInvite.initialAdminName,
        initialAdminEmail: tenant.onboardingInvite.initialAdminEmail,
        deliveryStatus: tenant.onboardingInvite.deliveryStatus,
        emailSentAt: tenant.onboardingInvite.emailSentAt,
        lastDeliveryError: tenant.onboardingInvite.lastDeliveryError
      }
      : null
  };
};

export const updateTenant = async (
  input: z.input<typeof updateTenantSchema>,
  ctx: PlatformAdminSession
) => {
  const parsedInput = updateTenantSchema.parse({
    ...input,
    slug: normalizeKey(input.slug),
    subdomain: normalizeKey(input.subdomain)
  });
  await assertInitialAdminEmailIsUnique(parsedInput.initialAdminEmail, {
    excludeTenantId: parsedInput.tenantId
  });

  const existingTenant = await prisma.tenant.findUnique({
    where: {
      id: parsedInput.tenantId
    },
    include: {
      onboardingInvite: true,
      settings: true
    }
  });

  if (!existingTenant) {
    throw new NotFoundError('Tenant', parsedInput.tenantId);
  }

  try {
    const updated = await prisma.$transaction(async (transaction) => {
      const tenant = await transaction.tenant.update({
        where: {
          id: parsedInput.tenantId
        },
        data: {
          name: parsedInput.name.trim(),
          slug: parsedInput.slug,
          subdomain: parsedInput.subdomain
        }
      });

      const invite = existingTenant.onboardingInvite
        ? await transaction.tenantOnboardingInvite.update({
          where: {
            tenantId: parsedInput.tenantId
          },
          data: {
            initialAdminName: parsedInput.initialAdminName.trim(),
            initialAdminEmail: parsedInput.initialAdminEmail.toLowerCase()
          }
        })
        : await transaction.tenantOnboardingInvite.create({
          data: {
            tenantId: parsedInput.tenantId,
            initialAdminName: parsedInput.initialAdminName.trim(),
            initialAdminEmail: parsedInput.initialAdminEmail.toLowerCase()
          }
        });

      return { tenant, invite };
    });

    const shouldResendInvite =
      existingTenant.name !== updated.tenant.name ||
      existingTenant.subdomain !== updated.tenant.subdomain ||
      (existingTenant.onboardingInvite?.initialAdminEmail ?? '') !==
      updated.invite.initialAdminEmail ||
      (existingTenant.onboardingInvite?.initialAdminName ?? '') !==
      (updated.invite.initialAdminName ?? '');

    const invite = shouldResendInvite
      ? (
        await deliverTenantOnboardingInvite({
          tenantId: updated.tenant.id,
          tenantName: updated.tenant.name,
          tenantSubdomain: updated.tenant.subdomain,
          initialAdminEmail: updated.invite.initialAdminEmail,
          initialAdminName: updated.invite.initialAdminName
        })
      ).updatedInvite
      : updated.invite;

    logAuditEvent('Tenant updated', {
      actorUserId: ctx.userId,
      tenantId: updated.tenant.id,
      status: updated.tenant.status,
      inviteResent: shouldResendInvite
    });

    return {
      id: updated.tenant.id,
      name: updated.tenant.name,
      slug: updated.tenant.slug,
      subdomain: updated.tenant.subdomain,
      status: updated.tenant.status,
      createdAt: updated.tenant.createdAt,
      onboardingStatus: serializeTenantOnboarding({
        status: updated.tenant.status,
        inviteDeliveryStatus: invite.deliveryStatus,
        inviteClaimedAt: invite.claimedAt,
        onboardingCompleted: existingTenant.settings?.onboardingCompleted
      }),
      invite: {
        initialAdminName: invite.initialAdminName,
        initialAdminEmail: invite.initialAdminEmail,
        deliveryStatus: invite.deliveryStatus,
        emailSentAt: invite.emailSentAt,
        lastDeliveryError: invite.lastDeliveryError
      }
    };
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      error.code === 'P2002'
    ) {
      throw new ConflictError('Tenant slug or subdomain already exists');
    }

    throw error;
  }
};

export const resendTenantOnboardingInvite = async (
  tenantId: string,
  ctx: PlatformAdminSession
) => {
  const tenant = await prisma.tenant.findUnique({
    where: {
      id: tenantId
    },
    include: {
      onboardingInvite: true,
      settings: true
    }
  });

  if (!tenant) {
    throw new NotFoundError('Tenant', tenantId);
  }

  if (!tenant.onboardingInvite) {
    throw new ValidationError('No onboarding invite found for this tenant');
  }

  const { updatedInvite } = await deliverTenantOnboardingInvite({
    tenantId: tenant.id,
    tenantName: tenant.name,
    tenantSubdomain: tenant.subdomain,
    initialAdminEmail: tenant.onboardingInvite.initialAdminEmail,
    initialAdminName: tenant.onboardingInvite.initialAdminName
  });

  logAuditEvent('Tenant onboarding invite resent', {
    actorUserId: ctx.userId,
    tenantId: tenant.id,
    inviteDeliveryStatus: updatedInvite.deliveryStatus
  });

  return {
    tenantId: tenant.id,
    onboardingStatus: serializeTenantOnboarding({
      status: tenant.status,
      inviteDeliveryStatus: updatedInvite.deliveryStatus,
      inviteClaimedAt: updatedInvite.claimedAt,
      onboardingCompleted: tenant.settings?.onboardingCompleted
    }),
    invite: {
      initialAdminName: updatedInvite.initialAdminName,
      initialAdminEmail: updatedInvite.initialAdminEmail,
      deliveryStatus: updatedInvite.deliveryStatus,
      emailSentAt: updatedInvite.emailSentAt,
      lastDeliveryError: updatedInvite.lastDeliveryError
    }
  };
};

export const assignInitialTenantAdmin = async (
  input: z.input<typeof assignInitialTenantAdminSchema>,
  ctx: PlatformAdminSession
) => {
  const parsedInput = assignInitialTenantAdminSchema.parse(input);
  const tenant = await prisma.tenant.findUnique({
    where: {
      id: parsedInput.tenantId
    }
  });

  if (!tenant) {
    throw new NotFoundError('Tenant', parsedInput.tenantId);
  }

  const user = await prisma.user.findUnique({
    where: {
      email: parsedInput.email.toLowerCase()
    }
  });

  if (!user) {
    throw new ValidationError(
      'Initial tenant admin must already have a verified user identity'
    );
  }

  const existingMembership = await prisma.membership.findFirst({
    where: {
      tenantId: tenant.id,
      userId: user.id,
      archivedAt: null
    },
    select: {
      id: true
    }
  });

  const membership = existingMembership
    ? await prisma.membership.update({
        where: {
          id: existingMembership.id
        },
        data: {
          role: 'tenant_admin' satisfies MembershipRole,
          status: 'active' satisfies MembershipStatus,
          archivedAt: null
        }
      })
    : await prisma.membership.create({
        data: {
          tenantId: tenant.id,
          userId: user.id,
          role: 'tenant_admin' satisfies MembershipRole,
          status: 'active' satisfies MembershipStatus
        }
      });

  await Promise.all([
    writeMembershipAccessState({
      membershipId: membership.id,
      tenantId: membership.tenantId,
      role: membership.role,
      status: membership.status
    }),
    writeTenantAccessState({
      tenantId: tenant.id,
      status: tenant.status
    })
  ]);

  logAuditEvent('Initial tenant admin assigned', {
    actorUserId: ctx.userId,
    tenantId: tenant.id,
    targetUserId: user.id,
    membershipId: membership.id
  });

  return {
    tenant,
    user,
    membership
  };
};

export const getTenantOnboardingStatus = async (
  tenantId: string
) => {
  const tenant = await prisma.tenant.findUnique({
    where: {
      id: tenantId
    },
    include: {
      memberships: {
        where: {
          role: 'tenant_admin'
        },
        take: 1
      },
      settings: true,
      onboardingInvite: true
    }
  });

  if (!tenant) {
    throw new NotFoundError('Tenant', tenantId);
  }

  return {
    tenantId: tenant.id,
    tenantStatus: tenant.status,
    initialAdminAssigned: tenant.memberships.length > 0,
    onboardingStatus: serializeTenantOnboarding({
      status: tenant.status,
      inviteDeliveryStatus: tenant.onboardingInvite?.deliveryStatus,
      inviteClaimedAt: tenant.onboardingInvite?.claimedAt,
      onboardingCompleted: tenant.settings?.onboardingCompleted
    }),
    invite: tenant.onboardingInvite
      ? {
        initialAdminName: tenant.onboardingInvite.initialAdminName,
        initialAdminEmail: tenant.onboardingInvite.initialAdminEmail,
        deliveryStatus: tenant.onboardingInvite.deliveryStatus,
        emailSentAt: tenant.onboardingInvite.emailSentAt,
        lastDeliveryError: tenant.onboardingInvite.lastDeliveryError,
        claimedAt: tenant.onboardingInvite.claimedAt
      }
      : null
  };
};

export const listTenants = async (
  ctx: PlatformAdminSession,
  filters?: z.input<typeof listTenantsFilterSchema>
) => {
  const parsedFilters = listTenantsFilterSchema.parse(filters);
  const tenants = await prisma.tenant.findMany({
    where: {
      status: parsedFilters?.status,
      OR: parsedFilters?.search
        ? [
          {
            name: {
              contains: parsedFilters.search,
              mode: 'insensitive'
            }
          },
          {
            slug: {
              contains: normalizeKey(parsedFilters.search),
              mode: 'insensitive'
            }
          },
          {
            subdomain: {
              contains: normalizeKey(parsedFilters.search),
              mode: 'insensitive'
            }
          }
        ]
        : undefined
    },
    include: {
      memberships: {
        where: {
          role: 'tenant_admin'
        },
        take: 1
      },
      settings: true,
      onboardingInvite: true
    },
    orderBy: {
      createdAt: 'desc'
    }
  });

  logger.debug({
    service: 'platform-admin',
    message: 'Tenant list retrieved',
    actorUserId: ctx.userId,
    count: tenants.length
  });

  return tenants.map((tenant) => ({
    id: tenant.id,
    name: tenant.name,
    slug: tenant.slug,
    subdomain: tenant.subdomain,
    status: tenant.status,
    createdAt: tenant.createdAt,
    onboardingStatus: serializeTenantOnboarding({
      status: tenant.status,
      inviteDeliveryStatus: tenant.onboardingInvite?.deliveryStatus,
      inviteClaimedAt: tenant.onboardingInvite?.claimedAt,
      onboardingCompleted: tenant.settings?.onboardingCompleted
    }),
    invite: tenant.onboardingInvite
      ? {
        initialAdminName: tenant.onboardingInvite.initialAdminName,
        initialAdminEmail: tenant.onboardingInvite.initialAdminEmail,
        deliveryStatus: tenant.onboardingInvite.deliveryStatus,
        emailSentAt: tenant.onboardingInvite.emailSentAt,
        lastDeliveryError: tenant.onboardingInvite.lastDeliveryError
      }
      : null
  }));
};

export const platformAdminUtils = {
  normalizeKey,
  serializeTenantOnboarding
};
