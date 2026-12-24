import { Arrive } from '@/lib/arrive';
import { useState, useCallback, useEffect, useRef } from 'react';
import { AppState, View, ScrollView, Platform, StyleSheet } from 'react-native';
import { getSettingsCardStyle } from '@/components/settings/SettingsSectionHeader';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { AppText as Text } from '@/components/ui/AppText';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PAGE_FRAME } from '@/lib/adaptive-layout';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import DateTimePicker from '@react-native-community/datetimepicker';
import { IconSize, IconWeight, Spacing, Stroke, Page, Size, Reach } from '@/constants/spacing';
import { Delay, stagger } from '@/constants/animations';
import { Type, Typography } from '@/constants/typography';
import { useTheme } from '@/lib/theme';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { useUnfoldStore } from '@/lib/store';
import { formatReminderTime } from '@/lib/format-reminder-time';
import { CHECKIN_DAY_KEYS as DAYS } from '@/lib/check-in-schedule';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { Button } from '@/components/ui/Button';
import { PressFade } from '@/components/ui/PressFade';
import { Toggle } from '@/components/ui/Toggle';
import { CaretDownIcon } from '@/components/icons';
import { HourSky } from '@/components/light/HourSky';
import { PageLight } from '@/components/light/PageLight';
import { NotificationsOffNote } from '@/components/settings/NotificationsOffNote';
import { useReminderSwitches } from '@/hooks/useReminderSwitches';
import { DAY_MINUTES, skyHeight } from '@/lib/hour-sky';
import { readNextReminder, type ReminderKind } from '@/lib/next-reminder';
import { beginDailyReminderOperation } from '@/lib/notifications';
import { parseReminderClock } from '@/lib/push-notification-helpers';
import { Touch } from '@/lib/haptics';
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

const twoDigits = (value: number) => value.toString().padStart(2, '0');
const timeOf = (minutes: number) => `${twoDigits(Math.floor(minutes / 60))}:${twoDigits(minutes % 60)}`;
const minutesOf = (time: string) => {
  const { hour, minute } = parseReminderClock(time);
  return hour * 60 + minute;
};
/** The daily reminder is kept as "7:15 AM"; the check-ins as "19:15". This page works in the second. */
const clockOf = (time: string | undefined) => timeOf(minutesOf(time ?? ''));

function dateToTimeString(d: Date): string {
  return timeOf(d.getHours() * 60 + d.getMinutes());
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

/** What each page is called, what its time is called, and what the reminder is for. */
const PAGES: Record<ReminderKind, { title: string; time: string; about: string }> = {
  daily: { title: 'Daily reminder', time: 'Reminder time', about: 'Calls you to the day\u2019s\u00A0reading.' },
  midday: { title: 'Midday check-in', time: 'Check-in time', about: 'How you feel at midday helps shape tomorrow\u2019s\u00A0reading.' },
  evening: { title: 'Evening wind-down', time: 'Wind-down time', about: 'A few quiet minutes to close the day with scripture and\u00A0prayer.' },
};

/**
 * The phone holds the new words soon after a change: the reminder's owner waits
 * up to 750 ms, then writes. This leaves room for the write.
 */
const REWRITTEN_MS = 1600;

/** One page for each reminder. A link to another one starts afresh, so nothing of the first is left. */
export default function CheckInScheduleScreen() {
  const { type } = useLocalSearchParams<{ type: ReminderKind }>();
  const kind: ReminderKind = type === 'evening' || type === 'daily' ? type : 'midday';
  return <ReminderPage key={kind} kind={kind} />;
}

function ReminderPage({ kind }: { kind: ReminderKind }) {
  const router = useRouter();
  const guardedBack = useGuardedBack();
  const { colors, isDark } = useTheme();

  // Tri-state premium gate. `unknown` during boot/RC-unresolved, `denied` for
  // churned/never-subscribed users, `granted` for active subscribers. We
  // evaluate the gate AFTER all hooks below so we don't violate Rules of Hooks
  // (the previous version called hooks conditionally behind an early return).
  // Only the check-ins are Premium: the daily reminder is everyone's.
  const premiumPolicy = usePremiumAccessPolicy();
  const policy = kind === 'daily' ? 'granted' : premiumPolicy;

  const reducedMotion = useReducedMotion();
  const wasRead = useRef(false);
  const page = PAGES[kind];

  const defaultTime = useUnfoldStore((s) =>
    kind === 'daily'
      ? clockOf(s.user?.reminderTime)
      : kind === 'midday' ? s.middayCheckInTime : s.eveningWindDownTime
  );
  // The daily reminder comes every day, so it has no days of its own.
  const byDay = useUnfoldStore((s) =>
    kind === 'daily' ? null : kind === 'midday' ? s.middayCheckInByDay : s.eveningWindDownByDay
  );
  const setMiddayTime = useUnfoldStore((s) => s.setMiddayCheckInTime);
  const setEveningTime = useUnfoldStore((s) => s.setEveningWindDownTime);
  const updateUser = useUnfoldStore((s) => s.updateUser);
  const setByDay = useUnfoldStore((s) =>
    kind === 'evening' ? s.setEveningWindDownByDay : s.setMiddayCheckInByDay
  );
  const setDefaultTime = useCallback((time: string) => {
    if (kind === 'midday') setMiddayTime(time);
    else if (kind === 'evening') setEveningTime(time);
    else if (formatReminderTime(time) !== useUnfoldStore.getState().user?.reminderTime) {
      // This write owns the reminder from here, so an older one still in flight can't undo it.
      beginDailyReminderOperation();
      updateUser({ reminderTime: formatReminderTime(time) });
    }
  }, [kind, setEveningTime, setMiddayTime, updateUser]);

  const { on, toggle, permission, reread } = useReminderSwitches();
  const isOn = on[kind];
  const [next, setNext] = useState<{ title: string; body: string } | null>(null);
  useEffect(() => {
    if (policy !== 'granted') return;
    let current = true;
    const read = () => void readNextReminder(kind).then((found) => { if (current) setNext(found); });
    // Once now, and once after a change has been written.
    if (!wasRead.current) read();
    wasRead.current = true;
    let timer = setTimeout(read, REWRITTEN_MS);
    // One may have come while the app was away.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      read();
      clearTimeout(timer);
      timer = setTimeout(read, REWRITTEN_MS);
    });
    return () => {
      current = false;
      subscription.remove();
      clearTimeout(timer);
    };
  }, [byDay, defaultTime, isOn, kind, permission, policy]);

  // Every change is saved as it is made, as in Settings. useCheckInNotifications
  // waits for the changes to settle before it reschedules.
  const customizeByDay = byDay !== null;
  // The days as they were before "Customize by day" went off, so that turning
  // it back on brings them back while the screen is open.
  const lastByDay = useRef<Record<string, string | null> | null>(byDay);

  // The days that have no time of their own. Read by comparing times once, as the
  // page opens, then kept by each edit: the shared time can pass through another day's.
  const following = useRef(new Set<string>(DAYS.filter((day) => !byDay || byDay[day] === defaultTime)));

  // Which picker is open: 'default' or a day key
  const [activePicker, setActivePicker] = useState<string | null>(null);

  const saveDays = useCallback((days: Record<string, string | null>) => {
    lastByDay.current = days;
    setByDay(days);
  }, [setByDay]);

  const handleToggleCustomize = useCallback(() => {
    Touch.tap();
    setActivePicker(null);
    if (byDay) {
      lastByDay.current = byDay;
      setByDay(null);
      return;
    }
    saveDays(lastByDay.current ?? Object.fromEntries(DAYS.map((d) => [d, defaultTime])));
  }, [byDay, defaultTime, saveDays, setByDay]);

  const handleDefaultTimeChange = useCallback((time: string) => {
    // Days without a time of their own follow it, also while "Customize by day" is off.
    const days = byDay ?? lastByDay.current;
    if (days) {
      const moved = Object.fromEntries(DAYS.map((d) => [d, days[d] !== null && following.current.has(d) ? time : days[d] ?? null]));
      if (byDay) saveDays(moved);
      else lastByDay.current = moved;
    }
    setDefaultTime(time);
  }, [byDay, saveDays, setDefaultTime]);

  const handleDayTimeChange = useCallback((day: string, date: Date) => {
    if (!byDay) return;
    following.current.delete(day);
    saveDays({ ...byDay, [day]: dateToTimeString(date) });
  }, [byDay, saveDays]);

  const handleToggleDaySkip = useCallback((day: string) => {
    if (!byDay) return;
    Touch.tap();
    // A day that comes back takes the shared time.
    if (byDay[day] === null) following.current.add(day);
    saveDays({ ...byDay, [day]: byDay[day] === null ? defaultTime : null });
  }, [byDay, defaultTime, saveDays]);

  const handleBack = useCallback(() => {
    Touch.tap();
    guardedBack();
  }, [guardedBack]);

  // The hour under a finger on the sky. It is saved when the finger lifts.
  const [carried, setCarried] = useState<number | null>(null);
  const savedMinutes = minutesOf(defaultTime);
  const minutes = carried ?? savedMinutes;
  const shownTime = formatReminderTime(timeOf(minutes));
  const handleCarry = useCallback((to: number) => {
    void Touch.select();
    setCarried(to);
  }, []);
  const handleLetGo = useCallback((to: number) => {
    setCarried(null);
    handleDefaultTimeChange(timeOf(to));
  }, [handleDefaultTimeChange]);

  // ─────────────────────────────────────────────────────────────────────
  // Policy-gated rendering (all hooks are above this line — Rules of Hooks)
  // ─────────────────────────────────────────────────────────────────────

  // Unknown — RevenueCat hasn't reported yet this session. Render a neutral
  // shell (header only) instead of flashing the upsell at users who are
  // actually premium but haven't hydrated yet. Fail closed without committing.
  if (policy === 'unknown') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader title={page.title} onBack={handleBack} />
        <View style={{ flex: 1 }} />
      </SafeAreaView>
    );
  }

  // Denied — churned or never-subscribed. Show the upsell.
  if (policy === 'denied') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader title={page.title} onBack={handleBack} />
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: Spacing['8'] }}>
          <Text accessibilityRole="header" style={{ ...Type.line.title.xl, color: colors.text, textAlign: 'center', marginBottom: Spacing['3'] }}>
            Different days
          </Text>
          <Text style={{ ...Type.block.text.subhead, color: colors.textMuted, textAlign: 'center', marginBottom: Spacing['6'] }}>
            Comes with Premium.
          </Text>
          <Button size="lg" haptic="medium" label="Unlock Premium" onPress={() => router.push('/paywall')} />
        </View>
      </SafeAreaView>
    );
  }

  // Granted — full schedule UI. The light behind the page stands where the sun does.
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom', 'left', 'right']}>
      <PageLight
        rises
        at={{ x: savedMinutes / DAY_MINUTES, y: 0.24 - skyHeight(savedMinutes) * 0.07 }}
        strength={0.7 + skyHeight(savedMinutes) * 0.3}
      />
      <ScreenHeader title={page.title} onBack={handleBack} />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[PAGE_FRAME, { paddingHorizontal: Page.gutter, paddingTop: Spacing['1'], paddingBottom: Spacing['5'] }]}
      >
        <HourSky
          minutes={minutes}
          label={page.time}
          valueText={shownTime}
          onChange={handleCarry}
          onCommit={handleLetGo}
        />

        <PressFade
          onPress={() => {
            Touch.tap();
            setActivePicker(activePicker === 'default' ? null : 'default');
          }}
          accessibilityRole="button"
          accessibilityLabel={`${page.time}, ${shownTime}`}
          accessibilityHint="Opens the time picker"
          accessibilityState={{ expanded: activePicker === 'default' }}
          style={styles.hour}
        >
          <Text style={[styles.hourWords, { color: colors.text }]}>{shownTime}</Text>
          <CaretDownIcon
            size={IconSize.md}
            color={colors.accent}
            weight={IconWeight.base}
            style={{ transform: [{ rotate: activePicker === 'default' ? '180deg' : '0deg' }] }}
          />
        </PressFade>
        <Text style={[styles.about, { color: colors.textMuted }]}>{page.about}</Text>

        {activePicker === 'default' && (
          <Animated.View entering={reducedMotion ? undefined : Arrive.quick()}>
            <DateTimePicker
              value={timeStringToDate(defaultTime)}
              mode="time"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={(_, date) => {
                if (date) handleDefaultTimeChange(dateToTimeString(date));
              }}
              themeVariant={isDark ? 'dark' : 'light'}
            />
          </Animated.View>
        )}

        <NotificationsOffNote shown={isOn} permission={permission} onAnswered={reread} />

        {/* On or off, and whether some days differ */}
        <Animated.View entering={reducedMotion ? undefined : Arrive.rise(Delay.sm)} style={getSettingsCardStyle(colors)}>
          <View style={styles.row}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>Remind me</Text>
            <Toggle accessibilityLabel="Remind me" value={isOn} onValueChange={toggle(kind)} />
          </View>
          {kind !== 'daily' && (
            <View style={[styles.row, { borderTopWidth: Stroke.line, borderTopColor: colors.border }]}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>Different days</Text>
              <Toggle
                accessibilityLabel="Different days"
                accessibilityHint="Set different times or skip days"
                value={customizeByDay}
                onValueChange={handleToggleCustomize}
              />
            </View>
          )}
        </Animated.View>

        {/* Per-day schedule */}
        {byDay && (
          <Animated.View
            entering={reducedMotion ? undefined : Arrive.rise()}
            style={[getSettingsCardStyle(colors), { paddingHorizontal: Spacing['5'] }]}
          >
            {DAYS.map((day, i) => {
              const isSkipped = byDay[day] === null;
              const dayTime = byDay[day] ?? defaultTime;

              return (
                <Animated.View
                  key={day}
                  entering={reducedMotion ? undefined : Arrive.rise(stagger(i))}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: Spacing['4'],
                      minHeight: Size.field,
                      paddingVertical: Spacing['2'],
                      borderBottomWidth: i < DAYS.length - 1 ? Stroke.line : 0,
                      borderBottomColor: colors.border,
                    }}
                  >
                    <Text
                      style={{
                        ...Type.line.medium.subhead,
                        color: isSkipped ? colors.textMuted : colors.text,
                        minWidth: 40,
                      }}
                    >
                      {day}
                    </Text>

                    {isSkipped ? (
                      <Text
                        style={{
                          flex: 1,
                          textAlign: 'right',
                          ...Type.line.text.subhead,
                          color: colors.textMuted,
                        }}
                      >
                        Off
                      </Text>
                    ) : (
                      <PressFade
                        onPress={() => {
                          Touch.tap();
                          setActivePicker(activePicker === day ? null : day);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`${DAY_NAMES[day]}, ${formatReminderTime(dayTime)}`}
                        accessibilityHint="Opens the time picker"
                        accessibilityState={{ expanded: activePicker === day }}
                        hitSlop={{ top: Reach.far, bottom: Reach.far, left: Reach.close, right: Reach.close }}
                        style={{
                          flex: 1,
                          alignItems: 'flex-end',
                        }}
                      >
                        <Text
                          style={{
                            ...Type.line.medium.subhead,
                            color: colors.accent,
                          }}
                        >
                          {formatReminderTime(dayTime)}
                        </Text>
                      </PressFade>
                    )}

                    <Toggle
                      accessibilityLabel={DAY_NAMES[day]}
                      accessibilityHint={isSkipped ? 'Turns this day back on' : 'Skips this day'}
                      value={!isSkipped}
                      onValueChange={() => handleToggleDaySkip(day)}
                    />
                  </View>

                  {activePicker === day && !isSkipped && (
                    <Animated.View entering={reducedMotion ? undefined : Arrive.quick()}>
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

        {isOn && permission === 'granted' && next && (
          <View style={[getSettingsCardStyle(colors), styles.next]}>
            <Text style={[styles.nextLabel, { color: colors.textMuted }]}>Coming up</Text>
            <Text style={[styles.nextTitle, { color: colors.text }]}>{next.title}</Text>
            <Text style={[styles.nextBody, { color: colors.textMuted }]}>{next.body}</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  hour: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', columnGap: Spacing['2'], minHeight: Size.touch },
  hourWords: { ...Typography.displayLg },
  about: {
    ...Type.block.text.sm,
    textAlign: 'center',
    marginTop: Spacing['1'],
    marginBottom: Spacing['8'],
    paddingHorizontal: Spacing['6'],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    columnGap: Spacing['4'],
    minHeight: Size.field,
    paddingVertical: Spacing['3'],
    paddingHorizontal: Spacing['5'],
  },
  rowLabel: { flex: 1, ...Type.block.medium.subhead },
  next: { paddingVertical: Spacing['4'], paddingHorizontal: Spacing['5'] },
  nextLabel: { ...Type.block.text.footnote, marginBottom: Spacing['2'] },
  nextTitle: { ...Type.block.strong.subhead },
  nextBody: { ...Type.block.text.subhead },
});
