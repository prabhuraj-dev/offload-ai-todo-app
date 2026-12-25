import { LinearGradient } from 'expo-linear-gradient';
import { CircleAlert, Sparkles } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { spacing, springs, type as typography, useTheme } from '../theme';
import { Glass, LIQUID_GLASS } from './Glass';
import { PressableScale } from './PressableScale';

export interface StatusNotice {
  kind: 'working' | 'success' | 'error';
  message: string;
  /** Something the user can do about it, such as trying again. */
  action?: { label: string; onPress: () => void };
}

interface StatusPillProps {
  notice: StatusNotice | null;
}

/** How far above the pill its shade starts clearing the list. */
const SHADE_LEAD = 40;

/** A small glass capsule, floating above the composer, that reports what the app is doing. */
export function StatusPill({ notice }: StatusPillProps) {
  const theme = useTheme();
  // Keep the last notice on screen while it animates away.
  const [shown, setShown] = useState<StatusNotice | null>(notice);
  const visible = useSharedValue(0);
  if (notice && (notice.kind !== shown?.kind || notice.message !== shown.message)) setShown(notice);

  useEffect(() => {
    if (notice) {
      visible.set(withSpring(1, springs.snappy));
    } else {
      visible.set(
        withTiming(0, { duration: 200 }, (finished) => {
          if (finished) runOnJS(setShown)(null);
        }),
      );
    }
  }, [notice, visible]);

  const style = useAnimatedStyle(() => ({
    // Liquid Glass cannot be faded from a parent: there the material fades itself and only the content dims.
    opacity: LIQUID_GLASS ? 1 : visible.value,
    transform: [
      { translateY: interpolate(visible.value, [0, 1], [12, 0]) },
      { scale: interpolate(visible.value, [0, 1], [0.94, 1]) },
    ],
  }));

  const contentStyle = useAnimatedStyle(() => ({ opacity: LIQUID_GLASS ? visible.value : 1 }));
  const shadeStyle = useAnimatedStyle(() => ({ opacity: visible.value }));

  if (!shown) return null;
  const failed = shown.kind === 'error';

  return (
    <>
      {/* The pill floats over the list: a shade clears the rows behind it so they do not show through the glass. */}
      <Animated.View pointerEvents="none" style={[styles.shade, shadeStyle]}>
        <LinearGradient
          colors={[theme.backgroundClear, theme.background]}
          locations={[0, 0.45]}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <Animated.View pointerEvents="box-none" style={[styles.wrap, style]}>
        <Glass radius={20} visible={!!notice} style={styles.pill} accessibilityLiveRegion="polite">
          <Animated.View style={[styles.content, contentStyle]}>
            {failed ? (
              <CircleAlert size={15} color={theme.danger} strokeWidth={2.4} />
            ) : (
              <Sparkles size={15} color={theme.accent} strokeWidth={2.4} />
            )}
            {/* Progress stays on one line. A failure may need two to say what went wrong. */}
            <Text
              numberOfLines={failed ? 2 : 1}
              style={[typography.footnote, styles.text, { color: theme.text }]}
            >
              {shown.message}
            </Text>
            {shown.action ? (
              <PressableScale
                accessibilityLabel={shown.action.label}
                hitSlop={10}
                haptic="light"
                onPress={shown.action.onPress}
              >
                <Text style={[typography.footnote, styles.action, { color: theme.accent }]}>
                  {shown.action.label}
                </Text>
              </PressableScale>
            ) : null}
          </Animated.View>
        </Glass>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  shade: { position: 'absolute', left: -spacing.md, right: -spacing.md, top: -SHADE_LEAD, bottom: 0 },
  wrap: { alignItems: 'center', paddingHorizontal: spacing.sm },
  pill: { minHeight: 40, maxWidth: '100%', justifyContent: 'center' },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
  },
  text: { flexShrink: 1 },
  action: { fontWeight: '700' },
});
