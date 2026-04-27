import { getEnv } from '@/shared/config/env';
import { logger } from '@/shared/logging/logger';

type SendTenantOnboardingInviteInput = {
  tenantName: string;
  tenantHostUrl: string;
  initialAdminEmail: string;
  initialAdminName?: string | null;
};

export type EmailDeliveryResult = {
  status: 'sent' | 'failed';
  provider: string;
  errorMessage?: string;
};

const buildInviteContent = ({
  tenantName,
  tenantHostUrl,
  initialAdminEmail,
  initialAdminName
}: SendTenantOnboardingInviteInput) => ({
  to_email: initialAdminEmail,
  to_name: initialAdminName ?? initialAdminEmail,
  tenant_name: tenantName,
  tenant_url: tenantHostUrl,
  login_guidance:
    'Sign in from the tenant host using the enabled provider in v1, then complete the required organization setup.',
  onboarding_note:
    'Finish the required company details after login so the workspace can be activated.',
  from_email: getEnv().EMAIL_FROM_ADDRESS
});

export const sendTenantOnboardingInviteEmail = async (
  input: SendTenantOnboardingInviteInput
): Promise<EmailDeliveryResult> => {
  const env = getEnv();

  if (
    !env.EMAILJS_SERVICE_ID ||
    !env.EMAILJS_ONBOARDING_TEMPLATE_ID ||
    !env.EMAILJS_PUBLIC_KEY
  ) {
    return {
      status: 'failed',
      provider: env.EMAIL_PROVIDER_NAME,
      errorMessage: 'Email provider is not fully configured'
    };
  }

  try {
    const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        service_id: env.EMAILJS_SERVICE_ID,
        template_id: env.EMAILJS_ONBOARDING_TEMPLATE_ID,
        user_id: env.EMAILJS_PUBLIC_KEY,
        template_params: buildInviteContent(input)
      })
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => 'Email provider request failed');

      logger.warn({
        service: 'email',
        message: 'Tenant onboarding email failed',
        provider: env.EMAIL_PROVIDER_NAME,
        statusCode: response.status
      });

      return {
        status: 'failed',
        provider: env.EMAIL_PROVIDER_NAME,
        errorMessage: errorBody
      };
    }

    logger.info({
      service: 'email',
      message: 'Tenant onboarding email sent',
      provider: env.EMAIL_PROVIDER_NAME
    });

    return {
      status: 'sent',
      provider: env.EMAIL_PROVIDER_NAME
    };
  } catch (error) {
    logger.warn({
      service: 'email',
      message: 'Tenant onboarding email threw',
      provider: env.EMAIL_PROVIDER_NAME
    });

    return {
      status: 'failed',
      provider: env.EMAIL_PROVIDER_NAME,
      errorMessage: error instanceof Error ? error.message : 'Unknown email error'
    };
  }
};
