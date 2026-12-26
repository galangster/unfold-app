import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, BackHandler, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { useDerivedValue, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LightField } from '@/components/light/LightField';
import { TOUR_LANDS, tourEffect } from '@/components/light/tour-shader';
import { useFlow } from '@/components/light/useFlow';
import { Unveil } from '@/components/light/Unveil';
import { TourDots } from '@/components/onboarding/Tour';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { TapAway } from '@/components/ui/TapAway';
import { Ease, Move, Narrative } from '@/constants/animations';
import { LightMove } from '@/constants/light';
import { Size, Spacing } from '@/constants/spacing';
import { TextCap, Type, Typography } from '@/constants/typography';
import { Tracking } from '@/constants/fonts';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useScreenReaderEnabled } from '@/hooks/useScreenReaderEnabled';
import { Arrive, Leave } from '@/lib/arrive';
import { settleAnnouncementsForNewReader } from '@/lib/feature-announcements';
import { Touch } from '@/lib/haptics';
import { LampSound, loadTourSounds } from '@/lib/lamp-sounds';
import { useUnfoldStore } from '@/lib/store';
import { resolveCompanionLabel } from '@/lib/support-clarity';
import { useTheme } from '@/lib/theme';
import { lampWords, placeWords, stepAt, tourSteps, useTodayTour, type TourEnd, type TourPlace, type TourRect, type TourSpot, type TourWords } from '@/lib/today-tour';
import { useUIState } from '@/lib/ui-state';

/** Today comes to rest before the light sets out over it. */
const LEAD = Narrative.linger;
/** The light lands, which the hand and the ear are told as well. */
const LANDS = LightMove.guide.duration * TOUR_LANDS;
/** Its words come once the light has nearly arrived. */
const WORDS_AT = LANDS - Narrative.settle;
const AT_ONCE = { duration: 0 } as const;
/** What is said comes a little after its title, and the way on after that. */
const THEN = Narrative.settle;

type Opening = { box: number[]; round: number; ring: number; star: number; light: { x: number; y: number } };

/** The opening round a spot: its middle, half its size, how round it is, and where a light that comes from `from` lands on it. */
function opening(spot: TourSpot, rect: TourPlace, hasLamp: boolean, from?: { x: number; y: number }): Opening {
  const x = rect.x + rect.width / 2;
  // The lamp is its own light. Nothing opens round it.
  if (spot === 'places' && hasLamp) {
    const y = rect.y + Size.touch / 2;
    return { box: [x, y, 1, 1], round: 1, ring: 0, star: 0, light: { x, y } };
  }
  // The sky reaches both sides of the page, so its opening stands inside it. The reading ends in a button whose corners stay clear.
  const [side, above, below] = spot === 'sky' ? [-Spacing['6'], -Spacing['3'], -Spacing['5']] : spot === 'reading' ? [Spacing['0.5'], Spacing['3'], Spacing['6']] : [0, 0, 0];
  const half = [rect.width / 2 + side, (rect.height + above + below) / 2];
  const y = rect.y + (rect.height + below - above) / 2;
  const round = Math.min(spot === 'reading' ? Spacing['12'] : half[0], half[0], half[1]);
  let light = rect.light;
  if (!light) {
    const dx = (from?.x ?? x) - x;
    const dy = (from?.y ?? y + 1) - y;
    const reach = Math.min(half[0] / Math.max(Math.abs(dx), 0.001), half[1] / Math.max(Math.abs(dy), 0.001));
    light = { x: x + dx * reach, y: y + dy * reach };
  }
  return { box: [x, y, half[0], half[1]], round, ring: 1, star: rect.light ? 1 : 0, light };
}

function Veil({ hasLamp }: { hasLamp: boolean }) {
  const on = useTodayTour((tour) => tour.on);
  const learned = useTodayTour((tour) => tour.lamp.learned);
  return on ? <Light {...on} hasLamp={hasLamp} learned={learned} /> : null;
}

function Light({ spot, rect, words, hasLamp, leaving, shows, learned }: {
  spot: TourSpot;
  rect: TourPlace;
  words: TourRect;
  hasLamp: boolean;
  leaving: TourEnd | null;
  /** A finger shows the way up from the lamp. */
  shows: boolean;
  /** The reader has let the lamp go again. */
  learned: boolean;
}) {
  const { width, height } = useWindowDimensions();
  const { reducedMotion } = useAccessibleAnimation();
  const seconds = useFlow(reducedMotion);
  // The light sets out from the lamp.
  const [first] = useState(() => {
    const lamp = useUIState.getState().tabBarRowRect;
    return lamp && hasLamp ? opening('places', lamp, true) : { ...opening(spot, rect, hasLamp), ring: 0, star: 0 };
  });
  const from = useSharedValue(first);
  const to = useSharedValue(first);
  const go = useSharedValue(1);
  const kiss = useSharedValue(1);
  const show = useSharedValue(0);
  const shown = useSharedValue(0);
  const dawn = useSharedValue(0);
  const last = useRef<TourSpot | null>(null);
  // Where the light is and where it came from. A shared value just written can't be read back at once on a phone.
  const at = useRef(first);
  const came = useRef(first);
  useEffect(() => {
    if (last.current !== spot) {
      // Someone quick goes on before the last place has opened in full.
      const opened = Math.min(1, Math.max(0, (go.value - 0.5) / 0.46));
      came.current = at.current;
      from.value = { ...came.current, ring: came.current.ring * opened, star: came.current.star * opened };
      go.value = reducedMotion ? 1 : 0;
      if (!reducedMotion) {
        go.value = withTiming(1, LightMove.guide);
        kiss.value = 1;
        kiss.value = withDelay(LANDS, withSequence(withTiming(0, AT_ONCE), withTiming(1, LightMove.ring)));
      }
    }
    last.current = spot;
    at.current = opening(spot, rect, hasLamp, came.current.light);
    to.value = at.current;
  }, [from, go, hasLamp, kiss, rect, reducedMotion, spot, to]);
  useEffect(() => {
    // The lamp answers once it has been let go.
    if (learned && !reducedMotion) kiss.value = withSequence(withTiming(0, AT_ONCE), withTiming(1, LightMove.ring));
  }, [kiss, learned, reducedMotion]);
  useEffect(() => {
    if (leaving === 'dawn') dawn.value = withTiming(1, LightMove.turn);
    else shown.value = withTiming(leaving ? 0 : 1, leaving ? Move.leave : LightMove.kindle);
  }, [dawn, leaving, shown]);
  // It lands on the lamp and slides up, over and over, until the reader's own finger does.
  useEffect(() => {
    if (!shows) return;
    show.value = withRepeat(withSequence(withTiming(0, AT_ONCE), withDelay(Narrative.sweep, withTiming(1, { duration: Narrative.epilogue, easing: Ease.steady }))), -1);
    return () => { show.value = withTiming(0, AT_ONCE); };
  }, [show, shows]);
  const uniforms = useDerivedValue(() => ({
    u_from: from.value.box,
    u_to: to.value.box,
    u_round: [from.value.round, to.value.round],
    u_ring: [from.value.ring, to.value.ring],
    u_star: [from.value.star, to.value.star],
    u_way: [from.value.light.x, from.value.light.y, to.value.light.x, to.value.light.y],
    u_words: [words.x + words.width / 2, words.y + words.height / 2, words.width / 2, words.height / 2],
    u_go: go.value,
    u_kiss: kiss.value,
    u_show: show.value,
    u_in: shown.value,
    u_dawn: dawn.value,
  }), [words]);
  return (
    // It also keeps a finger off the page while the tour is on.
    <View testID="today-tour-veil" pointerEvents={leaving ? 'none' : 'auto'} style={StyleSheet.absoluteFill}>
      <LightField effect={tourEffect()} width={width} height={height} seconds={seconds} uniforms={uniforms} />
    </View>
  );
}

function Words({ words, place, live, onHeight, children }: {
  words: TourWords;
  place: TourRect;
  /** They answer a moving finger, so they change at once. */
  live: boolean;
  onHeight: (height: number) => void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  return (
    <Animated.View
      pointerEvents="box-none"
      testID="today-tour-words"
      exiting={reducedMotion ? undefined : Leave.quick()}
      onLayout={(event) => onHeight(event.nativeEvent.layout.height)}
      style={[styles.words, { left: place.x, top: place.y, width: place.width }]}
    >
      <Animated.View key={live ? words.title : 'said'} pointerEvents="none" entering={live && !reducedMotion ? Arrive.quick() : undefined} style={styles.said}>
        <Unveil lit={live} text={words.title} style={[styles.title, { color: colors.text }]} maxFontSizeMultiplier={TextCap.control} />
        <Animated.View entering={live || reducedMotion ? undefined : Arrive.tell(THEN)}>
          <Text maxFontSizeMultiplier={TextCap.control} style={[styles.body, { color: colors.textMuted }]}>{words.body}</Text>
        </Animated.View>
      </Animated.View>
      <Animated.View pointerEvents="box-none" entering={reducedMotion ? undefined : Arrive.tell(THEN)} style={styles.onward}>{children}</Animated.View>
    </Animated.View>
  );
}

function Tour({ lane, hasLamp }: { lane: { left: number; width: number }; hasLamp: boolean }) {
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { reducedMotion } = useAccessibleAnimation();
  const spoken = useScreenReaderEnabled();
  const marked = useTodayTour((tour) => tour.spots);
  const reading = useTodayTour((tour) => tour.reading);
  const hasStar = useTodayTour((tour) => tour.hasStar);
  const lamp = useTodayTour((tour) => tour.lamp);
  const minutes = useUnfoldStore((state) => state.user?.readingDuration);
  const companion = useUnfoldStore((state) => resolveCompanionLabel(state.user?.companionName, state.companionName));
  const places = useUIState((state) => (state.tabBarHidden ? null : state.tabBarRowRect));

  const [ready, setReady] = useState(false);
  // A reader who has the lamp open first closes it.
  const waits = !ready && lamp.open;
  useEffect(() => {
    if (ready || waits) return;
    // What it points at says once more where it is, now that the page is still.
    const settle = setTimeout(() => useTodayTour.getState().ask(), LEAD / 2);
    const begin = setTimeout(() => setReady(true), LEAD);
    return () => { clearTimeout(settle); clearTimeout(begin); };
  }, [ready, waits]);

  const spots = useMemo(() => (places ? { ...marked, places } : marked), [marked, places]);
  const steps = useMemo(
    () => tourSteps({ spots, reading, hasStar, minutes, hasLamp, companion, spoken }),
    [companion, hasLamp, hasStar, minutes, reading, spoken, spots],
  );
  const [here, setHere] = useState<TourSpot | null>(null);
  const [leaving, setLeaving] = useState<TourEnd | null>(null);
  const index = stepAt(steps, here);
  const step = ready ? steps[index] : undefined;
  const spot = step?.spot;
  const rect = spot ? spots[spot] : undefined;

  /** The reader is done with it. That counts at once, since they may leave Today while the light still goes out. */
  const end = useCallback((how: TourEnd) => {
    setLeaving((already) => already ?? how);
    useTodayTour.getState().set({ ending: true, again: false });
    if (!useUnfoldStore.getState().hasSeenHomeTooltips) {
      // A reader who meets the tour is new to this version, so this version's
      // "what's new" never opens for them. Settle it before the flag flips.
      settleAnnouncementsForNewReader();
      useUnfoldStore.getState().setHasSeenHomeTooltips(true);
    }
  }, []);
  const leave = useCallback(() => end('quick'), [end]);
  /** The reader has seen all of it: the light goes out over the page, and the hand is told that in place of the tap. */
  const finale = useCallback(() => {
    if (reducedMotion) {
      Touch.tap();
      return leave();
    }
    end('dawn');
    Touch.amen();
    LampSound.tour('dawn');
  }, [end, leave, reducedMotion]);
  useEffect(() => loadTourSounds(), []);
  useEffect(() => {
    if (!leaving) return;
    const gone = setTimeout(() => useTodayTour.getState().set({ ending: false }), reducedMotion ? 0 : (leaving === 'dawn' ? LightMove.turn : Move.leave).duration);
    return () => clearTimeout(gone);
  }, [leaving, reducedMotion]);
  // A place chosen on the lamp is where the tour ends: the reader is on their way.
  useEffect(() => { if (lamp.chosen) leave(); }, [lamp.chosen, leave]);
  useEffect(() => {
    if (!step || leaving) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { leave(); return true; });
    return () => back.remove();
  }, [leave, leaving, step]);

  const next = () => {
    const after = steps[index + 1];
    if (!after) return finale();
    Touch.tap();
    setHere(after.spot);
  };

  // The words follow the light.
  const [told, setTold] = useState<TourSpot | null>(null);
  useEffect(() => {
    if (!spot) return;
    if (reducedMotion) {
      setTold(spot);
      return;
    }
    LampSound.tour(spot);
    const speak = setTimeout(() => setTold(spot), WORDS_AT);
    // A finger already on the lamp feels the lamp, and whoever has left feels nothing more.
    const land = setTimeout(() => {
      const { ending, lamp } = useTodayTour.getState();
      if (!ending && !lamp.open && !lamp.chosen) Touch.lit();
    }, LANDS);
    return () => { clearTimeout(speak); clearTimeout(land); };
  }, [reducedMotion, spot]);

  // The light sets out.
  const sets = Boolean(spot) && !reducedMotion;
  useEffect(() => { if (sets) Touch.opens(); }, [sets]);
  // The ring round the lamp answers a reader who has tried it.
  useEffect(() => { if (lamp.learned && !reducedMotion && !useTodayTour.getState().ending) Touch.arrives(); }, [lamp.learned, reducedMotion]);

  const atLamp = spot === 'places' && hasLamp;
  const answer = atLamp ? lampWords(lamp, companion, spoken) : null;
  const words = answer ?? step;
  const saying = told === spot && !leaving && !lamp.chosen && words ? words : null;
  const said = saying ? `${saying.title}. ${saying.body}` : '';
  useEffect(() => { if (said) AccessibilityInfo.announceForAccessibility?.(said); }, [said]);

  const [tall, setTall] = useState(0);
  const place = useMemo(() => (spot && rect ? placeWords({
    spot, rect, tall, lane, insets,
    window: { width, height },
    lampTop: hasLamp ? places?.y ?? null : null,
    textScale: Math.min(fontScale, TextCap.control),
  }) : null), [fontScale, hasLamp, height, insets, lane, places, rect, spot, tall, width]);
  const shows = atLamp && told === spot && !answer && !reducedMotion && !leaving;
  useEffect(() => { if (spot && rect && place) useTodayTour.getState().set({ on: { spot, rect, words: place, leaving, shows } }); }, [leaving, place, rect, shows, spot]);
  if (!step || !rect || !spot || !place) return null;
  const last = index === steps.length - 1;
  /** The roads of the open lamp lie where these stand. */
  const giveWay = atLamp && lamp.open;

  return (
    <View
      testID="today-tour"
      pointerEvents={leaving ? 'none' : atLamp ? 'box-none' : 'auto'}
      // The lamp stays in reach while the reader tries it.
      accessibilityViewIsModal={!atLamp}
      onAccessibilityEscape={leave}
      style={StyleSheet.absoluteFill}
    >
      {/* Most people touch what the light is on. That goes on too. */}
      {atLamp || told !== spot ? null : <TapAway testID="today-tour-spot" onPress={next} style={[styles.spot, { left: rect.x, top: rect.y, width: rect.width, height: rect.height }]} />}
      {saying ? (
        <Words key={spot} words={saying} place={place} live={answer !== null} onHeight={setTall}>
          <View pointerEvents={giveWay ? 'none' : 'auto'} accessibilityElementsHidden={giveWay} importantForAccessibility={giveWay ? 'no-hide-descendants' : 'auto'} style={[styles.ways, giveWay && styles.away]}>
            <TourDots at={index} count={steps.length} />
            {last && atLamp && !lamp.learned
              ? <Button variant="ghost" quiet label="Done" haptic={false} onPress={finale} />
              : <Button fullWidth variant={last ? 'primary' : 'soft'} label={last ? 'Done' : 'Next'} haptic={false} onPress={next} />}
            {last ? null : <Button variant="ghost" quiet label="Skip" onPress={leave} />}
          </View>
        </Words>
      ) : null}
    </View>
  );
}

/**
 * The first look round Today. A light leaves the lamp and opens round one thing
 * after another, says in a line what it is for, and goes home, where the reader
 * takes hold of the lamp and it tells what each place is as they come near it.
 * It lies round the lamp itself, so what they learn on is the real one.
 */
export function TodayTour({ children, front, ...props }: {
  lane: { left: number; width: number };
  hasLamp: boolean;
  /** This set of tabs is the one in front. */
  front: boolean;
  children: ReactNode;
}) {
  const running = useTodayTour((tour) => tour.running) && front;
  return (
    <>
      {running ? <Veil hasLamp={props.hasLamp} /> : null}
      {children}
      {running ? <Tour {...props} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  spot: { position: 'absolute' },
  words: { position: 'absolute', alignItems: 'center' },
  onward: { alignSelf: 'stretch' },
  said: { alignSelf: 'stretch', alignItems: 'center', gap: Spacing['3'] },
  title: { ...Type.block.title.headline, letterSpacing: Tracking.snug, textAlign: 'center' },
  body: { ...Typography.bodyMd, textAlign: 'center' },
  ways: { alignSelf: 'stretch', alignItems: 'center', marginTop: Spacing['3'] },
  away: { opacity: 0 },
});
