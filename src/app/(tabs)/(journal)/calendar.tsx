/** The journal by day: a month of lights, and what was written on the day the reader picks. */
import { useCallback, useMemo, useState } from 'react';
import { AccessibilityInfo, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CalendarMonth } from '@/components/journal/CalendarMonth';
import { PageRow } from '@/components/journal/PageRow';
import { SaveCopy } from '@/components/journal/SaveCopy';
import { AppText as Text } from '@/components/ui/AppText';
import { FacingPanes } from '@/components/ui/FacingPanes';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Page, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useAmbientPlayerScrollPadding } from '@/lib/ambient-sound-chrome';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { PAGE_FRAME, PRIMARY_SAFE_AREA_EDGES, resolveAdaptivePanes } from '@/lib/adaptive-layout';
import { Arrive } from '@/lib/arrive';
import { hasPages } from '@/lib/exported-pages';
import { Touch } from '@/lib/haptics';
import { addMonths, dayKey, dayToOpen, earlierYears, firstWrittenMonth, monthKey, monthOf, writtenCalendar } from '@/lib/journal-calendar';
import type { WrittenPage } from '@/lib/journal-days';
import { pageHref, pageTitle } from '@/lib/journal-pages';
import { useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';

const NO_PAGES = 'No pages from this day.';

export default function JournalCalendarScreen() {
  const router = useRouter();
  const { save } = useLocalSearchParams<{ save?: string }>();
  const guardedBack = useGuardedBack();
  const forgetSave = useCallback(() => router.setParams({ save: '' }), [router]);
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const layout = useAdaptiveLayout();
  const panes = resolveAdaptivePanes(layout);
  const paddingBottom = useAmbientPlayerScrollPadding(100);
  const now = useCalendarNow();
  const journalEntries = useUnfoldStore((s) => s.journalEntries);
  const notes = useUnfoldStore((s) => s.notes);
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const canSave = useMemo(() => hasPages(journalEntries, notes), [journalEntries, notes]);
  const calendar = useMemo(() => writtenCalendar(journalEntries, notes), [journalEntries, notes]);

  const [month, setMonth] = useState(() => monthOf(now));
  const [chosen, setChosen] = useState<Date | null>(now);
  const turnTo = (next: Date) => {
    Touch.tap();
    setMonth(next);
    setChosen(dayToOpen(calendar, next, now));
  };
  const choose = useCallback((date: Date) => {
    Touch.tap();
    setChosen(date);
    // iOS has no live region, and VoiceOver stays on the day that was pressed.
    if (Platform.OS === 'ios' && !calendar.has(dayKey(date))) AccessibilityInfo.announceForAccessibility(NO_PAGES);
  }, [calendar]);
  const open = (page: WrittenPage) => {
    Touch.tap();
    router.push(pageHref(page));
  };

  const key = monthKey(month);
  const pages = chosen ? calendar.get(dayKey(chosen)) ?? [] : [];
  const years = useMemo(() => (chosen ? earlierYears(calendar, chosen) : []), [calendar, chosen]);
  const monthName = month.toLocaleDateString('en-US', { month: 'long' });

  const monthPart = (
    <CalendarMonth
      month={month}
      calendar={calendar}
      now={now}
      chosen={chosen}
      onChoose={choose}
      onEarlier={key > monthKey(firstWrittenMonth(calendar, now)) ? () => turnTo(addMonths(month, -1)) : undefined}
      onLater={key < monthKey(now) ? () => turnTo(addMonths(month, 1)) : undefined}
    />
  );
  const row = (page: WrittenPage, when?: string) => (
    <PageRow
      key={`${when ?? ''}${page.kind === 'entry' ? page.entry.id : page.note.id}`}
      page={page}
      title={pageTitle(page, devotionals)}
      when={when}
      onPress={() => open(page)}
    />
  );
  const dayPart = (
    <Animated.View key={chosen ? dayKey(chosen) : key} entering={reducedMotion ? undefined : Arrive.soft()}>
      <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>
        {chosen ? chosen.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) : monthName}
      </Text>
      {pages.length > 0 ? pages.map((page) => row(page)) : (
        <Text accessibilityLiveRegion="polite" style={[styles.quiet, { color: colors.textMuted }]}>
          {chosen ? NO_PAGES : `No pages from ${monthName}.`}
        </Text>
      )}
      {years.length > 0 ? (
        <View style={styles.years}>
          <Text accessibilityRole="header" style={[styles.subheading, { color: colors.text }]}>This day in earlier years</Text>
          {years.flatMap(({ date, pages: older }) => older.map((page) => row(page, String(date.getFullYear()))))}
        </View>
      ) : null}
    </Animated.View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <SafeAreaView style={styles.screen} edges={PRIMARY_SAFE_AREA_EDGES}>
        <ScreenHeader
          title="Calendar"
          backLabel="Back"
          spansPages={panes !== null}
          right={canSave ? <SaveCopy asked={save === 'true'} onAsked={forgetSave} /> : undefined}
          onBack={() => {
            Touch.tap();
            guardedBack();
          }}
        />
        <FacingPanes
          panes={panes}
          first={(
            <ScrollView style={styles.screen} contentContainerStyle={[PAGE_FRAME, styles.content, { paddingBottom }]} showsVerticalScrollIndicator={false}>
              {monthPart}
              {panes ? null : <View style={styles.underMonth}>{dayPart}</View>}
            </ScrollView>
          )}
          second={panes ? (
            <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom }]} showsVerticalScrollIndicator={false}>
              {dayPart}
            </ScrollView>
          ) : null}
        />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Page.gutter, paddingTop: Spacing['2'] },
  underMonth: { marginTop: Spacing['6'] },
  heading: { ...Type.block.title.xl, marginBottom: Spacing['1'] },
  subheading: { ...Type.block.title.xl },
  quiet: { ...Type.block.text.sm, marginTop: Spacing['1'] },
  years: { marginTop: Spacing['8'] },
});
