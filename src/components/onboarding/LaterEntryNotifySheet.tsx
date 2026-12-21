import { useEffect, useState } from 'react';
import { Linking, Modal, Pressable, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { NotifyNote } from '@/components/generating/NotifyNote';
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
  const noteColors = {
    inputBackground: colors.backgroundElevated,
    border: colors.border,
    textMuted: colors.textMuted,
    textSubtle: colors.textSubtle,
  };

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
  const noteText = denied
    ? NOTIFY_NOTE_COPY.denied
    : failed
      ? NOTIFY_NOTE_COPY['registration-failed']
      : unavailable
        ? NOTIFY_NOTE_COPY['registration-unavailable']
      : 'We\u2019ll nudge you when it\u2019s\u00A0ready.';

  return (
    <Modal visible transparent animationType="fade" onRequestClose={hide}>
      <View>
        <NotifyNote entering={undefined} colors={noteColors} text={noteText}>
          {denied ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Settings"
              onPress={() => {
                void Linking.openSettings();
                hide();
              }}
            >
              <Text>Open Settings</Text>
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Notify me"
              disabled={phase === 'requesting'}
              onPress={() => {
                void onAsk();
              }}
            >
              <Text>{failed || unavailable ? 'Notify me again' : 'Notify me'}</Text>
            </Pressable>
          )}
        </NotifyNote>
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={hide}>
          <View />
        </Pressable>
      </View>
    </Modal>
  );
}
