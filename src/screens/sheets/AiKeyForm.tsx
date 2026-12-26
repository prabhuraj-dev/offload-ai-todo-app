import { CircleCheck, ExternalLink } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { AiError, providerKeyHints, providerKeyPages, providerLabels, verifyKey } from '../../ai';
import { PressableScale } from '../../components/PressableScale';
import { SegmentedControl } from '../../components/SegmentedControl';
import { Button, Field } from '../../components/ui';
import { haptics } from '../../lib/haptics';
import { links } from '../../lib/links';
import { useAiStore } from '../../store/aiStore';
import { useTodoStore } from '../../store/todoStore';
import type { AiProvider } from '../../store/types';
import { spacing, type as typography, useTheme } from '../../theme';

interface AiKeyFormProps {
  /** Called once AI sorting is on with a working key. */
  onDone?: () => void;
  submitLabel?: string;
  /** In Settings a saved key needs no confirmation button. */
  showSubmitWhenSaved?: boolean;
}

const PROVIDERS: { value: AiProvider; label: string }[] = [
  { value: 'anthropic', label: providerLabels.anthropic },
  { value: 'openai', label: providerLabels.openai },
];

/** Picks a provider, checks the user's API key against it, and stores it in the Keychain. */
export function AiKeyForm({
  onDone,
  submitLabel = 'Turn on AI sorting',
  showSubmitWhenSaved = true,
}: AiKeyFormProps) {
  const theme = useTheme();
  const provider = useTodoStore((s) => s.settings.aiProvider);
  const setAiProvider = useTodoStore((s) => s.setAiProvider);
  const setOrganizeMode = useTodoStore((s) => s.setOrganizeMode);
  const hasKey = useAiStore((s) => s.hasKey[provider]);
  const saveKey = useAiStore((s) => s.saveKey);
  const removeKey = useAiStore((s) => s.removeKey);

  const [key, setKey] = useState('');
  const [replacing, setReplacing] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shake = useSharedValue(0);
  const name = providerLabels[provider];
  const keyLinkLabel = `Get ${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name} API key`;
  const editing = !hasKey || replacing;

  // Switching provider starts a fresh draft.
  const [draftProvider, setDraftProvider] = useState(provider);
  if (draftProvider !== provider) {
    setDraftProvider(provider);
    setKey('');
    setReplacing(false);
    setError(null);
  }

  const fail = (message: string) => {
    setError(message);
    haptics.error();
    shake.set(
      withSequence(
        withTiming(-7, { duration: 50 }),
        withTiming(7, { duration: 50 }),
        withTiming(-4, { duration: 50 }),
        withTiming(0, { duration: 50 }),
      ),
    );
  };

  const submit = async () => {
    if (!editing) {
      setOrganizeMode('ai');
      haptics.success();
      onDone?.();
      return;
    }
    const trimmed = key.trim();
    if (!trimmed) {
      fail(`Paste your ${name} API key first.`);
      return;
    }
    setChecking(true);
    setError(null);
    try {
      await verifyKey(provider, trimmed);
      await saveKey(provider, trimmed);
      setOrganizeMode('ai');
      setKey('');
      setReplacing(false);
      haptics.success();
      onDone?.();
    } catch (cause) {
      fail(cause instanceof AiError ? cause.message : 'That key could not be checked. Try again.');
    } finally {
      setChecking(false);
    }
  };

  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  return (
    <View style={styles.form}>
      <SegmentedControl
        plain
        segments={PROVIDERS}
        value={provider}
        onChange={setAiProvider}
        segmentWidth={120}
      />

      {editing ? (
        <Animated.View style={shakeStyle}>
          <Field
            accessibilityLabel={`${name} API key`}
            value={key}
            onChangeText={(value) => {
              setKey(value);
              if (error) setError(null);
            }}
            placeholder={providerKeyHints[provider]}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            spellCheck={false}
            textContentType="none"
            returnKeyType="done"
            onSubmitEditing={submit}
            editable={!checking}
          />
        </Animated.View>
      ) : (
        <View style={[styles.saved, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <CircleCheck size={20} color={theme.success} strokeWidth={2.4} />
          <Text numberOfLines={1} style={[typography.body, styles.savedLabel, { color: theme.text }]}>
            Key saved
          </Text>
          <PressableScale
            accessibilityLabel={`Replace ${name} key`}
            hitSlop={8}
            onPress={() => setReplacing(true)}
          >
            <Text style={[typography.footnote, { color: theme.accent }]}>Replace</Text>
          </PressableScale>
          <PressableScale
            accessibilityLabel={`Remove ${name} key`}
            hitSlop={8}
            onPress={() => {
              haptics.warning();
              void removeKey(provider);
            }}
          >
            <Text style={[typography.footnote, { color: theme.danger }]}>Remove</Text>
          </PressableScale>
        </View>
      )}

      {error ? (
        <Text accessibilityLiveRegion="polite" style={[typography.footnote, { color: theme.danger }]}>
          {error}
        </Text>
      ) : null}

      <Text style={[typography.footnote, styles.note, { color: theme.textSecondary }]}>
        With AI sorting on, the text of your todos and the names of your groups are sent from this iPhone
        straight to {name}, and nowhere else. Notes are never sent. Your key stays in this iPhone&apos;s
        Keychain.
      </Text>

      <View style={styles.links}>
        {editing ? (
          <PressableScale
            accessibilityRole="link"
            accessibilityLabel={keyLinkLabel}
            onPress={() => void Linking.openURL(providerKeyPages[provider])}
            style={styles.link}
          >
            <Text style={[typography.footnote, { color: theme.accent }]}>{keyLinkLabel}</Text>
            <ExternalLink size={13} color={theme.accent} strokeWidth={2.4} />
          </PressableScale>
        ) : null}
        <PressableScale
          accessibilityRole="link"
          accessibilityLabel="Privacy policy"
          onPress={() => void Linking.openURL(links.privacy)}
          style={styles.link}
        >
          <Text style={[typography.footnote, { color: theme.accent }]}>Privacy policy</Text>
          <ExternalLink size={13} color={theme.accent} strokeWidth={2.4} />
        </PressableScale>
      </View>

      {editing || showSubmitWhenSaved ? (
        <Button
          label={editing ? (checking ? 'Checking' : submitLabel) : submitLabel}
          loading={checking}
          onPress={submit}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md },
  saved: {
    minHeight: 52,
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  savedLabel: { flex: 1 },
  note: { fontWeight: '400' },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: spacing.sm },
  link: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
