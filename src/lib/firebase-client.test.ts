import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { initializeApp } = vi.hoisted(() => ({
  initializeApp: vi.fn(() => ({ name: '[DEFAULT]' }))
}));

vi.mock('firebase/app', () => ({
  getApps: () => [],
  initializeApp
}));

const config = {
  apiKey: 'test-api-key',
  authDomain: 'test.firebaseapp.com',
  projectId: 'test-project',
  storageBucket: 'test.appspot.com',
  messagingSenderId: '123',
  appId: 'test-app'
};

describe('Firebase client initialization', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(['http', 'network', 'json'])('retries after a %s configuration failure', async (failure) => {
    const fetchMock = vi.fn();
    if (failure === 'network') {
      fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    } else {
      fetchMock.mockResolvedValueOnce(
        new Response(failure === 'json' ? 'invalid json' : 'Not Found', {
          status: failure === 'http' ? 404 : 200
        })
      );
    }
    fetchMock.mockResolvedValueOnce(Response.json(config));
    vi.stubGlobal('fetch', fetchMock);
    const { getFirebaseApp } = await import('./firebase-client');

    await expect(getFirebaseApp()).rejects.toThrow();
    await expect(getFirebaseApp()).resolves.toEqual({ name: '[DEFAULT]' });
    await getFirebaseApp();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(initializeApp).toHaveBeenCalledExactlyOnceWith(config);
  });

  it('shares initialization across concurrent callers', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json(config));
    vi.stubGlobal('fetch', fetchMock);
    const { getFirebaseApp } = await import('./firebase-client');

    const [first, second] = await Promise.all([getFirebaseApp(), getFirebaseApp()]);

    expect(first).toBe(second);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(initializeApp).toHaveBeenCalledTimes(1);
  });
});
