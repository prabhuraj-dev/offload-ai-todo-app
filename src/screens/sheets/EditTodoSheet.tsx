import { Trash2, Zap } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { ChipRow } from '../../components/CategoryChip';
import { Sheet } from '../../components/Sheet';
import { Button, Card, Field, SectionLabel } from '../../components/ui';
import { haptics } from '../../lib/haptics';
import { MAX_NOTES_LENGTH, MAX_TODO_LENGTH } from '../../store/logic';
import { useTodoStore } from '../../store/todoStore';
import { PRIORITY_COLOR, spacing, type as typography, useTheme } from '../../theme';

interface EditTodoSheetProps {
  todoId: string | null;
  onClose: () => void;
  onAddCategory: () => void;
}

export function EditTodoSheet({ todoId, onClose, onAddCategory }: EditTodoSheetProps) {
  const theme = useTheme();
  const current = useTodoStore((s) => s.todos.find((t) => t.id === todoId));
  // The sheet takes a moment to slide away. Until it is gone it keeps showing
  // the todo it was opened for, instead of going blank halfway down.
  const [shown, setShown] = useState(current);
  if (current && current !== shown) setShown(current);
  const todo = current ?? shown;
  const categories = useTodoStore((s) => s.categories);
  const updateTodoText = useTodoStore((s) => s.updateTodoText);
  const setTodoCategory = useTodoStore((s) => s.setTodoCategory);
  const setTodoPriority = useTodoStore((s) => s.setTodoPriority);
  const setTodoNotes = useTodoStore((s) => s.setTodoNotes);
  const deleteTodo = useTodoStore((s) => s.deleteTodo);
  const [text, setText] = useState('');
  const [notes, setNotes] = useState('');

  // Reset the draft only when a different todo is opened.
  const [syncedId, setSyncedId] = useState<string | null>(null);
  if (syncedId !== todoId) {
    setSyncedId(todoId);
    if (current) {
      setText(current.text);
      setNotes(current.notes ?? '');
    }
  }

  const save = () => {
    // Closing without a change leaves the todo exactly as it is, so AI can still tidy a fresh capture.
    if (todoId && current && text !== current.text) updateTodoText(todoId, text);
    if (todoId && current && notes !== (current.notes ?? '')) setTodoNotes(todoId, notes);
    onClose();
  };

  const selectedId = todo && categories.some((c) => c.id === todo.categoryId) ? todo.categoryId : null;

  return (
    <Sheet visible={!!todoId && !!current} onClose={save} title="Edit todo">
      {/* Scrolls when the keyboard leaves less room than the fields need. */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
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
          <SectionLabel>Notes</SectionLabel>
          <Field
            accessibilityLabel="Notes"
            value={notes}
            onChangeText={setNotes}
            placeholder="Add details or links"
            multiline
            maxLength={MAX_NOTES_LENGTH}
            style={styles.notes}
          />
        </View>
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
      </ScrollView>
      <View style={styles.footer}>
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
  scroll: { flexGrow: 0 },
  body: { paddingHorizontal: spacing.xl, gap: spacing.lg, paddingBottom: spacing.xs },
  text: { minHeight: 64, maxHeight: 140, textAlignVertical: 'top', paddingTop: spacing.md + 2 },
  notes: {
    minHeight: 76,
    maxHeight: 148,
    textAlignVertical: 'top',
    paddingTop: spacing.md + 2,
    fontWeight: '400',
  },
  // The gap sits on the footer, so rows that scroll are cut off clear of the buttons.
  footer: { paddingHorizontal: spacing.xl, paddingTop: spacing.md },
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
