import { Sparkles } from 'lucide-react-native';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing, springs, type as typography, useTheme, withAlpha } from '../theme';
import { COMPOSER_HEIGHT } from './Composer';
import { Glass } from './Glass';
import { PressableScale } from './PressableScale';

interface SelectionBarProps {
  visible: boolean;
  /** How many todos are picked, out of how many could be. */
  count: number;
  total: number;
  onCancel: () => void;
  onToggleAll: () => void;
  onSort: () => void;
}

/** Takes the composer's place while todos are being picked for AI to sort again. */
export function SelectionBar({ visible, count, total, onCancel, onToggleAll, onSort }: SelectionBarProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const shown = useSharedValue(visible ? 1 : 0);
  const bottomGap = Math.max(insets.bottom, spacing.md);
  const all = total > 0 && count === total;

  useEffect(() => {
    shown.set(withSpring(visible ? 1 : 0, springs.sheet));
  }, [visible, shown]);

  // Liquid Glass cannot be faded from a parent, so the bar slides in from below the screen.
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - shown.value) * (COMPOSER_HEIGHT + bottomGap + 60) }],
  }));

  return (
    <Animated.View
      pointerEvents={visible ? 'box-none' : 'none'}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
      style={[
        styles.dock,
        { bottom: bottomGap },
        { boxShadow: [{ offsetX: 0, offsetY: 8, blurRadius: 32, color: withAlpha(theme.shadow, 0.16) }] },
        style,
      ]}
    >
      <Glass radius={COMPOSER_HEIGHT / 2} style={styles.bar}>
        <PressableScale accessibilityLabel="Cancel" haptic="light" hitSlop={8} onPress={onCancel}>
          <Text style={[typography.subhead, styles.quiet, { color: theme.textSecondary }]}>Cancel</Text>
        </PressableScale>
        <View style={styles.middle}>
          <Text
            numberOfLines={1}
            accessibilityLiveRegion="polite"
            style={[typography.subhead, styles.count, { color: theme.text }]}
          >
            {count === 0 ? 'Pick todos' : `${count} selected`}
          </Text>
          <PressableScale
            accessibilityLabel={all ? 'Clear selection' : 'Select all'}
            haptic="tick"
            hitSlop={8}
            onPress={onToggleAll}
          >
            <Text style={[typography.subhead, styles.quiet, { color: theme.accent }]}>
              {all ? 'None' : 'All'}
            </Text>
          </PressableScale>
        </View>
        <PressableScale
          accessibilityLabel={`Sort ${count} with AI`}
          disabled={count === 0}
          haptic="medium"
          scaleTo={0.94}
          onPress={onSort}
          style={[styles.sort, { backgroundColor: theme.accent }]}
        >
          <Sparkles size={16} color={theme.onAccent} strokeWidth={2.4} />
          <Text style={[typography.subhead, styles.sortLabel, { color: theme.onAccent }]}>Sort</Text>
        </PressableScale>
      </Glass>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dock: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    borderRadius: COMPOSER_HEIGHT / 2,
  },
  bar: {
    height: COMPOSER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.xl,
    paddingRight: spacing.sm,
    gap: spacing.md,
  },
  middle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  quiet: { fontWeight: '600' },
  count: { fontWeight: '600', fontVariant: ['tabular-nums'], flexShrink: 1 },
  sort: {
    height: 38,
    borderRadius: 19,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sortLabel: { fontWeight: '700' },
});
