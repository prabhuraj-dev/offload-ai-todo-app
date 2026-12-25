import { Inbox, Zap } from 'lucide-react-native';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Section } from '../../store/logic';
import type { Category } from '../../store/types';
import {
  categoryColors,
  INBOX_COLOR,
  PRIORITY_COLOR,
  spacing,
  type as typography,
  useTheme,
} from '../../theme';
import { HEADER_HEIGHT } from './layout';

interface GroupHeaderProps {
  section: Section;
  /** Short status shown on the right, such as AI progress for the Inbox. */
  hint?: string | null;
  /** While todos are being picked, a header picks or clears its whole group. */
  selecting?: boolean;
  onPress?: (category: Category) => void;
  onSelect?: (section: Section) => void;
}

const names = { priority: 'Priority', inbox: 'Inbox' } as const;

export const GroupHeader = memo(function GroupHeader({
  section,
  hint,
  selecting = false,
  onPress,
  onSelect,
}: GroupHeaderProps) {
  const theme = useTheme();
  const { category, kind } = section;
  const count = section.todos.length;
  const name = kind === 'category' ? (category?.name ?? '') : names[kind];
  const empty = count === 0;
  const pressable = selecting ? !empty && !!onSelect : !!category && !!onPress;

  return (
    <Pressable
      accessibilityRole={pressable ? 'button' : 'header'}
      accessibilityLabel={`${name}, ${count} ${count === 1 ? 'item' : 'items'}`}
      accessibilityHint={pressable ? (selecting ? 'Selects this group' : 'Edits this group') : undefined}
      disabled={!pressable}
      onPress={() => {
        if (selecting) onSelect?.(section);
        else if (category) onPress?.(category);
      }}
      style={[styles.header, empty ? styles.empty : null]}
    >
      {kind === 'priority' ? (
        <Zap size={14} color={PRIORITY_COLOR} fill={PRIORITY_COLOR} strokeWidth={2.2} />
      ) : kind === 'inbox' ? (
        <Inbox size={14} color={INBOX_COLOR} strokeWidth={2.4} />
      ) : (
        <View style={[styles.dot, { backgroundColor: categoryColors[category?.color ?? 'slate'] }]} />
      )}
      <Text numberOfLines={1} style={[typography.caption, styles.name, { color: theme.textSecondary }]}>
        {name}
      </Text>
      {empty ? null : (
        <Text style={[typography.caption, styles.count, { color: theme.textTertiary }]}>{count}</Text>
      )}
      <View style={styles.spacer} />
      {hint ? (
        <Text numberOfLines={1} style={[typography.caption, styles.hint, { color: theme.accent }]}>
          {hint}
        </Text>
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  header: {
    height: HEADER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xs + 2,
    paddingTop: 6,
  },
  empty: { opacity: 0.55 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  name: { fontSize: 13, letterSpacing: 0.7, textTransform: 'uppercase', flexShrink: 1 },
  count: { fontSize: 13, fontVariant: ['tabular-nums'] },
  spacer: { flex: 1 },
  hint: { fontSize: 12, fontWeight: '600', flexShrink: 0 },
});
