import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
  type ViewStyle,
  type StyleProp,
} from 'react-native';

import { radii, spacing, type as typography, useTheme } from '../theme';
import { PressableScale } from './PressableScale';

interface ButtonProps {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'quiet' | 'danger';
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function Button({ label, onPress, loading, disabled, variant = 'primary', icon, style }: ButtonProps) {
  const theme = useTheme();
  const foreground =
    variant === 'primary' ? theme.onAccent : variant === 'danger' ? theme.danger : theme.text;
  const background = variant === 'primary' ? theme.accent : theme.surface;

  return (
    <PressableScale
      accessibilityLabel={label}
      accessibilityState={{ busy: loading, disabled: disabled || loading }}
      disabled={disabled || loading}
      haptic="light"
      scaleTo={0.97}
      onPress={onPress}
      style={[
        styles.button,
        {
          backgroundColor: background,
          borderColor: variant === 'primary' ? 'transparent' : theme.surfaceBorder,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={foreground} /> : icon}
      {loading ? null : <Text style={[typography.headline, { color: foreground }]}>{label}</Text>}
    </PressableScale>
  );
}

export function Field({ style, ...props }: TextInputProps) {
  const theme = useTheme();
  return (
    <TextInput
      placeholderTextColor={theme.textTertiary}
      selectionColor={theme.accent}
      style={[
        typography.body,
        styles.field,
        Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
        { color: theme.text, backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
        style,
      ]}
      {...props}
    />
  );
}

export function SectionLabel({ children }: { children: string }) {
  const theme = useTheme();
  return (
    <Text style={[typography.caption, styles.sectionLabel, { color: theme.textSecondary }]}>{children}</Text>
  );
}

/** A rounded frosted container for grouped rows inside sheets. */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }, style]}>
      {children}
    </View>
  );
}

export function Divider() {
  const theme = useTheme();
  return <View style={[styles.divider, { backgroundColor: theme.textTertiary }]} />;
}

const styles = StyleSheet.create({
  button: {
    height: 52,
    borderRadius: 26,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
  },
  field: {
    minHeight: 52,
    borderRadius: radii.row,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  sectionLabel: {
    fontSize: 13,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    marginBottom: spacing.sm,
    marginLeft: spacing.xs,
  },
  card: {
    borderRadius: radii.card,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: spacing.lg, opacity: 0.5 },
});
