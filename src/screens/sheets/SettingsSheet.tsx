import { ArrowUpRight, ChevronRight, Plus, RefreshCw } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import appConfig from '../../../app.json';
import { organize } from '../../ai/organizer';
import { defaultModels, providerLabels } from '../../ai/types';
import { PressableScale } from '../../components/PressableScale';
import { Sheet } from '../../components/Sheet';
import { Card, Divider, SectionLabel } from '../../components/ui';
import { confirm } from '../../lib/confirm';
import { haptics } from '../../lib/haptics';
import { links } from '../../lib/links';
import { useAiStore } from '../../store/aiStore';
import { countOpen } from '../../store/logic';
import { useTodoStore } from '../../store/todoStore';
import { categoryColors, radii, spacing, type as typography, useTheme } from '../../theme';
import { AiKeyForm } from './AiKeyForm';
import { ModelSheet } from './ModelSheet';

interface SettingsSheetProps {
  visible: boolean;
  onClose: () => void;
  onEditCategory: (id: string) => void;
  onNewCategory: () => void;
}

export function SettingsSheet({ visible, onClose, onEditCategory, onNewCategory }: SettingsSheetProps) {
  const theme = useTheme();
  const todos = useTodoStore((s) => s.todos);
  const categories = useTodoStore((s) => s.categories);
  const mode = useTodoStore((s) => s.settings.organizeMode);
  const provider = useTodoStore((s) => s.settings.aiProvider);
  const model = useTodoStore((s) => s.settings.aiModels[provider]) ?? defaultModels[provider];
  const setOrganizeMode = useTodoStore((s) => s.setOrganizeMode);
  const clearCompleted = useTodoStore((s) => s.clearCompleted);
  const resetAll = useTodoStore((s) => s.resetAll);
  const hasKey = useAiStore((s) => s.hasKey[provider]);
  const working = useAiStore((s) => s.status === 'working');
  const removeKey = useAiStore((s) => s.removeKey);
  // The switch can be on before a key exists: that reveals the key form.
  const [wantsAi, setWantsAi] = useState(mode === 'ai');
  const [modelOpen, setModelOpen] = useState(false);

  const syncKey = visible ? mode : null;
  const [syncedKey, setSyncedKey] = useState<typeof syncKey>(null);
  if (syncedKey !== syncKey) {
    setSyncedKey(syncKey);
    if (visible) setWantsAi(mode === 'ai');
    else setModelOpen(false);
  }

  const open = countOpen(todos);
  const done = todos.length - open;
  const countByCategory = new Map<string, number>();
  for (const todo of todos) {
    if (!todo.done && todo.categoryId)
      countByCategory.set(todo.categoryId, (countByCategory.get(todo.categoryId) ?? 0) + 1);
  }

  const toggleAi = (value: boolean) => {
    haptics.tick();
    setWantsAi(value);
    if (!value) setOrganizeMode('manual');
    else if (hasKey) setOrganizeMode('ai');
  };

  const resort = async () => {
    const ok = await confirm({
      title: 'Sort everything again?',
      message: `${providerLabels[provider]} will file every open todo again, including the ones you moved by hand. To sort only a few, use the wand button above your list.`,
      confirmLabel: 'Sort again',
    });
    if (!ok) return;
    onClose();
    void organize({ everything: true });
  };

  const erase = async () => {
    const ok = await confirm({
      title: 'Erase everything?',
      message:
        'This deletes every todo, every group and your saved API keys from this device. It cannot be undone.',
      confirmLabel: 'Erase everything',
      destructive: true,
    });
    if (!ok) return;
    haptics.warning();
    resetAll();
    await Promise.all([removeKey('anthropic'), removeKey('openai')]);
    onClose();
  };

  return (
    <>
      <Sheet visible={visible} onClose={onClose} title="Settings">
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View>
            <SectionLabel>Sorting</SectionLabel>
            <Card>
              <View style={styles.row}>
                <View style={styles.rowText}>
                  <Text style={[typography.body, { color: theme.text }]}>AI sorting</Text>
                  <Text style={[typography.footnote, styles.rowHint, { color: theme.textSecondary }]}>
                    Tidies what you add, splits it into todos and files them.
                  </Text>
                </View>
                <Switch
                  accessibilityLabel="AI sorting"
                  value={wantsAi}
                  onValueChange={toggleAi}
                  trackColor={{ true: theme.accent }}
                />
              </View>
              {wantsAi ? (
                <>
                  <Divider />
                  <View style={styles.form}>
                    <AiKeyForm showSubmitWhenSaved={false} submitLabel="Save key" />
                  </View>
                </>
              ) : null}
              {mode === 'ai' && hasKey ? (
                <>
                  <Divider />
                  <PressableScale
                    accessibilityLabel={`Model, ${model.name}`}
                    scaleTo={0.98}
                    onPress={() => setModelOpen(true)}
                    style={styles.row}
                  >
                    <Text style={[typography.body, { color: theme.text }]}>Model</Text>
                    <Text
                      numberOfLines={1}
                      style={[typography.body, styles.rowText, styles.value, { color: theme.textSecondary }]}
                    >
                      {model.name}
                    </Text>
                    <ChevronRight size={16} color={theme.textTertiary} strokeWidth={2.4} />
                  </PressableScale>
                </>
              ) : null}
              {mode === 'ai' && hasKey && open > 0 ? (
                <>
                  <Divider />
                  <PressableScale
                    accessibilityLabel="Sort everything again"
                    disabled={working}
                    scaleTo={0.98}
                    onPress={resort}
                    style={styles.row}
                  >
                    <RefreshCw size={18} color={theme.accent} strokeWidth={2.3} />
                    <Text style={[typography.body, styles.rowText, { color: theme.accent }]}>
                      {working ? 'Sorting' : 'Sort everything again'}
                    </Text>
                  </PressableScale>
                </>
              ) : null}
            </Card>
          </View>

          <View>
            <SectionLabel>Groups</SectionLabel>
            <Card>
              {categories.map((category) => (
                <View key={category.id}>
                  <PressableScale
                    accessibilityLabel={`Edit ${category.name}`}
                    scaleTo={0.98}
                    onPress={() => onEditCategory(category.id)}
                    style={styles.row}
                  >
                    <View style={[styles.dot, { backgroundColor: categoryColors[category.color] }]} />
                    <Text numberOfLines={1} style={[typography.body, styles.rowText, { color: theme.text }]}>
                      {category.name}
                    </Text>
                    <Text style={[typography.footnote, styles.count, { color: theme.textTertiary }]}>
                      {countByCategory.get(category.id) ?? 0}
                    </Text>
                    <ChevronRight size={16} color={theme.textTertiary} strokeWidth={2.4} />
                  </PressableScale>
                  <Divider />
                </View>
              ))}
              <PressableScale
                accessibilityLabel="New group"
                scaleTo={0.98}
                onPress={onNewCategory}
                style={styles.row}
              >
                <Plus size={18} color={theme.accent} strokeWidth={2.6} />
                <Text style={[typography.body, styles.rowText, { color: theme.accent }]}>New group</Text>
              </PressableScale>
            </Card>
          </View>

          <View>
            <SectionLabel>Data</SectionLabel>
            <Card>
              {done > 0 ? (
                <>
                  <PressableScale
                    accessibilityLabel={`Clear ${done} completed`}
                    scaleTo={0.98}
                    onPress={() => {
                      haptics.light();
                      clearCompleted();
                    }}
                    style={styles.row}
                  >
                    <Text style={[typography.body, styles.rowText, { color: theme.text }]}>
                      Clear completed
                    </Text>
                    <Text style={[typography.footnote, styles.count, { color: theme.textTertiary }]}>
                      {done}
                    </Text>
                  </PressableScale>
                  <Divider />
                </>
              ) : null}
              <PressableScale
                accessibilityLabel="Erase everything"
                scaleTo={0.98}
                onPress={erase}
                style={styles.row}
              >
                <Text style={[typography.body, styles.rowText, { color: theme.danger }]}>
                  Erase everything
                </Text>
              </PressableScale>
            </Card>
          </View>

          <View>
            <SectionLabel>About</SectionLabel>
            <Card>
              <PressableScale
                accessibilityRole="link"
                accessibilityLabel="Privacy policy"
                scaleTo={0.98}
                onPress={() => void Linking.openURL(links.privacy)}
                style={styles.row}
              >
                <Text style={[typography.body, styles.rowText, { color: theme.text }]}>Privacy policy</Text>
                <ArrowUpRight size={16} color={theme.textTertiary} strokeWidth={2.4} />
              </PressableScale>
              <Divider />
              <PressableScale
                accessibilityRole="link"
                accessibilityLabel="Help and feedback"
                scaleTo={0.98}
                onPress={() => void Linking.openURL(links.support)}
                style={styles.row}
              >
                <Text style={[typography.body, styles.rowText, { color: theme.text }]}>
                  Help and feedback
                </Text>
                <ArrowUpRight size={16} color={theme.textTertiary} strokeWidth={2.4} />
              </PressableScale>
            </Card>
          </View>

          <Text style={[typography.footnote, styles.about, { color: theme.textTertiary }]}>
            Offload {appConfig.expo.version}
            {'\n'}Your list lives only on this device. With AI sorting on, the text of your todos is sent to
            the provider you chose, using your own key. Dictation uses Apple speech recognition.
          </Text>
        </ScrollView>
      </Sheet>
      <ModelSheet visible={visible && modelOpen} onClose={() => setModelOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  // Reaches the sheet's bottom edge, so rows scroll out under its curve instead of stopping short.
  scroll: {
    flexGrow: 0,
    marginBottom: -spacing.xl,
    borderBottomLeftRadius: radii.sheet,
    borderBottomRightRadius: radii.sheet,
    borderCurve: 'continuous',
  },
  content: { paddingHorizontal: spacing.xl, gap: spacing.xl, paddingBottom: spacing.xl + spacing.sm },
  row: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  rowText: { flex: 1 },
  value: { textAlign: 'right' },
  rowHint: { fontWeight: '400', marginTop: 1 },
  form: { padding: spacing.lg },
  dot: { width: 10, height: 10, borderRadius: 5 },
  count: { fontVariant: ['tabular-nums'] },
  about: { textAlign: 'center', fontWeight: '400', paddingHorizontal: spacing.md },
});
