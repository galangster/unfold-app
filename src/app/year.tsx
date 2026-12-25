import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { LightWords } from '@/components/light/LightWords';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { CloseButton } from '@/components/ui/CloseButton';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { YearAsk } from '@/components/year/YearAsk';
import { YearCircle } from '@/components/year/YearCircle';
import { Passage } from '@/constants/animations';
import { LightMove, YearMove } from '@/constants/light';
import { Measure, Page, Size, Spacing } from '@/constants/spacing';
import { TextCap, Type, Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { adaptiveFloatLane, adaptiveFoldPanes, adaptivePaneLane } from '@/lib/adaptive-layout';
import { Arrive, Leave } from '@/lib/arrive';
import { referenceToRoute } from '@/lib/bible-constants';
import { dateName, dayOfDate, yearDay, yearRing } from '@/lib/church-year';
import { chooseYear, useYearChoice, type YearChoice } from '@/lib/church-year-choice';
import { yearLayout } from '@/lib/church-year-ring';
import { Touch } from '@/lib/haptics';
import { dismissOr } from '@/lib/navigation';
import { useTheme } from '@/lib/theme';
import { startYearSound, type YearSound } from '@/lib/year-sounds';

type Phase = 'whole' | 'day' | 'ask';

/** Room for a verse of four lines under the ring, and for a day seen from near, at the usual text size. */
const VERSE = 124;
const WORDS = 262;
/** The main button, a quiet one under it and the space around them. */
const FOOT = Size.field + Size.touch + Spacing['6'];
/** What the choices need before they have been measured. */
const CHOICES = 330;
/** While the ring turns fast, days closer together than this are not felt one by one (ms). */
const FELT_APART = 40;
const STEPS = [{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }] as const;

const chapterOf = (reference: string) => reference.replace(/:.*$/, '');

/** The year as a circle: 365 days to turn with a thumb, and any of them to open. */
export default function YearScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ ask?: string }>();
  const { colors } = useTheme();
  const { reducedMotion: still, entering, exiting } = useAccessibleAnimation();
  const insets = useSafeAreaInsets();
  const window = useAdaptiveLayout();
  const { width, height, fontScale } = window;
  const today = dayOfDate(useCalendarNow());
  const { keep, easter } = useYearChoice();
  const choice = useMemo<YearChoice>(() => ({ keep, easter }), [easter, keep]);
  const ring = useMemo(() => yearRing(today, choice), [choice, today]);

  // With nothing kept there is no year to show, only the choice.
  const [asks] = useState(!!params.ask || keep === 'none');
  const [phase, setPhase] = useState<Phase>(asks ? 'ask' : 'whole');
  /** The day at the top, from today, and the one it has rested on long enough to be read. */
  const [here, setHere] = useState(0);
  const [rested, setRested] = useState(0);
  // Past midnight someone who is looking at another day stays with it. Someone on today comes along.
  const [counted, setCounted] = useState(today);
  if (counted !== today) {
    setCounted(today);
    if (here !== 0) {
      setHere(here - today + counted);
      setRested(rested - today + counted);
    }
  }
  const day = useMemo(() => yearDay(today + here, choice), [choice, here, today]);

  const at = useSharedValue(0);
  const near = useSharedValue(0);
  const aside = useSharedValue(asks ? 1 : 0);
  const live = useSharedValue(day.height);
  const read = useSharedValue(1);

  const [head, setHead] = useState(insets.top + Size.action);
  const [choices, setChoices] = useState<number>(CHOICES);
  const large = Math.min(fontScale, TextCap.app);
  const foot = insets.bottom + FOOT;
  // On an open folding phone the words stand on the second page and the ring has the first, so nothing is on the fold.
  const lane = useMemo(() => adaptiveFloatLane(window, { margin: Page.gutter, maxWidth: Measure.panel - Page.gutter * 2 }), [window]);
  const pages = useMemo(() => adaptiveFoldPanes(window), [window]);
  const beside = pages !== null;
  const page = useMemo(() => adaptivePaneLane(window, pages, { pane: 'first' }), [pages, window]);
  const layout = useMemo(
    () => yearLayout({ ...page, height, head, foot, verse: VERSE * large, words: WORDS * large, choices: choices + foot, beside }),
    [beside, choices, foot, head, height, large, page],
  );
  const stands = { left: lane.left, width: lane.width };
  // The day's name stands still from day to day, however long its verse is.
  const spare = Math.min(Spacing['10'], Math.max(0, height - foot - layout.day.top - WORDS * large));
  const nearTop = beside ? height * 0.3 : layout.day.top + Spacing['8'] + spare;
  const [tall, setTall] = useState(0);
  const { whole, choices: from } = layout;

  const sound = useRef<YearSound | null>(null);
  useFocusEffect(useCallback(() => {
    sound.current = startYearSound(live.value);
    return () => {
      sound.current?.stop();
      sound.current = null;
    };
  }, [live]));

  const felt = useRef(0);
  const comesTo = useCallback((next: number) => setHere(next), []);
  useAnimatedReaction(() => Math.round(at.value), (now, before) => {
    if (before !== null && now !== before) runOnJS(comesTo)(now);
  });
  const known = useRef({ day, today });
  useEffect(() => {
    live.value = still ? day.height : withTiming(day.height, LightMove.gather);
    const { day: last, today: then } = known.current;
    known.current = { day, today };
    // Nobody turned to this one: another choice, or midnight. The verse may still have been away.
    if (last.n === day.n || then !== today) {
      setRested(here);
      read.value = withTiming(1, Passage.touch);
      return;
    }
    const now = Date.now();
    if (day.feast || now - felt.current >= FELT_APART) {
      felt.current = now;
      if (day.height === 1) Touch.arrives();
      else Touch.notch(day.feast ? 1 : day.height);
    }
    sound.current?.day(day);
    read.value = withTiming(0, Passage.touch);
    const rests = setTimeout(() => {
      setRested(here);
      read.value = withTiming(1, Passage.touch);
    }, YearMove.rests);
    return () => clearTimeout(rests);
  }, [day, here, live, read, still, today]);
  const verseStyle = useAnimatedStyle(() => ({ opacity: read.value }));
  const said = useMemo(() => yearDay(today + rested, choice), [choice, rested, today]);

  const was = useRef(today);
  useEffect(() => {
    const passed = today - was.current;
    was.current = today;
    if (passed && Math.round(at.value) !== 0) at.value = Math.round(at.value) - passed;
  }, [at, today]);
  // The ring of another choice can end sooner.
  useEffect(() => {
    if (at.value < ring.from) at.value = ring.from;
    if (at.value > ring.to) at.value = ring.to;
  }, [at, ring]);

  const go = useCallback((to: Phase) => {
    setPhase(to);
    near.value = still ? Number(to === 'day') : withTiming(to === 'day' ? 1 : 0, YearMove.near);
    aside.value = still ? Number(to === 'ask') : withTiming(to === 'ask' ? 1 : 0, YearMove.aside);
    if (to === 'day') {
      Touch.opens();
      sound.current?.near();
    } else if (phase === 'day') sound.current?.far();
  }, [aside, near, phase, still]);
  const turnTo = useCallback((to: number) => {
    at.value = still ? to : withTiming(to, YearMove.returns);
  }, [at, still]);

  const leave = useCallback(() => dismissOr(router, '/(tabs)/(today)'), [router]);
  // One step back at a time: the day, the year, the page.
  const back = useCallback(() => {
    if (phase === 'whole' || (phase === 'ask' && keep === 'none')) leave();
    else go('whole');
    return true;
  }, [go, keep, leave, phase]);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', back);
    return () => listener.remove();
  }, [back]);

  const choose = (change: Partial<YearChoice>) => {
    Touch.select();
    chooseYear(change);
  };
  const open = useCallback(() => go('day'), [go]);
  const readChapter = () => {
    const place = referenceToRoute(day.reference);
    if (!place) return;
    // Back to the tabs under this page. Pushing would open a second set of them.
    router.dismissTo({ pathname: '/(tabs)/(bible)/reader', params: { bookId: String(place.bookId), chapter: String(place.chapter), verse: String(place.verse ?? 1) } });
  };

  const onStep = ({ nativeEvent: { actionName } }: AccessibilityActionEvent) => {
    if (actionName === 'activate') {
      if (phase === 'whole') go('day');
      return;
    }
    const on = actionName === 'increment';
    const great = ring.feasts.map((feast) => feast.at);
    const next = phase === 'day' || great.length === 0 ? here + (on ? 1 : -1) : on ? great.find((one) => one > here) : great.findLast((one) => one < here);
    if (next !== undefined && next >= ring.from && next <= ring.to) at.value = next;
  };
  const dayName = {
    accessible: true,
    accessibilityRole: 'adjustable',
    accessibilityLabel: 'Day of the year',
    accessibilityValue: { text: `${day.name}, ${dateName(day.n)}` },
    accessibilityHint: phase === 'day' ? 'Swipe up or down to go from day to day' : ring.feasts.length > 0 ? 'Swipe up or down to go from one great day to the next. Double tap to see the day.' : 'Swipe up or down to go from day to day. Double tap to see the day.',
    accessibilityActions: STEPS,
    onAccessibilityAction: onStep,
  } as const;
  const inside = whole.radius * 1.5;

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]} onAccessibilityEscape={back} testID="year-screen">
      <YearCircle ring={ring} layout={layout} width={width} height={height} at={at} near={near} aside={aside} live={live} still={still} turns={phase !== 'ask'} isNear={phase === 'day'} onTap={open} />

      <View pointerEvents="box-none" style={{ paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }} onLayout={({ nativeEvent }) => { if (phase === 'whole') setHead(nativeEvent.layout.height); }}>
        <ScreenHeader title={phase === 'whole' ? 'The year, from here' : undefined} right={<CloseButton on="page" onPress={leave} testID="year-close" />} />
      </View>

      {phase === 'whole' ? (
        <Animated.View entering={entering(Arrive.linger())} exiting={exiting(Leave.quick())} pointerEvents="box-none" style={StyleSheet.absoluteFill}>
          <View {...dayName} pointerEvents="none" style={[styles.middle, { left: layout.middle - inside / 2, width: inside, top: whole.top, height: whole.radius * 2 }]} testID="year-middle">
            <Text maxFontSizeMultiplier={TextCap.label} numberOfLines={3} adjustsFontSizeToFit style={[styles.name, { color: colors.text }]}>{day.name}</Text>
            <Text maxFontSizeMultiplier={TextCap.label} style={[styles.date, { color: colors.textMuted }]}>{dateName(day.n)}</Text>
          </View>
          <Animated.View pointerEvents="none" style={[styles.words, stands, beside ? { top: head, bottom: foot } : { bottom: foot, height: VERSE * large }, verseStyle]}>
            <LightWords key={said.n} text={said.verse} style={styles.verse} />
          </Animated.View>
        </Animated.View>
      ) : null}

      {phase === 'day' ? (
        <Animated.View entering={entering(Arrive.linger(YearMove.near.duration / 4))} exiting={exiting(Leave.quick())} pointerEvents="box-none" style={[styles.near, stands, { top: nearTop, bottom: foot }]}>
          <ScrollView pointerEvents={tall > height - foot - nearTop ? 'auto' : 'none'} onContentSizeChange={(_width, content) => setTall(content)} contentContainerStyle={styles.day} showsVerticalScrollIndicator={false}>
            <View {...dayName}>
              <Text style={[styles.date, { color: colors.textMuted }]}>{dateName(day.n)}</Text>
              <Text style={[styles.title, { color: colors.text }]}>{day.name}</Text>
            </View>
            <Animated.View style={verseStyle}>
              <LightWords key={said.n} text={`“${said.verse}”`} style={styles.verse} />
              <Text style={[styles.reference, { color: colors.accent }]}>{said.reference}</Text>
            </Animated.View>
          </ScrollView>
        </Animated.View>
      ) : null}

      {phase === 'ask' ? (
        <Animated.View entering={entering(Arrive.page())} exiting={exiting(Leave.quick())} pointerEvents="box-none" style={[styles.near, stands, { top: from, bottom: foot }]}>
          <ScrollView contentContainerStyle={[styles.ask, beside ? styles.beside : null]} showsVerticalScrollIndicator={false} onContentSizeChange={(_width, tall) => setChoices(tall + Spacing['3'])}>
            <YearAsk today={today} choice={choice} onChoose={choose} />
          </ScrollView>
        </Animated.View>
      ) : null}

      <View testID="year-foot" pointerEvents="box-none" style={[styles.foot, stands, { paddingBottom: insets.bottom + Spacing['2'] }]}>
        {phase === 'whole' ? (
          <>
            <Button size="lg" fullWidth haptic={false} label={here === 0 ? 'See today' : 'See this day'} onPress={open} testID="year-see" />
            <Button variant="ghost" quiet label="Choose how you keep the year" onPress={() => go('ask')} testID="year-ask" />
          </>
        ) : phase === 'day' ? (
          <>
            <Button size="lg" fullWidth label={`Read ${chapterOf(day.reference)}`} accessibilityHint="Opens the Bible" onPress={readChapter} testID="year-read" />
            <View style={styles.pair}>
              <Button variant="ghost" quiet label="See the whole year" onPress={() => go('whole')} testID="year-whole" />
              {here === 0 ? null : <Button variant="ghost" quiet label="Back to today" onPress={() => turnTo(0)} testID="year-today" />}
            </View>
          </>
        ) : (
          <Button size="lg" fullWidth label="Keep it this way" onPress={back} style={styles.keep} testID="year-keep" />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  middle: { position: 'absolute', alignItems: 'center', justifyContent: 'center', gap: Spacing['1'] },
  name: { ...Type.block.title.xl, textAlign: 'center' },
  date: { ...Type.block.text.footnote, textAlign: 'center' },
  words: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  near: { position: 'absolute' },
  beside: { flexGrow: 1, justifyContent: 'center' },
  day: { alignItems: 'center', gap: Spacing['4'] },
  ask: { paddingBottom: Spacing['3'] },
  title: { ...Typography.displayLg, textAlign: 'center', marginTop: Spacing['1'] },
  verse: { ...Type.block.title.xl, textAlign: 'center', maxWidth: Measure.note },
  reference: { ...Type.line.text.footnote, textAlign: 'center', marginTop: Spacing['2'] },
  foot: { position: 'absolute', bottom: 0, alignItems: 'center', gap: Spacing['1'] },
  pair: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  keep: { marginBottom: Size.touch + Spacing['1'] },
});
