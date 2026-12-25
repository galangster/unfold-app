import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import { Redirect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { CaretLeftIcon, MagnifyingGlassIcon } from '@/components/icons';
import { MeditationFinder } from '@/components/meditation/MeditationFinder';
import { MeditationRow } from '@/components/meditation/MeditationRow';
import { MeditationSession } from '@/components/meditation/MeditationSession';
import { MeditationSheet } from '@/components/meditation/MeditationSheet';
import { PlacePanel } from '@/components/meditation/PlacePanel';
import { PlaceStage, type Layer } from '@/components/meditation/PlaceStage';
import { DoorTiles, SkyTiles, useComing } from '@/components/meditation/PlaceTiles';
import { useSceneClock } from '@/components/meditation/scenes/Scene';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { FacingPanes } from '@/components/ui/FacingPanes';
import { PressScale } from '@/components/ui/PressScale';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Passage } from '@/constants/animations';
import { Gap, IconSize, IconWeight, Measure, Size, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { ADAPTIVE_CLUSTER_MEASURE, resolveAdaptivePanes } from '@/lib/adaptive-layout';
import type { BibleTranslation } from '@/lib/bible-db';
import { Touch } from '@/lib/haptics';
import { findMeditation } from '@/lib/meditation/library';
import type { Meditation } from '@/lib/meditation/model';
import { DOOR_PLACES, doorAjar, HELP_DOOR, homeOf, meditationsIn, placeOf, SKY_PLACES, type Place } from '@/lib/meditation/places';
import { beginMeditation, leaveMeditation, useMeditationPlayer } from '@/lib/meditation/player';
import { unfinished, useMeditationChoices, type Visit } from '@/lib/meditation/state';
import { isQaToolsEnabled } from '@/lib/qa-tools';
import { scriptureWords } from '@/lib/scripture-words';
import { useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';

/** The words under a sky or door begin here (share of the height), or higher where they would not fit. */
const WORDS_FROM = 0.56;
/** The same when they stand beside it. */
const WORDS_BESIDE = 0.2;
/** Where the lines of a session are spoken (share of the height). */
const WORDS_SAID = 0.63;
/** The place's name, its verse, one meditation and Begin. */
const WORDS_NEED = 340;
/** The text size from which the tiles stand in fewer columns. */
const LARGE_TEXT = 1.35;

/** Begin waits this long at most for the words of the passage (ms). They are on the phone nearly always. */
const PASSAGE_WAITS = 2000;
/** A whole psalm or a story fits. How much of it is read is up to the length. */
const PASSAGE_VERSES = 60;

const passageOf = async (reference: string): Promise<string | undefined> => {
  const { translation } = useUnfoldStore.getState().bibleReaderSettings;
  const found = await Promise.race([
    scriptureWords(reference, translation as BibleTranslation, { maxVerses: PASSAGE_VERSES }),
    new Promise<null>((resolve) => { setTimeout(() => resolve(null), PASSAGE_WAITS); }),
  ]);
  return found?.text;
};

/** How much is left of one that was not finished. */
const leftOf = (visit: Visit): string => {
  const at = Math.floor((visit.place ?? 0) / 60);
  return at < 1 ? 'Pick up where you left off' : `Pick up at ${at} min`;
};

function MeditateScreen() {
  const leavePage = useGuardedBack();
  const { one: asked, devotionalId, dayNumber } = useLocalSearchParams<{ one?: string; devotionalId?: string; dayNumber?: string }>();
  const navigation = useNavigation();
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const insets = useSafeAreaInsets();
  const layout = useAdaptiveLayout();
  const { width, height, fontScale } = layout;
  // A tall page keeps one lane down its middle, however wide it is: the drawings only get larger.
  const panes = width > height ? resolveAdaptivePanes(layout) : null;
  const hour = useCalendarNow().getHours();

  const [place, setPlace] = useState<Place | null>(null);
  const [chosen, setChosen] = useState<Meditation | null>(null);
  const [layers, setLayers] = useState<readonly Layer[]>([]);
  const [finding, setFinding] = useState(false);
  const [options, setOptions] = useState<Meditation | null>(null);
  const status = useMeditationPlayer((state) => state.status);
  const covered = place !== null || finding;
  const inside = place !== null && status !== 'idle';

  // Only what can be seen is drawn: the page's own scenes rest under a place, and the other way round.
  const homeSeconds = useSceneClock({ still: reducedMotion || covered, easy: true, rests: true });
  const seconds = useSceneClock({ still: reducedMotion || layers.length === 0, easy: inside, rests: status !== 'playing' });
  /** How far the light's breath is moved, to breathe with the words. */
  const breath = useSharedValue(0);
  const come = useComing();
  const calm = useSharedValue(0);
  const home = useSharedValue(findMeditation(asked) ? 0 : 1);
  const visits = useMeditationChoices((state) => state.visits);
  const left = unfinished(visits);
  const leftOne = findMeditation(left?.id);

  const next = useRef(0);
  const push = useCallback((layer: { from: Layer['from'] } & ({ kind: 'sky'; scene: Extract<Layer, { kind: 'sky' }>['scene'] } | { kind: 'door'; place: Extract<Layer, { kind: 'door' }>['place'] })) => {
    const key = next.current++;
    // Three can be seen through each other at the most.
    setLayers((all) => [...all.slice(-2), { ...layer, key }]);
  }, []);
  /** Once one covers the page, what is under it goes. */
  const onWhole = useCallback((key: number) => setLayers((all) => all.filter((layer) => layer.key >= key)), []);

  const middle = panes ? insets.left + panes.lead + panes.first / 2 : width / 2;
  const doorway = useMemo(() => [middle, height * 0.29] as const, [height, middle]);

  /** Goes up whenever someone goes somewhere, so a meditation that was waiting for its passage doesn't start there. */
  const steps = useRef(0);
  /** Where someone is by now, for a sheet that answers a moment after it has closed. */
  const here = useRef<Place | null>(null);

  /** `beyond` goes straight through a door. */
  const enter = useCallback((to: Place, touch: readonly [number, number] | null, one?: Meditation, beyond = false) => {
    void Touch.tap();
    steps.current++;
    const from = touch ?? [width / 2, height / 2] as const;
    setFinding(false);
    setPlace(to);
    here.current = to;
    setChosen(one ?? meditationsIn(to)[0] ?? null);
    calm.value = 0;
    home.value = withTiming(0, reducedMotion ? Passage.still : Passage.arrive);
    if (to.kind === 'sky') push({ kind: 'sky', scene: to.scene, from });
    else push(beyond ? { kind: 'sky', scene: to.beyond, from } : { kind: 'door', place: to, from });
  }, [calm, height, home, push, reducedMotion, width]);

  /** Lets go of what stood behind the page, but not of what was touched since. */
  const clear = useCallback((before: number) => setLayers((all) => all.filter(({ key }) => key >= before)), []);
  const goHome = useCallback(() => {
    steps.current++;
    leaveMeditation();
    setPlace(null);
    here.current = null;
    setChosen(null);
    const before = next.current;
    home.value = withTiming(1, reducedMotion ? Passage.still : Passage.arrive, (whole) => { if (whole) runOnJS(clear)(before); });
  }, [clear, home, reducedMotion]);
  // The sky stays behind the page until the page has come back over it.
  const homeStyle = useAnimatedStyle(() => ({ opacity: home.value }));
  const stageStyle = useAnimatedStyle(() => ({ opacity: 1 - home.value }));

  const begin = useCallback(async (meditation: Meditation, visit?: Visit) => {
    const step = ++steps.current;
    const passage = await passageOf(meditation.reference);
    if (step !== steps.current) return;
    beginMeditation({ meditation, passage, visit });
    if (!visit && place?.kind === 'door') push({ kind: 'sky', scene: place.beyond, from: doorway });
  }, [doorway, place, push]);
  const leaveSession = useCallback((heard: boolean) => {
    steps.current++;
    calm.value = withTiming(0, Passage.arrive);
    if (heard) goHome();
    else if (place?.kind === 'door') push({ kind: 'door', place, from: doorway });
  }, [calm, doorway, goHome, place, push]);

  const pickUp = useCallback((visit: Visit, one: Meditation) => {
    enter(homeOf(one), null, one, true);
    void begin(one, visit);
  }, [begin, enter]);

  // Opened on a passage from somewhere else in the app.
  const router = useRouter();
  const begun = useRef(false);
  useEffect(() => {
    const one = findMeditation(asked);
    if (!one || begun.current) return;
    begun.current = true;
    enter(homeOf(one), null, one, true);
    void begin(one);
  }, [asked, begin, enter]);

  // Whatever is open closes first: the search, the session, the sky.
  const back = useCallback((): boolean => {
    if (finding) setFinding(false);
    else if (inside) {
      leaveMeditation();
      if (findMeditation(asked)) leavePage();
      else leaveSession(false);
    }
    else if (place) goHome();
    else return false;
    return true;
  }, [asked, finding, goHome, inside, leavePage, leaveSession, place]);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', back);
    return () => listener.remove();
  }, [back]);
  useEffect(() => { navigation.setOptions({ gestureEnabled: !place && !finding }); }, [finding, navigation, place]);
  // Nothing outside this page shows that a session is on.
  useEffect(() => () => {
    steps.current++;
    leaveMeditation();
  }, []);

  const wordsTop = panes ? Math.max(insets.top + Size.action, height * WORDS_BESIDE) : Math.max(insets.top + Size.action, Math.min(height * WORDS_FROM, height - insets.bottom - WORDS_NEED));
  const lane = panes
    ? { left: insets.left + panes.lead + panes.first + panes.gutter, width: panes.second }
    : { left: (width - Math.min(width, Measure.panel)) / 2, width: Math.min(width, Measure.panel) };
  const words = useMemo(() => {
    if (panes && !inside) return [lane.left + lane.width / 2, wordsTop + WORDS_NEED * 0.35, lane.width * 0.4, WORDS_NEED * 0.35] as const;
    return inside
      ? [lane.left + lane.width / 2, height * WORDS_SAID, Measure.note / 2, Spacing['8'] * fontScale] as const
      : [lane.left + lane.width * 0.32, wordsTop + Spacing['8'], lane.width * 0.28, Spacing['4']] as const;
  }, [fontScale, height, inside, lane.left, lane.width, panes, wordsTop]);

  const single = Math.min(width - insets.left - insets.right, ADAPTIVE_CLUSTER_MEASURE) - Spacing['5'] * 2;
  const skiesWide = panes ? panes.first - Spacing['5'] : single;
  const doorsWide = panes ? panes.second - Spacing['5'] : single;
  const large = fontScale >= LARGE_TEXT;

  const skies = (
    <View style={[styles.group, panes ? styles.facing : null]}>
      <Text accessibilityRole="header" style={[styles.question, { color: colors.text }]}>How is it with you?</Text>
      <SkyTiles places={SKY_PLACES} width={skiesWide} columns={large ? 1 : 2} seconds={homeSeconds} come={come} onEnter={enter} />
      <View style={styles.low}>
        <View style={styles.again}>
          {left && leftOne ? (
            <MeditationRow meditation={leftOne} length={left.length} note={leftOf(left)} first onPress={(one) => pickUp(left, one)} />
          ) : null}
        </View>
        <Button
          variant="ghost"
          haptic={false}
          label="Need help now"
          onPress={() => { const to = placeOf(HELP_DOOR); if (to) enter(to, null); }}
          testID="meditate-help"
        />
      </View>
    </View>
  );
  const doors = (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={[styles.question, { color: colors.text }]}>Or open a door</Text>
      <DoorTiles places={DOOR_PLACES} width={doorsWide} columns={large ? 2 : 3} seconds={homeSeconds} come={come} onEnter={enter} ajar={doorAjar(hour)} />
    </View>
  );

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <Animated.View style={[StyleSheet.absoluteFill, stageStyle]}>
        <PlaceStage layers={layers} entered={inside} seconds={seconds} calm={calm} breath={breath} words={words} still={reducedMotion} onWhole={onWhole} width={width} height={height} middle={middle} />
      </Animated.View>

      <Animated.View
        pointerEvents={covered ? 'none' : 'auto'}
        accessibilityElementsHidden={covered}
        importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
        style={[styles.fill, homeStyle, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}
      >
        <ScreenHeader
          title="Meditate"
          spansPages={panes !== null}
          onBack={leavePage}
          right={(
            <PressScale accessibilityRole="button" accessibilityLabel="Find a meditation" onPress={() => setFinding(true)} style={styles.icon} testID="meditate-find">
              <MagnifyingGlassIcon size={IconSize['2xl']} color={colors.text} weight={IconWeight.base} />
            </PressScale>
          )}
        />
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + Spacing['12'] }}>
          {panes ? <FacingPanes panes={panes} divider={false} first={skies} second={doors} /> : <View style={[styles.single, { width: single }]}>{skies}{doors}</View>}
        </ScrollView>
      </Animated.View>

      {place && chosen && !inside ? (
        <>
          <View style={[styles.panel, lane, { top: wordsTop }]}>
            <PlacePanel
              place={place}
              chosen={chosen}
              onChoose={(one) => { steps.current++; setChosen(one); }}
              onOptions={() => { steps.current++; setOptions(chosen); }}
              onBegin={(one) => { void begin(one); }}
              padBottom={insets.bottom}
            />
          </View>
          <View style={[styles.back, { top: insets.top + Spacing['1'], left: insets.left + Spacing['3'] }]}>
            <PressScale accessibilityRole="button" accessibilityLabel="Back to all of them" onPress={goHome} style={styles.icon} testID="meditate-back">
              <CaretLeftIcon size={IconSize['2xl']} color={colors.text} weight={IconWeight.base} />
            </PressScale>
          </View>
        </>
      ) : null}

      {inside ? (
        <MeditationSession
          calm={calm}
          seconds={seconds}
          breath={breath}
          lane={lane}
          insetTop={insets.top}
          insetBottom={insets.bottom}
          onLeave={(heard) => (findMeditation(asked) ? leavePage() : leaveSession(heard))}
          onWrite={devotionalId && dayNumber ? () => router.dismissTo({ pathname: '/(tabs)/(today)/journal', params: { devotionalId, dayNumber } }) : undefined}
        />
      ) : null}

      {finding ? (
        <View style={[StyleSheet.absoluteFill, { paddingTop: insets.top, backgroundColor: colors.background }]}>
          <MeditationFinder onClose={() => setFinding(false)} onChoose={(one) => enter(homeOf(one), null, one)} />
        </View>
      ) : null}

      <MeditationSheet meditation={options} onClose={() => setOptions(null)} onBegin={(one) => { if (here.current) void begin(one); }} />
    </View>
  );
}

/** Guided meditation. Not open to readers until its reviewed content is in. */
export default function Meditate() {
  if (!isQaToolsEnabled()) return <Redirect href="/" />;
  return <MeditateScreen />;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  icon: { width: Size.touch, height: Size.touch, alignItems: 'center', justifyContent: 'center' },
  single: { alignSelf: 'center' },
  group: { marginBottom: Gap.between },
  facing: { paddingLeft: Spacing['5'] },
  question: { ...Typography.displayLg, marginTop: Spacing['2'], marginBottom: Spacing['4'] },
  low: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing['2'], marginTop: Spacing['2'] },
  again: { flex: 1 },
  panel: { position: 'absolute', bottom: 0 },
  back: { position: 'absolute' },
});
