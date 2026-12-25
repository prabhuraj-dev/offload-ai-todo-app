import { BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View, type ViewProps } from 'react-native';

import { useTheme } from '../theme';

function detectLiquidGlass(): boolean {
  if (Platform.OS !== 'ios') return false;
  try {
    return isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
  } catch {
    return false;
  }
}

/**
 * True on iOS 26+, where the system renders real Liquid Glass.
 *
 * Liquid Glass stops rendering when it, or any view above it, has an opacity
 * below 1. Where this is true, move and scale glass instead of fading it, and
 * use the `visible` prop to let the system fade the material itself.
 */
export const LIQUID_GLASS = detectLiquidGlass();

const MATERIALIZE_SECONDS = 0.22;

export interface GlassProps extends ViewProps {
  radius?: number;
  /** Colors the glass. On the fallback it replaces the neutral frost. */
  tint?: string;
  /** Lets the glass react to touch (iOS 26+). Use for controls, not panels. */
  interactive?: boolean;
  variant?: 'regular' | 'clear';
  /** For panels full of text: a heavier frost where Liquid Glass is missing. */
  dense?: boolean;
  /**
   * Fades the material in and out natively on Liquid Glass, which a parent's
   * opacity cannot do. The fallback ignores it: fade its parent instead.
   */
  visible?: boolean;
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
  visible,
  style,
  children,
  ...rest
}: GlassProps) {
  const theme = useTheme();
  // Start without the material for one frame, so a glass that mounts visible still fades in.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setSettled(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  if (LIQUID_GLASS) {
    return (
      <GlassView
        glassEffectStyle={
          visible === undefined
            ? variant
            : {
                style: visible && settled ? variant : 'none',
                animate: true,
                animationDuration: MATERIALIZE_SECONDS,
              }
        }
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
