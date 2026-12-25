import { ArrowUp, Plus, Sparkles } from 'lucide-react-native';
import { type ComponentRef, type ReactNode, type RefObject, useEffect, useState } from 'react';
import { type LayoutChangeEvent, Platform, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptics } from '../lib/haptics';
import { MAX_TODO_LENGTH } from '../store/logic';
import type { Category } from '../store/types';
import { spacing, springs, type as typography, useTheme } from '../theme';
import { ChipRow } from './CategoryChip';
import { Glass } from './Glass';
import { PressableScale } from './PressableScale';

interface ComposerProps {
  inputRef: RefObject<TextInputRef | null>;
  /** AI files new todos, so no group needs choosing. */
  aiMode: boolean;
  /** Show group chips for filing by hand. */
  showChips: boolean;
  categories: Category[];
  selectedCategoryId: string | null;
  onSelectCategory: (id: string | null) => void;
  onAddCategory: () => void;
  onSubmit: (text: string) => void;
  onHeightChange: (height: number) => void;
  /** Floats just above the composer, for transient status. */
  accessory?: ReactNode;
}

// The browser focus ring is redundant inside the capsule. Native has none.
const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

export type TextInputRef = ComponentRef<typeof TextInput>;

export const COMPOSER_HEIGHT = 54;

export function Composer({
  inputRef,
  aiMode,
  showChips,
  categories,
  selectedCategoryId,
  onSelectCategory,
  onAddCategory,
  onSubmit,
  onHeightChange,
  accessory,
}: ComposerProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const hasText = text.trim().length > 0;
  const send = useSharedValue(0);
  const pop = useSharedValue(0);

  useEffect(() => {
    send.set(withSpring(hasText ? 1 : 0, springs.snappy));
  }, [hasText, send]);

  const submit = () => {
    if (!hasText) return;
    onSubmit(text);
    setText('');
    haptics.light();
    pop.set(withSequence(withTiming(1, { duration: 90 }), withSpring(0, springs.bouncy)));
  };

  const sendStyle = useAnimatedStyle(() => ({
    opacity: send.value,
    transform: [{ scale: interpolate(send.value, [0, 1], [0.5, 1]) + pop.value * 0.12 }],
  }));
  const leadingStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${pop.value * 90}deg` }, { scale: 1 + pop.value * 0.15 }],
  }));

  const selected = categories.find((c) => c.id === selectedCategoryId);
  const placeholder = showChips && selected ? `Add to ${selected.name}` : "What's on your mind?";
  const bottomGap = Math.max(insets.bottom, spacing.md);
  const LeadingIcon = aiMode ? Sparkles : Plus;

  return (
    <KeyboardStickyView
      // With the keyboard up, the home-indicator gap is no longer needed.
      offset={{ closed: 0, opened: bottomGap - spacing.sm }}
      style={[styles.dock, { bottom: bottomGap }]}
      onLayout={(event: LayoutChangeEvent) => onHeightChange(event.nativeEvent.layout.height + bottomGap)}
    >
      {accessory ? (
        <View pointerEvents="box-none" style={styles.accessory}>
          {accessory}
        </View>
      ) : null}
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
      <View style={[styles.shadow, { shadowColor: theme.shadow }]}>
        <Glass radius={COMPOSER_HEIGHT / 2} style={styles.bar}>
          <Animated.View style={leadingStyle}>
            <LeadingIcon size={20} color={aiMode ? theme.accent : theme.textSecondary} strokeWidth={2.2} />
          </Animated.View>
          <TextInput
            ref={inputRef}
            accessibilityLabel="New todo"
            value={text}
            onChangeText={setText}
            onSubmitEditing={submit}
            placeholder={placeholder}
            placeholderTextColor={theme.textTertiary}
            selectionColor={theme.accent}
            maxLength={MAX_TODO_LENGTH}
            returnKeyType="done"
            submitBehavior="submit"
            enablesReturnKeyAutomatically
            autoCapitalize="sentences"
            style={[typography.body, styles.input, webNoOutline, { color: theme.text }]}
          />
          <Animated.View style={sendStyle} pointerEvents={hasText ? 'auto' : 'none'}>
            <PressableScale
              accessibilityLabel="Add todo"
              scaleTo={0.88}
              onPress={submit}
              style={[styles.send, { backgroundColor: theme.accent }]}
            >
              <ArrowUp size={20} color={theme.onAccent} strokeWidth={2.8} />
            </PressableScale>
          </Animated.View>
        </Glass>
      </View>
    </KeyboardStickyView>
  );
}

const styles = StyleSheet.create({
  dock: { position: 'absolute', left: spacing.md, right: spacing.md },
  accessory: { position: 'absolute', left: 0, right: 0, bottom: '100%', paddingBottom: spacing.sm },
  chips: { marginBottom: spacing.sm, marginHorizontal: -spacing.md },
  shadow: {
    borderRadius: COMPOSER_HEIGHT / 2,
    shadowOpacity: 0.16,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
  },
  bar: {
    height: COMPOSER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm + 1,
    gap: spacing.md,
  },
  input: { flex: 1, height: '100%', fontSize: 17, paddingVertical: 0 },
  send: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
