'use client';

import { useEffect } from 'react';
import {
  getFirebaseMessagingServiceWorkerRegistration,
  getFirebaseMessagingToken,
  onFirebaseForegroundMessage
} from '@/lib/firebase-client';

const registerCurrentPushOrigin = async (token: string) => {
  await fetch('/api/tenant/push-devices', {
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
};

export function PushNotificationListener() {
  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;

    const refreshPushOrigin = () => {
      if (!('Notification' in window) || Notification.permission !== 'granted') {
        return;
      }

      void getFirebaseMessagingToken()
        .then((token) => {
          if (!token || cancelled) {
            return;
          }

          return registerCurrentPushOrigin(token);
        })
        .catch(() => undefined);
    };

    refreshPushOrigin();
    window.addEventListener('focus', refreshPushOrigin);
    document.addEventListener('visibilitychange', refreshPushOrigin);

    void onFirebaseForegroundMessage((payload) => {
      if (
        !('Notification' in window) ||
        Notification.permission !== 'granted' ||
        !('serviceWorker' in navigator)
      ) {
        return;
      }

      const notification = payload.notification;
      const title = notification?.title ?? 'Notification';
      const body = notification?.body ?? '';
      const actionUrl = payload.data?.actionUrl || '/';
      void getFirebaseMessagingServiceWorkerRegistration()
        .then((registration) => {
          if (!registration) {
            return;
          }

          return registration.showNotification(title, {
            body,
            icon: notification?.icon ?? '/icons/icon-192x192.png',
            data: { actionUrl }
          });
        })
        .catch(() => undefined);
    }).then((cleanup) => {
      if (cancelled) {
        cleanup();
        return;
      }

      unsubscribe = cleanup;
    });

    return () => {
      cancelled = true;
      window.removeEventListener('focus', refreshPushOrigin);
      document.removeEventListener('visibilitychange', refreshPushOrigin);
      unsubscribe?.();
    };
  }, []);

  return null;
}
