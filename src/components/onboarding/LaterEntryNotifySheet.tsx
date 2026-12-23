import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Spacing } from '@/constants/spacing';
import { NOTIFY_NOTE_COPY } from '@/lib/generating-notify-state';
import {
  askNotificationPermissionInContext,
  readNotificationPermissionState,
  type NotificationPermissionState,
} from '@/lib/notification-ask';
import { useTheme } from '@/lib/theme';
import { useUIState } from '@/lib/ui-state';

type LaterEntryNotifyPhase = 'idle' | 'requesting' | 'registration_failed' | 'registration_unavailable';

export function LaterEntryNotifySheet() {
  const pending = useUIState((state) => state.laterEntryNotifyAskPending);
  const { colors } = useTheme();
  const [permission, setPermission] = useState<NotificationPermissionState>('undetermined');
  const [phase, setPhase] = useState<LaterEntryNotifyPhase>('idle');

  useEffect(() => {
    if (!pending) return;
    void readNotificationPermissionState().then(setPermission);
  }, [pending]);

  const hide = () => {
    useUIState.getState().setLaterEntryNotifyAskPending(false);
    setPhase('idle');
    setPermission('undetermined');
  };

  const onAsk = async () => {
    setPhase('requesting');
    const result = await askNotificationPermissionInContext({
      trigger: 'later_entry_fallback',
      registration: 'await',
    });
    if (result === 'registration_failed' || result === 'registration_unavailable') {
      setPermission('granted');
      setPhase(result);
      return;
    }
    hide();
  };

  if (!pending) return null;

  const denied = permission === 'denied';
  const failed = phase === 'registration_failed';
  const unavailable = phase === 'registration_unavailable';
  const title = denied
    ? 'Notifications are off'
    : unavailable
      ? 'Not available here'
      : failed
        ? 'That didn\u2019t work'
        : 'Get told when it’s ready?';
  const body = denied
    ? NOTIFY_NOTE_COPY.denied
    : failed
      ? NOTIFY_NOTE_COPY['registration-failed']
      : unavailable
        ? NOTIFY_NOTE_COPY['registration-unavailable']
        : 'We\u2019ll nudge you when your devotional is\u00A0ready.';

  return (
    <Sheet visible onClose={hide} bottomPadding={Spacing['4']}>
      {(dismiss) => (
      <>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{title}</Text>
      <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.textMuted }]}>{body}</Text>
      <View style={styles.actions}>
        {denied ? (
          <Button
            size="lg"
            label="Open Settings"
            onPress={() => {
              void Linking.openSettings();
              hide();
            }}
          />
        ) : unavailable ? null : (
          <Button
            size="lg"
            label={failed ? 'Try again' : 'Notify me'}
            accessibilityLabel="Notify me"
            loading={phase === 'requesting'}
            disabled={phase === 'requesting'}
            onPress={() => {
              void onAsk();
            }}
          />
        )}
        <Button variant="ghost" quiet label={unavailable ? 'Close' : 'Not now'} onPress={dismiss} />
      </View>
      </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.headline,
    lineHeight: Leading[36],
    marginTop: Spacing['2'],
  },
  body: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.subhead,
    lineHeight: Leading[22],
    marginTop: Spacing['2'],
  },
  actions: { gap: Spacing['1'], marginTop: Spacing['6'] },
});
