export async function requestJson<T>(input: RequestInfo, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');
  const response = await fetch(input, { ...init, credentials: 'include', headers });
  const payload: unknown = await response.json().catch(() => null);
  const errorPayload = payload as { error?: { message?: string } } | null;
  if (!response.ok) throw new Error(errorPayload?.error?.message ?? `Request failed (${String(response.status)})`);
  return payload as T;
}
