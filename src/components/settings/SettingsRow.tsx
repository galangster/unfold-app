import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { TouchableOpacity } from 'react-native-gesture-handler';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { AppText as Text } from '@/components/ui/AppText';
import { CaretDownIcon, CaretRightIcon, LockIcon } from '@/components/icons';
import { Duration, Ease } from '@/constants/animations';
import { FontFamily, FontSize } from '@/constants/fonts';
import { OptionCard } from '@/components/ui/OptionCard';
import { Corner } from '@/constants/radius';
import { IconSize, PressOpacity, Spacing, IconWeight, Stroke, Size } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { Touch } from '@/lib/haptics';

type RowIcon = typeof CaretRightIcon;

/** The icon square at the start of every settings row. */
export function SettingsIcon({ icon: Icon, busy = false }: { icon: RowIcon; busy?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: Size.compact, height: Size.compact, flexShrink: 0, borderRadius: Corner.wellSmall,
        backgroundColor: colors.buttonBackground,
        justifyContent: 'center', alignItems: 'center',
      }}
    >
      {busy ? <ActivityIndicator size="small" color={colors.accent} /> : <Icon size={IconSize.lg} color={colors.text} weight={IconWeight.base} />}
    </View>
  );
}

/** One row of a grouped settings card that opens something. */
export function SettingsRow({ icon, label, detail, onPress, opensLink = false, last = false, expanded, busy = false, locked = false, testID }: {
  icon: RowIcon;
  label: string;
  detail?: string;
  onPress: () => void;
  /** Leaves the app, so VoiceOver calls it a link. */
  opensLink?: boolean;
  last?: boolean;
  /** Set when the row opens in place: the caret points down, and up once open. */
  expanded?: boolean;
  busy?: boolean;
  /** Needs Premium: a lock sits beside the label. */
  locked?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      activeOpacity={PressOpacity.default}
      onPress={onPress}
      disabled={busy}
      testID={testID}
      accessibilityRole={opensLink ? 'link' : 'button'}
      accessibilityLabel={label}
      accessibilityHint={locked ? 'Needs Premium' : undefined}
      accessibilityValue={expanded !== undefined && detail ? { text: detail } : undefined}
      accessibilityState={{ disabled: busy, ...(expanded === undefined ? null : { expanded }) }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        padding: Spacing['4'],
        borderBottomWidth: last ? 0 : Stroke.line,
        borderBottomColor: colors.border,
      }}
    >
      <SettingsIcon icon={icon} busy={busy} />
      <View style={{ marginLeft: Spacing['3.5'], flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing['2'] }}>
          <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.subhead, color: colors.text, flexShrink: 1 }}>{label}</Text>
          {locked && <LockIcon size={IconSize.xs} color={colors.textMuted} weight={IconWeight.base} />}
        </View>
        {detail ? (
          <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.footnote, color: colors.textMuted, marginTop: Spacing['0.5'] }}>
            {detail}
          </Text>
        ) : null}
      </View>
      {expanded === undefined ? (
        <CaretRightIcon size={IconSize.md} color={colors.textMuted} weight={IconWeight.base} />
      ) : (
        <CaretDownIcon size={IconSize.md} color={colors.textMuted} weight={IconWeight.base} style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }} />
      )}
    </TouchableOpacity>
  );
}

/** A row with its control on the right, or under the label when the two don't fit side by side. */
export function SettingsControlRow({ icon, label, detail, stack, last = false, children }: {
  icon: RowIcon;
  label: string;
  detail?: string;
  stack: boolean;
  last?: boolean;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: stack ? 'column' : 'row',
        alignItems: stack ? 'stretch' : 'center',
        gap: Spacing['3'],
        padding: Spacing['4'],
        borderBottomWidth: last ? 0 : Stroke.line,
        borderBottomColor: colors.border,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing['3.5'], flexGrow: 1, flexShrink: 1, minWidth: 0 }}>
        <SettingsIcon icon={icon} />
        <View style={{ flexShrink: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.subhead, color: colors.text }}>{label}</Text>
          {detail ? (
            <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.footnote, color: colors.textMuted, marginTop: Spacing['0.5'] }}>
              {detail}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexShrink: 0, gap: Spacing['2'], marginLeft: stack ? LABEL_INDENT : 0 }}>
        {children}
      </View>
    </View>
  );
}

/** The part of a settings card that opens under its row. */
export function SettingsReveal({ last = false, children }: { last?: boolean; children: ReactNode }) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  return (
    <Animated.View
      entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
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

/** Past the icon square, where the labels start. */
const LABEL_INDENT = 36 + Spacing['3.5'];
