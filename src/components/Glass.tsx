import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform, StyleSheet, View, type ViewProps } from 'react-native';

import { useTheme } from '../theme';

function detectLiquidGlass(): boolean {
  if (Platform.OS !== 'ios') return false;
  try {
    return isLiquidGlassAvailable();
  } catch {
    return false;
  }
}

/** True on iOS 26+, where the system renders real Liquid Glass. */
export const LIQUID_GLASS = detectLiquidGlass();

export interface GlassProps extends ViewProps {
  radius?: number;
  /** Colors the glass. On the fallback it replaces the neutral frost. */
  tint?: string;
  /** Lets the glass react to touch (iOS 26+). Use for controls, not panels. */
  interactive?: boolean;
  variant?: 'regular' | 'clear';
  /** For panels full of text: a heavier frost where Liquid Glass is missing. */
  dense?: boolean;
}

/**
 * The app's one glass material. Liquid Glass where the system has it, and a
 * blurred, frosted panel with a light rim everywhere else.
 */
export function Glass({
  radius = 24,
  tint,
  interactive,
  variant = 'regular',
  dense,
  style,
  children,
  ...rest
}: GlassProps) {
  const theme = useTheme();

  if (LIQUID_GLASS) {
    return (
      <GlassView
        glassEffectStyle={variant}
        tintColor={tint}
        isInteractive={interactive}
        style={[{ borderRadius: radius, borderCurve: 'continuous' }, style]}
        {...rest}
      >
        {children}
      </GlassView>
    );
  }

  return (
    <View
      style={[styles.fallback, { borderRadius: radius, borderColor: theme.glassBorder }, style]}
      {...rest}
    >
      <BlurView
        intensity={theme.scheme === 'dark' ? 40 : 55}
        tint={theme.scheme === 'dark' ? 'dark' : 'light'}
        style={styles.backdrop}
      />
      <View
        pointerEvents="none"
        style={[
          styles.backdrop,
          { backgroundColor: tint ?? (dense ? theme.glassFallbackDense : theme.glassFallback) },
        ]}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // Behind the content on every platform: on web, positioned layers would
  // otherwise paint over unpositioned children such as icons and inputs.
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: -1 },
  fallback: {
    overflow: 'hidden',
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
