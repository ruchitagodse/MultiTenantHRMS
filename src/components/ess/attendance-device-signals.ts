import type { ClientDeviceSignals } from '@/modules/auth-session/device-classification';

export const getAttendanceDeviceSignals = (): ClientDeviceSignals => {
  const userAgentData = (
    navigator as Navigator & { userAgentData?: { platform?: string } }
  ).userAgentData;

  return {
    screenWidth: window.screen.width,
    screenHeight: window.screen.height,
    devicePixelRatio: window.devicePixelRatio,
    maxTouchPoints: navigator.maxTouchPoints,
    orientation: window.screen.orientation?.type ?? null,
    platform: userAgentData?.platform ?? navigator.platform ?? null
  };
};

const readJsonBody = (body?: BodyInit | null): Record<string, unknown> => {
  if (typeof body !== 'string' || !body.trim()) {
    return {};
  }

  try {
    const parsed = JSON.parse(body) as unknown;
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
};

export const withAttendanceDeviceSignals = (
  init: RequestInit = {}
): RequestInit => ({
  ...init,
  body: JSON.stringify({
    ...readJsonBody(init.body),
    deviceSignals: getAttendanceDeviceSignals()
  })
});
