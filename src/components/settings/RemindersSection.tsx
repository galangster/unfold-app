import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { GesturePressFade } from '@/components/ui/GesturePressFade';
import { Toggle } from '@/components/ui/Toggle';
import { Type } from '@/constants/typography';
import { useRouter } from 'expo-router';
import { IconSize, Spacing, IconWeight, Size, Stroke } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore } from '@/lib/store';
import { suggestReminderTime } from '@/lib/reminder-time-suggestion';
import { logEvent } from '@/lib/analytics';
import { beginDailyReminderOperation } from '@/lib/notifications';
import type { ReminderKind } from '@/lib/next-reminder';
import { formatReminderTime } from '@/lib/format-reminder-time';
// NOTE: scheduleMiddayCheckIn / scheduleEveningWindDown / cancelMiddayCheckIn /
// cancelEveningWindDown are NOT imported here anymore. Check-in notification
// scheduling is owned exclusively by `useCheckInNotifications` — this section
// only mutates store state (via setMiddayCheckInEnabled etc.), and the
// single-owner hook reacts to those changes through its fingerprint watcher.
// See ~/vault/standards/one-owner-per-os-resource.md
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { BellIcon, CaretRightIcon, MoonIcon, SunIcon } from '@/components/icons';
import { SettingsIcon } from './SettingsRow';
import { SettingsSectionHeader, getSettingsCardStyle } from './SettingsSectionHeader';
import { Button } from '@/components/ui/Button';
import { Corner } from '@/constants/radius';
import { useReminderSwitches } from '@/hooks/useReminderSwitches';
import { NotificationsOffNote } from './NotificationsOffNote';
import { Touch } from '@/lib/haptics';

/**
 * Name and time open the page for that reminder; the switch beside them turns it
 * on or off. Without Premium a check-in row opens the plans, and the daily
 * reminder keeps its time and its switch.
 */
function ReminderRow({ icon, label, time, access, first = false, enabled, onOpen, onToggle }: {
  icon: typeof CaretRightIcon;
  label: string;
  time: string;
  /** `fixed` shows the time without a way to change it. */
  access: 'open' | 'fixed' | 'premium';
  first?: boolean;
  enabled: boolean;
  onOpen: () => void;
  onToggle: (next: boolean) => void;
}) {
  const { colors } = useTheme();
  const locked = access === 'premium';
  const words = (
    <>
      <SettingsIcon icon={icon} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
        <View style={styles.time}>
          <Text style={[styles.detail, { color: colors.textMuted }]}>{locked ? 'Premium' : time}</Text>
          {access === 'open' && <CaretRightIcon size={IconSize.xs} color={colors.textMuted} weight={IconWeight.base} />}
        </View>
      </View>
    </>
  );
  return (
    <View style={[styles.row, !first && styles.divided, { borderTopColor: colors.border }]}>
      {access === 'fixed' ? (
        <View style={[styles.open, { flex: 1 }]}>{words}</View>
      ) : (
        <GesturePressFade
          onPress={onOpen}
          accessibilityRole="button"
          accessibilityLabel={`${label}, ${locked ? 'Premium' : time}`}
          accessibilityHint={locked ? 'Opens the premium plans' : 'Opens the schedule'}
          containerStyle={{ flex: 1 }}
          style={styles.open}
        >
          {words}
          {locked && <Text style={[styles.value, { color: colors.accent }]}>Upgrade</Text>}
        </GesturePressFade>
      )}
      {!locked && <Toggle accessibilityLabel={label} value={enabled} onValueChange={onToggle} />}
    </View>
  );
}

export function RemindersSection() {
  const router = useRouter();
  const { colors } = useTheme();
  const user = useUnfoldStore((s) => s.user);
  const updateUser = useUnfoldStore((s) => s.updateUser);
  // Tri-state premium policy for the check-in rows. We route to paywall when
  // not `granted` — `unknown` is treated the same as `denied` in UI so we
  // never flash a churn upsell at cold start before RevenueCat has reported.
  // The row renders a neutral "Premium" affordance for both states.
  const checkInPolicy = usePremiumAccessPolicy();
  const checkInGranted = checkInPolicy === 'granted';
  const middayCheckInTime = useUnfoldStore((s) => s.middayCheckInTime);
  const eveningWindDownTime = useUnfoldStore((s) => s.eveningWindDownTime);

  const { on, toggle, permission, reread } = useReminderSwitches();
  const notificationsEnabled = permission === 'granted' && on.daily;
  const wantsAny = on.daily || (checkInGranted && (on.midday || on.evening));
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const suggestion = useMemo(
    () =>
      notificationsEnabled
        ? suggestReminderTime({
            devotionals,
            currentReminderTime: user?.reminderTime,
            dismissed: user?.reminderTimeSuggestionDismissed,
          })
        : null,
    [notificationsEnabled, devotionals, user?.reminderTime, user?.reminderTimeSuggestionDismissed],
  );
  const handleAcceptSuggestion = () => {
    if (!suggestion) return;
    Touch.success();
    // This write owns the reminder from here, so an older one still in flight can't undo it.
    beginDailyReminderOperation();
    updateUser({ reminderTime: suggestion.suggested, dailyReminderEnabled: true });
    logEvent('reminder_time_suggestion', { action: 'accepted', sampleSize: suggestion.sampleSize });
  };
  const handleDismissSuggestion = () => {
    if (!suggestion) return;
    Touch.tap();
    updateUser({ reminderTimeSuggestionDismissed: suggestion.suggested });
    logEvent('reminder_time_suggestion', { action: 'dismissed', sampleSize: suggestion.sampleSize });
  };

  const openSchedule = (type: ReminderKind) => () => {
    Touch.tap();
    if (!checkInGranted) {
      router.push('/paywall');
      return;
    }
    router.push({ pathname: '/(tabs)/(you)/checkin-schedule', params: { type } });
  };

  return (
    <>
      <SettingsSectionHeader label="Reminders" />

      <View style={getSettingsCardStyle(colors)}>
        <ReminderRow
          first
          icon={BellIcon}
          label="Daily reminder"
          time={formatReminderTime(user?.reminderTime ?? '8:00 AM')}
          access={checkInGranted ? 'open' : 'fixed'}
          enabled={on.daily}
          onOpen={openSchedule('daily')}
          onToggle={toggle('daily')}
        />
        <ReminderRow
          icon={SunIcon}
          label="Midday"
          time={formatReminderTime(middayCheckInTime)}
          access={checkInGranted ? 'open' : 'premium'}
          enabled={on.midday}
          onOpen={openSchedule('midday')}
          onToggle={toggle('midday')}
        />
        <ReminderRow
          icon={MoonIcon}
          label="Evening"
          time={formatReminderTime(eveningWindDownTime)}
          access={checkInGranted ? 'open' : 'premium'}
          enabled={on.evening}
          onOpen={openSchedule('evening')}
          onToggle={toggle('evening')}
        />
      </View>

      <NotificationsOffNote shown={wantsAny} permission={permission} onAnswered={reread} />

      {suggestion && (
        <View
          accessibilityRole="summary"
          style={{
            marginTop: -Spacing['2'],
            marginBottom: Spacing['6'],
            paddingVertical: Spacing['3'],
            paddingHorizontal: Spacing['4'],
            borderRadius: Corner.wellSmall,
            backgroundColor: colors.inputBackground,
          }}
        >
          <Text style={{ ...Type.block.text.sm, color: colors.text }}>
            You usually read around {suggestion.suggested}. Move the reminder?
          </Text>
          <View style={{ flexDirection: 'row', columnGap: Spacing['4'], marginTop: Spacing['2'] }}>
            <Button
              variant="ghost"
              size="md"
              haptic={false}
              label="Move"
              onPress={handleAcceptSuggestion}
              accessibilityLabel={`Move reminder to ${suggestion.suggested}`}
            />
            <Button
              variant="ghost"
              quiet
              size="md"
              haptic={false}
              label="Keep"
              onPress={handleDismissSuggestion}
              accessibilityLabel="Keep current reminder time"
            />
          </View>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: Spacing['3.5'],
    minHeight: 68,
    paddingVertical: Spacing['2'],
    paddingHorizontal: Spacing['4'],
  },
  divided: { borderTopWidth: Stroke.line },
  open: { flexDirection: 'row', alignItems: 'center', columnGap: Spacing['3.5'], minHeight: Size.touch },
  time: { flexDirection: 'row', alignItems: 'center', columnGap: Spacing['1'], marginTop: Spacing['0.5'] },
  label: { ...Type.line.text.subhead, flexShrink: 1 },
  detail: { ...Type.line.text.footnote },
  value: { ...Type.line.medium.sm },
});
