import { cookies } from 'next/headers';
import { cache } from 'react';
import { getFirebaseAdminAuth } from '@/modules/auth-session/firebase-admin';
import {
  buildClearedSessionCookie,
  buildSessionCookie,
  getSessionCookieName,
  parseSessionCookie
} from '@/modules/auth-session/session-cookie';
import type {
  AppSession,
  CreateSessionFromIdentityInput,
  IdentityProvider,
  VerifiedIdentity
} from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { ForbiddenError, UnauthorizedError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';
import { deriveTenantOnboardingState } from '@/modules/tenant-onboarding';

const normalizeProvider = (provider?: string): IdentityProvider => {
  if (provider === 'google.com' || provider === 'microsoft.com') {
    return provider;
  }

  if (provider === 'password') {
    return 'password';
  }

  return 'unknown';
};

const resolveProvider = (signInProvider?: string): IdentityProvider =>
  normalizeProvider(signInProvider);

const getProviderFromClaims = (
  firebase: { sign_in_provider?: string } | undefined
) => resolveProvider(firebase?.sign_in_provider);

const normalizeEmail = (email: string) => email.trim().toLowerCase();

function assertTenantScopeAllowed(
  role: string
): asserts role is 'tenant_admin' | 'employee' {
  if (role !== 'tenant_admin' && role !== 'employee') {
    throw new ForbiddenError('Unsupported tenant role');
  }
}

const findOrCreateUserFromIdentity = async (identity: VerifiedIdentity) => {
  const normalizedEmail = normalizeEmail(identity.email);

  const userByFirebaseUid = await prisma.user.findUnique({
    where: {
      firebaseUid: identity.firebaseUid
    }
  });

  if (userByFirebaseUid) {
    if (
      userByFirebaseUid.email !== normalizedEmail ||
      userByFirebaseUid.displayName !== identity.displayName
    ) {
      return prisma.user.update({
        where: {
          id: userByFirebaseUid.id
        },
        data: {
          email: normalizedEmail,
          displayName: identity.displayName
        }
      });
    }

    return userByFirebaseUid;
  }

  const userByEmail = await prisma.user.findFirst({
    where: {
      email: {
        equals: normalizedEmail,
        mode: 'insensitive'
      }
    }
  });

  if (userByEmail && userByEmail.firebaseUid !== identity.firebaseUid) {
    throw new ForbiddenError(
      'This email is already linked to another sign-in method. Sign in with email/password and complete provider linking first.'
    );
  }

  if (userByEmail) {
    if (
      userByEmail.email !== normalizedEmail ||
      userByEmail.displayName !== identity.displayName
    ) {
      return prisma.user.update({
        where: {
          id: userByEmail.id
        },
        data: {
          email: normalizedEmail,
          displayName: identity.displayName
        }
      });
    }

    return userByEmail;
  }

  return prisma.user.create({
    data: {
      firebaseUid: identity.firebaseUid,
      email: normalizedEmail,
      displayName: identity.displayName
    }
  });
};

const isProviderAllowedForEmployee = (
  employee: {
    allowPasswordLogin: boolean;
    allowGoogleLogin: boolean;
    allowMicrosoftLogin: boolean;
  },
  provider: IdentityProvider
) => {
  if (provider === 'password') {
    return employee.allowPasswordLogin;
  }

  if (provider === 'google.com') {
    return employee.allowGoogleLogin;
  }

  if (provider === 'microsoft.com') {
    return employee.allowMicrosoftLogin;
  }

  return false;
};

const findEmployeeAccessByEmail = async (tenantId: string, email: string) =>
  prisma.employee.findFirst({
    where: {
      tenantId,
      email: {
        equals: email,
        mode: 'insensitive'
      }
    },
    select: {
      id: true,
      membershipId: true,
      accessRole: true,
      employmentStatus: true,
      allowPasswordLogin: true,
      allowGoogleLogin: true,
      allowMicrosoftLogin: true
    }
  });

const activateApprovedEmployeeMembership = async ({
  tenantId,
  userId,
  employeeId,
  currentMembershipId,
  accessRole
}: {
  tenantId: string;
  userId: string;
  employeeId: string;
  currentMembershipId: string | null;
  accessRole: 'tenant_admin' | 'employee';
}) => {
  if (currentMembershipId) {
    const existingMembership = await prisma.membership.findUnique({
      where: {
        id: currentMembershipId
      },
      select: {
        userId: true
      }
    });

    if (existingMembership && existingMembership.userId !== userId) {
      throw new ForbiddenError('Employee access is already linked to another login');
    }
  }

  const membership = await prisma.membership.upsert({
    where: {
      tenantId_userId: {
        tenantId,
        userId
      }
    },
    update: {
      role: accessRole,
      status: 'active'
    },
    create: {
      tenantId,
      userId,
      role: accessRole,
      status: 'active'
    },
    include: {
      tenant: {
        include: {
          settings: true,
          onboardingInvite: true
        }
      }
    }
  });

  await prisma.employee.update({
    where: {
      id: employeeId
    },
    data: {
      membershipId: membership.id
    }
  });

  return membership;
};

export const verifyFirebaseIdToken = async (
  idToken: string
): Promise<VerifiedIdentity> => {
  try {
    type FirebaseDecodedToken = {
      uid: string;
      email: string;
      name?: string;
      firebase?: {
        sign_in_provider?: string;
      };
    };

    const decodedToken = (await getFirebaseAdminAuth().verifyIdToken(
      idToken
    )) as FirebaseDecodedToken;

    if (!decodedToken.uid || !decodedToken.email) {
      throw new UnauthorizedError('Firebase identity is missing required fields');
    }

    return {
      firebaseUid: decodedToken.uid,
      email: decodedToken.email,
      displayName: decodedToken.name ?? decodedToken.email.split('@')[0],
      provider: getProviderFromClaims(decodedToken.firebase)
    };
  } catch (error) {
    logger.warn({
      service: 'auth-session',
      message: 'Firebase token verification failed'
    });

    throw new UnauthorizedError('Invalid Firebase token', {
      cause: error instanceof Error ? error.message : 'unknown'
    });
  }
};

const createPlatformSession = async (
  identity: VerifiedIdentity
): Promise<AppSession> => {
  const user = await findOrCreateUserFromIdentity(identity);
  const platformAdminUser = await prisma.user.findUnique({
    where: {
      id: user.id
    },
    select: {
      platformAdmin: true
    }
  });

  if (
    !platformAdminUser?.platformAdmin ||
    platformAdminUser.platformAdmin.status !== 'active'
  ) {
    throw new ForbiddenError('Platform admin access denied');
  }

  return {
    scope: 'platform',
    userId: user.id,
    role: 'platform_admin',
    email: user.email,
    displayName: user.displayName
  };
};

const createTenantSession = async (
  identity: VerifiedIdentity,
  tenantId: string
): Promise<AppSession> => {
  const normalizedIdentityEmail = normalizeEmail(identity.email);
  const user = await findOrCreateUserFromIdentity(identity);
  let claimedAtOverride: Date | null = null;
  let approvedEmployee = await findEmployeeAccessByEmail(
    tenantId,
    normalizedIdentityEmail
  );
  let membership = await prisma.membership.findUnique({
    where: {
      tenantId_userId: {
        tenantId,
        userId: user.id
      }
    },
    include: {
        tenant: {
          include: {
            settings: true,
            onboardingInvite: true
          }
        }
      }
  });

  if (!membership) {
    const tenant = await prisma.tenant.findUnique({
      where: {
        id: tenantId
      },
      include: {
        settings: true,
        onboardingInvite: true
      }
    });

    if (!tenant) {
      throw new UnauthorizedError('Active tenant membership is required');
    }

    if (tenant.status === 'draft') {
      const invite = tenant.onboardingInvite;

      if (
        invite &&
        invite.initialAdminEmail.toLowerCase() === normalizedIdentityEmail
      ) {
        membership = await prisma.membership.upsert({
          where: {
            tenantId_userId: {
              tenantId,
              userId: user.id
            }
          },
          update: {
            role: 'tenant_admin',
            status: 'active'
          },
          create: {
            tenantId,
            userId: user.id,
            role: 'tenant_admin',
            status: 'active'
          },
          include: {
            tenant: {
              include: {
                settings: true,
                onboardingInvite: true
              }
            }
          }
        });

        await prisma.tenantOnboardingInvite.update({
          where: {
            tenantId
          },
          data: {
            claimedAt: invite.claimedAt ?? new Date(),
            claimedByUserId: user.id
          }
        });

        claimedAtOverride = invite.claimedAt ?? new Date();
      }
    }

    if (
      !membership &&
      tenant.status !== 'draft' &&
      approvedEmployee &&
      approvedEmployee.employmentStatus !== 'terminated' &&
      isProviderAllowedForEmployee(approvedEmployee, identity.provider)
    ) {
      membership = await activateApprovedEmployeeMembership({
        tenantId,
        userId: user.id,
        employeeId: approvedEmployee.id,
        currentMembershipId: approvedEmployee.membershipId,
        accessRole:
          approvedEmployee.accessRole === 'tenant_admin'
            ? 'tenant_admin'
            : 'employee'
      });
    }
  }

  if (
    membership &&
    membership.status !== 'active' &&
    approvedEmployee &&
    approvedEmployee.employmentStatus !== 'terminated' &&
    isProviderAllowedForEmployee(approvedEmployee, identity.provider)
  ) {
    membership = await activateApprovedEmployeeMembership({
      tenantId,
      userId: user.id,
      employeeId: approvedEmployee.id,
      currentMembershipId: approvedEmployee.membershipId,
      accessRole:
        approvedEmployee.accessRole === 'tenant_admin'
          ? 'tenant_admin'
          : 'employee'
    });
  }

  if (!membership) {
    throw new UnauthorizedError('Active tenant membership is required');
  }

  if (membership.status !== 'active') {
    throw new ForbiddenError('Membership is not active');
  }

  if (membership.tenant.status === 'suspended') {
    throw new ForbiddenError('Tenant is not active');
  }

  assertTenantScopeAllowed(membership.role);

  approvedEmployee =
    approvedEmployee ??
    (await prisma.employee.findFirst({
      where: {
        tenantId,
        membershipId: membership.id
      },
      select: {
        id: true,
        membershipId: true,
        accessRole: true,
        employmentStatus: true,
        allowPasswordLogin: true,
        allowGoogleLogin: true,
        allowMicrosoftLogin: true
      }
    }));

  if (
    approvedEmployee &&
    approvedEmployee.employmentStatus !== 'terminated' &&
    !isProviderAllowedForEmployee(approvedEmployee, identity.provider)
  ) {
    throw new ForbiddenError('This login method is not enabled for this employee');
  }

  const onboardingCompleted =
    membership.tenant.settings?.onboardingCompleted ?? false;
  const onboardingState = deriveTenantOnboardingState({
    tenantStatus: membership.tenant.status,
    inviteDeliveryStatus: membership.tenant.onboardingInvite?.deliveryStatus,
    inviteClaimedAt:
      claimedAtOverride ?? membership.tenant.onboardingInvite?.claimedAt,
    onboardingCompleted
  });
  const onboardingAccessAllowed =
    membership.tenant.status === 'draft' &&
    membership.role === 'tenant_admin' &&
    membership.tenant.onboardingInvite?.initialAdminEmail.toLowerCase() ===
      user.email.toLowerCase();

  if (membership.tenant.status === 'draft' && !onboardingAccessAllowed) {
    throw new ForbiddenError('Draft tenant access is restricted to onboarding');
  }

  return {
    scope: 'tenant',
    userId: user.id,
    tenantId: membership.tenantId,
    membershipId: membership.id,
    role: membership.role,
    email: user.email,
    displayName: user.displayName,
    tenantStatus: membership.tenant.status,
    onboardingCompleted,
    onboardingState,
    onboardingAccessAllowed
  };
};

export const createSessionFromIdentity = async (
  input: CreateSessionFromIdentityInput
): Promise<AppSession> => {
  const identity = await verifyFirebaseIdToken(input.idToken);

  if (input.routeScope === 'platform') {
    return createPlatformSession(identity);
  }

  return createTenantSession(identity, input.tenantId);
};

export const verifySessionCookie = async (
  cookieValue: string
): Promise<AppSession> => parseSessionCookie(cookieValue);

export const validateSession = async (
  session: AppSession
): Promise<AppSession | null> => {
  if (session.scope === 'platform') {
    const platformAdmin = await prisma.platformAdmin.findFirst({
      where: {
        userId: session.userId,
        status: 'active'
      },
      select: {
        id: true
      }
    });

    return platformAdmin ? session : null;
  }

  const membership = await prisma.membership.findUnique({
    where: {
      id: session.membershipId
    },
    include: {
      tenant: {
        include: {
          settings: true,
          onboardingInvite: true
        }
      }
    }
  });

  if (
    !membership ||
    membership.userId !== session.userId ||
    membership.tenantId !== session.tenantId ||
    membership.status !== 'active' ||
    membership.tenant.status === 'suspended'
  ) {
    return null;
  }

  assertTenantScopeAllowed(membership.role);

  const onboardingCompleted =
    membership.tenant.settings?.onboardingCompleted ?? false;
  const onboardingState = deriveTenantOnboardingState({
    tenantStatus: membership.tenant.status,
    inviteDeliveryStatus: membership.tenant.onboardingInvite?.deliveryStatus,
    inviteClaimedAt: membership.tenant.onboardingInvite?.claimedAt,
    onboardingCompleted
  });
  const onboardingAccessAllowed =
    membership.tenant.status === 'draft' &&
    membership.role === 'tenant_admin' &&
    membership.tenant.onboardingInvite?.initialAdminEmail.toLowerCase() ===
      session.email.toLowerCase();

  if (membership.tenant.status === 'draft' && !onboardingAccessAllowed) {
    return null;
  }

  return {
    ...session,
    role: membership.role,
    tenantStatus: membership.tenant.status,
    onboardingCompleted,
    onboardingState,
    onboardingAccessAllowed
  };
};

export const clearSessionCookie = () => buildClearedSessionCookie();

const getCurrentSessionCached = cache(async (): Promise<AppSession | null> => {
  const cookieStore = await cookies();
  const rawCookie = cookieStore.get(getSessionCookieName())?.value;

  if (!rawCookie) {
    return null;
  }

  try {
    const session = await verifySessionCookie(rawCookie);
    return validateSession(session);
  } catch {
    return null;
  }
});

export const getCurrentSession = async (): Promise<AppSession | null> =>
  getCurrentSessionCached();

export const createSessionCookie = async (session: AppSession) =>
  buildSessionCookie(session);
