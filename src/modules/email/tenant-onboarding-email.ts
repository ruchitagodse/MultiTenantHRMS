import { EmailTemplateCategory } from '@prisma/client';
import { sendConfiguredEmail, type EmailDeliveryResult } from '@/modules/email/emailjs-runtime';

type SendTenantOnboardingInviteInput = {
  tenantId: string;
  tenantName: string;
  tenantHostUrl: string;
  initialAdminEmail: string;
  initialAdminName?: string | null;
};

const buildFallbackBody = (input: SendTenantOnboardingInviteInput) =>
  [
    `<p>Hello ${input.initialAdminName ?? input.initialAdminEmail},</p>`,
    `<p>Your <strong>${input.tenantName}</strong> workspace is ready.</p>`,
    `<p>Open <a href="${input.tenantHostUrl}">${input.tenantHostUrl}</a> and complete your onboarding setup.</p>`,
    '<p>Sign in from the tenant host using your enabled provider and finish the required company setup.</p>'
  ].join('');

export const sendTenantOnboardingInviteEmail = async (
  input: SendTenantOnboardingInviteInput
): Promise<EmailDeliveryResult> => {
  return sendConfiguredEmail({
    tenantId: input.tenantId,
    category: EmailTemplateCategory.tenant_onboarding,
    toEmail: input.initialAdminEmail,
    subjectFallback: `Welcome to ${input.tenantName}`,
    bodyFallbackHtml: buildFallbackBody(input),
    bodyPlainText: `Workspace URL: ${input.tenantHostUrl}`,
    templateData: {
      tenant_name: input.tenantName,
      tenant_url: input.tenantHostUrl,
      initial_admin_name: input.initialAdminName ?? '',
      initial_admin_email: input.initialAdminEmail
    }
  });
};
