import { useState, useEffect, useMemo } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { useRouter } from 'expo-router';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Duration, Ease } from '@/constants/animations';
import { FontFamily, FontSize } from '@/constants/fonts';
import { IconSize, Spacing, PressOpacity } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore } from '@/lib/store';
import { suggestReminderTime } from '@/lib/reminder-time-suggestion';
import { logEvent } from '@/lib/analytics';
import { onNotificationPermissionMaybeChanged } from '@/lib/notification-ask';
import {
  commitDailyReminderSetting,
  areNotificationsEnabled,
  beginDailyReminderOperation,
} from '@/lib/notifications';
import { formatReminderTime } from '@/lib/format-reminder-time';
// NOTE: scheduleMiddayCheckIn / scheduleEveningWindDown / cancelMiddayCheckIn /
// cancelEveningWindDown are NOT imported here anymore. Check-in notification
// scheduling is owned exclusively by `useCheckInNotifications` — this section
// only mutates store state (via setMiddayCheckInEnabled etc.), and the
// single-owner hook reacts to those changes through its fingerprint watcher.
// See ~/vault/standards/one-owner-per-os-resource.md
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { BellIcon, CaretRightIcon, ClockIcon, MoonIcon, SunIcon } from '@/components/icons';
import { Fixed } from '@/constants/colors';
import { SettingsIcon } from './SettingsRow';
import { SettingsSectionHeader, getSettingsCardStyle } from './SettingsSectionHeader';
import { Radius } from '@/constants/radius';

const REMINDER_TIMES = [
  { value: '6:00 AM', label: 'Early morning' },
  { value: '8:00 AM', label: 'Morning' },
  { value: '12:00 PM', label: 'Midday' },
  { value: '6:00 PM', label: 'Evening' },
  { value: '9:00 PM', label: 'Night' },
];

function ReminderSwitch({ label, value, onChange }: { label: string; value: boolean; onChange: (next: boolean) => void }) {
  const { colors } = useTheme();
  return (
    <Switch
      accessibilityLabel={label}
      value={value}
      onValueChange={onChange}
      trackColor={{ false: colors.border, true: colors.accent }}
      thumbColor={Fixed.white}
      // Web only: the ON thumb otherwise falls back to RN-web's teal.
      {...{ activeThumbColor: Fixed.white }}
    />
  );
}

/** Name and time open the schedule; the switch beside them turns it on or off. Without premium the whole row opens the plans. */
function ScheduleRow({ icon, label, time, granted, enabled, onOpen, onToggle }: {
  icon: typeof CaretRightIcon;
  label: string;
  time: string;
  granted: boolean;
  enabled: boolean;
  onOpen: () => void;
  onToggle: (next: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, styles.divided, { borderTopColor: colors.border }]}>
      <TouchableOpacity
        activeOpacity={PressOpacity.default}
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${granted ? time : 'Premium'}`}
        accessibilityHint={granted ? 'Opens the schedule' : 'Opens the premium plans'}
        containerStyle={{ flex: 1 }}
        style={styles.open}
      >
        <SettingsIcon icon={icon} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
          <View style={styles.time}>
            <Text style={[styles.detail, { color: colors.textMuted }]}>{granted ? time : 'Premium'}</Text>
            {granted && <CaretRightIcon size={IconSize.xs} color={colors.textMuted} weight="light" />}
          </View>
        </View>
        {!granted && <Text style={[styles.value, { color: colors.accent }]}>Upgrade</Text>}
      </TouchableOpacity>
      {granted && <ReminderSwitch label={label} value={enabled} onChange={onToggle} />}
    </View>
  );
}

export function RemindersSection() {
  const router = useRouter();
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const user = useUnfoldStore((s) => s.user);
  const updateUser = useUnfoldStore((s) => s.updateUser);
  const middayCheckInEnabled = useUnfoldStore((s) => s.middayCheckInEnabled);
  const eveningWindDownEnabled = useUnfoldStore((s) => s.eveningWindDownEnabled);
  const setMiddayCheckInEnabled = useUnfoldStore((s) => s.setMiddayCheckInEnabled);
  const setEveningWindDownEnabled = useUnfoldStore((s) => s.setEveningWindDownEnabled);
  // Tri-state premium policy for the check-in rows. We route to paywall when
  // not `granted` — `unknown` is treated the same as `denied` in UI so we
  // never flash a churn upsell at cold start before RevenueCat has reported.
  // The row renders a neutral "Premium" affordance for both states.
  const checkInPolicy = usePremiumAccessPolicy();
  const checkInGranted = checkInPolicy === 'granted';
  const isPremium = checkInGranted;
  const middayCheckInTime = useUnfoldStore((s) => s.middayCheckInTime);
  const eveningWindDownTime = useUnfoldStore((s) => s.eveningWindDownTime);

  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [showTimeSelector, setShowTimeSelector] = useState(false);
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
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    updateUser({ reminderTime: suggestion.suggested, dailyReminderEnabled: true });
    logEvent('reminder_time_suggestion', { action: 'accepted', sampleSize: suggestion.sampleSize });
  };
  const handleDismissSuggestion = () => {
    if (!suggestion) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    updateUser({ reminderTimeSuggestionDismissed: suggestion.suggested });
    logEvent('reminder_time_suggestion', { action: 'dismissed', sampleSize: suggestion.sampleSize });
  };

  // Check notification status on mount
  useEffect(() => {
    const checkNotifications = async () => {
      const enabled = await areNotificationsEnabled();
      const dailyReminderIntentEnabled = user?.dailyReminderEnabled ?? Boolean(user?.reminderTime);
      setNotificationsEnabled(enabled && !!user?.reminderTime && dailyReminderIntentEnabled);
    };
    checkNotifications();
  }, [user?.dailyReminderEnabled, user?.reminderTime]);

  const handleToggleNotifications = async (value: boolean) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const time = user?.reminderTime ?? '8:00 AM';
    const applied = await commitDailyReminderSetting(value, time, updateUser);
    if (value) {
      void onNotificationPermissionMaybeChanged();
    }
    if (applied) {
      setNotificationsEnabled(value);
      // Midday / evening check-in scheduling is owned by
      // `useCheckInNotifications` — it will detect any permission change
      // on the next foreground reconcile (or immediately, via its
      // fingerprint watcher, if policy / enabled flags change here).
    }
  };

  // These handlers only mutate store state. `useCheckInNotifications` owns
  // the OS notification queue and reacts to fingerprint changes — never call
  // schedule/cancel directly from here.
  const handleToggleMiddayCheckIn = (value: boolean) => {
    // Tri-state gate: non-granted taps route to paywall instead of toggling.
    if (!checkInGranted) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      router.push('/paywall');
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setMiddayCheckInEnabled(value);
  };

  const handleToggleEveningWindDown = (value: boolean) => {
    if (!checkInGranted) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      router.push('/paywall');
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEveningWindDownEnabled(value);
  };

  // Row-level tap handlers: route the entire row to paywall when not premium,
  // otherwise navigate to the schedule picker. Premium upsell is a tap on
  // the whole row — not just a tiny toggle at the right edge — so the
  // affordance is discoverable.
  const handleOpenMiddaySchedule = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!checkInGranted) {
      router.push('/paywall');
      return;
    }
    router.push({ pathname: '/(tabs)/(you)/checkin-schedule', params: { type: 'midday' } });
  };

  const handleOpenEveningSchedule = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!checkInGranted) {
      router.push('/paywall');
      return;
    }
    router.push({ pathname: '/(tabs)/(you)/checkin-schedule', params: { type: 'evening' } });
  };

  const handleSelectTime = async (time: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // useDailyReminderSync picks this up via the fingerprint and reschedules.
    // Do not call scheduleDailyReminder here — that created a dual scheduling
    // authority that raced with the centralized sync hook.
    // Mark this write as the current daily owner so an older settings persist
    // or in-flight 8:00 schedule cannot overwrite it before the 750ms debounce.
    beginDailyReminderOperation();
    updateUser({ reminderTime: time, dailyReminderEnabled: true });
    setShowTimeSelector(false);
  };

  return (
    <>
      <SettingsSectionHeader label="Reminders" />

      <View style={getSettingsCardStyle(colors)}>
        <View style={styles.row}>
          <SettingsIcon icon={BellIcon} />
          <Text style={[styles.label, { flex: 1, color: colors.text }]}>Daily reminders</Text>
          <ReminderSwitch label="Daily reminders" value={notificationsEnabled} onChange={handleToggleNotifications} />
        </View>

        {notificationsEnabled && isPremium && (
          <TouchableOpacity activeOpacity={PressOpacity.default}
            onPress={() => setShowTimeSelector(!showTimeSelector)}
            accessibilityRole="button"
            accessibilityLabel="Reminder time"
            accessibilityValue={{ text: formatReminderTime(user?.reminderTime ?? '8:00 AM') }}
            style={[styles.row, styles.divided, { borderTopColor: colors.border }]}
          >
            <SettingsIcon icon={ClockIcon} />
            <Text style={[styles.label, { flex: 1, color: colors.text }]}>Reminder time</Text>
            <Text style={[styles.value, { color: colors.textMuted }]}>
              {formatReminderTime(user?.reminderTime ?? '8:00 AM')}
            </Text>
          </TouchableOpacity>
        )}

        <ScheduleRow
          icon={SunIcon}
          label="Midday check-in"
          time={formatReminderTime(middayCheckInTime)}
          granted={checkInGranted}
          enabled={middayCheckInEnabled}
          onOpen={handleOpenMiddaySchedule}
          onToggle={handleToggleMiddayCheckIn}
        />
        <ScheduleRow
          icon={MoonIcon}
          label="Evening wind-down"
          time={formatReminderTime(eveningWindDownTime)}
          granted={checkInGranted}
          enabled={eveningWindDownEnabled}
          onOpen={handleOpenEveningSchedule}
          onToggle={handleToggleEveningWindDown}
        />
      </View>

      {suggestion && (
        <View
          accessibilityRole="summary"
          style={{
            marginTop: -Spacing['2'],
            marginBottom: Spacing['6'],
            paddingVertical: Spacing['3'],
            paddingHorizontal: Spacing['4'],
            borderRadius: Radius.chip,
            backgroundColor: colors.inputBackground,
          }}
        >
          <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.sm, color: colors.text }}>
            You usually read around {suggestion.suggested}. Move your reminder there?
          </Text>
          <View style={{ flexDirection: 'row', columnGap: Spacing['4'], marginTop: Spacing['2'] }}>
            <TouchableOpacity activeOpacity={PressOpacity.default} onPress={handleAcceptSuggestion} accessibilityRole="button" accessibilityLabel={`Move reminder to ${suggestion.suggested}`}>
              <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm, color: colors.accent }}>Move it</Text>
            </TouchableOpacity>
            <TouchableOpacity activeOpacity={PressOpacity.default} onPress={handleDismissSuggestion} accessibilityRole="button" accessibilityLabel="Keep current reminder time">
              <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm, color: colors.textMuted }}>Keep it</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Time options (outside the card for cleaner expand) */}
      {showTimeSelector && (
        <Animated.View
          entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
          accessibilityRole="radiogroup"
          style={{ marginTop: -Spacing['4'], marginBottom: Spacing['6'] }}
        >
          {REMINDER_TIMES.map((time) => (
            <TouchableOpacity activeOpacity={PressOpacity.default}
              key={time.value}
              onPress={() => handleSelectTime(time.value)}
              accessibilityRole="radio"
              accessibilityLabel={formatReminderTime(time.value)}
              accessibilityState={{ selected: user?.reminderTime === time.value }}
            >
              <View
                style={{
                  backgroundColor:
                    user?.reminderTime === time.value
                      ? colors.buttonBackgroundPressed
                      : 'transparent',
                  paddingVertical: Spacing['3.5'],
                  paddingHorizontal: Spacing['4'],
                  borderRadius: Radius.chip,
                  flexDirection: 'row',
                  justifyContent: 'space-between',
            columnGap: Spacing['3'],
                  alignItems: 'center',
                }}
              >
                <Text
                  style={{
                    fontFamily: FontFamily.ui,
                    fontSize: FontSize.subhead,
                    color: colors.text,
                  }}
                >
                  {time.label}
                </Text>
                <Text
                  style={{
                    fontFamily: FontFamily.ui,
                    fontSize: FontSize.footnote,
                    color: colors.textMuted,
                  }}
                >
                  {formatReminderTime(time.value)}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </Animated.View>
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
  divided: { borderTopWidth: 1 },
  open: { flexDirection: 'row', alignItems: 'center', columnGap: Spacing['3.5'], minHeight: 44 },
  time: { flexDirection: 'row', alignItems: 'center', columnGap: Spacing['1'], marginTop: Spacing['0.5'] },
  label: { fontFamily: FontFamily.ui, fontSize: FontSize.subhead, flexShrink: 1 },
  detail: { fontFamily: FontFamily.ui, fontSize: FontSize.footnote },
  value: { fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm },
});
