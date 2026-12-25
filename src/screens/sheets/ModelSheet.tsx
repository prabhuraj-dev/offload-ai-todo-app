import { Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AiError, defaultModels, listModels, providerLabels } from '../../ai';
import { PressableScale } from '../../components/PressableScale';
import { Sheet } from '../../components/Sheet';
import { Card, Divider } from '../../components/ui';
import { haptics } from '../../lib/haptics';
import { getApiKey } from '../../store/secureKey';
import { useTodoStore } from '../../store/todoStore';
import type { AiModel } from '../../store/types';
import { spacing, type as typography, useTheme } from '../../theme';

interface ModelSheetProps {
  visible: boolean;
  onClose: () => void;
}

/** Lists the models the saved key can use, straight from the provider, and lets one be picked. */
export function ModelSheet({ visible, onClose }: ModelSheetProps) {
  const theme = useTheme();
  const provider = useTodoStore((s) => s.settings.aiProvider);
  const saved = useTodoStore((s) => s.settings.aiModels[provider]);
  const setAiModel = useTodoStore((s) => s.setAiModel);
  const fallback = defaultModels[provider];
  const chosen = saved ?? fallback;
  const name = providerLabels[provider];

  const [listed, setListed] = useState<AiModel[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // Ask again each time the sheet opens, the provider changes, or Retry is pressed.
  const requestKey = visible ? `${provider}:${attempt}` : null;
  const [syncedKey, setSyncedKey] = useState<string | null>(null);
  if (syncedKey !== requestKey) {
    setSyncedKey(requestKey);
    if (requestKey) {
      setListed(null);
      setError(null);
    }
  }

  useEffect(() => {
    if (!requestKey) return;
    let cancelled = false;
    void (async () => {
      try {
        const key = await getApiKey(provider);
        if (!key) throw new AiError('auth', `Add your ${providerLabels[provider]} API key first.`);
        const models = await listModels(provider, key);
        if (!cancelled) setListed(models);
      } catch (cause) {
        if (cancelled) return;
        setError(cause instanceof AiError ? cause.message : 'The list of models could not be loaded.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [requestKey, provider]);

  // Until the list arrives, and if it never does, the model in use is still shown.
  const known = chosen.id === fallback.id ? [fallback] : [fallback, chosen];
  const models = listed
    ? listed.some((model) => model.id === chosen.id)
      ? listed
      : [...listed, chosen]
    : known;

  const pick = (model: AiModel) => {
    haptics.tick();
    setAiModel(provider, model.id === fallback.id ? null : model);
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Model"
      subtitle={`The ${name} model that tidies and sorts your todos.`}
    >
      <View style={styles.body}>
        <Card style={styles.card}>
          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {models.map((model, index) => {
              const selected = model.id === chosen.id;
              const detail =
                model.id === fallback.id ? 'Recommended' : model.name !== model.id ? model.id : null;
              return (
                <View key={model.id}>
                  {index > 0 ? <Divider /> : null}
                  <PressableScale
                    accessibilityLabel={model.name}
                    accessibilityState={{ selected }}
                    scaleTo={0.98}
                    onPress={() => pick(model)}
                    style={styles.row}
                  >
                    <View style={styles.rowText}>
                      <Text numberOfLines={1} style={[typography.body, { color: theme.text }]}>
                        {model.name}
                      </Text>
                      {detail ? (
                        <Text
                          numberOfLines={1}
                          style={[typography.footnote, styles.detail, { color: theme.textSecondary }]}
                        >
                          {detail}
                        </Text>
                      ) : null}
                    </View>
                    {selected ? <Check size={20} color={theme.accent} strokeWidth={2.6} /> : null}
                  </PressableScale>
                </View>
              );
            })}
          </ScrollView>
        </Card>

        {error ? (
          <View style={styles.status}>
            <Text
              accessibilityLiveRegion="polite"
              style={[typography.footnote, styles.statusText, { color: theme.danger }]}
            >
              {error}
            </Text>
            <PressableScale
              accessibilityLabel="Try again"
              haptic="light"
              hitSlop={8}
              onPress={() => setAttempt((count) => count + 1)}
            >
              <Text style={[typography.footnote, styles.retry, { color: theme.accent }]}>Try again</Text>
            </PressableScale>
          </View>
        ) : listed ? (
          <Text style={[typography.footnote, styles.note, { color: theme.textSecondary }]}>
            Every model is billed to your own {name} key at its own rate. Larger models cost more per todo.
          </Text>
        ) : (
          <View style={styles.status}>
            <ActivityIndicator color={theme.textSecondary} />
            <Text style={[typography.footnote, styles.statusText, { color: theme.textSecondary }]}>
              Asking {name} which models your key can use
            </Text>
          </View>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: spacing.xl, gap: spacing.md },
  card: { overflow: 'hidden' },
  list: { flexGrow: 0, maxHeight: 336 },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  rowText: { flex: 1 },
  detail: { fontWeight: '400', marginTop: 1 },
  status: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 36 },
  statusText: { flex: 1, fontWeight: '400' },
  retry: { fontWeight: '700' },
  note: { fontWeight: '400', minHeight: 36 },
});
