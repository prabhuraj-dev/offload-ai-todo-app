import { Trash2, Zap } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { ChipRow } from '../../components/CategoryChip';
import { Sheet } from '../../components/Sheet';
import { Button, Card, Field, SectionLabel } from '../../components/ui';
import { haptics } from '../../lib/haptics';
import { MAX_TODO_LENGTH } from '../../store/logic';
import { useTodoStore } from '../../store/todoStore';
import { PRIORITY_COLOR, spacing, type as typography, useTheme } from '../../theme';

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
  const setTodoPriority = useTodoStore((s) => s.setTodoPriority);
  const deleteTodo = useTodoStore((s) => s.deleteTodo);
  const [text, setText] = useState('');

  // Reset the draft only when a different todo is opened.
  const [syncedId, setSyncedId] = useState<string | null>(null);
  if (syncedId !== todoId) {
    setSyncedId(todoId);
    if (todo) setText(todo.text);
  }

  const save = () => {
    // Closing without a change leaves the todo exactly as it is, so AI can still tidy a fresh capture.
    if (todoId && todo && text !== todo.text) updateTodoText(todoId, text);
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
          maxLength={Math.max(MAX_TODO_LENGTH, todo?.text.length ?? 0)}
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
        {todo && !todo.done ? (
          <Card style={styles.priority}>
            <Zap size={18} color={PRIORITY_COLOR} fill={PRIORITY_COLOR} strokeWidth={2} />
            <View style={styles.priorityText}>
              <Text style={[typography.body, { color: theme.text }]}>Priority</Text>
              <Text style={[typography.footnote, styles.priorityHint, { color: theme.textSecondary }]}>
                Keeps it at the top of your list.
              </Text>
            </View>
            <Switch
              accessibilityLabel="Priority"
              value={todo.priority}
              onValueChange={(value) => {
                haptics.tick();
                if (todoId) setTodoPriority(todoId, value);
              }}
              trackColor={{ true: theme.accent }}
            />
          </Card>
        ) : null}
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
  priority: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  priorityText: { flex: 1 },
  priorityHint: { fontWeight: '400', marginTop: 1 },
  actions: { flexDirection: 'row', gap: spacing.md },
  action: { flex: 1 },
});
