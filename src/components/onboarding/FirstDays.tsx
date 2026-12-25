import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, View, findNodeHandle, useWindowDimensions, type LayoutChangeEvent, type Text as NativeText } from 'react-native';
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { FirstDaysRoad } from '@/components/light/FirstDaysRoad';
import { ROAD_BEND, ROAD_RISE, overWords, type RoadPlace } from '@/components/light/road-place';
import type { ColorTheme } from '@/constants/colors';
import { Duration, Ease, beat } from '@/constants/animations';
import { Page, Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useFirstDaysRecord } from '@/hooks/useFirstDays';
import { useWindowOrigin } from '@/hooks/useWindowOrigin';
import { Arrive, Leave } from '@/lib/arrive';
import { isFirstDaysSeries } from '@/lib/auto-trial-series';
import { takeCompletionOrdinal } from '@/lib/copy-variation';
import { hasFirstDays, markFirstDaysPromised } from '@/lib/first-days-record';
import { Touch } from '@/lib/haptics';
import { useUnfoldStore } from '@/lib/store';

/** How long the page holds its words back for the server's answer (ms). It is usually there in less than one second. */
export const FIRST_DAYS_ANSWER_WAIT_MS = 6000;

const DAYS = [3, 2, 1] as const;
/** Room a day's words have at least, and the air around them when they grow. */
const DAY_ROW_MIN = Spacing['20'];
const DAY_ROW_MAX = 112;
const DAY_ROW_AIR = Spacing['6'];
/** The road runs beside the days' names, or in the middle of the page over its words. */
const BESIDE_MID = 74;
const NAMES_FROM = Spacing['24'] + Spacing['4'];
/** Until the road has moved out from under the days' names. */
const ROAD_BEATS = 5;

interface Props {
  colors: ColorTheme;
  /** The title of the reading just finished. */
  readingTitle: string;
  onContinue: () => void;
  /** The days can't be promised, so setup goes on without them. */
  onWithout: () => void;
}

/**
 * The end of the first reading, when it goes on as three free days. First
 * "That was day one", then the series by name, once it has one. The words wait
 * for the server's yes, so nothing is promised that won't come.
 */
export function FirstDays({ colors, readingTitle, onContinue, onWithout }: Props) {
  const insets = useSafeAreaInsets();
  const { reducedMotion } = useAccessibleAnimation();
  const { width, height } = useWindowDimensions();
  const record = useFirstDaysRecord();
  const series = useUnfoldStore((state) => state.devotionals.find(isFirstDaysSeries));
  const isPromised = hasFirstDays(record);
  // Back from a closed app or a later question: "That was day one" has been read.
  const [wasTold] = useState(() => record?.promised === true);
  const [page, setPage] = useState<'done' | 'days'>(wasTold ? 'days' : 'done');
  const { ref, origin, onLayout } = useWindowOrigin();
  const scroll = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => { scroll.value = event.contentOffset.y; });
  const [wordsTop, setWordsTop] = useState<number | null>(null);
  const [listTop, setListTop] = useState<number | null>(null);
  const [tallest, setTallest] = useState(0);

  useEffect(() => {
    if (!isPromised || wasTold) return;
    // The first reading is the first completion. Its order is taken here, as in
    // OnboardingCelebration, so the next finish steps past it.
    takeCompletionOrdinal(0);
    markFirstDaysPromised();
    void Touch.soft();
  }, [isPromised, wasTold]);

  // The heading is a new one on each page, and on the days' own once the series has its name.
  const isNamed = page === 'days' && series !== undefined;
  const headingRef = useRef<NativeText>(null);
  useEffect(() => {
    if (!isPromised) return;
    const heading = findNodeHandle(headingRef.current);
    if (heading) AccessibilityInfo.setAccessibilityFocus(heading);
  }, [isNamed, isPromised, page]);

  const wentOnRef = useRef(false);
  const withoutRef = useRef(onWithout);
  withoutRef.current = onWithout;
  const isRefused = record === null || record.status === 'refused';
  useEffect(() => {
    if (isPromised) return;
    const goOn = () => {
      if (wentOnRef.current) return;
      wentOnRef.current = true;
      withoutRef.current();
    };
    if (isRefused) {
      goOn();
      return;
    }
    const timer = setTimeout(goOn, FIRST_DAYS_ANSWER_WAIT_MS);
    return () => clearTimeout(timer);
  }, [isPromised, isRefused]);

  // The road goes down before the next page comes, which is dark. Its drawing
  // would otherwise be gone in one frame.
  const shown = useSharedValue(1);
  const goingDown = useAnimatedStyle(() => ({ opacity: shown.value }));
  const [isGoing, setIsGoing] = useState(false);
  const continueRef = useRef(onContinue);
  continueRef.current = onContinue;
  const leave = () => {
    if (isGoing) return;
    if (reducedMotion) {
      onContinue();
      return;
    }
    setIsGoing(true);
    shown.value = withTiming(0, { duration: Duration.slow, easing: Ease.loop });
  };
  useEffect(() => {
    if (!isGoing) return;
    const timer = setTimeout(() => continueRef.current(), Duration.slow);
    return () => clearTimeout(timer);
  }, [isGoing]);

  const rowHeight = Math.max(tallest + DAY_ROW_AIR, Math.min(DAY_ROW_MAX, Math.max(DAY_ROW_MIN, Math.round(height * 0.13))));
  const onNamesLayout = useCallback((event: LayoutChangeEvent) => {
    const { height: grown } = event.nativeEvent.layout;
    setTallest((current) => Math.max(current, Math.ceil(grown)));
  }, []);

  const over = overWords(wordsTop === null ? null : origin.y + wordsTop, insets.top, width);
  const beside: RoadPlace | null = listTop === null ? null : {
    zero: origin.y + listTop + rowHeight * (DAYS.length - 0.5),
    row: rowHeight,
    rise: Math.min(ROAD_RISE, rowHeight),
    mid: origin.x + BESIDE_MID,
    bend: ROAD_BEND,
  };

  const hints = series?.seriesArc?.dayHints;
  const nameOf = (day: number) => (day === 1
    ? series?.days.find((row) => row.dayNumber === 1)?.title || readingTitle
    : hints?.find((hint) => hint.dayNumber === day)?.dayTitle);
  const arriving = (at: number) => (reducedMotion ? undefined : Arrive.tell(beat(at)));
  // The road crosses the place of the names on its way from "That was day one".
  const afterTheRoad = wordsTop !== null && listTop === null ? ROAD_BEATS : 0;

  return (
    <Animated.View ref={ref} onLayout={onLayout} pointerEvents={isGoing ? 'none' : 'auto'} style={[styles.screen, goingDown]}>
      <FirstDaysRoad days={DAYS.length} today={2} place={page === 'days' ? beside ?? over : over} origin={origin} scroll={scroll} still={reducedMotion} />
      {page === 'done' ? (
        <Animated.View key="done" exiting={reducedMotion ? undefined : Leave.quick()} style={styles.screen}>
          <ScrollView contentContainerStyle={styles.done} showsVerticalScrollIndicator={false}>
            <View onLayout={(event) => setWordsTop(event.nativeEvent.layout.y)} style={styles.words}>
              {!isPromised && (
                <View accessible accessibilityRole="progressbar" accessibilityLabel="One moment" accessibilityState={{ busy: true }} accessibilityLiveRegion="polite" style={styles.words} />
              )}
              {isPromised && (
                <>
                  <Animated.View entering={arriving(2)}>
                    <Text ref={headingRef} accessibilityRole="header" style={[styles.title, { color: colors.text }]}>That was day one.</Text>
                  </Animated.View>
                  <Animated.View entering={arriving(4)}>
                    <Text style={[styles.line, { color: colors.textMuted }]}>{'Two more are being written for you,\u00A0free.'}</Text>
                  </Animated.View>
                </>
              )}
            </View>
          </ScrollView>
        </Animated.View>
      ) : (
        <Animated.View key="days" style={styles.screen}>
          <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={styles.days} showsVerticalScrollIndicator={false}>
            {/* Named once the series is planned. Until then the page says what is true already. */}
            <Animated.View key={series ? 'named' : 'waiting'} entering={arriving(1)} style={styles.heading}>
              <Text ref={headingRef} accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
                {series?.title ?? 'Your three days'}
              </Text>
              <Text style={[styles.line, { color: colors.textMuted }]}>
                {series ? series.seriesArc?.promise ?? 'Three days, written from what you told\u00A0us.' : 'They’re being written from what you told\u00A0us.'}
              </Text>
            </Animated.View>
            <View onLayout={(event) => setListTop(event.nativeEvent.layout.y)}>
              {DAYS.map((day) => {
                const name = nameOf(day);
                return (
                  <View key={day} style={[styles.day, { height: rowHeight }]}>
                    <Animated.View key={name ?? 'unnamed'} entering={arriving(afterTheRoad + 4 - day)} onLayout={onNamesLayout} accessible>
                      <Text style={[styles.dayName, { color: colors.text }]}>{name ?? `Day ${day}`}</Text>
                      <Text style={[styles.dayNote, { color: colors.textMuted }]}>{dayNote(day, !!name)}</Text>
                    </Animated.View>
                  </View>
                );
              })}
            </View>
          </Animated.ScrollView>
        </Animated.View>
      )}
      <View style={[styles.action, { paddingBottom: Math.max(insets.bottom, Spacing['4']) }]}>
        {isPromised && (
          <Animated.View entering={arriving(6)}>
            <Button
              size="lg"
              lit
              label={page === 'done' ? 'See my three days' : 'Continue'}
              onPress={() => (page === 'done' ? setPage('days') : leave())}
            />
          </Animated.View>
        )}
      </View>
    </Animated.View>
  );
}

function dayNote(day: number, isNamed: boolean): string {
  if (day === 1) return 'Day 1, finished';
  if (day === 2) return isNamed ? 'Day 2, tomorrow' : 'Tomorrow';
  return isNamed ? 'Day 3' : 'The day after';
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  done: { flexGrow: 1, justifyContent: 'flex-end', paddingHorizontal: Page.gutter, paddingBottom: '28%' },
  words: { minHeight: Spacing['24'] },
  title: { ...Typography.displayLg, textAlign: 'center' },
  line: { ...Type.block.text.body, textAlign: 'center', marginTop: Spacing['3'] },
  days: { flexGrow: 1, justifyContent: 'space-between', paddingHorizontal: Page.gutter, paddingBottom: Spacing['6'] },
  heading: { paddingBottom: ROAD_RISE },
  day: { justifyContent: 'center', paddingLeft: NAMES_FROM },
  dayName: { ...Typography.displayMd },
  dayNote: { ...Type.block.text.sm, marginTop: Spacing['0.5'] },
  action: { paddingHorizontal: Page.gutter, paddingTop: Spacing['3'] },
});
