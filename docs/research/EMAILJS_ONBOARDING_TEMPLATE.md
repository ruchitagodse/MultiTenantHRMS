# EmailJS Tenant Onboarding Template
## Status: Active

This document defines the EmailJS template expected by the tenant onboarding invite sender in UJustGrow.

## 1. Required `.env` Values

Add these to `D:\projects\saashrms\.env`:

```env
EMAIL_PROVIDER_NAME=emailjs
EMAIL_FROM_ADDRESS=no-reply@yourdomain.com
EMAILJS_SERVICE_ID=service_xxxxxxx
EMAILJS_ONBOARDING_TEMPLATE_ID=template_xxxxxxx
EMAILJS_PUBLIC_KEY=xxxxxxxxxxxxxxx
```

## 2. Template Variables Sent by the App

The backend sends these template params to EmailJS:

```json
{
  "to_email": "faisal.shaikh@karuyaki.com",
  "to_name": "Faisal",
  "tenant_name": "UJustBe",
  "tenant_url": "http://ujustbe.localhost:3000",
  "login_guidance": "Sign in from the tenant host using the enabled provider in v1, then complete the required organization setup.",
  "onboarding_note": "Finish the required company details after login so the workspace can be activated.",
  "from_email": "no-reply@yourdomain.com"
}
```

Exact source of truth for these fields:
- `to_email`
- `to_name`
- `tenant_name`
- `tenant_url`
- `login_guidance`
- `onboarding_note`
- `from_email`

## 3. Recommended EmailJS Subject

Use this subject in your EmailJS template:

```text
Complete onboarding for {{tenant_name}}
```

## 4. Recommended EmailJS HTML Body

Use this HTML content in the EmailJS template:

```html
<div style="font-family: Georgia, serif; color: #1f1b16; line-height: 1.6;">
  <p>Hello {{to_name}},</p>

  <p>
    Your UJustGrow workspace for <strong>{{tenant_name}}</strong> is ready for onboarding.
  </p>

  <p>
    Open your tenant workspace here:
    <br />
    <a href="{{tenant_url}}" target="_blank" rel="noreferrer">{{tenant_url}}</a>
  </p>

  <p>{{login_guidance}}</p>
  <p>{{onboarding_note}}</p>

  <p>
    If you were not expecting this message, please contact your platform administrator.
  </p>

  <p>
    Regards,
    <br />
    UJustGrow Platform
    <br />
    {{from_email}}
  </p>
</div>
```

## 5. Recommended Plain Text Body

```text
Hello {{to_name}},

Your UJustGrow workspace for {{tenant_name}} is ready for onboarding.

Open your tenant workspace:
{{tenant_url}}

{{login_guidance}}

{{onboarding_note}}

If you were not expecting this message, please contact your platform administrator.

Regards,
UJustGrow Platform
{{from_email}}
```

## 6. EmailJS Setup Notes

- Create one EmailJS service and connect your sender mailbox.
- Create one EmailJS email template for tenant onboarding invites.
- Copy the generated service ID, template ID, and public key into `.env`.
- Restart `npm run dev` after updating `.env`.

## 7. Retry Flow

After EmailJS is configured:

1. restart the app
2. create a new tenant from `/platform`
3. check the tenant list entry
4. `invite delivery` should move from `failed` to `sent`

Current sender implementation reference:
- `D:\projects\saashrms\src\modules\email\tenant-onboarding-email.ts`
