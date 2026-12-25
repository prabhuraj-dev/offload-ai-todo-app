export type Scheme = 'light' | 'dark';

export interface Palette {
  scheme: Scheme;
  background: string;
  aurora: readonly [string, string, string, string];
  auroraOpacity: number;
  text: string;
  textSecondary: string;
  textTertiary: string;
  /** Frosted fill for content rows. Cheap: no live blur behind it. */
  surface: string;
  surfaceBorder: string;
  surfaceRaised: string;
  /** Tint laid over the blur when native Liquid Glass is unavailable. */
  glassFallback: string;
  /** Fallback frost for panels that hold dense content, such as sheets. */
  glassFallbackDense: string;
  glassBorder: string;
  scrim: string;
  /** The background at zero alpha, for edge fades over scrolling content. */
  backgroundClear: string;
  accent: string;
  onAccent: string;
  danger: string;
  success: string;
  shadow: string;
}

export const palettes: Record<Scheme, Palette> = {
  light: {
    scheme: 'light',
    background: '#F3F1FB',
    aurora: ['#B7A4FF', '#FFBBD6', '#9FDCFF', '#FFDDAA'],
    auroraOpacity: 0.85,
    text: '#15131F',
    textSecondary: 'rgba(21,19,31,0.58)',
    textTertiary: 'rgba(21,19,31,0.36)',
    surface: 'rgba(255,255,255,0.64)',
    surfaceBorder: 'rgba(255,255,255,0.92)',
    surfaceRaised: 'rgba(255,255,255,0.94)',
    glassFallback: 'rgba(255,255,255,0.72)',
    glassFallbackDense: 'rgba(250,249,255,0.9)',
    glassBorder: 'rgba(255,255,255,0.85)',
    scrim: 'rgba(15,12,32,0.28)',
    backgroundClear: 'rgba(243,241,251,0)',
    accent: '#6A4DFF',
    onAccent: '#FFFFFF',
    danger: '#E5484D',
    success: '#2EB67D',
    shadow: '#3B2A8C',
  },
  dark: {
    scheme: 'dark',
    background: '#0A0912',
    aurora: ['#5236D6', '#B02C6C', '#0D6E9E', '#8A4B12'],
    auroraOpacity: 0.6,
    text: '#F6F4FF',
    textSecondary: 'rgba(246,244,255,0.62)',
    textTertiary: 'rgba(246,244,255,0.38)',
    surface: 'rgba(255,255,255,0.075)',
    surfaceBorder: 'rgba(255,255,255,0.13)',
    surfaceRaised: 'rgba(58,54,84,0.96)',
    glassFallback: 'rgba(30,28,48,0.72)',
    glassFallbackDense: 'rgba(26,24,42,0.9)',
    glassBorder: 'rgba(255,255,255,0.16)',
    scrim: 'rgba(0,0,0,0.5)',
    backgroundClear: 'rgba(10,9,18,0)',
    accent: '#9C89FF',
    onAccent: '#0A0912',
    danger: '#FF6369',
    success: '#3DD68C',
    shadow: '#000000',
  },
};

/** Stable keys are persisted, so never rename them. */
export const categoryColors = {
  violet: '#7C5CFF',
  blue: '#2F8CFF',
  teal: '#12B5A6',
  green: '#34C26B',
  amber: '#F5A524',
  orange: '#FF7A45',
  pink: '#FF4F8B',
  slate: '#7B8499',
} as const;

export type CategoryColor = keyof typeof categoryColors;

export const categoryColorKeys = Object.keys(categoryColors) as CategoryColor[];

export const INBOX_COLOR = '#9A96AD';

/** The Priority section's own color: warm, so it reads as "soon" next to any group color. */
export const PRIORITY_COLOR = '#F5A524';

/** A `#RRGGBB` color at the given opacity, for shadows and washes. */
export function withAlpha(hex: string, alpha: number): string {
  const value = parseInt(hex.slice(1), 16);
  return `rgba(${(value >> 16) & 255},${(value >> 8) & 255},${value & 255},${alpha})`;
}
