import { useEffect, useRef } from 'react';
import { DEVICE_WORD } from '@/lib/device-word';
import { AccessibilityInfo, Linking, StyleSheet, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { askNotificationPermissionInContext, type NotificationPermissionState } from '@/lib/notification-ask';
import { useTheme } from '@/lib/theme';
import { getSettingsCardStyle } from './SettingsSectionHeader';

/**
 * Why a reminder that is on will not come, and the one thing that fixes it. It
 * asks when the phone has not been asked yet, and opens the phone’s settings once it has.
 */
export function NotificationsOffNote({ shown = true, permission, onAnswered }: {
  /** A reminder is on. */
  shown?: boolean;
  permission: NotificationPermissionState | null;
  onAnswered: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const asks = permission === 'undetermined';
  const words = asks ? 'Unfold can’t send reminders yet.' : 'Notifications are off for Unfold, so reminders can’t reach you.';
  const visible = shown && (asks || permission === 'denied');
  // It comes up, or changes, away from the control that called for it, so
  // VoiceOver is told. Not when the page opens with it, and only by the page in
  // front: Settings stays open behind a reminder's own page.
  const focused = useIsFocused();
  const said = useRef<string | null>(null);
  useEffect(() => {
    if (permission === null) return;
    const now = visible ? words : '';
    if (focused && now && said.current !== null && said.current !== now) AccessibilityInfo.announceForAccessibility(now);
    said.current = now;
  }, [focused, permission, visible, words]);

  if (!visible) return null;

  return (
    <View testID="notifications-off" style={[getSettingsCardStyle(colors), styles.card]}>
      <Text style={[styles.words, { color: colors.text }]}>{words}</Text>
      <Button
        variant="soft"
        size="sm"
        label={asks ? 'Allow notifications' : `Open ${DEVICE_WORD} settings`}
        onPress={() => {
          if (!asks) {
            void Linking.openSettings();
            return;
          }
          void askNotificationPermissionInContext({ trigger: 'reminder_time', registration: 'background' })
            .catch(() => undefined)
            .then(onAnswered);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'flex-start', padding: Spacing['4'], rowGap: Spacing['3'] },
  words: { ...Type.block.text.subhead },
});
