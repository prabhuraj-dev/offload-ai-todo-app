import { type ReactNode, useEffect, useState } from 'react';
import {
  Keyboard,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radii, spacing, springs, type as typography, useTheme } from '../theme';
import { Glass, LIQUID_GLASS } from './Glass';

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  /** Keeps the panel from collapsing between steps of different heights. */
  minHeight?: number;
}

const DISMISS_DISTANCE = 110;
const DISMISS_VELOCITY = 900;

/**
 * A floating glass panel that rises from the bottom edge, follows the keyboard,
 * and can be flicked away from its header.
 */
export function Sheet({ visible, onClose, title, subtitle, children, minHeight }: SheetProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const progress = useSharedValue(0);
  const drag = useSharedValue(0);
  // How far below its resting place the panel waits while hidden: fully off screen once measured.
  const travel = useSharedValue(windowHeight);
  const { height: keyboardHeight } = useReanimatedKeyboardAnimation();

  // Mount on the same render that asks to show, and unmount once the exit animation ends.
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (visible) {
      drag.set(0);
      progress.set(withSpring(1, springs.sheet));
    } else {
      Keyboard.dismiss();
      progress.set(
        withTiming(0, { duration: 220 }, (finished) => {
          if (finished) runOnJS(setMounted)(false);
        }),
      );
    }
  }, [visible, drag, progress]);

  const pan = usePanGesture({
    activeOffsetY: [-8, 8],
    onUpdate: (event) => {
      'worklet';
      // Pulling up meets resistance, pulling down follows the finger.
      drag.set(event.translationY > 0 ? event.translationY : event.translationY * 0.15);
    },
    onDeactivate: (event) => {
      'worklet';
      if (event.translationY > DISMISS_DISTANCE || event.velocityY > DISMISS_VELOCITY) {
        runOnJS(onClose)();
      } else {
        drag.set(withSpring(0, springs.sheet));
      }
    },
  });

  const bottomGap = Math.max(insets.bottom, spacing.sm);
  const maxPanelHeight = windowHeight - insets.top - 24 - bottomGap;
  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const panelStyle = useAnimatedStyle(() => {
    // The keyboard height is negative while open. Sit just above it, giving
    // back the safe-area gap the keyboard already covers.
    const keyboardLift = Math.min(0, keyboardHeight.value + bottomGap - spacing.sm);
    return {
      // A tall panel gives up the height the keyboard takes, so its top stays on screen.
      maxHeight: maxPanelHeight + keyboardLift,
      transform: [
        {
          translateY: interpolate(progress.value, [0, 1], [travel.value, 0]) + drag.value + keyboardLift,
        },
      ],
      // Liquid Glass cannot be faded from a parent, so there the panel only slides.
      opacity: LIQUID_GLASS ? 1 : interpolate(progress.value, [0, 0.4], [0, 1], 'clamp'),
    };
  });

  const onPanelLayout = (event: LayoutChangeEvent) => {
    // Room for the gap below the panel and for its shadow.
    travel.set(event.nativeEvent.layout.height + bottomGap + 48);
  };

  if (!mounted) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={visible ? 'auto' : 'none'}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrim }, backdropStyle]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
      </Animated.View>
      <Animated.View
        accessibilityViewIsModal
        onLayout={onPanelLayout}
        style={[styles.panelWrap, { bottom: bottomGap }, panelStyle]}
      >
        <Glass dense radius={radii.sheet} style={[styles.panel, { minHeight }]}>
          <GestureDetector gesture={pan}>
            <View style={styles.header}>
              <View style={[styles.grabber, { backgroundColor: theme.textTertiary }]} />
              {title ? (
                <Text style={[typography.title, styles.title, { color: theme.text }]}>{title}</Text>
              ) : null}
              {subtitle ? (
                <Text style={[typography.subhead, styles.subtitle, { color: theme.textSecondary }]}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
          </GestureDetector>
          {children}
        </Glass>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  panelWrap: {
    position: 'absolute',
    left: spacing.sm,
    right: spacing.sm,
    borderRadius: radii.sheet,
    boxShadow: [{ offsetX: 0, offsetY: 12, blurRadius: 48, color: 'rgba(0,0,0,0.18)' }],
  },
  panel: { flexShrink: 1, paddingBottom: spacing.xl },
  header: { paddingTop: spacing.sm, paddingHorizontal: spacing.xl, paddingBottom: spacing.md },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 5,
    borderRadius: 3,
    marginBottom: spacing.lg,
    opacity: 0.7,
  },
  title: { textAlign: 'left' },
  subtitle: { marginTop: 4 },
});
