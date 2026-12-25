import { Platform, useColorScheme } from 'react-native';

import { palettes, type Palette } from './colors';

export * from './colors';

export function useTheme(): Palette {
  return palettes[useColorScheme() === 'dark' ? 'dark' : 'light'];
}

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;

export const radii = { row: 18, card: 24, sheet: 34, pill: 999 } as const;

/** SF Pro Rounded on iOS. Other platforms use their system face. */
export const ROUNDED = Platform.select({ ios: 'ui-rounded', default: undefined });

export const type = {
  largeTitle: { fontSize: 34, lineHeight: 40, fontWeight: '700', fontFamily: ROUNDED, letterSpacing: 0.2 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700', fontFamily: ROUNDED },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 20, fontWeight: '500' },
  subhead: { fontSize: 15, lineHeight: 20, fontWeight: '400' },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
} as const;

/** Shared motion vocabulary so every surface moves with the same character. */
export const springs = {
  /** Rows settling into place. */
  layout: { damping: 22, stiffness: 260, mass: 0.9 },
  /** Press feedback and small controls. */
  snappy: { damping: 18, stiffness: 420, mass: 0.6 },
  /** Sheets and large surfaces. */
  sheet: { damping: 28, stiffness: 300, mass: 1 },
  /** Playful overshoot for confirmations. */
  bouncy: { damping: 11, stiffness: 320, mass: 0.7 },
} as const;
