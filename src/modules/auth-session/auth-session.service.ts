import { cookies } from 'next/headers';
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

function assertTenantScopeAllowed(
  role: string
): asserts role is 'tenant_admin' | 'employee' {
  if (role !== 'tenant_admin' && role !== 'employee') {
    throw new ForbiddenError('Unsupported tenant role');
  }
}

const findOrCreateUserFromIdentity = async (identity: VerifiedIdentity) =>
  prisma.user.upsert({
    where: {
      firebaseUid: identity.firebaseUid
    },
    update: {
      email: identity.email,
      displayName: identity.displayName
    },
    create: {
      firebaseUid: identity.firebaseUid,
      email: identity.email,
      displayName: identity.displayName
    }
  });

export const verifyFirebaseIdToken = async (
  idToken: string
): Promise<VerifiedIdentity> => {
  try {
    const decodedToken = await getFirebaseAdminAuth().verifyIdToken(idToken);

    if (!decodedToken.uid || !decodedToken.email) {
      throw new UnauthorizedError('Firebase identity is missing required fields');
    }

    return {
      firebaseUid: decodedToken.uid,
      email: decodedToken.email,
      displayName:
        decodedToken.name ?? decodedToken.email.split('@')[0] ?? 'Unknown user',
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
  const user = await findOrCreateUserFromIdentity(identity);
  let claimedAtOverride: Date | null = null;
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
        invite.initialAdminEmail.toLowerCase() === identity.email.toLowerCase()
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

export const clearSessionCookie = () => buildClearedSessionCookie();

export const getCurrentSession = async (): Promise<AppSession | null> => {
  const cookieStore = await cookies();
  const rawCookie = cookieStore.get(getSessionCookieName())?.value;

  if (!rawCookie) {
    return null;
  }

  try {
    return await verifySessionCookie(rawCookie);
  } catch {
    return null;
  }
};

export const createSessionCookie = async (session: AppSession) =>
  buildSessionCookie(session);
