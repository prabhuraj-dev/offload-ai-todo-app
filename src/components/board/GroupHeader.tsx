import { Inbox } from 'lucide-react-native';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Category } from '../../store/types';
import { categoryColors, INBOX_COLOR, spacing, type as typography, useTheme } from '../../theme';
import { HEADER_HEIGHT } from './layout';

interface GroupHeaderProps {
  category: Category | null;
  count: number;
  /** Short status shown on the right, such as AI progress for the Inbox. */
  hint?: string | null;
  onPress?: (category: Category) => void;
}

export const GroupHeader = memo(function GroupHeader({ category, count, hint, onPress }: GroupHeaderProps) {
  const theme = useTheme();
  const name = category?.name ?? 'Inbox';
  const empty = count === 0;

  return (
    <Pressable
      accessibilityRole={category ? 'button' : 'header'}
      accessibilityLabel={`${name}, ${count} ${count === 1 ? 'item' : 'items'}`}
      accessibilityHint={category ? 'Edits this group' : undefined}
      disabled={!category || !onPress}
      onPress={() => category && onPress?.(category)}
      style={[styles.header, empty ? styles.empty : null]}
    >
      {category ? (
        <View style={[styles.dot, { backgroundColor: categoryColors[category.color] }]} />
      ) : (
        <Inbox size={14} color={INBOX_COLOR} strokeWidth={2.4} />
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
