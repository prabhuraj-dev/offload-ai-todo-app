import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ChipRow } from '../../components/CategoryChip';
import { Sheet } from '../../components/Sheet';
import { Button, Field, SectionLabel } from '../../components/ui';
import { haptics } from '../../lib/haptics';
import { MAX_TODO_LENGTH } from '../../store/logic';
import { useTodoStore } from '../../store/todoStore';
import { spacing, useTheme } from '../../theme';

interface EditTodoSheetProps {
  todoId: string | null;
  onClose: () => void;
  onAddCategory: () => void;
}

export function EditTodoSheet({ todoId, onClose, onAddCategory }: EditTodoSheetProps) {
  const theme = useTheme();
  const todo = useTodoStore((s) => s.todos.find((t) => t.id === todoId));
  const categories = useTodoStore((s) => s.categories);
  const updateTodoText = useTodoStore((s) => s.updateTodoText);
  const setTodoCategory = useTodoStore((s) => s.setTodoCategory);
  const deleteTodo = useTodoStore((s) => s.deleteTodo);
  const [text, setText] = useState('');

  // Reset the draft only when a different todo is opened.
  const [syncedId, setSyncedId] = useState<string | null>(null);
  if (syncedId !== todoId) {
    setSyncedId(todoId);
    if (todo) setText(todo.text);
  }

  const save = () => {
    if (todoId) updateTodoText(todoId, text);
    onClose();
  };

  const selectedId = todo && categories.some((c) => c.id === todo.categoryId) ? todo.categoryId : null;

  return (
    <Sheet visible={!!todoId && !!todo} onClose={save} title="Edit todo">
      <View style={styles.body}>
        <Field
          accessibilityLabel="Todo text"
          value={text}
          onChangeText={setText}
          multiline
          maxLength={MAX_TODO_LENGTH}
          submitBehavior="blurAndSubmit"
          returnKeyType="done"
          onSubmitEditing={save}
          style={styles.text}
        />
        <View>
          <SectionLabel>Group</SectionLabel>
          <View style={styles.chips}>
            <ChipRow
              includeInbox
              inset={spacing.xl}
              categories={categories}
              selectedId={selectedId}
              onSelect={(id) => todoId && setTodoCategory(todoId, id)}
              onAdd={onAddCategory}
            />
          </View>
        </View>
        <View style={styles.actions}>
          <Button
            variant="danger"
            label="Delete"
            icon={<Trash2 size={18} color={theme.danger} strokeWidth={2.2} />}
            style={styles.action}
            onPress={() => {
              haptics.warning();
              if (todoId) deleteTodo(todoId);
              onClose();
            }}
          />
          <Button label="Done" style={styles.action} onPress={save} />
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: spacing.xl, gap: spacing.lg },
  text: { minHeight: 64, maxHeight: 140, textAlignVertical: 'top', paddingTop: spacing.md + 2 },
  chips: { marginHorizontal: -spacing.xl },
  actions: { flexDirection: 'row', gap: spacing.md },
  action: { flex: 1 },
});
