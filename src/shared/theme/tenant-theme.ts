const DEFAULT_PRIMARY_COLOR = '#0b6e69';
const DEFAULT_SECONDARY_COLOR = '#f97316';

type TenantBrandingInput = {
  primaryColor?: string | null;
  secondaryColor?: string | null;
};

type RgbColor = {
  red: number;
  green: number;
  blue: number;
};

const HEX_COLOR_PATTERN = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

const clamp = (value: number) => Math.max(0, Math.min(255, Math.round(value)));

const normalizeHexColor = (value: string | null | undefined) => {
  const trimmed = value?.trim();

  if (!trimmed || !HEX_COLOR_PATTERN.test(trimmed)) {
    return null;
  }

  if (trimmed.length === 4) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`.toLowerCase();
  }

  return trimmed.toLowerCase();
};

const hexToRgb = (value: string): RgbColor => ({
  red: Number.parseInt(value.slice(1, 3), 16),
  green: Number.parseInt(value.slice(3, 5), 16),
  blue: Number.parseInt(value.slice(5, 7), 16)
});

const rgbToHex = ({ red, green, blue }: RgbColor) =>
  `#${[red, green, blue]
    .map((channel) => clamp(channel).toString(16).padStart(2, '0'))
    .join('')}`;

const mixColors = (baseColor: string, targetColor: string, ratio: number) => {
  const base = hexToRgb(baseColor);
  const target = hexToRgb(targetColor);

  return rgbToHex({
    red: base.red + (target.red - base.red) * ratio,
    green: base.green + (target.green - base.green) * ratio,
    blue: base.blue + (target.blue - base.blue) * ratio
  });
};

const withAlpha = (value: string, alpha: number) => {
  const { red, green, blue } = hexToRgb(value);
  return `rgba(${String(red)}, ${String(green)}, ${String(blue)}, ${String(alpha)})`;
};

export const buildTenantThemeVariables = (branding?: TenantBrandingInput) => {
  const primaryColor =
    normalizeHexColor(branding?.primaryColor) ?? DEFAULT_PRIMARY_COLOR;
  const secondaryColor =
    normalizeHexColor(branding?.secondaryColor) ?? DEFAULT_SECONDARY_COLOR;

  return {
    '--brand': primaryColor,
    '--brand-deep': mixColors(primaryColor, '#000000', 0.14),
    '--brand-soft': mixColors(primaryColor, '#ffffff', 0.9),
    '--brand-ring': withAlpha(primaryColor, 0.16),
    '--brand-selection': withAlpha(primaryColor, 0.18),
    '--accent': secondaryColor,
    '--accent-deep': mixColors(secondaryColor, '#000000', 0.1),
    '--accent-soft': mixColors(secondaryColor, '#ffffff', 0.88)
  } as Record<string, string>;
};

export const tenantThemeUtils = {
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SECONDARY_COLOR,
  normalizeHexColor
};
