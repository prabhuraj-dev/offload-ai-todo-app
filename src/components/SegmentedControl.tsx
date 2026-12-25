import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { haptics } from '../lib/haptics';
import { springs, type as typography, useTheme } from '../theme';
import { Glass } from './Glass';

export interface Segment<T extends string> {
  value: T;
  label: string;
  badge?: number;
}

interface SegmentedControlProps<T extends string> {
  segments: Segment<T>[];
  value: T;
  onChange: (value: T) => void;
  segmentWidth?: number;
  height?: number;
  /** Render on a plain frosted track instead of glass, for use inside sheets. */
  plain?: boolean;
}

const PADDING = 4;

export function SegmentedControl<T extends string>({
  segments,
  value,
  onChange,
  segmentWidth = 92,
  height = 44,
  plain = false,
}: SegmentedControlProps<T>) {
  const theme = useTheme();
  const index = Math.max(
    0,
    segments.findIndex((s) => s.value === value),
  );
  const position = useSharedValue(index);

  useEffect(() => {
    position.set(withSpring(index, springs.snappy));
  }, [index, position]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: position.value * segmentWidth }],
  }));

  const content = (
    <>
      <Animated.View
        style={[
          styles.thumb,
          {
            width: segmentWidth,
            height: height - PADDING * 2,
            borderRadius: (height - PADDING * 2) / 2,
            backgroundColor: theme.scheme === 'dark' ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.95)',
            shadowColor: theme.shadow,
          },
          thumbStyle,
        ]}
      />
      {segments.map((segment) => {
        const selected = segment.value === value;
        return (
          <Pressable
            key={segment.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={segment.badge ? `${segment.label}, ${segment.badge}` : segment.label}
            onPress={() => {
              if (selected) return;
              haptics.tick();
              onChange(segment.value);
            }}
            style={[styles.segment, { width: segmentWidth }]}
          >
            <Text
              style={[
                typography.footnote,
                styles.label,
                { color: selected ? theme.text : theme.textSecondary },
              ]}
            >
              {segment.label}
            </Text>
            {segment.badge ? (
              <Text
                style={[
                  typography.caption,
                  styles.badge,
                  { color: selected ? theme.textSecondary : theme.textTertiary },
                ]}
              >
                {segment.badge > 99 ? '99+' : segment.badge}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </>
  );

  const frame = { height, padding: PADDING, width: segmentWidth * segments.length + PADDING * 2 };
  if (plain) {
    return (
      <View
        accessibilityRole="tablist"
        style={[styles.track, frame, { borderRadius: height / 2, backgroundColor: theme.surface }]}
      >
        {content}
      </View>
    );
  }
  return (
    <Glass accessibilityRole="tablist" radius={height / 2} style={[styles.track, frame]}>
      {content}
    </Glass>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', alignItems: 'center' },
  thumb: {
    position: 'absolute',
    left: PADDING,
    top: PADDING,
    borderCurve: 'continuous',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  segment: { height: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  label: { fontWeight: '600', fontSize: 14 },
  badge: { fontVariant: ['tabular-nums'] },
});
