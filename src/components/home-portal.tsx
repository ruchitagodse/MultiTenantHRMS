'use client';

import Link from 'next/link';
import Image from 'next/image';
import type { CSSProperties } from 'react';
import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  linkTenantProviderForCurrentUser,
  ProviderAccountCollisionError,
  signInWithGoogleProvider,
  signInWithMicrosoftProvider,
  signInWithPlatformPassword,
  type TenantProvider,
  signInWithTenantPassword,
  signOutFirebaseClient
} from '@/lib/firebase-client';

type SessionResponse = {
  session: {
    scope: 'platform' | 'tenant';
    tenantId?: string;
    role: string;
    email: string;
    displayName: string;
  } | null;
  tenant: {
    tenantId: string;
    slug: string;
    subdomain: string;
    name: string;
    status: string;
  } | null;
};

const apiRequest = async <T,>(
  input: RequestInfo,
  init?: RequestInit
): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });

  const data = (await response.json().catch(() => null)) as
    | T
    | { error?: { message?: string } }
    | null;
  const errorMessage =
    typeof data === 'object' && data !== null && 'error' in data
      ? data.error?.message ?? 'Request failed'
      : 'Request failed';

  if (!response.ok) {
    throw new Error(errorMessage);
  }

  return data as T;
};

type HomePortalProps = {
  tenantErrorFromQuery?: string | null;
  themeVariables?: Record<string, string> | null;
  tenantLogoUrl?: string | null;
  initialHostLabel?: string;
  initialHostname?: string;
};

const normalizeHostname = (value: string) =>
  value.trim().toLowerCase().replace(/:\d+$/, '');

const isPlatformHostName = (hostname: string) => {
  const normalized = normalizeHostname(hostname);

  if (!normalized) {
    return true;
  }

  if (normalized === 'localhost' || normalized === '127.0.0.1') {
    return true;
  }

  if (normalized.endsWith('.localhost')) {
    return false;
  }

  const labels = normalized.split('.').filter(Boolean);

  if (labels.length <= 2) {
    return true;
  }

  return labels[0] === 'www';
};

export function HomePortal({
  tenantErrorFromQuery = null,
  themeVariables = null,
  tenantLogoUrl = null,
  initialHostLabel = 'localhost:3000',
  initialHostname = 'localhost'
}: HomePortalProps) {
  const router = useRouter();
  const [sessionState, setSessionState] = useState<SessionResponse | null>(null);
  const [hostLabel, setHostLabel] = useState(initialHostLabel);
  const [hostname, setHostname] = useState(initialHostname);
  const [platformEmail, setPlatformEmail] = useState('admin@karuyaki.com');
  const [platformPassword, setPlatformPassword] = useState('');
  const [tenantEmail, setTenantEmail] = useState('');
  const [tenantPassword, setTenantPassword] = useState('');
  const [platformError, setPlatformError] = useState<string | null>(null);
  const [tenantError, setTenantError] = useState<string | null>(null);
  const [pendingProviderLink, setPendingProviderLink] = useState<TenantProvider | null>(null);
  const [platformPending, startPlatformTransition] = useTransition();
  const [tenantPending, startTenantTransition] = useTransition();
  const [, startSessionTransition] = useTransition();
  const [sessionResolved, setSessionResolved] = useState(false);
  const [platformManualEntry, setPlatformManualEntry] = useState(false);
  const [tenantManualEntry, setTenantManualEntry] = useState(false);
  const platformAutoSubmittedRef = useRef(false);
  const tenantAutoSubmittedRef = useRef(false);

  const getProviderLabel = useCallback(
    (provider: TenantProvider) => (provider === 'google' ? 'Google' : 'Microsoft'),
    []
  );

  const formatSignInMethods = useCallback((methods: string[]) => {
    const labels = methods
      .map((method) => {
        if (method === 'password') {
          return 'email/password';
        }

        if (method === 'google.com') {
          return 'Google';
        }

        if (method === 'microsoft.com') {
          return 'Microsoft';
        }

        return null;
      })
      .filter(
        (label): label is 'email/password' | 'Google' | 'Microsoft' =>
          label !== null
      );

    return labels.length ? labels.join(', ') : 'email/password or another approved sign-in method';
  }, []);

  const formatTenantAuthError = useCallback((error: unknown) => {
    if (error instanceof ProviderAccountCollisionError) {
      const methodsLabel = formatSignInMethods(error.signInMethods);
      const emailLabel = error.email ?? tenantEmail;
      return `This email (${emailLabel}) already uses ${methodsLabel}. Sign in with email/password below to link ${getProviderLabel(error.provider)}.`;
    }

    if (typeof error === 'object' && error !== null && 'code' in error) {
      const code = (error as { code?: string }).code ?? '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        return 'Incorrect email or password.';
      }
      if (code === 'auth/user-not-found') {
        return 'No account exists for this email.';
      }
      if (code === 'auth/popup-closed-by-user') {
        return 'Sign-in popup was closed before completing authentication.';
      }
      if (code === 'auth/cancelled-popup-request') {
        return 'A sign-in popup is already open.';
      }
    }

    return error instanceof Error ? error.message : 'Tenant login failed';
  }, [formatSignInMethods, getProviderLabel, tenantEmail]);

  const resolveWorkspacePath = (session: NonNullable<SessionResponse['session']>) =>
    session.scope === 'platform'
      ? '/platform'
      : session.role === 'tenant_admin'
        ? '/app'
        : '/ess';

  const refreshSession = useCallback(() => {
    startSessionTransition(async () => {
      try {
        const data = await apiRequest<SessionResponse>('/api/auth/session');
        setSessionState(data);
      } catch {
        setSessionState({
          session: null,
          tenant: null
        });
      } finally {
        setSessionResolved(true);
      }
    });
  }, [startSessionTransition]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    setHostLabel(window.location.host);
    setHostname(window.location.hostname);
  }, []);

  useEffect(() => {
    if (!sessionResolved || !sessionState?.session || tenantErrorFromQuery) {
      return;
    }

    router.replace(resolveWorkspacePath(sessionState.session));
  }, [router, sessionResolved, sessionState, tenantErrorFromQuery]);

  const isPlatformHost = isPlatformHostName(hostname);
  const isTenantHost = !isPlatformHost;

  const handlePlatformLogin = useCallback(() => {
    setPlatformError(null);
    startPlatformTransition(async () => {
      try {
        const idToken = await signInWithPlatformPassword(platformEmail, platformPassword);
        await apiRequest('/api/auth/platform/login', {
          method: 'POST',
          body: JSON.stringify({ idToken })
        });
        refreshSession();
      } catch (error) {
        setPlatformError(error instanceof Error ? error.message : 'Platform login failed');
      }
    });
  }, [platformEmail, platformPassword, refreshSession, startPlatformTransition]);

  const handleTenantProviderLogin = (provider: 'google' | 'microsoft') => {
    setTenantError(null);
    startTenantTransition(async () => {
      try {
        setPendingProviderLink(null);
        const idToken =
          provider === 'google'
            ? await signInWithGoogleProvider()
            : await signInWithMicrosoftProvider();

        await apiRequest('/api/auth/tenant/login', {
          method: 'POST',
          body: JSON.stringify({ idToken })
        });
        refreshSession();
      } catch (error) {
        if (error instanceof ProviderAccountCollisionError) {
          setPendingProviderLink(error.provider);
        }
        setTenantError(formatTenantAuthError(error));
      }
    });
  };

  const handleTenantPasswordLogin = useCallback(() => {
    setTenantError(null);
    startTenantTransition(async () => {
      try {
        let idToken = await signInWithTenantPassword(tenantEmail, tenantPassword);

        if (pendingProviderLink) {
          try {
            idToken = await linkTenantProviderForCurrentUser(pendingProviderLink);
            setPendingProviderLink(null);
          } catch {
            setTenantError(
              `Signed in with email/password, but ${getProviderLabel(pendingProviderLink)} linking failed. You can still continue and retry linking later.`
            );
          }
        }

        await apiRequest('/api/auth/tenant/login', {
          method: 'POST',
          body: JSON.stringify({ idToken })
        });
        refreshSession();
      } catch (error) {
        setTenantError(formatTenantAuthError(error));
      }
    });
  }, [
    formatTenantAuthError,
    getProviderLabel,
    pendingProviderLink,
    refreshSession,
    startTenantTransition,
    tenantEmail,
    tenantPassword
  ]);

  useEffect(() => {
    if (isTenantHost || platformManualEntry || platformPending || platformAutoSubmittedRef.current) {
      return;
    }

    if (!platformEmail.trim() || !platformPassword.trim()) {
      return;
    }

    platformAutoSubmittedRef.current = true;
    handlePlatformLogin();
  }, [
    handlePlatformLogin,
    isTenantHost,
    platformEmail,
    platformManualEntry,
    platformPassword,
    platformPending
  ]);

  useEffect(() => {
    if (isPlatformHost || tenantManualEntry || tenantPending || tenantAutoSubmittedRef.current) {
      return;
    }

    if (!tenantEmail.trim() || !tenantPassword.trim()) {
      return;
    }

    tenantAutoSubmittedRef.current = true;
    handleTenantPasswordLogin();
  }, [
    handleTenantPasswordLogin,
    isPlatformHost,
    tenantEmail,
    tenantManualEntry,
    tenantPassword,
    tenantPending
  ]);

  const panelTitle = isPlatformHost ? 'Platform control, simplified.' : 'Step into your tenant workspace.';
  const panelSubtitle = isPlatformHost
    ? 'Create, activate, and guide tenant workspaces from one clean control plane.'
    : 'Use your approved tenant sign-in method to continue into your company workspace.';

  const handleSignOut = () => {
    startSessionTransition(async () => {
      await apiRequest('/api/auth/logout', {
        method: 'POST'
      });
      await signOutFirebaseClient().catch(() => undefined);
      refreshSession();
    });
  };

  return (
    <main
      className="min-h-screen bg-[color:var(--app-bg)]"
      style={(themeVariables ?? undefined) as CSSProperties | undefined}
    >
      <section className="grid min-h-screen lg:grid-cols-[1.08fr_0.92fr]">
        <div className="relative hidden overflow-hidden border-r border-[color:var(--border)] bg-[linear-gradient(180deg,#f8fbff_0%,#eef5ff_100%)] lg:flex">
          <div className="absolute inset-0">
            <div className="absolute left-[-10%] top-[-8%] h-72 w-72 rounded-full bg-[color:var(--brand-soft)]" />
            <div className="absolute bottom-[-12%] right-[-6%] h-80 w-80 rounded-full bg-[color:var(--accent-soft)]" />
            <div className="absolute right-[12%] top-[18%] h-24 w-24 rounded-[2rem] bg-white/80 shadow-[var(--shadow-sm)]" />
            <div className="absolute left-[12%] top-[24%] h-20 w-48 rounded-[1.75rem] border border-[color:var(--border)] bg-white/85 shadow-[var(--shadow-sm)]" />
            <div className="absolute left-[24%] top-[16%] h-[26rem] w-[26rem] rounded-full bg-white/60 blur-3xl" />
          </div>

          <div className="relative z-10 flex w-full flex-col p-12 xl:p-16">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[color:var(--brand)] text-lg font-semibold text-white">
                S
              </div>
              <div>
                <p className="text-lg font-semibold text-slate-900">UJustGrow</p>
                <p className="text-xs uppercase tracking-[0.26em] text-[color:var(--text-soft)]">
                  {isPlatformHost ? 'Platform access' : 'Tenant access'}
                </p>
              </div>
            </div>

            <div className="mx-auto flex w-full max-w-[34rem] flex-col items-center text-center">
              {/* <div className="relative mb-12 flex h-[21rem] w-full items-center justify-center">
                <div className="absolute h-72 w-72 rounded-full bg-white/90 shadow-[var(--shadow-md)]" />
                <div className="absolute left-[14%] top-[24%] h-40 w-48 rounded-[2rem] border border-[color:var(--border)] bg-white shadow-[var(--shadow-sm)]" />
                <div className="absolute right-[12%] top-[18%] h-32 w-52 rounded-[1.75rem] border border-[color:var(--border)] bg-white shadow-[var(--shadow-sm)]" />
                <div className="absolute bottom-[18%] left-[18%] h-24 w-36 rounded-[1.5rem] border border-[color:var(--border)] bg-white shadow-[var(--shadow-sm)]" />
                <div className="absolute left-1/2 top-1/2 flex h-44 w-24 -translate-x-1/2 -translate-y-1/2 flex-col items-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-900 text-white">
                    <div className="h-6 w-6 rounded-full border-2 border-white" />
                  </div>
                  <div className="mt-3 h-24 w-16 rounded-[1.5rem] bg-[color:var(--accent)]" />
                  <div className="mt-2 flex w-full justify-between px-1">
                    <div className="h-14 w-5 rounded-full bg-slate-900" />
                    <div className="h-14 w-5 rounded-full bg-slate-900" />
                  </div>
                </div>
              </div> */}

              <div className="space-y-4">
                <h1 className="text-4xl font-semibold tracking-tight text-slate-900 xl:text-5xl">
                  {panelTitle}
                </h1>
                <p className="mx-auto max-w-2xl text-base leading-8 text-[color:var(--text-muted)] xl:text-lg">
                  {panelSubtitle}
                </p>
              </div>

              <div className="mt-10 flex items-center gap-2">
                <span className="h-2.5 w-10 rounded-full bg-[color:var(--accent)]" />
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
              </div>
            </div>

            {/* <div className="text-sm text-[color:var(--text-muted)]">
              {isPlatformHost ? (
                <p>Platform workspace for provisioning, tenant onboarding, and control.</p>
              ) : (
                <p>Tenant host: <span className="font-semibold text-slate-900">{hostLabel}</span></p>
              )}
            </div> */}
          </div>
        </div>

        <div className="flex min-h-screen items-center justify-center px-6 py-10 sm:px-10 lg:px-14">
          <div className="w-full max-w-[30rem]">
            <div className="mb-8 lg:hidden">
              <p className="section-label">{isPlatformHost ? 'Platform access' : 'Tenant access'}</p>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">
                {isPlatformHost ? 'Platform sign in' : 'Tenant sign in'}
              </h1>
              <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                {panelSubtitle}
              </p>
            </div>

            <div className="space-y-8">
              <div className="space-y-3">
                {!isPlatformHost && tenantLogoUrl ? (
                  <Image
                    src={tenantLogoUrl}
                    alt="Tenant logo"
                    width={96}
                    height={96}
                    unoptimized
                    className="border border-[color:var(--border)] p-1 rounded-2xl w-24"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 text-white">
                    <div className="h-6 w-6 rotate-12 rounded-md bg-[color:var(--accent)]" />
                  </div>
                )}
                <div>
                  <h2 className="text-3xl font-semibold tracking-tight text-slate-900">
                    {isPlatformHost ? 'Welcome back' : 'Continue to your workspace'}
                  </h2>
                  <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">
                    {isPlatformHost
                      ? 'Enter your platform admin credentials to access tenant provisioning.'
                      : `Use an approved sign-in method for ${hostLabel}.`}
                  </p>
                </div>
              </div>

              {isPlatformHost ? (
                <form
                  className="space-y-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    handlePlatformLogin();
                  }}
                >
                  <label className="grid gap-2 text-sm font-medium text-slate-900">
                    Email address
                    <input
                      value={platformEmail}
                      onChange={(event) => {
                        setPlatformEmail(event.target.value);
                      }}
                      onKeyDown={() => {
                        setPlatformManualEntry(true);
                      }}
                      className="control-input"
                      placeholder="Platform admin email"
                    />
                  </label>
                  <label className="grid gap-2 text-sm font-medium text-slate-900">
                    Password
                    <input
                      type="password"
                      value={platformPassword}
                      onChange={(event) => {
                        setPlatformPassword(event.target.value);
                      }}
                      onKeyDown={() => {
                        setPlatformManualEntry(true);
                      }}
                      className="control-input"
                      placeholder="Password"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={platformPending}
                    className="btn-primary w-full !rounded-xl !py-3.5"
                  >
                    {platformPending ? 'Signing in...' : 'Login'}
                  </button>
                  {platformError ? <p className="feedback-error">{platformError}</p> : null}
                </form>
              ) : (
                <form
                  className="space-y-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    handleTenantPasswordLogin();
                  }}
                >
                  <label className="grid gap-2 text-sm font-medium text-slate-900">
                    Work email
                    <input
                      value={tenantEmail}
                      onChange={(event) => {
                        setTenantEmail(event.target.value);
                      }}
                      onKeyDown={() => {
                        setTenantManualEntry(true);
                      }}
                      className="control-input"
                      placeholder="Work email"
                    />
                  </label>
                  <label className="grid gap-2 text-sm font-medium text-slate-900">
                    Password
                    <input
                      type="password"
                      value={tenantPassword}
                      onChange={(event) => {
                        setTenantPassword(event.target.value);
                      }}
                      onKeyDown={() => {
                        setTenantManualEntry(true);
                      }}
                      className="control-input"
                      placeholder="Password"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={tenantPending}
                    className="btn-primary w-full !rounded-xl !py-3.5"
                  >
                    {tenantPending ? 'Signing in...' : 'Login with Email and Password'}
                  </button>
                  <div className="relative py-1">
                    <div className="absolute inset-x-0 top-1/2 border-t border-[color:var(--border)]" />
                    <span className="relative inline-block bg-[color:var(--app-bg)] pr-3 text-xs uppercase tracking-[0.22em] text-[color:var(--text-soft)]">
                      Or continue with
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      handleTenantProviderLogin('google');
                    }}
                    disabled={tenantPending}
                    className="btn-secondary w-full !rounded-xl !py-3.5"
                  >
                    {tenantPending ? 'Signing in...' : 'Sign in with Google'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleTenantProviderLogin('microsoft');
                    }}
                    disabled={tenantPending}
                    className="btn-accent w-full !rounded-xl !py-3.5"
                  >
                    {tenantPending ? 'Signing in...' : 'Sign in with Microsoft'}
                  </button>
                  {pendingProviderLink ? (
                    <p className="rounded-xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-3 py-2 text-sm text-[color:var(--text-muted)]">
                      Next step: sign in with email/password once to link{' '}
                      <strong className="text-slate-900">{getProviderLabel(pendingProviderLink)}</strong>{' '}
                      for future one-click login.
                    </p>
                  ) : null}
                  {tenantError ?? tenantErrorFromQuery ? (
                    <p className="feedback-error">{tenantError ?? tenantErrorFromQuery}</p>
                  ) : null}
                </form>
              )}

              {sessionState?.session ? (
                <div className="space-y-3 rounded-[1.5rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-5">
                  <div className="text-sm text-[color:var(--text-muted)]">
                    Signed in as <span className="font-semibold text-slate-900">{sessionState.session.displayName}</span>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Link
                      href={
                        resolveWorkspacePath(sessionState.session)
                      }
                      className="btn-primary !rounded-full !px-5 !py-2 no-underline"
                    >
                      Open workspace
                    </Link>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="btn-secondary !rounded-full !px-5 !py-2"
                    >
                      Sign out
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
