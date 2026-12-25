import { LinearGradient } from 'expo-linear-gradient';
import { CircleCheckBig, Feather, Settings2 } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { retryOrganize } from '../ai/organizer';
import { providerLabels } from '../ai/types';
import { useAutoOrganize } from '../ai/useAutoOrganize';
import { type AiNotice, AiStatusPill } from '../components/AiStatusPill';
import { Board } from '../components/board/Board';
import { Composer, type TextInputRef } from '../components/Composer';
import { EmptyState } from '../components/EmptyState';
import { Glass } from '../components/Glass';
import { PressableScale } from '../components/PressableScale';
import { SegmentedControl } from '../components/SegmentedControl';
import { useAiStore } from '../store/aiStore';
import { buildSections, countOpen, MIN_ITEMS_FOR_PATTERN } from '../store/logic';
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
  const lastResult = useAiStore((s) => s.lastResult);

  const [view, setView] = useState<BoardView>('active');
  const [composerHeight, setComposerHeight] = useState(90);
  const [revealTodoId, setRevealTodoId] = useState<string | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editTodoId, setEditTodoId] = useState<string | null>(null);
  const [categoryTarget, setCategoryTarget] = useState<CategorySheetTarget>(null);
  // The success notice shows until its result has been on screen long enough.
  const [seenResultAt, setSeenResultAt] = useState<number | null>(null);

  useAutoOrganize();

  const open = countOpen(todos);
  const done = todos.length - open;
  const aiMode = mode === 'ai';
  const sections = useMemo(() => buildSections(todos, categories, view), [todos, categories, view]);
  const selectedCategoryId = categories.some((c) => c.id === lastCategoryId) ? lastCategoryId : null;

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
      const state = useTodoStore.getState();
      const isFirstEver = state.todos.length === 0 && state.settings.organizeMode === 'unset';
      const id = addTodo(text, state.settings.organizeMode === 'manual' ? selectedCategoryId : null);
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

  const name = providerLabels[provider];
  let inboxHint: string | null = null;
  if (aiMode && view === 'active') {
    if (!hasKey) inboxHint = 'Add a key in Settings';
    else if (aiStatus === 'working') inboxHint = 'Sorting';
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
  const noticeMessage =
    noticeKind === 'working'
      ? `Sorting ${sortingIds.length} with ${name}`
      : noticeKind === 'error'
        ? (aiError?.message ?? '')
        : noticeKind === 'success' && lastResult
          ? lastResult.created.length > 0
            ? `Sorted into ${lastResult.created.slice(0, 3).join(', ')}${lastResult.created.length > 3 ? ' and more' : ''}`
            : `Filed ${lastResult.sorted} ${lastResult.sorted === 1 ? 'todo' : 'todos'}`
          : '';
  const notice = useMemo<AiNotice | null>(
    () => (noticeKind ? { kind: noticeKind, message: noticeMessage } : null),
    [noticeKind, noticeMessage],
  );

  const topBarTop = insets.top + spacing.xs + 2;
  const topInset = topBarTop + TOP_BAR_HEIGHT + spacing.md;
  const showEmpty = view === 'active' ? open === 0 : done === 0;

  const header = (
    <View style={styles.header}>
      <Text accessibilityRole="header" style={[typography.largeTitle, { color: theme.text }]}>
        {view === 'active' ? 'Offload' : 'Done'}
      </Text>
      <Text style={[typography.subhead, { color: theme.textSecondary }]}>
        {subtitleFor(view, open, done)}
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
            ? 'Type whatever is on your mind below. Offload keeps it organized so you do not have to.'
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
          revealTodoId={view === 'active' ? revealTodoId : null}
          onToggle={toggleDone}
          onPressTodo={openTodo}
          onPressCategory={openCategory}
          onMove={moveTodo}
        />
      </Animated.View>

      {/* Softens content as it scrolls under the status bar and floating controls. */}
      <LinearGradient
        pointerEvents="none"
        colors={[theme.fade[0], theme.fade[1]]}
        locations={[0.35, 1]}
        style={[styles.topFade, { height: topInset + spacing.lg }]}
      />

      {/* The same at the bottom, so rows dissolve before they reach the composer. */}
      <LinearGradient
        pointerEvents="none"
        colors={[theme.fade[1], theme.fade[0]]}
        locations={[0, 0.7]}
        style={[styles.bottomFade, { height: composerHeight + spacing.xl }]}
      />

      <View style={[styles.topBar, { top: topBarTop }]}>
        <SegmentedControl
          segments={[
            { value: 'active', label: 'To do', badge: open },
            { value: 'done', label: 'Done', badge: done },
          ]}
          value={view}
          onChange={setView}
          height={TOP_BAR_HEIGHT}
        />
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

      <Composer
        inputRef={inputRef}
        aiMode={aiMode}
        showChips={mode === 'manual'}
        categories={categories}
        selectedCategoryId={selectedCategoryId}
        onSelectCategory={setLastCategory}
        onAddCategory={openNewCategory}
        onSubmit={submit}
        onHeightChange={setComposerHeight}
        accessory={<AiStatusPill notice={notice} onRetry={() => void retryOrganize()} />}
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
  bottomFade: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  topBar: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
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
