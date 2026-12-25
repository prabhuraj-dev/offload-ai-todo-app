import { ChevronLeft, ChevronRight, LayoutList, Sparkles } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { PressableScale } from '../../components/PressableScale';
import { Sheet } from '../../components/Sheet';
import { Button, Field } from '../../components/ui';
import { haptics } from '../../lib/haptics';
import { cleanCategoryName, normalizeName } from '../../store/logic';
import { useTodoStore } from '../../store/todoStore';
import { radii, spacing, type as typography, useTheme } from '../../theme';
import { AiKeyForm } from './AiKeyForm';

interface SetupSheetProps {
  visible: boolean;
  onClose: () => void;
}

type Step = 'choose' | 'ai' | 'manual';

const SUGGESTED = ['Work', 'Personal', 'Home', 'Errands', 'Health', 'Money', 'Ideas'];

const copy: Record<Step, { title: string; subtitle: string }> = {
  choose: {
    title: 'How should Offload sort this?',
    subtitle: 'Pick one. You can switch any time in Settings.',
  },
  ai: {
    title: 'Sort with AI',
    subtitle: 'Bring your own API key. Groups appear once there is a pattern to find.',
  },
  manual: {
    title: 'Pick your groups',
    subtitle: 'Start with a few. You can add, rename and recolor them later.',
  },
};

function Option({
  icon,
  title,
  body,
  onPress,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <PressableScale
      accessibilityLabel={`${title}. ${body}`}
      haptic="light"
      scaleTo={0.97}
      onPress={onPress}
      style={[styles.option, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
    >
      <View style={[styles.optionIcon, { backgroundColor: theme.accent }]}>{icon}</View>
      <View style={styles.optionText}>
        <Text style={[typography.headline, { color: theme.text }]}>{title}</Text>
        <Text style={[typography.footnote, styles.optionBody, { color: theme.textSecondary }]}>{body}</Text>
      </View>
      <ChevronRight size={18} color={theme.textTertiary} strokeWidth={2.4} />
    </PressableScale>
  );
}

/** First-run choice, shown right after the first todo: let AI sort, or pick groups by hand. */
export function SetupSheet({ visible, onClose }: SetupSheetProps) {
  const theme = useTheme();
  const addCategory = useTodoStore((s) => s.addCategory);
  const setOrganizeMode = useTodoStore((s) => s.setOrganizeMode);
  const [step, setStep] = useState<Step>('choose');
  const [picked, setPicked] = useState<string[]>([]);
  const [custom, setCustom] = useState('');

  // Every opening starts from the first step.
  const [wasVisible, setWasVisible] = useState(false);
  if (wasVisible !== visible) {
    setWasVisible(visible);
    if (visible) {
      setStep('choose');
      setPicked([]);
      setCustom('');
    }
  }

  const toggle = (name: string) => {
    haptics.tick();
    setPicked((current) =>
      current.some((n) => normalizeName(n) === normalizeName(name))
        ? current.filter((n) => normalizeName(n) !== normalizeName(name))
        : [...current, name],
    );
  };

  const addCustom = () => {
    const name = cleanCategoryName(custom);
    if (!name) return;
    if (!picked.some((n) => normalizeName(n) === normalizeName(name))) toggle(name);
    setCustom('');
  };

  const finishManual = () => {
    const pending = cleanCategoryName(custom);
    const names =
      pending && !picked.some((n) => normalizeName(n) === normalizeName(pending))
        ? [...picked, pending]
        : picked;
    for (const name of names) addCategory(name);
    setOrganizeMode('manual');
    haptics.success();
    onClose();
  };

  const skip = () => {
    setOrganizeMode('manual');
    onClose();
  };

  const options = [
    ...SUGGESTED,
    ...picked.filter((n) => !SUGGESTED.some((s) => normalizeName(s) === normalizeName(n))),
  ];

  return (
    // Dismissing without choosing is the same as "not now": file by hand.
    <Sheet
      visible={visible}
      onClose={skip}
      title={copy[step].title}
      subtitle={copy[step].subtitle}
      minHeight={400}
    >
      <Animated.View key={step} entering={FadeIn.duration(240)} style={styles.body}>
        {step === 'choose' ? (
          <>
            <Option
              icon={<Sparkles size={22} color={theme.onAccent} strokeWidth={2.2} />}
              title="Let AI sort it"
              body="Just type. Offload finds the groups and files everything for you."
              onPress={() => setStep('ai')}
            />
            <Option
              icon={<LayoutList size={22} color={theme.onAccent} strokeWidth={2.2} />}
              title="I'll pick the groups"
              body="Choose a few groups and file each todo yourself."
              onPress={() => setStep('manual')}
            />
            <PressableScale accessibilityLabel="Not now" onPress={skip} style={styles.textButton}>
              <Text style={[typography.subhead, { color: theme.textSecondary }]}>Not now</Text>
            </PressableScale>
          </>
        ) : null}

        {step === 'ai' ? <AiKeyForm onDone={onClose} /> : null}

        {step === 'manual' ? (
          <>
            <View style={styles.chips}>
              {options.map((name) => {
                const selected = picked.some((n) => normalizeName(n) === normalizeName(name));
                return (
                  <PressableScale
                    key={name}
                    accessibilityLabel={name}
                    accessibilityState={{ selected }}
                    onPress={() => toggle(name)}
                    style={[
                      styles.chip,
                      selected
                        ? { backgroundColor: theme.accent, borderColor: theme.accent }
                        : { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
                    ]}
                  >
                    <Text
                      style={[
                        typography.subhead,
                        styles.chipLabel,
                        { color: selected ? theme.onAccent : theme.text },
                      ]}
                    >
                      {name}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>
            <Field
              accessibilityLabel="Add your own group"
              value={custom}
              onChangeText={setCustom}
              placeholder="Add your own"
              returnKeyType="done"
              submitBehavior="submit"
              onSubmitEditing={addCustom}
              maxLength={24}
            />
            <Button label={picked.length || custom.trim() ? 'Done' : 'Skip for now'} onPress={finishManual} />
          </>
        ) : null}

        {step !== 'choose' ? (
          <PressableScale accessibilityLabel="Back" onPress={() => setStep('choose')} style={styles.back}>
            <ChevronLeft size={16} color={theme.textSecondary} strokeWidth={2.4} />
            <Text style={[typography.subhead, { color: theme.textSecondary }]}>Back</Text>
          </PressableScale>
        ) : null}
      </Animated.View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: spacing.xl, gap: spacing.md },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: radii.card,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  optionIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: { flex: 1, gap: 3 },
  optionBody: { fontWeight: '400' },
  textButton: { alignSelf: 'center', paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    height: 40,
    paddingHorizontal: spacing.lg,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  chipLabel: { fontWeight: '600' },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    alignSelf: 'center',
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
  },
});
