import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { ForbiddenError } from '@/shared/errors';

const policySchema = z.record(z.string(), z.boolean());
export type ExitDocumentPolicy = Record<string, boolean>;
const exitDocumentTypes = ['resignation_letter', 'resignation_acceptance_letter', 'termination_letter', 'absconding_no_contact_notice', 'relieving_letter', 'experience_letter', 'final_settlement_sheet', 'asset_handover_form', 'exit_interview_form', 'no_dues_acknowledgement', 'payment_acknowledgement', 'cheque_copy'];
export const defaultExitDocumentPolicy = (): ExitDocumentPolicy => Object.fromEntries(exitDocumentTypes.map((type) => [type, true]));
const ensureAdmin = (ctx: TenantScopedSession) => { if (ctx.role !== 'tenant_admin') throw new ForbiddenError('Tenant admin session required'); };
export const normalizeExitDocumentPolicy = (value: unknown): ExitDocumentPolicy => ({ ...defaultExitDocumentPolicy(), ...(policySchema.safeParse(value).success ? policySchema.parse(value) : {}) });
export const getExitDocumentPolicy = async (tenantId: string, ctx: TenantScopedSession) => {
  ensureAdmin(ctx);
  const rows = await prisma.$queryRaw<Array<{ exit_document_policy: unknown }>>`
    SELECT exit_document_policy FROM tenant_settings WHERE tenant_id = ${tenantId} LIMIT 1
  `;
  return normalizeExitDocumentPolicy(rows[0]?.exit_document_policy);
};
export const updateExitDocumentPolicy = async (tenantId: string, policy: unknown, ctx: TenantScopedSession) => {
  ensureAdmin(ctx);
  const normalized = normalizeExitDocumentPolicy(policy);
  await prisma.$executeRaw`
    UPDATE tenant_settings
    SET exit_document_policy = ${JSON.stringify(normalized)}::jsonb
    WHERE tenant_id = ${tenantId}
  `;
  return normalized;
};
