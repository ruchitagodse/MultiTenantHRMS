export const DEVICE_CLASSIFIER_VERSION = 2;

export type DeviceClass =
  | 'computer'
  | 'phone'
  | 'tablet'
  | 'conflicting'
  | 'unknown';

export type ClientDeviceSignals = {
  screenWidth?: number | null;
  screenHeight?: number | null;
  devicePixelRatio?: number | null;
  maxTouchPoints?: number | null;
  orientation?: string | null;
  platform?: string | null;
};

export type DeviceClassification = {
  deviceClass: DeviceClass;
  version: number;
  reasons: string[];
};

type HeaderReader = Pick<Headers, 'get'>;

const normalized = (value?: string | null) =>
  value?.trim().replace(/^"|"$/g, '').toLowerCase() ?? '';

const finitePositive = (value?: number | null) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : null;

export const classifyDevice = (
  headers: HeaderReader,
  signals?: ClientDeviceSignals | null
): DeviceClassification => {
  const userAgent = normalized(headers.get('user-agent'));
  const mobileHint = normalized(headers.get('sec-ch-ua-mobile'));
  const platformHint = normalized(headers.get('sec-ch-ua-platform'));
  const formFactors = normalized(headers.get('sec-ch-ua-form-factors'));
  const clientPlatform = normalized(signals?.platform);
  const width = finitePositive(signals?.screenWidth);
  const height = finitePositive(signals?.screenHeight);
  const shortSide = width && height ? Math.min(width, height) : null;
  const longSide = width && height ? Math.max(width, height) : null;
  const touchPoints = Math.max(0, finitePositive(signals?.maxTouchPoints) ?? 0);
  const hasTouch = touchPoints > 0;

  const mobileHeader = mobileHint === '?1' || formFactors.includes('mobile');
  const tabletHeader = formFactors.includes('tablet');
  const phoneUserAgent =
    /iphone|ipod|windows phone/.test(userAgent) ||
    (/android/.test(userAgent) && /mobile/.test(userAgent));
  const tabletUserAgent =
    /ipad|tablet|kindle|silk/.test(userAgent) ||
    (/android/.test(userAgent) && !/mobile/.test(userAgent));
  const androidPlatform = platformHint === 'android' || clientPlatform === 'android';
  const iosPlatform =
    platformHint === 'ios' || /iphone|ipad|ipod/.test(clientPlatform);
  const desktopPlatform =
    /windows|macos|macintosh|chrome os|cros|linux|x11/.test(platformHint) ||
    /win32|win64|macintel|linux|cros/.test(clientPlatform) ||
    /windows nt|macintosh|cros|x11/.test(userAgent);
  const explicitComputerPlatform =
    /windows|chrome os|cros/.test(platformHint) ||
    /win32|win64|cros/.test(clientPlatform) ||
    /windows nt|cros/.test(userAgent);
  const phoneSizedTouchscreen = Boolean(shortSide && shortSide <= 767 && hasTouch);
  const tabletSizedTouchscreen = Boolean(
    shortSide &&
      longSide &&
      shortSide >= 600 &&
      shortSide <= 1199 &&
      longSide >= 800 &&
      hasTouch
  );

  if (mobileHeader || phoneUserAgent) {
    return {
      deviceClass: 'phone',
      version: DEVICE_CLASSIFIER_VERSION,
      reasons: [mobileHeader ? 'mobile_header' : 'mobile_user_agent']
    };
  }

  if (tabletHeader || tabletUserAgent) {
    return {
      deviceClass: 'tablet',
      version: DEVICE_CLASSIFIER_VERSION,
      reasons: [tabletHeader ? 'tablet_form_factor' : 'tablet_user_agent']
    };
  }

  if (iosPlatform) {
    return {
      deviceClass: tabletSizedTouchscreen ? 'tablet' : 'phone',
      version: DEVICE_CLASSIFIER_VERSION,
      reasons: ['ios_platform']
    };
  }

  if (androidPlatform) {
    return {
      deviceClass: tabletSizedTouchscreen ? 'tablet' : 'phone',
      version: DEVICE_CLASSIFIER_VERSION,
      reasons: ['android_platform']
    };
  }

  if (desktopPlatform && phoneSizedTouchscreen && (!longSide || longSide < 1024)) {
    return {
      deviceClass: 'conflicting',
      version: DEVICE_CLASSIFIER_VERSION,
      reasons: ['desktop_mobile_conflict', 'phone_sized_touchscreen']
    };
  }

  if (
    desktopPlatform &&
    /mac|macintosh/.test(`${platformHint} ${clientPlatform} ${userAgent}`) &&
    tabletSizedTouchscreen &&
    touchPoints > 1
  ) {
    return {
      deviceClass: 'tablet',
      version: DEVICE_CLASSIFIER_VERSION,
      reasons: ['desktop_ipad_conflict', 'tablet_sized_touchscreen']
    };
  }

  if (explicitComputerPlatform) {
    return {
      deviceClass: 'computer',
      version: DEVICE_CLASSIFIER_VERSION,
      reasons: ['explicit_computer_platform']
    };
  }

  if (desktopPlatform && shortSide && longSide && shortSide >= 768 && longSide >= 1024) {
    return {
      deviceClass: 'computer',
      version: DEVICE_CLASSIFIER_VERSION,
      reasons: ['computer_platform_and_screen']
    };
  }

  if (phoneSizedTouchscreen) {
    return {
      deviceClass: 'phone',
      version: DEVICE_CLASSIFIER_VERSION,
      reasons: ['phone_sized_touchscreen']
    };
  }

  if (tabletSizedTouchscreen) {
    return {
      deviceClass: 'tablet',
      version: DEVICE_CLASSIFIER_VERSION,
      reasons: ['tablet_sized_touchscreen']
    };
  }

  return {
    deviceClass: 'unknown',
    version: DEVICE_CLASSIFIER_VERSION,
    reasons: ['insufficient_signals']
  };
};
