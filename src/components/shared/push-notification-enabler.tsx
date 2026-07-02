'use client';

import { useEffect, useState, useTransition } from 'react';
import { getFirebaseMessagingToken } from '@/lib/firebase-client';

type PushNotificationEnablerProps = {
  className?: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const getRequestErrorMessage = (body: unknown): string => {
  if (!isRecord(body)) {
    return 'Request failed';
  }

  const error: unknown = body.error;
  if (isRecord(error) && typeof error.message === 'string') {
    return error.message;
  }

  if (typeof body.message === 'string') {
    return body.message;
  }

  return 'Request failed';
};

const registerPushDevice = async (token: string) => {
  const response = await fetch('/api/tenant/push-devices', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      token,
      platform: 'web',
      origin: window.location.origin
    })
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(getRequestErrorMessage(data));
  }

  return data;
};

const getPushDeviceStatus = async (token: string) => {
  const response = await fetch(
    `/api/tenant/push-devices?token=${encodeURIComponent(token)}`,
    {
      method: 'GET',
      credentials: 'include'
    }
  );
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(getRequestErrorMessage(data));
  }

  return data as { enabled: boolean };
};

const disablePushDevice = async (token: string) => {
  const response = await fetch('/api/tenant/push-devices', {
    method: 'DELETE',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      token,
      platform: 'web',
      origin: window.location.origin
    })
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(getRequestErrorMessage(data));
  }

  return data as { enabled: boolean };
};

type PushStatus = 'checking' | 'unsupported' | 'blocked' | 'disabled' | 'enabled';

export function PushNotificationEnabler({
  className
}: PushNotificationEnablerProps) {
  const [status, setStatus] = useState<PushStatus>('checking');
  const [token, setToken] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;

    const loadStatus = async () => {
      setError(null);

      if (!('Notification' in window)) {
        setStatus('unsupported');
        return;
      }

      if (Notification.permission === 'denied') {
        setStatus('blocked');
        return;
      }

      if (Notification.permission !== 'granted') {
        setStatus('disabled');
        return;
      }

      try {
        const nextToken = await getFirebaseMessagingToken();
        if (!nextToken || cancelled) {
          setStatus('disabled');
          return;
        }

        setToken(nextToken);
        const deviceStatus = await getPushDeviceStatus(nextToken);
        setStatus(deviceStatus.enabled ? 'enabled' : 'disabled');
      } catch (statusError) {
        if (!cancelled) {
          setStatus('disabled');
          setError(
            statusError instanceof Error
              ? statusError.message
              : 'Unable to check push notification status'
          );
        }
      }
    };

    void loadStatus();

    return () => {
      cancelled = true;
    };
  }, []);

  const enablePushNotifications = () => {
    startTransition(async () => {
      setError(null);
      setStatusMessage(null);

      try {
        const token = await getFirebaseMessagingToken();
        if (!token) {
          setError('Notification permission was not granted or this browser does not support push notifications.');
          return;
        }

        await registerPushDevice(token);
        setToken(token);
        setStatus('enabled');
        setStatusMessage('Push notifications enabled for this device.');
      } catch (enableError) {
        setError(
          enableError instanceof Error
            ? enableError.message
            : 'Unable to enable push notifications'
        );
      }
    });
  };

  const disablePushNotifications = () => {
    startTransition(async () => {
      setError(null);
      setStatusMessage(null);

      try {
        const currentToken = token ?? (await getFirebaseMessagingToken());
        if (!currentToken) {
          setStatus('disabled');
          setStatusMessage('Push notifications disabled for this device.');
          return;
        }

        await disablePushDevice(currentToken);
        setStatus('disabled');
        setStatusMessage('Push notifications disabled for this device.');
      } catch (disableError) {
        setError(
          disableError instanceof Error
            ? disableError.message
            : 'Unable to disable push notifications'
        );
      }
    });
  };

  const isEnabled = status === 'enabled';
  const isUnavailable = status === 'unsupported' || status === 'blocked';
  const statusLabel =
    status === 'checking'
      ? 'Checking...'
      : status === 'enabled'
        ? 'Enabled'
        : status === 'blocked'
          ? 'Blocked in browser'
          : status === 'unsupported'
            ? 'Not supported'
            : 'Disabled';

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[color:var(--border)] bg-white px-4 py-4">
        <div>
          <p className="text-sm font-semibold text-slate-900">Outside-app notifications</p>
          <p className="mt-1 text-sm text-[color:var(--text-muted)]">
            Status: {statusLabel}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={isEnabled}
          onClick={() => {
            if (isEnabled) {
              disablePushNotifications();
              return;
            }

            enablePushNotifications();
          }}
          disabled={pending || status === 'checking' || isUnavailable}
          className={[
            'relative inline-flex h-8 w-16 items-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-60',
            isEnabled ? 'bg-emerald-600' : 'bg-slate-300'
          ].join(' ')}
        >
          <span
            className={[
              'inline-block h-6 w-6 rounded-full bg-white shadow transition',
              isEnabled ? 'translate-x-9' : 'translate-x-1'
            ].join(' ')}
          />
        </button>
      </div>
      {isUnavailable ? (
        <p className="mt-3 text-sm text-[color:var(--text-muted)]">
          {status === 'blocked'
            ? 'Notifications are blocked in browser settings. Allow them from Chrome site settings to enable this toggle.'
            : 'This browser does not support web push notifications.'}
        </p>
      ) : null}
      {statusMessage ? <p className="feedback-success mt-4">{statusMessage}</p> : null}
      {error ? <p className="feedback-error mt-4">{error}</p> : null}
    </div>
  );
}
