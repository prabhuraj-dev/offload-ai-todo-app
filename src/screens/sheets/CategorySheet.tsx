import { Check, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PressableScale } from '../../components/PressableScale';
import { Sheet } from '../../components/Sheet';
import { Button, Field, SectionLabel } from '../../components/ui';
import { confirm } from '../../lib/confirm';
import { haptics } from '../../lib/haptics';
import { MAX_CATEGORY_NAME_LENGTH, nextCategoryColor } from '../../store/logic';
import { useTodoStore } from '../../store/todoStore';
import { categoryColorKeys, categoryColors, type CategoryColor, spacing, useTheme } from '../../theme';

export type CategorySheetTarget = { mode: 'new' } | { mode: 'edit'; id: string } | null;

interface CategorySheetProps {
  target: CategorySheetTarget;
  onClose: () => void;
  /** Called with the id of a newly created group. */
  onCreated?: (id: string) => void;
}

export function CategorySheet({ target, onClose, onCreated }: CategorySheetProps) {
  const theme = useTheme();
  const categories = useTodoStore((s) => s.categories);
  const addCategory = useTodoStore((s) => s.addCategory);
  const updateCategory = useTodoStore((s) => s.updateCategory);
  const deleteCategory = useTodoStore((s) => s.deleteCategory);
  const editingId = target?.mode === 'edit' ? target.id : null;
  const existing = categories.find((c) => c.id === editingId);
  const [name, setName] = useState('');
  const [color, setColor] = useState<CategoryColor>('violet');

  // Reset the draft only when the sheet opens for a different target.
  const draftKey = target ? `${target.mode}:${editingId ?? ''}` : null;
  const [syncedKey, setSyncedKey] = useState<string | null>(null);
  if (syncedKey !== draftKey) {
    setSyncedKey(draftKey);
    if (target) {
      setName(existing?.name ?? '');
      setColor(existing?.color ?? nextCategoryColor(categories));
    }
  }

  const save = () => {
    if (!name.trim()) {
      onClose();
      return;
    }
    if (editingId) updateCategory(editingId, { name, color });
    else {
      const id = addCategory(name, color);
      if (id) onCreated?.(id);
    }
    haptics.light();
    onClose();
  };

  const remove = async () => {
    if (!existing) return;
    const ok = await confirm({
      title: `Delete "${existing.name}"?`,
      message: 'Its todos move to the Inbox. Nothing else is deleted.',
      confirmLabel: 'Delete group',
      destructive: true,
    });
    if (!ok) return;
    haptics.warning();
    deleteCategory(existing.id);
    onClose();
  };

  const visible = target?.mode === 'new' || (target?.mode === 'edit' && !!existing);

  return (
    <Sheet visible={visible} onClose={onClose} title={editingId ? 'Edit group' : 'New group'}>
      <View style={styles.body}>
        <Field
          accessibilityLabel="Group name"
          value={name}
          onChangeText={setName}
          placeholder="Group name"
          maxLength={MAX_CATEGORY_NAME_LENGTH}
          autoCapitalize="words"
          returnKeyType="done"
          onSubmitEditing={save}
          autoFocus={target?.mode === 'new'}
        />
        <View>
          <SectionLabel>Color</SectionLabel>
          <View style={styles.swatches}>
            {categoryColorKeys.map((key) => (
              <PressableScale
                key={key}
                accessibilityLabel={key}
                accessibilityState={{ selected: color === key }}
                haptic="tick"
                scaleTo={0.85}
                onPress={() => setColor(key)}
                style={[styles.swatch, { backgroundColor: categoryColors[key] }]}
              >
                {color === key ? <Check size={18} color="#FFFFFF" strokeWidth={3.2} /> : null}
              </PressableScale>
            ))}
          </View>
        </View>
        <View style={styles.actions}>
          {existing ? (
            <Button
              variant="danger"
              label="Delete"
              icon={<Trash2 size={18} color={theme.danger} strokeWidth={2.2} />}
              style={styles.action}
              onPress={remove}
            />
          ) : null}
          <Button
            label={editingId ? 'Save' : 'Create'}
            disabled={!name.trim()}
            style={styles.action}
            onPress={save}
          />
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: spacing.xl, gap: spacing.lg },
  swatches: { flexDirection: 'row', justifyContent: 'space-between' },
  swatch: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: spacing.md },
  action: { flex: 1 },
});
