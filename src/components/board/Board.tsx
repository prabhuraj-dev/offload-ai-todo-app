import { type ReactNode, useCallback, useEffect, useMemo } from 'react';
import { type LayoutChangeEvent, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, {
  runOnJS,
  runOnUI,
  scrollTo,
  useAnimatedRef,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useScrollOffset,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { haptics } from '../../lib/haptics';
import type { Section } from '../../store/logic';
import type { Category, Todo } from '../../store/types';
import { categoryColors, INBOX_COLOR, spacing, springs } from '../../theme';
import { BoardContext, type BoardContextValue } from './BoardContext';
import { GroupHeader } from './GroupHeader';
import {
  buildRows,
  computeOffsets,
  describeDrop,
  HEADER_HEIGHT,
  moveKey,
  resolveDropIndex,
  ROW_GAP,
  ROW_HEIGHT,
  todoKey,
} from './layout';
import { RowShell } from './RowShell';
import { TodoRow } from './TodoRow';

interface BoardProps {
  sections: Section[];
  /** Rows can be picked up and moved. Off for the completed view. */
  draggable: boolean;
  /** Space reserved above and below the content for floating chrome. */
  topInset: number;
  bottomInset: number;
  header?: ReactNode;
  footer?: ReactNode;
  sortingIds: string[];
  inboxHint?: string | null;
  /** The ids picked so far while todos are being selected for AI. Null when not selecting. */
  selectedIds?: Set<string> | null;
  /** Scrolls this todo into view, for example right after it was added. */
  revealTodoId?: string | null;
  onToggle: (id: string) => void;
  onPressTodo: (todo: Todo) => void;
  onPressCategory: (category: Category) => void;
  onMove: (todoId: string, sectionId: string, beforeId: string | null) => void;
  onSelectTodo?: (id: string) => void;
  onSelectSection?: (section: Section) => void;
}

/** Distance from a screen edge at which a dragged row starts scrolling the list. */
const EDGE_ZONE = 96;
/** How far a row picked up inside an edge zone must head for that edge before the list scrolls. */
const EDGE_INTENT = 12;
const MAX_SCROLL_PER_FRAME = 16;

export function Board({
  sections,
  draggable,
  topInset,
  bottomInset,
  header,
  footer,
  sortingIds,
  inboxHint,
  selectedIds = null,
  revealTodoId,
  onToggle,
  onPressTodo,
  onPressCategory,
  onMove,
  onSelectTodo,
  onSelectSection,
}: BoardProps) {
  const { height: windowHeight } = useWindowDimensions();
  const rows = useMemo(() => buildRows(sections), [sections]);
  const keys = useMemo(() => rows.map((row) => row.key), [rows]);
  const layout = useMemo(() => computeOffsets(keys), [keys]);
  const sorting = useMemo(() => new Set(sortingIds), [sortingIds]);
  const selecting = selectedIds !== null;
  const categoryById = useMemo(() => {
    const map = new Map<string, Category>();
    for (const section of sections) if (section.category) map.set(section.category.id, section.category);
    return map;
  }, [sections]);

  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useScrollOffset(scrollRef);
  const viewportHeight = useSharedValue(windowHeight);
  const contentHeight = useSharedValue(0);
  const headerHeight = useSharedValue(0);
  const { height: keyboardHeight } = useReanimatedKeyboardAnimation();

  const order = useSharedValue(keys);
  const positions = useDerivedValue(() => computeOffsets(order.value).offsets);
  const rowsHeight = useSharedValue(layout.total);

  const dragKey = useSharedValue<string | null>(null);
  const dragTop = useSharedValue(0);
  const dragStartTop = useSharedValue(0);
  const dragStartScroll = useSharedValue(0);
  const dragTranslation = useSharedValue(0);
  const fingerY = useSharedValue(0);
  const fingerStartY = useSharedValue(0);
  const topArmed = useSharedValue(false);
  const bottomArmed = useSharedValue(false);

  // A shared value, not a ref: the context is captured by worklets, which freeze plain objects.
  const stagger = useSharedValue(true);
  useEffect(() => {
    const timer = setTimeout(() => stagger.set(false), 500);
    return () => clearTimeout(timer);
  }, [stagger]);

  // The store is the source of truth. Whenever it produces a new order, hand
  // it to the UI thread, where each row springs to its new offset.
  useEffect(() => {
    order.set(keys);
    rowsHeight.set(withSpring(layout.total, springs.layout));
  }, [keys, layout.total, order, rowsHeight]);

  const commitDrop = useCallback(
    (finalKeys: string[], key: string) => {
      const drop = describeDrop(finalKeys, key);
      if (drop) onMove(drop.todoId, drop.sectionId, drop.beforeId);
    },
    [onMove],
  );

  const updateDrag = () => {
    'worklet';
    const key = dragKey.value;
    if (key === null) return;
    const current = order.value;
    const maxTop = computeOffsets(current).total - ROW_HEIGHT - ROW_GAP;
    const top = Math.min(
      maxTop,
      Math.max(
        HEADER_HEIGHT,
        dragStartTop.value + dragTranslation.value - dragStartScroll.value + scrollY.value,
      ),
    );
    dragTop.set(top);
    const from = current.indexOf(key);
    const to = resolveDropIndex(current, key, top + ROW_HEIGHT / 2);
    if (from !== -1 && to !== -1 && to !== from) {
      order.set(moveKey(current, from, to));
      runOnJS(haptics.tick)();
    }
  };

  const autoScroll = useFrameCallback((frame) => {
    'worklet';
    if (dragKey.value === null) return;
    // Scroll offsets land a frame after they are requested, so re-anchor the
    // row every frame to keep it glued to the finger while the list moves.
    updateDrag();
    const topEdge = topInset + EDGE_ZONE * 0.4;
    const bottomEdge = viewportHeight.value - bottomInset;
    const inTop = fingerY.value < topEdge;
    const inBottom = fingerY.value > bottomEdge - EDGE_ZONE;
    // A row lifted near an edge stays put: that edge scrolls only once the finger heads for it, or returns to it.
    if (!inTop || fingerY.value < fingerStartY.value - EDGE_INTENT) topArmed.set(true);
    if (!inBottom || fingerY.value > fingerStartY.value + EDGE_INTENT) bottomArmed.set(true);
    let speed = 0;
    if (inTop && topArmed.value) speed = -Math.min(1, (topEdge - fingerY.value) / EDGE_ZONE);
    else if (inBottom && bottomArmed.value) {
      speed = Math.min(1, (fingerY.value - (bottomEdge - EDGE_ZONE)) / EDGE_ZONE);
    }
    if (speed === 0) return;
    const maxScroll = Math.max(0, contentHeight.value - viewportHeight.value);
    const step = speed * MAX_SCROLL_PER_FRAME * ((frame.timeSincePreviousFrame ?? 16.7) / 16.7);
    const next = Math.min(maxScroll, Math.max(0, scrollY.value + step));
    if (next === scrollY.value) return;
    scrollTo(scrollRef, 0, next, false);
  }, false);

  const setAutoScroll = useCallback((active: boolean) => autoScroll.setActive(active), [autoScroll]);

  const context = useMemo<BoardContextValue>(
    () => ({
      positions,
      dragKey,
      dragTop,
      stagger,
      beginDrag: (key, top, absoluteY) => {
        'worklet';
        dragStartTop.set(top);
        dragStartScroll.set(scrollY.value);
        dragTranslation.set(0);
        dragTop.set(top);
        fingerY.set(absoluteY);
        fingerStartY.set(absoluteY);
        topArmed.set(false);
        bottomArmed.set(false);
        dragKey.set(key);
        runOnJS(haptics.medium)();
        runOnJS(setAutoScroll)(true);
      },
      moveDrag: (translationY, absoluteY) => {
        'worklet';
        dragTranslation.set(translationY);
        fingerY.set(absoluteY);
        updateDrag();
      },
      endDrag: () => {
        'worklet';
        const key = dragKey.value;
        dragKey.set(null);
        runOnJS(setAutoScroll)(false);
        if (key === null) return dragTop.value;
        runOnJS(haptics.light)();
        runOnJS(commitDrop)(order.value, key);
        return positions.value[key] ?? dragTop.value;
      },
    }),
    // Shared values and refs are stable. Only the JS callbacks can change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [commitDrop, setAutoScroll],
  );

  // Bring a freshly added todo into view above the composer and keyboard.
  useEffect(() => {
    if (!revealTodoId) return;
    const offset = layout.offsets[todoKey(revealTodoId)];
    if (offset === undefined) return;
    runOnUI(() => {
      'worklet';
      const rowBottom = topInset + headerHeight.value + offset + ROW_HEIGHT + spacing.md;
      const visibleBottom = scrollY.value + viewportHeight.value - bottomInset + keyboardHeight.value;
      if (rowBottom > visibleBottom)
        scrollTo(scrollRef, 0, scrollY.value + (rowBottom - visibleBottom), true);
    })();
    // Reveal once per added todo, not on every layout change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealTodoId]);

  const rowsStyle = useAnimatedStyle(() => ({ height: rowsHeight.value }));
  // While the keyboard is up, pad the content so the last rows can scroll clear of it.
  const keyboardSpacerStyle = useAnimatedStyle(() => ({ height: Math.max(0, -keyboardHeight.value) }));

  const onViewportLayout = (event: LayoutChangeEvent) => {
    viewportHeight.set(event.nativeEvent.layout.height);
  };

  return (
    <BoardContext.Provider value={context}>
      <Animated.ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={{
          paddingTop: topInset,
          paddingBottom: bottomInset,
          paddingHorizontal: spacing.lg,
        }}
        showsVerticalScrollIndicator={false}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onLayout={onViewportLayout}
        onContentSizeChange={(_, height) => {
          contentHeight.set(height);
        }}
      >
        <View
          onLayout={(event) => {
            headerHeight.set(event.nativeEvent.layout.height);
          }}
        >
          {header}
        </View>
        <Animated.View style={rowsStyle}>
          {rows.map((row, index) => {
            if (row.kind === 'header') {
              return (
                <RowShell
                  key={row.key}
                  rowKey={row.key}
                  initialTop={layout.offsets[row.key]}
                  index={index}
                  height={HEADER_HEIGHT}
                  draggable={false}
                >
                  <GroupHeader
                    section={row.section}
                    hint={
                      row.section.kind === 'inbox'
                        ? inboxHint
                        : row.section.kind === 'priority' && row.section.todos.length === 0
                          ? 'For today and soon'
                          : null
                    }
                    selecting={selecting}
                    onPress={onPressCategory}
                    onSelect={onSelectSection}
                  />
                </RowShell>
              );
            }
            // Under Priority a todo keeps its own group, so the row carries that group's color and name.
            const category =
              row.section.category ??
              (row.todo.categoryId ? (categoryById.get(row.todo.categoryId) ?? null) : null);
            return (
              <RowShell
                key={row.key}
                rowKey={row.key}
                initialTop={layout.offsets[row.key]}
                index={index}
                height={ROW_HEIGHT}
                draggable={draggable && !selecting}
              >
                <TodoRow
                  todo={row.todo}
                  color={category ? categoryColors[category.color] : INBOX_COLOR}
                  tag={row.section.kind === 'priority' ? category?.name : null}
                  sorting={sorting.has(row.todo.id)}
                  selecting={selecting}
                  selected={selectedIds?.has(row.todo.id) ?? false}
                  onToggle={onToggle}
                  onPress={onPressTodo}
                  onSelect={onSelectTodo}
                />
              </RowShell>
            );
          })}
        </Animated.View>
        {footer}
        <Animated.View style={keyboardSpacerStyle} />
      </Animated.ScrollView>
    </BoardContext.Provider>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
});
