import { useState, useCallback, useMemo } from 'react';
import { Alert, View, TouchableOpacity, ScrollView, Platform, Switch } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Stack, useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PAGE_FRAME } from '@/lib/adaptive-layout';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { CaretLeftIcon } from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { Delay, Duration, Ease } from '@/constants/animations';
import { Typography } from '@/constants/typography';
import { Fixed } from '@/constants/colors';
import { useTheme } from '@/lib/theme';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { useUnfoldStore } from '@/lib/store';
import { formatReminderTime } from '@/lib/format-reminder-time';
import { CHECKIN_DAY_KEYS as DAYS } from '@/lib/check-in-schedule';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { Button } from '@/components/ui/Button';
// NOTE: scheduleMiddayCheckIn / scheduleEveningWindDown are NOT imported here.
// `useCheckInNotifications` owns the OS queue — this screen only mutates
// store state (setMiddayCheckInTime / setEveningWindDownTime / setByDay),
// and the single-owner hook reacts through its fingerprint watcher.
// See ~/vault/standards/one-owner-per-os-resource.md


function timeStringToDate(time: string): Date {
  const [h, m] = time.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
}

function dateToTimeString(d: Date): string {
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
}

const DAY_NAMES: Record<(typeof DAYS)[number], string> = {
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
  Sat: 'Saturday',
  Sun: 'Sunday',
};

type CheckInType = 'midday' | 'evening';

export default function CheckInScheduleScreen() {
  const router = useRouter();
  const guardedBack = useGuardedBack();
  const { type } = useLocalSearchParams<{ type: CheckInType }>();
  const { colors, isDark } = useTheme();

  // Tri-state premium gate. `unknown` during boot/RC-unresolved, `denied` for
  // churned/never-subscribed users, `granted` for active subscribers. We
  // evaluate the gate AFTER all hooks below so we don't violate Rules of Hooks
  // (the previous version called hooks conditionally behind an early return).
  const policy = usePremiumAccessPolicy();

  const reducedMotion = useReducedMotion();
  const checkInType: CheckInType = type === 'evening' ? 'evening' : 'midday';
  const isMidday = checkInType === 'midday';

  const defaultTime = useUnfoldStore((s) =>
    isMidday ? s.middayCheckInTime : s.eveningWindDownTime
  );
  const byDay = useUnfoldStore((s) =>
    isMidday ? s.middayCheckInByDay : s.eveningWindDownByDay
  );
  const setDefaultTime = useUnfoldStore((s) =>
    isMidday ? s.setMiddayCheckInTime : s.setEveningWindDownTime
  );
  const setByDay = useUnfoldStore((s) =>
    isMidday ? s.setMiddayCheckInByDay : s.setEveningWindDownByDay
  );

  const [customizeByDay, setCustomizeByDay] = useState(byDay !== null);
  const [localDefaultTime, setLocalDefaultTime] = useState(defaultTime);
  const [localByDay, setLocalByDay] = useState<Record<string, string | null>>(
    () => {
      if (byDay) return { ...byDay };
      const initial: Record<string, string | null> = {};
      DAYS.forEach((d) => { initial[d] = defaultTime; });
      return initial;
    }
  );

  // Which picker is open: 'default' or a day key
  const [activePicker, setActivePicker] = useState<string | null>(null);

  const handleSave = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    setDefaultTime(localDefaultTime);

    if (customizeByDay) {
      setByDay(localByDay);
    } else {
      setByDay(null);
    }

    // Notification rescheduling is NOT called from here. `useCheckInNotifications`
    // owns the OS queue and reacts to the time/byDay state change through its
    // fingerprint watcher (one-owner-per-OS-resource). This screen only writes
    // store state; the hook handles OS side-effects. See
    // ~/vault/standards/one-owner-per-os-resource.md

    guardedBack();
  }, [localDefaultTime, customizeByDay, localByDay, setDefaultTime, setByDay, guardedBack]);

  const handleToggleCustomize = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const next = !customizeByDay;
    setCustomizeByDay(next);
    if (next && !byDay) {
      // Initialize per-day with the default time
      const initial: Record<string, string | null> = {};
      DAYS.forEach((d) => { initial[d] = localDefaultTime; });
      setLocalByDay(initial);
    }
    setActivePicker(null);
  }, [customizeByDay, byDay, localDefaultTime]);

  const handleDayTimeChange = useCallback((day: string, date: Date) => {
    setLocalByDay((prev) => ({ ...prev, [day]: dateToTimeString(date) }));
  }, []);

  const handleToggleDaySkip = useCallback((day: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLocalByDay((prev) => ({
      ...prev,
      [day]: prev[day] === null ? localDefaultTime : null,
    }));
  }, [localDefaultTime]);

  const hasChanges = useMemo(() => {
    if (localDefaultTime !== defaultTime) return true;
    if (customizeByDay !== (byDay !== null)) return true;
    if (customizeByDay && byDay) {
      return DAYS.some((d) => localByDay[d] !== byDay[d]);
    }
    return false;
  }, [localDefaultTime, defaultTime, customizeByDay, byDay, localByDay]);

  // Nothing here saves until Save, so leaving with changes asks first instead
  // of dropping them.
  const handleBack = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!hasChanges) {
      guardedBack();
      return;
    }
    Alert.alert('Save your changes?', undefined, [
      { text: 'Save', onPress: handleSave },
      { text: 'Discard', style: 'destructive', onPress: guardedBack },
      { text: 'Keep editing', style: 'cancel' },
    ]);
  }, [guardedBack, handleSave, hasChanges]);

  // ─────────────────────────────────────────────────────────────────────
  // Policy-gated rendering (all hooks are above this line — Rules of Hooks)
  // ─────────────────────────────────────────────────────────────────────

  // Unknown — RevenueCat hasn't reported yet this session. Render a neutral
  // shell (header only) instead of flashing the upsell at users who are
  // actually premium but haven't hydrated yet. Fail closed without committing.
  if (policy === 'unknown') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom', 'left', 'right']}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing['4'], paddingVertical: Spacing['3'] }}>
          <TouchableOpacity activeOpacity={PressOpacity.default} onPress={handleBack} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} style={{ padding: Spacing['2'] }}>
            <CaretLeftIcon size={IconSize['2xl']} color={colors.textMuted} weight="light" />
          </TouchableOpacity>
        </View>
        <View style={{ flex: 1 }} />
      </SafeAreaView>
    );
  }

  // Denied — churned or never-subscribed. Show the upsell.
  if (policy === 'denied') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom', 'left', 'right']}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing['4'], paddingVertical: Spacing['3'] }}>
          <TouchableOpacity activeOpacity={PressOpacity.default} onPress={handleBack} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} style={{ padding: Spacing['2'] }}>
            <CaretLeftIcon size={IconSize['2xl']} color={colors.textMuted} weight="light" />
          </TouchableOpacity>
        </View>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: Spacing['8'] }}>
          <Text style={{ fontFamily: FontFamily.display, fontSize: FontSize.title, color: colors.text, textAlign: 'center', marginBottom: Spacing['3'] }}>
            Custom Schedules
          </Text>
          <Text style={{ fontFamily: FontFamily.body, fontSize: FontSize.subhead, color: colors.textMuted, textAlign: 'center', lineHeight: Leading[22], marginBottom: Spacing['6'] }}>
            Customize your check-in times with Premium.
          </Text>
          <Button size="lg" haptic="medium" label="Unlock Premium" onPress={() => router.push('/paywall')} />
        </View>
      </SafeAreaView>
    );
  }

  // Granted — full schedule UI.
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom', 'left', 'right']}>
      {/* The back swipe would skip the question about unsaved changes. */}
      <Stack.Screen options={{ gestureEnabled: !hasChanges }} />
      {/* Header */}
      <View
        style={[PAGE_FRAME, {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: Spacing['4'],
          paddingVertical: Spacing['3'],
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }]}
      >
        <TouchableOpacity
          activeOpacity={PressOpacity.default}
          onPress={handleBack}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={{ padding: Spacing['2'] }}
        >
          <CaretLeftIcon size={IconSize['2xl']} color={colors.text} weight="light" />
        </TouchableOpacity>

        <Text
          accessibilityRole="header"
          style={{
            fontFamily: FontFamily.uiMedium,
            fontSize: FontSize.base,
            color: colors.text,
          }}
        >
          {isMidday ? 'Midday Check-In' : 'Evening Wind-Down'}
        </Text>

        <TouchableOpacity
          activeOpacity={PressOpacity.default}
          onPress={handleSave}
          disabled={!hasChanges}
          accessibilityRole="button"
          accessibilityLabel="Save"
          accessibilityState={{ disabled: !hasChanges }}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={{ padding: Spacing['2'], opacity: hasChanges ? 1 : 0.3 }}
        >
          <Text
            style={{
              fontFamily: FontFamily.uiSemiBold,
              fontSize: FontSize.sm,
              color: colors.accent,
            }}
          >
            Save
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[PAGE_FRAME, { padding: Spacing['5'] }]}
      >
        {/* Default time */}
        <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}>
          <Text
            style={{
              ...Typography.sectionHeader,
              color: colors.text,
              marginBottom: Spacing['3'],
            }}
          >
            {customizeByDay ? 'Default time' : 'Notification time'}
          </Text>

          <TouchableOpacity
            activeOpacity={PressOpacity.default}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setActivePicker(activePicker === 'default' ? null : 'default');
            }}
            accessibilityRole="button"
            accessibilityLabel={`${isMidday ? 'Check-in time' : 'Wind-down time'}, ${formatReminderTime(localDefaultTime)}`}
            accessibilityHint="Opens the time picker"
            accessibilityState={{ expanded: activePicker === 'default' }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: colors.inputBackground,
              borderRadius: Radius.lg,
              paddingVertical: Spacing['4'],
              paddingHorizontal: Spacing['5'],
            }}
          >
            <Text
              style={{
                fontFamily: FontFamily.ui,
                fontSize: FontSize.subhead,
                color: colors.text,
              }}
            >
              {isMidday ? 'Check-in time' : 'Wind-down time'}
            </Text>
            <Text
              style={{
                fontFamily: FontFamily.uiMedium,
                fontSize: FontSize.subhead,
                color: colors.accent,
              }}
            >
              {formatReminderTime(localDefaultTime)}
            </Text>
          </TouchableOpacity>

          {activePicker === 'default' && (
            <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.fast).easing(Ease.out)}>
              <DateTimePicker
                value={timeStringToDate(localDefaultTime)}
                mode="time"
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={(_, date) => {
                  if (date) {
                    setLocalDefaultTime(dateToTimeString(date));
                    // Days still on the default follow it, also while the wheel keeps turning.
                    if (!customizeByDay) return;
                    setLocalByDay((prev) => {
                      const next = { ...prev };
                      DAYS.forEach((d) => {
                        if (next[d] !== null && next[d] === localDefaultTime) {
                          next[d] = dateToTimeString(date);
                        }
                      });
                      return next;
                    });
                  }
                }}
                themeVariant={isDark ? 'dark' : 'light'}
                style={{ marginTop: Spacing['2'] }}
              />
            </Animated.View>
          )}
        </Animated.View>

        {/* Divider */}
        <View
          style={{
            height: 1,
            backgroundColor: colors.border,
            marginVertical: Spacing['6'],
          }}
        />

        {/* Customize by day toggle */}
        <Animated.View entering={reducedMotion ? undefined : FadeInDown.duration(Duration.normal).delay(Delay.sm).easing(Ease.out)}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: Spacing['4'],
              paddingVertical: Spacing['2'],
            }}
          >
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontFamily: FontFamily.uiMedium,
                  fontSize: FontSize.subhead,
                  color: colors.text,
                }}
              >
                Customize by day
              </Text>
              <Text
                style={{
                  fontFamily: FontFamily.ui,
                  fontSize: FontSize.xs,
                  color: colors.textMuted,
                  marginTop: Spacing['0.5'],
                }}
              >
                Set different times or skip days
              </Text>
            </View>
            <Switch
              value={customizeByDay}
              onValueChange={handleToggleCustomize}
              trackColor={{ false: colors.border, true: colors.accent }}
              thumbColor={Fixed.white}
              // Web only: the ON thumb otherwise falls back to RN-web's teal.
              activeThumbColor={Fixed.white}
              accessibilityRole="switch"
              accessibilityLabel="Customize by day"
              accessibilityHint="Set different times or skip days"
            />
          </View>
        </Animated.View>

        {/* Per-day schedule */}
        {customizeByDay && (
          <Animated.View
            entering={reducedMotion ? undefined : FadeInDown.duration(Duration.normal).easing(Ease.out)}
            style={{ marginTop: Spacing['5'] }}
          >
            {DAYS.map((day, i) => {
              const isSkipped = localByDay[day] === null;
              const dayTime = localByDay[day] ?? localDefaultTime;

              return (
                <Animated.View
                  key={day}
                  entering={reducedMotion ? undefined : FadeInDown.duration(Duration.normal).delay(i * 40).easing(Ease.out)}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingVertical: Spacing['3.5'],
                      borderBottomWidth: i < DAYS.length - 1 ? 1 : 0,
                      borderBottomColor: colors.border,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: FontFamily.uiMedium,
                        fontSize: FontSize.subhead,
                        color: isSkipped ? colors.textMuted : colors.text,
                        width: 40,
                      }}
                    >
                      {day}
                    </Text>

                    {isSkipped ? (
                      <TouchableOpacity
                        activeOpacity={PressOpacity.default}
                        onPress={() => handleToggleDaySkip(day)}
                        // The button beside it does the same and says so.
                        accessible={false}
                        style={{
                          flex: 1,
                          alignItems: 'center',
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: FontFamily.ui,
                            fontSize: FontSize.sm,
                            color: colors.textMuted,
                            fontStyle: 'normal',
                          }}
                        >
                          Skipped
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        activeOpacity={PressOpacity.default}
                        onPress={() => {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          setActivePicker(activePicker === day ? null : day);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`${DAY_NAMES[day]}, ${formatReminderTime(dayTime)}`}
                        accessibilityHint="Opens the time picker"
                        accessibilityState={{ expanded: activePicker === day }}
                        hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
                        style={{
                          flex: 1,
                          alignItems: 'center',
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: FontFamily.uiMedium,
                            fontSize: FontSize.subhead,
                            color: activePicker === day ? colors.accent : colors.text,
                          }}
                        >
                          {formatReminderTime(dayTime)}
                        </Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      activeOpacity={PressOpacity.default}
                      onPress={() => handleToggleDaySkip(day)}
                      accessibilityRole="button"
                      accessibilityLabel={isSkipped ? `${DAY_NAMES[day]}, skipped. Turn on` : `Skip ${DAY_NAMES[day]}`}
                      hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
                      style={{ padding: Spacing[1] }}
                    >
                      <Text
                        style={{
                          fontFamily: FontFamily.ui,
                          fontSize: FontSize.xs,
                          color: isSkipped ? colors.accent : colors.textMuted,
                        }}
                      >
                        {isSkipped ? 'Enable' : 'Skip'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {activePicker === day && !isSkipped && (
                    <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.fast).easing(Ease.out)}>
                      <DateTimePicker
                        value={timeStringToDate(dayTime)}
                        mode="time"
                        display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                        onChange={(_, date) => {
                          if (date) handleDayTimeChange(day, date);
                        }}
                        themeVariant={isDark ? 'dark' : 'light'}
                      />
                    </Animated.View>
                  )}
                </Animated.View>
              );
            })}
          </Animated.View>
        )}

        {/* Explanation text */}
        <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).delay(Delay.sm).easing(Ease.out)} style={{ marginTop: Spacing['6'] }}>
          <Text
            style={{
              fontFamily: FontFamily.ui,
              fontSize: FontSize.xs,
              color: colors.textMuted,
              lineHeight: Leading[18],
            }}
          >
            {isMidday
              ? 'Your midday check-in helps shape tomorrow\'s devotional based on how you\'re feeling today.'
              : 'The evening wind-down is a moment of reflection to close your day with scripture and prayer.'}
          </Text>
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}
