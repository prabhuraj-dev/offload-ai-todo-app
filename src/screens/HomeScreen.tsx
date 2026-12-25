import { LinearGradient } from 'expo-linear-gradient';
import { CircleCheckBig, Feather, Settings2, WandSparkles } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { organize, retryOrganize } from '../ai/organizer';
import { providerLabels } from '../ai/types';
import { useAutoOrganize } from '../ai/useAutoOrganize';
import { Board } from '../components/board/Board';
import { Composer, type TextInputRef } from '../components/Composer';
import { EmptyState } from '../components/EmptyState';
import { Glass } from '../components/Glass';
import { PressableScale } from '../components/PressableScale';
import { SegmentedControl } from '../components/SegmentedControl';
import { SelectionBar } from '../components/SelectionBar';
import type { StatusNotice } from '../components/StatusPill';
import { haptics } from '../lib/haptics';
import { useAiStore } from '../store/aiStore';
import {
  buildSections,
  countOpen,
  MAX_CAPTURE_LENGTH,
  MAX_TODO_LENGTH,
  MIN_ITEMS_FOR_PATTERN,
  type Section,
} from '../store/logic';
import { useTodoStore } from '../store/todoStore';
import type { BoardView, Category, Todo } from '../store/types';
import { spacing, type as typography, useTheme } from '../theme';
import { CategorySheet, type CategorySheetTarget } from './sheets/CategorySheet';
import { EditTodoSheet } from './sheets/EditTodoSheet';
import { SettingsSheet } from './sheets/SettingsSheet';
import { SetupSheet } from './sheets/SetupSheet';

const TOP_BAR_HEIGHT = 44;
const SUCCESS_NOTICE_MS = 2600;

function subtitleFor(view: BoardView, open: number, done: number): string {
  if (view === 'done') return done === 0 ? 'Nothing finished yet.' : `${done} done. Nicely offloaded.`;
  if (open === 0) return done === 0 ? 'Get it out of your head.' : 'All clear. Enjoy it.';
  return `${open} ${open === 1 ? 'thing' : 'things'} on your mind`;
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

export function HomeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const inputRef = useRef<TextInputRef>(null);

  const todos = useTodoStore((s) => s.todos);
  const categories = useTodoStore((s) => s.categories);
  const mode = useTodoStore((s) => s.settings.organizeMode);
  const provider = useTodoStore((s) => s.settings.aiProvider);
  const lastCategoryId = useTodoStore((s) => s.settings.lastCategoryId);
  const addTodo = useTodoStore((s) => s.addTodo);
  const toggleDone = useTodoStore((s) => s.toggleDone);
  const moveTodo = useTodoStore((s) => s.moveTodo);
  const clearCompleted = useTodoStore((s) => s.clearCompleted);
  const setLastCategory = useTodoStore((s) => s.setLastCategory);

  const hasKey = useAiStore((s) => s.hasKey[provider]);
  const aiStatus = useAiStore((s) => s.status);
  const aiError = useAiStore((s) => s.error);
  const sortingIds = useAiStore((s) => s.sortingIds);
  const capturing = useAiStore((s) => s.capturing);
  const lastResult = useAiStore((s) => s.lastResult);

  const [view, setView] = useState<BoardView>('active');
  const [composerHeight, setComposerHeight] = useState(90);
  const [revealTodoId, setRevealTodoId] = useState<string | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editTodoId, setEditTodoId] = useState<string | null>(null);
  const [categoryTarget, setCategoryTarget] = useState<CategorySheetTarget>(null);
  // The todos picked for AI to sort again. Null while nothing is being picked.
  const [selectedIds, setSelectedIds] = useState<Set<string> | null>(null);
  // The success notice shows until its result has been on screen long enough.
  const [seenResultAt, setSeenResultAt] = useState<number | null>(null);

  useAutoOrganize();

  const open = countOpen(todos);
  const done = todos.length - open;
  const aiMode = mode === 'ai';
  const aiReady = aiMode && hasKey;
  const selecting = selectedIds !== null && view === 'active' && aiReady;
  const sections = useMemo(() => buildSections(todos, categories, view), [todos, categories, view]);
  const selectedCategoryId = categories.some((c) => c.id === lastCategoryId) ? lastCategoryId : null;
  // Todos can be checked off or deleted while they are being picked.
  const pickedIds = useMemo(
    () => (selectedIds ? todos.filter((t) => !t.done && selectedIds.has(t.id)).map((t) => t.id) : []),
    [selectedIds, todos],
  );

  useEffect(() => {
    const state = useTodoStore.getState();
    const timer =
      state.todos.length === 0
        ? // First launch: the app opens straight into typing.
          setTimeout(() => inputRef.current?.focus(), 650)
        : state.settings.organizeMode === 'unset'
          ? // The app was closed before the sorting choice was made. Ask again.
            setTimeout(() => setSetupOpen(true), 700)
          : null;
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!lastResult) return;
    const timer = setTimeout(() => setSeenResultAt(lastResult.at), SUCCESS_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [lastResult]);

  const submit = useCallback(
    (text: string) => {
      const { todos: current, settings } = useTodoStore.getState();
      const isFirstEver = current.length === 0 && settings.organizeMode === 'unset';
      const id = addTodo(text, {
        categoryId: settings.organizeMode === 'manual' ? selectedCategoryId : null,
        // Kept word for word until AI has turned it into clean todos. Without AI it just stays as typed.
        raw: settings.organizeMode !== 'manual',
      });
      if (!id) return;
      setView('active');
      setRevealTodoId(id);
      if (isFirstEver) {
        // Let the first todo land, then ask how the list should be organized.
        setTimeout(() => {
          Keyboard.dismiss();
          setSetupOpen(true);
        }, 550);
      }
    },
    [addTodo, selectedCategoryId],
  );

  const openTodo = useCallback((todo: Todo) => {
    Keyboard.dismiss();
    setEditTodoId(todo.id);
  }, []);

  const openCategory = useCallback((category: Category) => {
    Keyboard.dismiss();
    setCategoryTarget({ mode: 'edit', id: category.id });
  }, []);

  const openNewCategory = useCallback(() => {
    Keyboard.dismiss();
    setCategoryTarget({ mode: 'new' });
  }, []);

  const changeView = useCallback((next: BoardView) => {
    setSelectedIds(null);
    setView(next);
  }, []);

  const toggleSelecting = useCallback(() => {
    Keyboard.dismiss();
    setSelectedIds((current) => (current ? null : new Set()));
  }, []);

  const selectTodo = useCallback((id: string) => {
    setSelectedIds((current) => {
      if (!current) return current;
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  const selectSection = useCallback((section: Section) => {
    haptics.tick();
    setSelectedIds((current) => {
      if (!current) return current;
      const next = new Set(current);
      const ids = section.todos.map((t) => t.id);
      // A group that is already fully picked is cleared instead.
      if (ids.every((id) => next.has(id))) for (const id of ids) next.delete(id);
      else for (const id of ids) next.add(id);
      return next;
    });
  }, []);

  const toggleAll = () => {
    setSelectedIds(
      pickedIds.length === open ? new Set() : new Set(todos.filter((t) => !t.done).map((t) => t.id)),
    );
  };

  const sortSelected = () => {
    setSelectedIds(null);
    if (pickedIds.length > 0) void organize({ ids: pickedIds });
  };

  const name = providerLabels[provider];
  let inboxHint: string | null = null;
  if (aiMode && view === 'active') {
    if (!hasKey) inboxHint = 'Add a key in Settings';
    else if (aiStatus === 'working') inboxHint = capturing > 0 ? 'Tidying up' : 'Sorting';
    else if (aiStatus === 'error') inboxHint = 'Not sorted';
    else if (categories.length === 0 && open < MIN_ITEMS_FOR_PATTERN) {
      const left = MIN_ITEMS_FOR_PATTERN - open;
      inboxHint = `AI sorts after ${left} more`;
    }
  } else if (mode === 'manual' && view === 'active' && categories.length > 0) {
    inboxHint = 'Hold and drag to a group';
  }

  const noticeKind =
    aiMode && aiStatus === 'working'
      ? 'working'
      : aiMode && aiStatus === 'error' && aiError
        ? 'error'
        : lastResult && lastResult.at !== seenResultAt
          ? 'success'
          : null;
  let noticeMessage = '';
  if (noticeKind === 'working') {
    noticeMessage = capturing > 0 ? `Tidying up with ${name}` : `Sorting ${sortingIds.length} with ${name}`;
  } else if (noticeKind === 'error') {
    noticeMessage = aiError?.message ?? '';
  } else if (noticeKind === 'success' && lastResult) {
    const { added, placed, created, requested } = lastResult;
    if (created.length > 0) {
      noticeMessage = `Sorted into ${created.slice(0, 3).join(', ')}${created.length > 3 ? ' and more' : ''}`;
    } else if (added > 1) noticeMessage = `Added ${plural(added, 'todo')}`;
    else if (placed > 0) noticeMessage = `Filed ${plural(placed, 'todo')}`;
    else if (requested) noticeMessage = 'Everything is already in place';
  }
  const notice = useMemo<StatusNotice | null>(
    () =>
      noticeKind && noticeMessage
        ? {
            kind: noticeKind,
            message: noticeMessage,
            action:
              noticeKind === 'error' ? { label: 'Retry', onPress: () => void retryOrganize() } : undefined,
          }
        : null,
    [noticeKind, noticeMessage],
  );

  const topBarTop = insets.top + spacing.xs + 2;
  const topInset = topBarTop + TOP_BAR_HEIGHT + spacing.md;
  const topFadeHeight = topInset + spacing.lg;
  const showEmpty = view === 'active' ? open === 0 : done === 0;

  const header = (
    <View style={styles.header}>
      <Text accessibilityRole="header" style={[typography.largeTitle, { color: theme.text }]}>
        {selecting ? 'Sort again' : view === 'active' ? 'Offload' : 'Done'}
      </Text>
      <Text style={[typography.subhead, { color: theme.textSecondary }]}>
        {selecting ? `Pick the todos ${name} should sort again.` : subtitleFor(view, open, done)}
      </Text>
    </View>
  );

  const footer = showEmpty ? (
    view === 'active' ? (
      <EmptyState
        icon={<Feather size={30} color={theme.accent} strokeWidth={2} />}
        title={done === 0 ? 'A clear head starts here' : 'Nothing left to do'}
        body={
          done === 0
            ? 'Type or say whatever is on your mind below. Offload keeps it organized so you do not have to.'
            : 'Add the next thing whenever it comes to you.'
        }
      />
    ) : (
      <EmptyState
        icon={<CircleCheckBig size={30} color={theme.accent} strokeWidth={2} />}
        title="Finished todos land here"
        body="Check something off and it moves to this view, in the same groups."
      />
    )
  ) : view === 'done' ? (
    <PressableScale
      accessibilityLabel="Clear completed"
      haptic="light"
      onPress={clearCompleted}
      style={styles.clear}
    >
      <Text style={[typography.footnote, { color: theme.textSecondary }]}>Clear completed</Text>
    </PressableScale>
  ) : null;

  return (
    <View style={styles.screen}>
      <Animated.View key={view} entering={FadeIn.duration(260)} style={styles.screen}>
        <Board
          sections={sections}
          draggable={view === 'active'}
          topInset={topInset}
          bottomInset={composerHeight + spacing.lg}
          header={header}
          footer={footer}
          sortingIds={sortingIds}
          inboxHint={inboxHint}
          selectedIds={selecting ? selectedIds : null}
          revealTodoId={view === 'active' ? revealTodoId : null}
          onToggle={toggleDone}
          onPressTodo={openTodo}
          onPressCategory={openCategory}
          onMove={moveTodo}
          onSelectTodo={selectTodo}
          onSelectSection={selectSection}
        />
      </Animated.View>

      {/* Rows dissolve as they pass under the floating controls and are gone before the status bar. */}
      <LinearGradient
        pointerEvents="none"
        colors={[theme.background, theme.backgroundClear]}
        locations={[(topBarTop + TOP_BAR_HEIGHT * 0.7) / topFadeHeight, 1]}
        style={[styles.topFade, { height: topFadeHeight }]}
      />

      <View style={[styles.topBar, { top: topBarTop }]}>
        <SegmentedControl
          segments={[
            { value: 'active', label: 'To do', badge: open },
            { value: 'done', label: 'Done', badge: done },
          ]}
          value={view}
          onChange={changeView}
          height={TOP_BAR_HEIGHT}
        />
        <View style={styles.topActions}>
          {aiReady && view === 'active' && open > 0 ? (
            <PressableScale
              accessibilityLabel={selecting ? 'Stop picking todos' : 'Sort todos again with AI'}
              accessibilityState={{ selected: selecting }}
              haptic="light"
              scaleTo={0.9}
              onPress={toggleSelecting}
            >
              <Glass
                interactive
                radius={TOP_BAR_HEIGHT / 2}
                tint={selecting ? theme.accent : undefined}
                style={styles.iconButton}
              >
                <WandSparkles size={20} color={selecting ? theme.onAccent : theme.text} strokeWidth={2.1} />
              </Glass>
            </PressableScale>
          ) : null}
          <PressableScale
            accessibilityLabel="Settings"
            haptic="light"
            scaleTo={0.9}
            onPress={() => {
              Keyboard.dismiss();
              setSettingsOpen(true);
            }}
          >
            <Glass interactive radius={TOP_BAR_HEIGHT / 2} style={styles.iconButton}>
              <Settings2 size={20} color={theme.text} strokeWidth={2.1} />
            </Glass>
          </PressableScale>
        </View>
      </View>

      <Composer
        inputRef={inputRef}
        aiMode={aiMode}
        showChips={mode === 'manual'}
        categories={categories}
        selectedCategoryId={selectedCategoryId}
        // With AI on, one entry may hold several todos, or a todo wrapped in a spoken ramble.
        maxLength={aiReady ? MAX_CAPTURE_LENGTH : MAX_TODO_LENGTH}
        hidden={selecting}
        notice={notice}
        onSelectCategory={setLastCategory}
        onAddCategory={openNewCategory}
        onSubmit={submit}
        onHeightChange={setComposerHeight}
      />
      <SelectionBar
        visible={selecting}
        count={pickedIds.length}
        total={open}
        onCancel={() => setSelectedIds(null)}
        onToggleAll={toggleAll}
        onSort={sortSelected}
      />

      <SettingsSheet
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onEditCategory={(id) => setCategoryTarget({ mode: 'edit', id })}
        onNewCategory={() => setCategoryTarget({ mode: 'new' })}
      />
      <EditTodoSheet
        todoId={editTodoId}
        onClose={() => setEditTodoId(null)}
        onAddCategory={openNewCategory}
      />
      <CategorySheet
        target={categoryTarget}
        onClose={() => setCategoryTarget(null)}
        onCreated={(id) => {
          // A group made while editing a todo is meant for that todo.
          if (editTodoId) useTodoStore.getState().setTodoCategory(editTodoId, id);
          else setLastCategory(id);
        }}
      />
      <SetupSheet visible={setupOpen} onClose={() => setSetupOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingTop: spacing.sm, paddingBottom: spacing.lg, paddingHorizontal: spacing.xs, gap: 2 },
  topFade: { position: 'absolute', top: 0, left: 0, right: 0 },
  topBar: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  iconButton: {
    width: TOP_BAR_HEIGHT,
    height: TOP_BAR_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clear: {
    alignSelf: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    marginTop: spacing.sm,
  },
});
