import { EmailTemplateCategory, EmailTemplateVariant } from '@prisma/client';
import { resolveEmailTemplate } from '@/modules/email-templates';
import { normalizeLegacyLopTableTemplate } from '@/modules/email-templates/lop-template';
import { getEnv } from '@/shared/config/env';
import { logger } from '@/shared/logging/logger';

export type EmailDeliveryResult = {
  status: 'sent' | 'failed';
  provider: string;
  statusCode?: number;
  errorMessage?: string;
};

type SendTemplateEmailInput = {
  tenantId: string;
  category: EmailTemplateCategory;
  variant?: EmailTemplateVariant | null;
  toEmail: string;
  subjectFallback: string;
  bodyFallbackHtml: string;
  bodyPlainText?: string;
  templateData?: Record<string, string | number | null | undefined>;
};

const renderTemplate = (template: string, values: Record<string, string>) => {
  let output = template;

  for (const [key, value] of Object.entries(values)) {
    output = output
      .replaceAll(`{{${key}}}`, value)
      .replaceAll(`{${key}}`, value)
      .replaceAll(`{(${key})}`, value);
  }

  return output;
};

export const sendEmailJsTemplate = async (input: {
  toEmail: string;
  subject: string;
  bodyHtml: string;
  fromName?: string;
  replyEmail?: string;
  bccEmail?: string | null;
}) => {
  const env = getEnv();

  if (!env.EMAILJS_SERVICE_ID || !env.EMAILJS_TEMPLATE_ID || !env.EMAILJS_PUBLIC_KEY) {
    logger.warn({
      service: 'email',
      message: 'EmailJS configuration is incomplete',
      toEmail: input.toEmail,
      missing: [
        !env.EMAILJS_SERVICE_ID ? 'EMAILJS_SERVICE_ID' : null,
        !env.EMAILJS_TEMPLATE_ID ? 'EMAILJS_TEMPLATE_ID' : null,
        !env.EMAILJS_PUBLIC_KEY ? 'EMAILJS_PUBLIC_KEY' : null
      ].filter(Boolean)
    });

    return {
      status: 'failed',
      provider: env.EMAIL_PROVIDER_NAME,
      errorMessage: 'EmailJS config is incomplete'
    } satisfies EmailDeliveryResult;
  }

  const payload = {
    service_id: env.EMAILJS_SERVICE_ID,
    template_id: env.EMAILJS_TEMPLATE_ID,
    user_id: env.EMAILJS_PUBLIC_KEY,
    accessToken: env.EMAILJS_PRIVATE_KEY,
    template_params: {
      subject: input.subject,
      body: input.bodyHtml,
      to_email: input.toEmail,
      from_name: input.fromName ?? env.EMAILJS_DEFAULT_FROM_NAME,
      reply_email: input.replyEmail ?? env.EMAILJS_DEFAULT_REPLY_TO,
      bcc_email: input.bccEmail ?? env.EMAILJS_DEFAULT_BCC ?? ''
    }
  };

  try {
    const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const errorMessage = await response.text().catch(() => 'Email provider request failed');

      logger.warn({
        service: 'email',
        message: 'EmailJS rejected email delivery',
        statusCode: response.status,
        errorMessage,
        toEmail: input.toEmail
      });

      return {
        status: 'failed',
        provider: env.EMAIL_PROVIDER_NAME,
        statusCode: response.status,
        errorMessage
      } satisfies EmailDeliveryResult;
    }

    return {
      status: 'sent',
      provider: env.EMAIL_PROVIDER_NAME
    } satisfies EmailDeliveryResult;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown email error';

    logger.error({
      service: 'email',
      message: 'EmailJS request failed before receiving a response',
      errorMessage,
      toEmail: input.toEmail
    });

    return {
      status: 'failed',
      provider: env.EMAIL_PROVIDER_NAME,
      errorMessage
    } satisfies EmailDeliveryResult;
  }
};

export const sendConfiguredEmail = async (input: SendTemplateEmailInput) => {
  const template = await resolveEmailTemplate(input.tenantId, input.category, input.variant ?? null);
  const subjectTemplate = template?.subject ?? input.subjectFallback;
  const bodyTemplate = normalizeLegacyLopTableTemplate(
    template?.bodyHtml ?? input.bodyFallbackHtml
  );
  const bodySource = input.bodyPlainText ?? '';

  const values: Record<string, string> = {
    subject: input.subjectFallback,
    body: bodySource,
    ...(input.templateData
      ? Object.fromEntries(
          Object.entries(input.templateData).map(([key, value]) => [key, String(value ?? '')])
        )
      : {})
  };

  const subject = renderTemplate(subjectTemplate, values);
  const bodyHtml = renderTemplate(bodyTemplate, {
    ...values,
    subject,
    body: bodySource
  });

  const result = await sendEmailJsTemplate({
    toEmail: input.toEmail,
    subject,
    bodyHtml
  });

  const logContext = {
    service: 'email',
    message: 'Email template delivery attempted',
    category: input.category,
    variant: input.variant ?? null,
    toEmail: input.toEmail,
    status: result.status,
    ...(result.status === 'failed'
      ? {
          statusCode: result.statusCode,
          errorMessage: result.errorMessage
        }
      : {})
  };

  if (result.status === 'failed') {
    logger.warn(logContext);
  } else {
    logger.info(logContext);
  }

  return result;
};
