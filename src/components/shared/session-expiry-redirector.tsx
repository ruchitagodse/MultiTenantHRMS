'use client';

import { useEffect } from 'react';

const AUTH_ENDPOINT_PREFIXES = ['/api/auth/', '/api/public/'];

export function SessionExpiryRedirector() {
  useEffect(() => {
    const originalFetch = window.fetch.bind(window);
    let redirecting = false;

    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await originalFetch(input, init);

      if (response.status !== 401 || redirecting) {
        return response;
      }

      const requestUrl =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      let pathname: string;
      try {
        pathname = new URL(requestUrl, window.location.origin).pathname;
      } catch {
        return response;
      }

      if (
        !pathname.startsWith('/api/') ||
        AUTH_ENDPOINT_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
        window.location.pathname === '/'
      ) {
        return response;
      }

      redirecting = true;
      const loginUrl = new URL('/', window.location.origin);
      loginUrl.searchParams.set(
        'returnTo',
        `${window.location.pathname}${window.location.search}${window.location.hash}`
      );
      window.location.assign(loginUrl.toString());
      return response;
    };

    return () => {
      window.fetch = originalFetch;
    };
  }, []);

  return null;
}
