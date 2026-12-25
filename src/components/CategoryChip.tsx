import { Plus } from 'lucide-react-native';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import type { Category } from '../store/types';
import { categoryColors, INBOX_COLOR, spacing, type as typography, useTheme } from '../theme';
import { PressableScale } from './PressableScale';

interface ChipProps {
  label: string;
  color: string;
  selected: boolean;
  onPress: () => void;
}

export function CategoryChip({ label, color, selected, onPress }: ChipProps) {
  const theme = useTheme();
  return (
    <PressableScale
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      haptic="tick"
      onPress={onPress}
      style={[
        styles.chip,
        selected
          ? { backgroundColor: color, borderColor: color }
          : { backgroundColor: theme.surfaceRaised, borderColor: theme.surfaceBorder },
      ]}
    >
      <View style={[styles.dot, { backgroundColor: selected ? '#FFFFFF' : color }]} />
      <Text
        numberOfLines={1}
        style={[typography.footnote, styles.label, { color: selected ? '#FFFFFF' : theme.text }]}
      >
        {label}
      </Text>
    </PressableScale>
  );
}

interface ChipRowProps {
  /** Horizontal inset of the first and last chip, to line up with surrounding content. */
  inset?: number;
  categories: Category[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** Adds an explicit Inbox chip, for places where "no group" must be choosable. */
  includeInbox?: boolean;
  onAdd?: () => void;
}

/** A horizontally scrolling row of group chips, ending in an optional "new group" chip. */
export function ChipRow({
  categories,
  selectedId,
  onSelect,
  includeInbox,
  onAdd,
  inset = spacing.lg,
}: ChipRowProps) {
  const theme = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="always"
      contentContainerStyle={[styles.row, { paddingHorizontal: inset }]}
    >
      {includeInbox ? (
        <CategoryChip
          label="Inbox"
          color={INBOX_COLOR}
          selected={selectedId === null}
          onPress={() => onSelect(null)}
        />
      ) : null}
      {categories.map((category) => (
        <CategoryChip
          key={category.id}
          label={category.name}
          color={categoryColors[category.color]}
          selected={selectedId === category.id}
          // Without an Inbox chip, tapping the active chip again clears it.
          onPress={() => onSelect(!includeInbox && selectedId === category.id ? null : category.id)}
        />
      ))}
      {onAdd ? (
        <PressableScale
          accessibilityLabel="New group"
          haptic="tick"
          onPress={onAdd}
          style={[styles.chip, styles.add, { borderColor: theme.textTertiary }]}
        >
          <Plus size={14} color={theme.textSecondary} strokeWidth={2.6} />
          <Text style={[typography.footnote, styles.label, { color: theme.textSecondary }]}>New group</Text>
        </PressableScale>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm, alignItems: 'center' },
  chip: {
    height: 36,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    maxWidth: 200,
  },
  add: { backgroundColor: 'transparent', borderStyle: 'dashed', borderWidth: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  label: { fontWeight: '600', fontSize: 14 },
});
