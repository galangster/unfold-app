import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Toggle } from '@/components/ui/Toggle';
import { MegaphoneIcon } from '@/components/icons';
import { Size, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useNotificationPermission } from '@/hooks/useNotificationPermission';
import { DEVICE_WORD } from '@/lib/device-word';
import { Touch } from '@/lib/haptics';
import { askNotificationPermissionInContext } from '@/lib/notification-ask';
import { useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { SettingsIcon } from './SettingsRow';
import { getSettingsCardStyle } from './SettingsSectionHeader';

const BLOCKED = `Notifications are off in your ${DEVICE_WORD}’s settings`;

/**
 * News from Unfold, which Apple's rules let us send only to readers who turned
 * it on here. The server reads the choice from the synced profile.
 */
export function NewsRow() {
  const { colors } = useTheme();
  const on = useUnfoldStore((s) => s.user?.newsNotifications === true);
  const updateUser = useUnfoldStore((s) => s.updateUser);
  const { permission, reread } = useNotificationPermission();

  const toggle = async (next: boolean) => {
    void Touch.tap();
    updateUser({ newsNotifications: next });
    if (!next) return;
    let blocked = permission === 'denied';
    if (permission === 'undetermined') {
      blocked = await askNotificationPermissionInContext({ trigger: 'reminder_time', registration: 'background' }).catch(() => null) === 'denied';
      await reread();
    }
    // The line under the name changes away from the switch, so VoiceOver is told.
    if (blocked) AccessibilityInfo.announceForAccessibility(BLOCKED);
  };

  return (
    <View style={[getSettingsCardStyle(colors), styles.row]}>
      <SettingsIcon icon={MegaphoneIcon} />
      <View style={styles.copy}>
        <Text style={[styles.title, { color: colors.text }]}>News from Unfold</Text>
        <Text style={[styles.detail, { color: colors.textMuted }]}>
          {on && permission === 'denied' ? BLOCKED : 'Now and then, when something new arrives'}
        </Text>
      </View>
      <Toggle
        accessibilityLabel="News from Unfold"
        accessibilityHint="Sends a notification now and then, when something new arrives"
        value={on}
        onValueChange={(next) => { void toggle(next); }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', padding: Spacing['4'], gap: Spacing['3.5'], minHeight: Size.rowLarge },
  copy: { flex: 1 },
  title: { ...Type.line.text.subhead },
  detail: { ...Type.block.text.footnote, marginTop: Spacing['0.5'] },
});
