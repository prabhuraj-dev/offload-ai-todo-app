import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { spacing, type as typography, useTheme } from '../theme';
import { Glass } from './Glass';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  body: string;
}

export function EmptyState({ icon, title, body }: EmptyStateProps) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const float = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    float.set(withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [float, reduceMotion]);

  const orbStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -6 * float.value }] }));

  return (
    <View style={styles.wrap}>
      {/* The orb scales in rather than fading: Liquid Glass cannot be faded from a parent. */}
      <Animated.View entering={ZoomIn.springify().damping(16).delay(120)}>
        <Animated.View style={orbStyle}>
          <Glass radius={36} style={styles.orb}>
            {icon}
          </Glass>
        </Animated.View>
      </Animated.View>
      <Animated.View entering={FadeIn.duration(400).delay(180)} style={styles.text}>
        <Text style={[typography.title, styles.center, { color: theme.text }]}>{title}</Text>
        <Text style={[typography.subhead, styles.center, { color: theme.textSecondary }]}>{body}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.xl, paddingTop: 56, paddingHorizontal: spacing.xxl },
  orb: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center' },
  text: { gap: spacing.sm },
  center: { textAlign: 'center' },
});
