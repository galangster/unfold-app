import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { TouchableOpacity } from 'react-native-gesture-handler';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { AppText as Text } from '@/components/ui/AppText';
import { CaretDownIcon, CaretRightIcon, LockIcon } from '@/components/icons';
import { Duration, Ease } from '@/constants/animations';
import { FontFamily, FontSize } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { IconSize, PressOpacity, Spacing } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';

type RowIcon = typeof CaretRightIcon;

/** The icon square at the start of every settings row. */
export function SettingsIcon({ icon: Icon, busy = false }: { icon: RowIcon; busy?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: 36, height: 36, flexShrink: 0, borderRadius: Radius.chip,
        backgroundColor: colors.buttonBackground,
        justifyContent: 'center', alignItems: 'center',
      }}
    >
      {busy ? <ActivityIndicator size="small" color={colors.accent} /> : <Icon size={IconSize.lg} color={colors.text} weight="light" />}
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
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.border,
        opacity: busy ? 0.6 : 1,
      }}
    >
      <SettingsIcon icon={icon} busy={busy} />
      <View style={{ marginLeft: Spacing['3.5'], flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing['2'] }}>
          <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.subhead, color: colors.text, flexShrink: 1 }}>{label}</Text>
          {locked && <LockIcon size={IconSize.xs} color={colors.textMuted} weight="light" />}
        </View>
        {detail ? (
          <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.footnote, color: colors.textMuted, marginTop: Spacing['0.5'] }}>
            {detail}
          </Text>
        ) : null}
      </View>
      {expanded === undefined ? (
        <CaretRightIcon size={IconSize.md} color={colors.textMuted} weight="light" />
      ) : (
        <CaretDownIcon size={IconSize.md} color={colors.textMuted} weight="light" style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }} />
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
        borderBottomWidth: last ? 0 : 1,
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
      style={{ borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border }}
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
  const { colors } = useTheme();
  return (
    <>
      <SettingsRow
        icon={icon}
        label={label}
        detail={options.find((option) => option.value === value)?.label}
        expanded={open}
        last={last && !open}
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onToggle();
        }}
      />
      {open && (
        <SettingsReveal last={last}>
          <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ paddingVertical: Spacing['1'] }}>
            {options.map((option) => {
              const selected = option.value === value;
              return (
                <TouchableOpacity
                  key={option.value}
                  activeOpacity={PressOpacity.default}
                  accessibilityRole="radio"
                  accessibilityLabel={option.label}
                  accessibilityHint={option.description}
                  accessibilityState={{ checked: selected }}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    onChoose(option.value);
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing['3'], minHeight: 44, paddingVertical: Spacing['3'], paddingRight: Spacing['4'], paddingLeft: OPTION_INDENT }}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.subhead, color: colors.text }}>{option.label}</Text>
                    <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.footnote, color: colors.textMuted, marginTop: Spacing['0.5'] }}>
                      {option.description}
                    </Text>
                  </View>
                  <View
                    style={{
                      width: 22, height: 22, borderRadius: Radius.full, borderWidth: 1.5,
                      borderColor: selected ? colors.accent : colors.textMuted,
                      alignItems: 'center', justifyContent: 'center',
                    }}
                  >
                    {selected && <View style={{ width: 10, height: 10, borderRadius: Radius.full, backgroundColor: colors.accent }} />}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </SettingsReveal>
      )}
    </>
  );
}

/** Options line up with the label above them, past the icon square. */
const LABEL_INDENT = 36 + Spacing['3.5'];
const OPTION_INDENT = Spacing['4'] + LABEL_INDENT;
