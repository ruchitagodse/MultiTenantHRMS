import { Prisma } from '@prisma/client';
import type { PrismaClient } from '@prisma/client';
import { getCurrentRequestContext } from '@/shared/request/request-context';
import { logger } from '@/shared/logging/logger';

const SENSITIVE_KEY_PATTERN = /(?:password|token|authorization|sessionsecret|firebaseapikey|idtoken|accesstoken|refreshtoken|sessioncookie|cookies?|privatekey|clientsecret)/i;

type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export type AuditContext = {
  correlationId?: string;
  ipAddress?: string;
  userAgent?: string;
  requestMethod?: string;
  requestPath?: string;
};

export type AuditEventInput = {
  tenantId: string;
  module: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  actor: {
    userId: string;
    membershipId?: string | null;
    role?: string | null;
  };
  beforeData?: unknown;
  afterData?: unknown;
  metadata?: Record<string, unknown>;
  auditContext?: AuditContext;
  occurredAt?: Date;
};

export type AuditWriterClient =
  | Pick<PrismaClient, 'auditEvent'>
  | Pick<Prisma.TransactionClient, 'auditEvent'>;

export const sanitizeAuditValue = (value: unknown): unknown => {
  if (value === null || value === undefined) {
    return value;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAuditValue(item));
  }

  if (typeof value !== 'object') {
    return value;
  }

  if (value instanceof Map) {
    return Array.from((value as Map<unknown, unknown>).entries()).reduce<Record<string, unknown>>((accumulator, [key, entry]) => {
      const keyString = String(key);
      if (!SENSITIVE_KEY_PATTERN.test(keyString)) {
        accumulator[keyString] = sanitizeAuditValue(entry);
      }

      return accumulator;
    }, {});
  }

  if (value instanceof Set) {
    return Array.from(value.values()).map((entry) => sanitizeAuditValue(entry));
  }

  return Object.entries(value as Record<string, unknown>).reduce<Record<string, unknown>>(
    (accumulator, [key, entry]) => {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        return accumulator;
      }

      accumulator[key] = sanitizeAuditValue(entry) as JsonValue;
      return accumulator;
    },
    {}
  );
};

const toJsonValue = (value: unknown) => sanitizeAuditValue(value ?? {}) as Prisma.InputJsonValue;

export const writeAuditEvent = async (
  client: AuditWriterClient,
  input: AuditEventInput
) => {
  const requestContext: AuditContext = input.auditContext ?? getCurrentRequestContext() ?? {};
  const occurredAt = input.occurredAt ?? new Date();
  const metadata = Object.fromEntries(
    Object.entries({
      correlationId: requestContext.correlationId,
      requestMethod: requestContext.requestMethod,
      requestPath: requestContext.requestPath,
      ipAddress: requestContext.ipAddress,
      userAgent: requestContext.userAgent,
      ...input.metadata
    }).filter(([, value]) => value !== undefined)
  );

  const auditEvent = await client.auditEvent.create({
    data: {
      tenantId: input.tenantId,
      module: input.module,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      summary: input.summary,
      actorUserId: input.actor.userId,
      actorMembershipId: input.actor.membershipId ?? null,
      actorRole: input.actor.role ?? null,
      correlationId: requestContext.correlationId ?? null,
      requestMethod: requestContext.requestMethod ?? null,
      requestPath: requestContext.requestPath ?? null,
      ipAddress: requestContext.ipAddress ?? null,
      userAgent: requestContext.userAgent ?? null,
      beforeData: toJsonValue(input.beforeData),
      afterData: toJsonValue(input.afterData),
      metadata: toJsonValue(metadata),
      createdAt: occurredAt
    }
  });

  logger.debug({
    service: 'audit',
    auditId: auditEvent.id,
    tenantId: input.tenantId,
    module: input.module,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId
  });

  return {
    auditId: auditEvent.id,
    occurredAt
  };
};
