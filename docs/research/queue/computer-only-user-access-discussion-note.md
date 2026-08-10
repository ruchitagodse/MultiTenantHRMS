# Computer-Only User Access - Discussion Note

**Status:** Discussion finalized; implementation deferred  
**Scope:** Tenant-side user access

## 1. Objective

Tenant administrators need an option to restrict selected users so they can access the system only from a laptop or desktop computer. The restriction is intended to block normal phone and tablet access, including a phone browser using the **Desktop site** option.

The tenant-facing checkbox will be presented as:

> Restrict this user to computer access

When the checkbox is not selected, the user may access the system from any supported device. When it is selected, only a request confidently classified as coming from a computer will be allowed.

## 2. Access Policy

The permission belongs to the user's tenant membership because it is tenant-specific. It must remain separate from:

- the user's global identity;
- the employee HR record;
- membership status;
- password, Google, and Microsoft login-method permissions.

The recommended stored policy is:

- `any_device`
- `computer_only`

This keeps the design clearer and more extensible than storing a field named only `disable_mobile_access`.

Disabling mobile access must not disable the user's full membership. Desktop access and existing login-method permissions remain unaffected.

## 3. Device Detection

Detection will use a combination of server-visible browser information and JavaScript-collected screen information.

### Server-visible signals

- mobile client hint, when supported;
- reported operating-system platform;
- reported device form factor, when supported;
- User-Agent as a fallback.

### JavaScript-collected signals

- physical screen width and height;
- device pixel ratio;
- touch availability and maximum touch points;
- screen orientation.

JavaScript only collects raw information. It does not decide whether the device is allowed. The server combines both sources and makes the final access decision.

Physical screen dimensions should be used as the supporting width signal. Viewport width must not be used as the main signal because it can change when a user resizes a desktop window or selects **Desktop site** on a phone.

## 4. Classification Rules

The shared device classifier will return one of these results:

- `computer`
- `phone`
- `tablet`
- `conflicting`
- `unknown`

For a user with `computer_only` access:

| Classification | Decision |
| --- | --- |
| Computer | Allow |
| Phone | Block |
| Tablet | Block |
| Conflicting | Block |
| Unknown | Block |

This is intentionally a strict, fail-closed policy for restricted users.

Examples:

- Windows, macOS, ChromeOS, or desktop Linux with a computer-sized screen and no mobile indicators is classified as a computer.
- A normal Android phone or iPhone is classified as a phone.
- A phone reporting a desktop browser while retaining a phone-sized touchscreen is classified as conflicting and blocked.
- A tablet reporting a desktop-style browser is still classified as a tablet or conflicting device and blocked.
- A Windows touchscreen laptop with a computer-sized screen and no mobile platform indicators remains allowed.

## 5. Login Flow

1. The login page collects the device's screen and touch signals.
2. The user completes Firebase authentication through an enabled password, Google, or Microsoft method.
3. The login request sends the identity token and raw device signals.
4. The server independently reads the request headers.
5. The server verifies the identity and resolves the tenant membership.
6. The shared classifier determines the device class.
7. The server evaluates the membership's device-access policy.
8. A `computer_only` user receives a session only when the result is `computer`.
9. All other results are rejected without creating an application session.

The rejection message should be:

> Your account is restricted to computer access. Please sign in using a laptop or desktop computer.

The API should return a specific machine-readable reason such as `DEVICE_NOT_ALLOWED` so the interface can show the correct message.

## 6. Protection After Login

The policy must not be checked only during login. Protected tenant-admin and employee requests must continue validating the session's device classification against the current membership policy.

If an administrator enables computer-only access while the user is already signed in on a phone or tablet:

1. the membership policy is updated;
2. the server-side access state is refreshed or invalidated;
3. the next protected request is rejected;
4. the application session is cleared;
5. legitimate computer sessions remain usable.

The protection must cover both tenant administration (`/app`) and employee self-service (`/ess`) pages and APIs through one shared access-validation mechanism.

## 7. Administration and Audit

The main control will be available under **Organization → Users and access**. The user record should clearly distinguish:

- full membership access;
- allowed login methods;
- computer-only device restriction.

Audit events should be recorded when:

- computer-only access is enabled;
- computer-only access is disabled;
- a restricted login is denied;
- an existing non-computer session is denied after a policy change.

Audit data must not contain Firebase tokens, application session cookies, or a permanent hardware fingerprint.

## 8. Important Limitation

This is a practical browser-level restriction, not absolute physical-device verification. It will block ordinary phone and tablet access, including normal use of **Desktop site**. A technically advanced user may still fabricate browser headers and JavaScript measurements.

Stronger proof would require managed-device enrollment, device certificates, or a controlled native application. That level of device verification is outside the agreed scope of this feature.

## 9. Finalized Direction

- Use a tenant-membership device policy.
- Present it as **Restrict this user to computer access**.
- Combine server headers with JavaScript screen and touch signals.
- Make the access decision exclusively on the server.
- Allow only confidently classified computers for restricted users.
- Block phones, tablets, conflicting signals, and unknown devices.
- Revalidate the policy after login so changes affect existing sessions.
- Treat this as a deferred feature to be implemented in a later round.
