import { Arrive } from '@/lib/arrive';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { GesturePressFade } from '@/components/ui/GesturePressFade';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { AppText as Text } from '@/components/ui/AppText';
import { Spinner } from '@/components/ui/Spinner';
import { CaretDownIcon, CaretRightIcon } from '@/components/icons';
import { OptionCard } from '@/components/ui/OptionCard';
import { Corner } from '@/constants/radius';
import { IconSize, Spacing, IconWeight, Stroke, Size } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { Touch } from '@/lib/haptics';
import { Type } from '@/constants/typography';

type RowIcon = typeof CaretRightIcon;

/** The icon square at the start of every settings row. */
export function SettingsIcon({ icon: Icon, busy = false, color }: { icon: RowIcon; busy?: boolean; color?: string }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: Size.compact, height: Size.compact, flexShrink: 0, borderRadius: Corner.wellSmall,
        backgroundColor: colors.buttonBackground,
        justifyContent: 'center', alignItems: 'center',
      }}
    >
      {busy ? <Spinner color={color} /> : <Icon size={IconSize.lg} color={color ?? colors.text} weight={IconWeight.base} />}
    </View>
  );
}

/** One row of a grouped settings card that opens something. */
export function SettingsRow({ icon, label, detail, onPress, opensLink = false, destructive = false, last = false, expanded, busy = false, testID }: {
  icon: RowIcon;
  label: string;
  detail?: string;
  onPress: () => void;
  /** Leaves the app, so VoiceOver calls it a link. */
  opensLink?: boolean;
  /** Takes something away for good. */
  destructive?: boolean;
  last?: boolean;
  /** Set when the row opens in place: the caret points down, and up once open. */
  expanded?: boolean;
  busy?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <GesturePressFade
      onPress={onPress}
      disabled={busy}
      testID={testID}
      accessibilityRole={opensLink ? 'link' : 'button'}
      accessibilityLabel={label}
      accessibilityValue={detail ? { text: detail } : undefined}
      accessibilityState={{ disabled: busy, busy, ...(expanded === undefined ? null : { expanded }) }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        padding: Spacing['4'],
        borderBottomWidth: last ? 0 : Stroke.line,
        borderBottomColor: colors.border,
      }}
    >
      <SettingsIcon icon={icon} busy={busy} color={destructive ? colors.error : undefined} />
      <View style={{ marginLeft: Spacing['3.5'], flex: 1, minWidth: 0 }}>
        <Text style={{ ...Type.line.text.subhead, color: destructive ? colors.error : colors.text }}>{label}</Text>
        {detail ? (
          <Text style={{ ...Type.block.text.footnote, color: colors.textMuted, marginTop: Spacing['0.5'] }}>
            {detail}
          </Text>
        ) : null}
      </View>
      {expanded === undefined ? (
        <CaretRightIcon size={IconSize.md} color={colors.textMuted} weight={IconWeight.base} />
      ) : (
        <CaretDownIcon size={IconSize.md} color={colors.textMuted} weight={IconWeight.base} style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }} />
      )}
    </GesturePressFade>
  );
}

/** The part of a settings card that opens under its row. */
export function SettingsReveal({ last = false, children }: { last?: boolean; children: ReactNode }) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  return (
    <Animated.View
      entering={reducedMotion ? undefined : Arrive.soft()}
      style={{ borderBottomWidth: last ? 0 : Stroke.line, borderBottomColor: colors.border }}
    >
      {children}
    </Animated.View>
  );
}

/** A row that shows the current choice, and opens in place to change it. */
export function SettingsChoiceRow<T extends string>({ icon, label, options, value, open, onToggle, onChoose, last = false }: {
  icon: RowIcon;
  label: string;
  options: readonly { value: T; label: string; description: string }[];
  value: T;
  open: boolean;
  onToggle: () => void;
  onChoose: (value: T) => void;
  last?: boolean;
}) {
  return (
    <>
      <SettingsRow
        icon={icon}
        label={label}
        detail={options.find((option) => option.value === value)?.label}
        expanded={open}
        last={last && !open}
        onPress={() => {
          void Touch.tap();
          onToggle();
        }}
      />
      {open && (
        <SettingsReveal last={last}>
          <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ padding: Spacing['3'], gap: Spacing['2'] }}>
            {options.map((option) => (
              <OptionCard
                key={option.value}
                label={option.label}
                description={option.description}
                selected={option.value === value}
                onPress={() => onChoose(option.value)}
              />
            ))}
          </View>
        </SettingsReveal>
      )}
    </>
  );
}
