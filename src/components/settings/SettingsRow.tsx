import { Arrive } from '@/lib/arrive';
import type { ReactNode } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { GesturePressFade } from '@/components/ui/GesturePressFade';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { AppText as Text } from '@/components/ui/AppText';
import { Spinner } from '@/components/ui/Spinner';
import { CaretDownIcon, CaretRightIcon } from '@/components/icons';
import { alpha } from '@/components/ui/utils/alpha';
import { OptionCard } from '@/components/ui/OptionCard';
import { Corner } from '@/constants/radius';
import { IconSize, Spacing, IconWeight, Stroke, Size } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { useTheme } from '@/lib/theme';
import { Touch } from '@/lib/haptics';
import { TextCap, Type } from '@/constants/typography';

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
export function SettingsRow({ icon: Icon, label, detail, onPress, opensLink = false, destructive = false, last = false, expanded, chosen, busy = false, inline = false, testID }: {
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
  /** Set when the row opens a page beside it: true while that page is the one shown. */
  chosen?: boolean;
  busy?: boolean;
  /** One line, with what is chosen at its end, for a list that should be seen whole. Large text still puts it underneath. */
  inline?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  const beside = useWindowDimensions().fontScale <= TextCap.body && inline;
  const lit = destructive ? colors.error : chosen ? colors.accent : undefined;
  return (
    <GesturePressFade
      onPress={onPress}
      disabled={busy}
      testID={testID}
      accessibilityRole={opensLink ? 'link' : 'button'}
      accessibilityLabel={label}
      accessibilityValue={detail ? { text: detail } : undefined}
      accessibilityState={{ disabled: busy, busy, ...(expanded === undefined ? null : { expanded }), ...(chosen === undefined ? null : { selected: chosen }) }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: Spacing['4'],
        paddingVertical: inline ? Spacing['3'] : Spacing['4'],
        minHeight: inline ? Size.large : undefined,
        borderBottomWidth: last ? 0 : Stroke.line,
        borderBottomColor: colors.border,
        backgroundColor: chosen ? alpha(colors.accent, Tint.firm) : undefined,
      }}
    >
      {inline ? <Icon size={IconSize.xl} color={lit ?? colors.accent} weight={IconWeight.base} /> : <SettingsIcon icon={Icon} busy={busy} color={lit} />}
      <View style={[{ marginLeft: Spacing['3.5'], flex: 1, minWidth: 0 }, beside && { marginRight: Spacing['2'], flexDirection: 'row', alignItems: 'center', gap: Spacing['3'] }]}>
        <Text style={{ ...Type.line.text.subhead, color: lit ?? colors.text }}>{label}</Text>
        {detail ? (
          <Text numberOfLines={beside ? 1 : undefined} style={[{ ...Type.block.text.footnote, color: colors.textMuted }, beside ? { flex: 1, textAlign: 'right' } : { marginTop: Spacing['0.5'] }]}>
            {detail}
          </Text>
        ) : null}
      </View>
      {expanded === undefined ? (
        <CaretRightIcon size={IconSize.md} color={chosen ? colors.accent : colors.textMuted} weight={IconWeight.base} />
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
