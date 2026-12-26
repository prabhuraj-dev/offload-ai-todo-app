import { LinearGradient } from 'expo-linear-gradient';
import { ArrowUp, Mic, Plus, Sparkles, Square } from 'lucide-react-native';
import { type ComponentRef, type RefObject, useCallback, useEffect, useState } from 'react';
import { type LayoutChangeEvent, Linking, Platform, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import Animated, {
  interpolate,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptics } from '../lib/haptics';
import { type DictationProblem, useDictation } from '../lib/useDictation';
import type { Category } from '../store/types';
import { spacing, springs, type as typography, useTheme, withAlpha } from '../theme';
import { ChipRow } from './CategoryChip';
import { Glass } from './Glass';
import { PressableScale } from './PressableScale';
import { type StatusNotice, StatusPill } from './StatusPill';

interface ComposerProps {
  inputRef: RefObject<TextInputRef | null>;
  /** AI files new todos, so no group needs choosing. */
  aiMode: boolean;
  /** Show group chips for filing by hand. */
  showChips: boolean;
  categories: Category[];
  selectedCategoryId: string | null;
  /** The most text one entry may hold. */
  maxLength: number;
  /** Slides the composer away while another bar takes its place. */
  hidden?: boolean;
  /** Transient status, shown in a pill floating just above the composer. */
  notice: StatusNotice | null;
  onSelectCategory: (id: string | null) => void;
  onAddCategory: () => void;
  onSubmit: (text: string) => void;
  onHeightChange: (height: number) => void;
}

// The browser focus ring is redundant inside the capsule. Native has none.
const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

export type TextInputRef = ComponentRef<typeof TextInput>;

export const COMPOSER_HEIGHT = 54;

const INPUT_LINE_HEIGHT = 22;
/** The field grows with its text up to this many lines, then scrolls. */
const INPUT_MAX_LINES = 5;
/** Centres a single line in the bar. */
const INPUT_PADDING = (COMPOSER_HEIGHT - INPUT_LINE_HEIGHT) / 2;

/** How far above the dock the list starts dissolving. */
const FADE_LEAD = 64;
const ACTION_SIZE = 38;
const PROBLEM_NOTICE_MS = 6000;

const problemMessages: Record<DictationProblem, string> = {
  denied: 'Offload needs the microphone and speech recognition to take dictation.',
  unavailable: 'Dictation is turned off on this iPhone. Turn on Siri and Dictation to use it.',
  failed: 'Dictation stopped unexpectedly. Try again.',
};

type Action = 'mic' | 'stop' | 'send';

const actionLabels: Record<Action, string> = {
  mic: 'Dictate a todo',
  stop: 'Stop dictating',
  send: 'Add todo',
};

/** The round control at the end of the bar: dictate, stop dictating, or add the todo. */
function ActionButton({
  action,
  level,
  onPress,
}: {
  action: Action;
  level: SharedValue<number>;
  onPress: () => void;
}) {
  const theme = useTheme();
  // 0 is the quiet microphone, 1 a filled accent button.
  const filled = useSharedValue(action === 'mic' ? 0 : 1);
  // 0 shows the send arrow, 1 the stop square.
  const stopping = useSharedValue(action === 'stop' ? 1 : 0);

  useEffect(() => {
    filled.set(withSpring(action === 'mic' ? 0 : 1, springs.snappy));
    if (action !== 'mic') stopping.set(withTiming(action === 'stop' ? 1 : 0, { duration: 140 }));
  }, [action, filled, stopping]);

  const haloStyle = useAnimatedStyle(() => ({
    // The halo breathes with the voice, so it is obvious the app is hearing something.
    opacity: stopping.value * filled.value * (0.18 + level.value * 0.2),
    // At its loudest the halo still sits inside the bar.
    transform: [{ scale: 1.1 + level.value * 0.26 }],
  }));
  const fillStyle = useAnimatedStyle(() => ({
    opacity: filled.value,
    transform: [{ scale: interpolate(filled.value, [0, 1], [0.5, 1]) }],
  }));
  const micStyle = useAnimatedStyle(() => ({
    opacity: 1 - filled.value,
    transform: [{ scale: interpolate(filled.value, [0, 1], [1, 0.6]) }],
  }));
  const sendStyle = useAnimatedStyle(() => ({
    opacity: filled.value * (1 - stopping.value),
    transform: [{ scale: interpolate(stopping.value, [0, 1], [1, 0.6]) }],
  }));
  const stopStyle = useAnimatedStyle(() => ({
    opacity: filled.value * stopping.value,
    transform: [{ scale: interpolate(stopping.value, [0, 1], [0.6, 1]) }],
  }));

  return (
    <PressableScale
      accessibilityLabel={actionLabels[action]}
      scaleTo={0.88}
      onPress={onPress}
      style={styles.action}
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.actionLayer, styles.round, { backgroundColor: theme.accent }, haloStyle]}
      />
      <Animated.View
        pointerEvents="none"
        style={[styles.actionLayer, styles.round, { backgroundColor: theme.accent }, fillStyle]}
      />
      <Animated.View pointerEvents="none" style={[styles.actionLayer, micStyle]}>
        <Mic size={21} color={theme.textSecondary} strokeWidth={2.1} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.actionLayer, sendStyle]}>
        <ArrowUp size={20} color={theme.onAccent} strokeWidth={2.8} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.actionLayer, stopStyle]}>
        <Square size={13} color={theme.onAccent} fill={theme.onAccent} strokeWidth={2.8} />
      </Animated.View>
    </PressableScale>
  );
}

export function Composer({
  inputRef,
  aiMode,
  showChips,
  categories,
  selectedCategoryId,
  maxLength,
  hidden = false,
  notice,
  onSelectCategory,
  onAddCategory,
  onSubmit,
  onHeightChange,
}: ComposerProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [dockHeight, setDockHeight] = useState(COMPOSER_HEIGHT);
  const hasText = text.trim().length > 0;
  const pop = useSharedValue(0);
  const away = useSharedValue(hidden ? 1 : 0);

  const takeDictation = useCallback((heard: string) => setText(heard.slice(0, maxLength)), [maxLength]);
  const dictation = useDictation(takeDictation);
  const { listening, problem, dismissProblem, cancel: cancelDictation } = dictation;
  // Speech recognition needs the device's own recognizer. The web preview has no dependable one.
  const canDictate = Platform.OS !== 'web';
  // A browser text area does not grow with its text, so the web preview keeps one line.
  const canWrap = Platform.OS !== 'web';
  const action: Action = listening ? 'stop' : hasText || !canDictate ? 'send' : 'mic';

  useEffect(() => {
    away.set(withSpring(hidden ? 1 : 0, springs.sheet));
    if (hidden) cancelDictation();
  }, [hidden, away, cancelDictation]);

  useEffect(() => {
    if (!problem) return;
    const timer = setTimeout(dismissProblem, PROBLEM_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [problem, dismissProblem]);

  const submit = (value: string) => {
    if (value.trim().length === 0) return;
    cancelDictation();
    // Empty the field first: it ignores a clear that arrives after newer
    // keystrokes, so the clear must not wait behind the list re-rendering.
    inputRef.current?.clear();
    setText('');
    onSubmit(value);
    haptics.light();
    pop.set(withSequence(withTiming(1, { duration: 90 }), withSpring(0, springs.bouncy)));
  };

  const pressAction = () => {
    if (action === 'stop') dictation.stop();
    else if (action === 'mic') void dictation.start(text);
    else submit(text);
  };

  const leadingStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${pop.value * 90}deg` }, { scale: 1 + pop.value * 0.15 }],
  }));
  // Liquid Glass cannot be faded from a parent, so the dock slides out of view instead.
  const dockStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: away.value * (dockHeight + 160) }],
  }));

  const selected = categories.find((c) => c.id === selectedCategoryId);
  const placeholder = listening
    ? 'Listening...'
    : showChips && selected
      ? `Add to ${selected.name}`
      : "What's on your mind?";
  const bottomGap = Math.max(insets.bottom, spacing.md);
  const LeadingIcon = aiMode ? Sparkles : Plus;

  const shownNotice: StatusNotice | null = problem
    ? {
        kind: 'error',
        message: problemMessages[problem],
        action:
          problem === 'failed'
            ? undefined
            : { label: 'Settings', onPress: () => void Linking.openSettings() },
      }
    : notice;

  return (
    <KeyboardStickyView
      // With the keyboard up, the home-indicator gap is no longer needed.
      offset={{ closed: 0, opened: bottomGap - spacing.sm }}
      style={[styles.dock, { bottom: bottomGap }]}
      pointerEvents={hidden ? 'none' : 'box-none'}
      onLayout={(event: LayoutChangeEvent) => {
        const { height } = event.nativeEvent.layout;
        setDockHeight(height);
        onHeightChange(height + bottomGap);
      }}
    >
      {/* Rows dissolve before they reach the dock. The fade rides with it, so it holds above the keyboard too. */}
      <LinearGradient
        pointerEvents="none"
        colors={[theme.backgroundClear, theme.background]}
        locations={[0, FADE_LEAD / (FADE_LEAD + dockHeight + bottomGap)]}
        style={[styles.fade, { bottom: -bottomGap }]}
      />
      {/* The keyboard is see-through, so the page continues behind it instead of ghosted rows. */}
      <View
        pointerEvents="none"
        style={[styles.keyboardBacking, { marginTop: bottomGap, backgroundColor: theme.background }]}
      />
      <Animated.View style={dockStyle}>
        <View pointerEvents="box-none" style={styles.accessory}>
          <StatusPill notice={hidden ? null : shownNotice} />
        </View>
        {showChips ? (
          <View style={styles.chips}>
            <ChipRow
              categories={categories}
              selectedId={selectedCategoryId}
              onSelect={onSelectCategory}
              onAdd={onAddCategory}
            />
          </View>
        ) : null}
        <View
          style={[
            styles.shadow,
            { boxShadow: [{ offsetX: 0, offsetY: 8, blurRadius: 32, color: withAlpha(theme.shadow, 0.16) }] },
          ]}
        >
          <Glass radius={COMPOSER_HEIGHT / 2} style={styles.bar}>
            {/* The controls keep to the bottom line while the field grows upwards. */}
            <View style={styles.edge}>
              <Animated.View style={leadingStyle}>
                <LeadingIcon
                  size={20}
                  color={aiMode ? theme.accent : theme.textSecondary}
                  strokeWidth={2.2}
                />
              </Animated.View>
            </View>
            <TextInput
              ref={inputRef}
              accessibilityLabel="New todo"
              value={text}
              onChangeText={setText}
              // The field's own text: return can be pressed before the last
              // keystrokes have reached React state.
              onSubmitEditing={(event) => submit(event.nativeEvent.text)}
              placeholder={placeholder}
              placeholderTextColor={listening ? theme.accent : theme.textTertiary}
              selectionColor={theme.accent}
              maxLength={maxLength}
              // Long entries wrap instead of sliding out of sight. Return still adds the todo.
              multiline={canWrap}
              // The whole height of the bar focuses the field, not just the line of text.
              hitSlop={{ top: INPUT_PADDING, bottom: INPUT_PADDING }}
              returnKeyType="done"
              submitBehavior="submit"
              enablesReturnKeyAutomatically
              autoCapitalize="sentences"
              style={[typography.body, styles.input, webNoOutline, { color: theme.text }]}
            />
            <View style={styles.edge}>
              <ActionButton action={action} level={dictation.level} onPress={pressAction} />
            </View>
          </Glass>
        </View>
      </Animated.View>
    </KeyboardStickyView>
  );
}

const styles = StyleSheet.create({
  dock: { position: 'absolute', left: spacing.md, right: spacing.md },
  fade: { position: 'absolute', left: -spacing.md, right: -spacing.md, top: -FADE_LEAD },
  keyboardBacking: { position: 'absolute', left: -spacing.md, right: -spacing.md, top: '100%', height: 640 },
  accessory: { position: 'absolute', left: 0, right: 0, bottom: '100%', paddingBottom: spacing.sm },
  chips: { marginBottom: spacing.sm, marginHorizontal: -spacing.md },
  // A box shadow is drawn from the view's shape, so it stays cheap on a see-through view.
  shadow: { borderRadius: COMPOSER_HEIGHT / 2 },
  bar: {
    minHeight: COMPOSER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm + 1,
    gap: spacing.md,
  },
  edge: { height: COMPOSER_HEIGHT, justifyContent: 'center' },
  input: {
    flex: 1,
    fontSize: 17,
    lineHeight: INPUT_LINE_HEIGHT,
    // The gap above and below belongs to the bar, not the field, so text that
    // scrolls never runs into the bar's edge.
    marginVertical: INPUT_PADDING,
    paddingVertical: 0,
    maxHeight: INPUT_LINE_HEIGHT * INPUT_MAX_LINES,
    textAlignVertical: 'top',
  },
  action: { width: ACTION_SIZE, height: ACTION_SIZE, alignItems: 'center', justifyContent: 'center' },
  actionLayer: {
    position: 'absolute',
    width: ACTION_SIZE,
    height: ACTION_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  round: { borderRadius: ACTION_SIZE / 2 },
});
