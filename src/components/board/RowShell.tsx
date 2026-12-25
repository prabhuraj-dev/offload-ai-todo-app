import { type ReactNode, useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';

import { radii, springs, useTheme, withAlpha } from '../../theme';
import { useBoard } from './BoardContext';

interface RowShellProps {
  rowKey: string;
  /** Where the row sits when it first mounts. Later moves animate on the UI thread. */
  initialTop: number;
  index: number;
  height: number;
  draggable: boolean;
  children: ReactNode;
}

const LONG_PRESS_MS = 240;
const STAGGER_MS = 26;

/**
 * Positions one board row and makes it draggable. All movement is a transform
 * driven from the UI thread, so reordering never waits on a React render.
 */
export function RowShell({ rowKey, initialTop, index, height, draggable, children }: RowShellProps) {
  const theme = useTheme();
  const board = useBoard();
  const top = useSharedValue(initialTop);
  const lift = useSharedValue(0);
  const enter = useSharedValue(0);

  useEffect(() => {
    const delay = board.stagger.current ? Math.min(index, 14) * STAGGER_MS : 0;
    enter.set(withDelay(delay, withSpring(1, springs.layout)));
    // Mount-only: the cascade must not replay when the row's index changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useAnimatedReaction(
    () => board.positions.value[rowKey],
    (next, previous) => {
      if (next === undefined || board.dragKey.value === rowKey) return;
      if (previous === null || previous === undefined) top.set(next);
      else if (next !== previous) top.set(withSpring(next, springs.layout));
    },
  );

  const pan = usePanGesture({
    enabled: draggable,
    activateAfterLongPress: LONG_PRESS_MS,
    onActivate: (event) => {
      'worklet';
      lift.set(withSpring(1, springs.snappy));
      board.beginDrag(rowKey, top.value, event.absoluteY);
    },
    onUpdate: (event) => {
      'worklet';
      board.moveDrag(event.translationY, event.absoluteY);
    },
    onFinalize: () => {
      'worklet';
      if (board.dragKey.value !== rowKey) return;
      top.set(board.dragTop.value);
      top.set(withSpring(board.endDrag(), springs.layout));
      lift.set(withSpring(0, springs.layout));
    },
  });

  const shellStyle = useAnimatedStyle(() => {
    const dragging = board.dragKey.value === rowKey;
    return {
      opacity: enter.value,
      zIndex: lift.value > 0.01 ? 100 : 0,
      transform: [
        {
          translateY:
            (dragging ? board.dragTop.value : top.value) + interpolate(enter.value, [0, 1], [10, 0]),
        },
        { scale: interpolate(enter.value, [0, 1], [0.97, 1]) + lift.value * 0.03 },
      ],
    };
  });
  const raisedStyle = useAnimatedStyle(() => ({ opacity: lift.value }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.shell, { height }, shellStyle]}>
        {draggable ? (
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              styles.raised,
              {
                backgroundColor: theme.surfaceRaised,
                boxShadow: [
                  { offsetX: 0, offsetY: 10, blurRadius: 28, color: withAlpha(theme.shadow, 0.24) },
                ],
              },
              raisedStyle,
            ]}
          />
        ) : null}
        {children}
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  shell: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
  },
  raised: { borderRadius: radii.row, borderCurve: 'continuous' },
});
