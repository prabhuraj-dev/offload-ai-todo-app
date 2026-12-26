import { Sparkles, TextAlignStart } from 'lucide-react-native';
import { memo, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  interpolateColor,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { haptics } from '../../lib/haptics';
import type { Todo } from '../../store/types';
import { radii, spacing, type as typography, useTheme } from '../../theme';
import { Checkbox } from '../Checkbox';
import { ROW_HEIGHT } from './layout';

interface TodoRowProps {
  todo: Todo;
  color: string;
  /** The todo is with the AI right now. */
  sorting: boolean;
  /** The todo's group, named on the row where the section does not say it. */
  tag?: string | null;
  /** Todos are being picked for AI: the row selects instead of checking off or opening. */
  selecting?: boolean;
  selected?: boolean;
  onToggle: (id: string) => void;
  onPress: (todo: Todo) => void;
  onSelect?: (id: string) => void;
}

/** Long enough to enjoy the check landing before the row leaves. */
const CHECK_HOLD_MS = 360;
const UNCHECK_HOLD_MS = 140;

function SortingMark({ color }: { color: string }) {
  const pulse = useSharedValue(0);
  useEffect(() => {
    pulse.set(withRepeat(withTiming(1, { duration: 800, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [pulse]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 1], [0.35, 1]),
    transform: [{ scale: interpolate(pulse.value, [0, 1], [0.86, 1.08]) }],
  }));
  return (
    <Animated.View style={style} accessibilityLabel="Sorting">
      <Sparkles size={16} color={color} strokeWidth={2.2} />
    </Animated.View>
  );
}

export const TodoRow = memo(function TodoRow({
  todo,
  color,
  sorting,
  tag,
  selecting = false,
  selected = false,
  onToggle,
  onPress,
  onSelect,
}: TodoRowProps) {
  const theme = useTheme();
  const [checked, setChecked] = useState(todo.done);
  const [syncedDone, setSyncedDone] = useState(todo.done);
  const busy = useRef(false);
  const struck = useSharedValue(todo.done ? 1 : 0);
  const leaving = useSharedValue(0);

  // The store is the source of truth: follow it whenever it changes underneath the row.
  if (syncedDone !== todo.done) {
    setSyncedDone(todo.done);
    setChecked(todo.done);
  }

  useEffect(() => {
    busy.current = false;
  }, [todo.done]);

  useEffect(() => {
    struck.set(withTiming(checked ? 1 : 0, { duration: 220 }));
  }, [checked, struck]);

  const toggle = () => {
    if (busy.current) return;
    busy.current = true;
    const next = !checked;
    setChecked(next);
    if (next) haptics.success();
    else haptics.light();
    // Let the check land, then fade the row out before it changes lists, so the
    // rows below glide up into the gap instead of snapping.
    setTimeout(
      () => {
        leaving.set(
          withTiming(1, { duration: 190, easing: Easing.out(Easing.quad) }, () => {
            runOnJS(onToggle)(todo.id);
          }),
        );
      },
      next ? CHECK_HOLD_MS : UNCHECK_HOLD_MS,
    );
  };

  const select = () => {
    haptics.tick();
    onSelect?.(todo.id);
  };

  const cardStyle = useAnimatedStyle(() => ({
    opacity: 1 - leaving.value,
    transform: [{ scale: 1 - leaving.value * 0.04 }],
  }));
  const textStyle = useAnimatedStyle(() => ({
    color: interpolateColor(struck.value, [0, 1], [theme.text, theme.textTertiary]),
  }));

  return (
    <Animated.View
      style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }, cardStyle]}
    >
      {selecting ? (
        <Checkbox
          checked={selected}
          color={theme.accent}
          onToggle={select}
          label={selected ? `Deselect ${todo.text}` : `Select ${todo.text}`}
        />
      ) : (
        <Checkbox
          checked={checked}
          color={color}
          onToggle={toggle}
          label={checked ? `Mark ${todo.text} as not done` : `Mark ${todo.text} as done`}
        />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={todo.text}
        accessibilityState={selecting ? { selected } : undefined}
        accessibilityHint={
          selecting
            ? 'Selects this todo for sorting.'
            : 'Opens this todo for editing. Touch and hold to move it.'
        }
        onPress={selecting ? select : () => onPress(todo)}
        style={styles.textArea}
      >
        <Animated.Text numberOfLines={2} style={[typography.body, textStyle, checked ? styles.struck : null]}>
          {todo.text}
        </Animated.Text>
      </Pressable>
      {todo.notes ? (
        <View accessible accessibilityLabel="Has notes">
          <TextAlignStart size={15} color={theme.textTertiary} strokeWidth={2.2} />
        </View>
      ) : null}
      {tag ? (
        <Text numberOfLines={1} style={[typography.caption, styles.tag, { color: theme.textTertiary }]}>
          {tag}
        </Text>
      ) : null}
      {sorting ? <SortingMark color={theme.accent} /> : null}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  card: {
    height: ROW_HEIGHT,
    borderRadius: radii.row,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  textArea: { flex: 1, alignSelf: 'stretch', justifyContent: 'center' },
  struck: { textDecorationLine: 'line-through' },
  tag: { maxWidth: 88, flexShrink: 0 },
});
