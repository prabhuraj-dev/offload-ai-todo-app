import { Check } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { springs } from '../theme';

interface CheckboxProps {
  checked: boolean;
  color: string;
  onToggle: () => void;
  label: string;
  size?: number;
}

export function Checkbox({ checked, color, onToggle, label, size = 24 }: CheckboxProps) {
  const progress = useSharedValue(checked ? 1 : 0);
  const tick = useSharedValue(checked ? 1 : 0);

  useEffect(() => {
    progress.set(checked ? withSpring(1, springs.bouncy) : withTiming(0, { duration: 160 }));
    // The tick lands a beat after the fill, which reads as a deliberate stamp.
    tick.set(checked ? withDelay(70, withSpring(1, springs.bouncy)) : withTiming(0, { duration: 100 }));
  }, [checked, progress, tick]);

  const fillStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: interpolate(progress.value, [0, 1], [0.4, 1]) }],
  }));
  const tickStyle = useAnimatedStyle(() => ({
    opacity: tick.value,
    transform: [{ scale: interpolate(tick.value, [0, 1], [0.3, 1]) }],
  }));

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      hitSlop={12}
      onPress={onToggle}
      style={[styles.ring, { width: size, height: size, borderRadius: size / 2, borderColor: color }]}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { margin: -2, borderRadius: size / 2, backgroundColor: color },
          fillStyle,
        ]}
      />
      <Animated.View style={tickStyle}>
        <Check size={size * 0.62} color="#FFFFFF" strokeWidth={3.2} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ring: {
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
