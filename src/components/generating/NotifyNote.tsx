import { type ComponentProps, type ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Animated from 'react-native-reanimated';
import { BellIcon } from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Spacing, IconSize, IconWeight } from '@/constants/spacing';

export type NotifyNoteColors = {
  textMuted: string;
};

/**
 * A boxless note under the notify control: an icon (the bell unless given)
 * beside muted copy, with an optional action below it.
 */
export function NotifyNote({
  entering,
  colors,
  text,
  icon,
  gap,
  children,
}: {
  entering: ComponentProps<typeof Animated.View>['entering'];
  colors: NotifyNoteColors;
  text: string;
  icon?: ReactNode;
  gap?: number;
  children?: ReactNode;
}) {
  return (
    <Animated.View
      entering={entering}
      style={{ marginTop: Spacing['4'], width: '100%', alignItems: 'center', gap }}
    >
      <View style={styles.notifyNote}>
        <View style={styles.icon}>
          {icon ?? <BellIcon size={IconSize.sm} color={colors.textMuted} weight={IconWeight.base} />}
        </View>
        <Text style={[styles.notifyNoteText, { color: colors.textMuted }]}>{text}</Text>
      </View>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  notifyNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'center',
    maxWidth: '100%',
    gap: Spacing['2'],
  },
  icon: {
    minHeight: 20,
    justifyContent: 'center',
  },
  notifyNoteText: {
    flexShrink: 1,
    fontFamily: FontFamily.ui,
    fontSize: FontSize.footnote,
    lineHeight: Leading[20],
    textAlign: 'center',
  },
});
