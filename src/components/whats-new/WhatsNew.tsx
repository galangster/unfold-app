import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DaysOfLight } from '@/components/light/DaysOfLight';
import { VerseLights, type VerseSight, type WordsArea } from '@/components/light/VerseLights';
import { Lamp } from '@/components/navigation/Lamp';
import { AppearsWhen } from '@/components/onboarding/AppearsWhen';
import { DARK_SIGHT, FIRST_RUN_SIGHTS, WELCOME_SIGHT } from '@/components/onboarding/first-run-sights';
import { TourDots } from '@/components/onboarding/Tour';
import { Button } from '@/components/ui/Button';
import { Narrative } from '@/constants/animations';
import { Layer, Measure, Page, Size, Spacing } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { useScreenReaderEnabled } from '@/hooks/useScreenReaderEnabled';
import { useSideRail } from '@/hooks/useSideRail';
import { adaptiveFloatLane } from '@/lib/adaptive-layout';
import { ringOutFirstRun, soundPage } from '@/lib/first-run-sound';
import { Touch } from '@/lib/haptics';
import { LAMP_RISE } from '@/lib/lamp';
import { useUnfoldStore } from '@/lib/store';
import { resolveCompanionDisplayName } from '@/lib/support-clarity';
import { useTheme } from '@/lib/theme';
import { VISIBLE_TAB_GROUPS, VISIBLE_TAB_TITLES } from '@/lib/visible-tabs';
import { allDaysRead, byName, cameWithYou, nextChapter, settleWelcome, WELCOME_CHAPTERS } from '@/lib/whats-new';
import { ChapterWords } from './ChapterWords';
import { companionNeeds, CompanionScene } from './CompanionScene';
import { GoesOut } from './GoesOut';
import { JournalScene } from './JournalScene';
import { SeriesScene } from './SeriesScene';
import { SkyScene } from './SkyScene';
import { TodayScene } from './TodayScene';
import { VerseScene } from './VerseScene';
import { useSceneSound, type SceneArea, type SceneWords } from './scene';
import { useVeil } from './useVeil';

/** Before the chapters, one of them by its place in the list, or after them. */
type Stage = 'opening' | 'lamp' | 'end' | number;

/** How long the one light takes down to the lamp, and to go out under it (ms). */
const FALLS = 2600;
/** How long the field takes to open at the end (ms). */
const OPENS = 5200;
const START = WELCOME_CHAPTERS.length ? `Start with ${VISIBLE_TAB_TITLES[WELCOME_CHAPTERS[0].place]}` : 'Next';
const nowhere = () => {};

/**
 * The welcome to the new Unfold. Every day the reader has read stands round one
 * light. It goes down to become the lamp, and the lamp leads through the app:
 * each place opens a chapter about itself, with something to touch. In the end
 * the light opens into the whole field.
 */
export function WhatsNew() {
  const router = useRouter();
  const goBack = useGuardedBack();
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  /** Open, the lamp is all a screen reader can reach, so there it waits to be asked. */
  const isSpoken = useScreenReaderEnabled();
  const insets = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  const layout = useAdaptiveLayout();
  const hasLamp = useSideRail() === null;
  const isSetUp = useUnfoldStore((state) => state.user?.hasCompletedOnboarding) === true;
  const name = useUnfoldStore((state) => resolveCompanionDisplayName(state.user?.companionName, state.companionName));
  const days = useUnfoldStore((state) => allDaysRead(state.devotionals));

  const [stage, setStage] = useState<Stage>('opening');
  /** A chapter can begin with something else. Its words go out before the chapter's own come. */
  const [beat, setBeat] = useState<'first' | 'between' | 'own'>('own');
  const [seen, setSeen] = useState<ReadonlySet<number>>(() => new Set());
  const [over, setOver] = useState<SceneWords | null>(null);
  const [arrived, setArrived] = useState<Stage | null>(null);
  const [words, setWords] = useState<WordsArea | null>(null);
  /** The scene keeps its size when something longer stands in the words' place, and while the next words are laid out. */
  const [wordsHeight, setWordsHeight] = useState<number>(Spacing['32']);
  const { through, stop, style: veil } = useVeil();

  // ── Where things stand ──
  const at = typeof stage === 'number' ? stage : -1;
  const lane = useMemo(() => adaptiveFloatLane(layout), [layout]);
  const column = useMemo(() => adaptiveFloatLane(layout, { margin: Page.gutter, maxWidth: Measure.card }), [layout]);
  const lampY = height - Math.max(insets.bottom, Spacing['2']) - LAMP_RISE;
  const foot = hasLamp ? height - lampY + Size.touch / 2 + Spacing['3'] : Math.max(insets.bottom, Spacing['4']);
  const top = insets.top + Size.action;
  const above = foot + Size.large + Spacing['6'];
  /** On an open folding phone the words have the second page, and the scene the first. */
  const paired = lane.left > width / 3;
  const area: SceneArea = useMemo(() => (paired
    ? { x: 0, y: top, width: lane.left, height: height - top - Math.max(insets.bottom, Spacing['6']) }
    : { x: 0, y: top, width, height: Math.max(Measure.caption, height - top - above - wordsHeight - Spacing['5']) }
  ), [above, height, insets.bottom, lane.left, paired, top, width, wordsHeight]);
  /** The same between the camera and the edge, for a scene that stands over the middle of the words. */
  const middle: SceneArea = useMemo(() => (paired ? area : { ...area, x: lane.left, width: lane.width }), [area, lane, paired]);
  /** The path goes down the middle of the window, and the words over it stand there too. */
  const overPath = useMemo(() => {
    const across = Math.min(Measure.card, width - 2 * (Math.max(insets.left, insets.right) + Page.gutter / 2));
    return { left: (width - across) / 2, width: across };
  }, [insets.left, insets.right, width]);
  /** Large text scrolls under this height, so the companion's choices keep their room. */
  const tallest = WELCOME_CHAPTERS[at]?.place === '(ask)' && !paired
    ? Math.max(Size.large, Math.min(height * 0.36, height - top - above - Spacing['5'] - companionNeeds(lane.width, fontScale)))
    : height * 0.36;
  const lampSight: VerseSight = useMemo(
    () => ({ ...WELCOME_SIGHT, turn: WELCOME_SIGHT.turn + 1, x: (lane.left + lane.width / 2) / width, y: lampY / height }),
    [height, lampY, lane, width],
  );

  // ── From one to the next ──
  const open = useCallback((next: Stage) => {
    setOver(null);
    setWords(null);
    setStage(next);
    setBeat(typeof next === 'number' && WELCOME_CHAPTERS[next].first ? 'first' : 'own');
    if (typeof next === 'number') setSeen((was) => new Set(was).add(next));
  }, []);
  const go = useCallback((next: Stage) => through(() => open(next)), [open, through]);
  const next = useCallback(() => {
    Touch.tap();
    if (stage === 'opening' && hasLamp) {
      open('lamp');
      return;
    }
    if (beat !== 'own') {
      setBeat('between');
      return;
    }
    go(nextChapter(at, seen, WELCOME_CHAPTERS.length) ?? 'end');
  }, [at, beat, go, hasLamp, open, seen, stage]);

  useEffect(() => {
    if (beat !== 'between') return;
    const out = setTimeout(() => setBeat('own'), reducedMotion ? 0 : Narrative.settle);
    return () => clearTimeout(out);
  }, [beat, reducedMotion]);

  const leave = useCallback((how: 'seen' | 'dismissed', toToday: boolean) => {
    settleWelcome(how);
    ringOutFirstRun();
    // It can be opened by a link before setup.
    if (!isSetUp) router.replace('/onboarding');
    else if (toToday) router.dismissTo('/(tabs)/(today)');
    else goBack();
  }, [goBack, isSetUp, router]);
  const close = useCallback(() => {
    Touch.tap();
    leave(stage === 'opening' ? 'dismissed' : 'seen', false);
  }, [leave, stage]);
  useEffect(() => {
    const pressed = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    return () => pressed.remove();
  }, [close]);

  // ── The lamp ──
  const [handed, setHanded] = useState(false);
  useEffect(() => {
    if (stage !== 'lamp' || handed) return;
    const there = setTimeout(() => setHanded(true), reducedMotion ? 0 : FALLS);
    return () => clearTimeout(there);
  }, [handed, reducedMotion, stage]);
  const items = useMemo(() => VISIBLE_TAB_GROUPS.map((place) => {
    const chapter = WELCOME_CHAPTERS.findIndex((one) => one.place === place);
    const label = VISIBLE_TAB_TITLES[place];
    return {
      key: place,
      label,
      accessibilityLabel: `What’s new in ${label}`,
      testID: `whats-new-${label.toLowerCase()}`,
      lit: chapter >= 0 && chapter === at,
      face: place === '(you)',
      // A place with nothing new leads on to the next that has something.
      onPress: () => {
        // Whatever Next was about to bring gives way to what is chosen here.
        stop();
        if (chapter < 0 || chapter !== at) open(chapter >= 0 ? chapter : nextChapter(at, seen, WELCOME_CHAPTERS.length) ?? 'end');
      },
    };
  }), [at, open, seen, stop]);
  // Folded shut on the lamp's own page there is no lamp to hold.
  useEffect(() => {
    if (stage === 'lamp' && !hasLamp) open(nextChapter(-1, seen, WELCOME_CHAPTERS.length) ?? 'end');
  }, [hasLamp, open, seen, stage]);

  const chapter = WELCOME_CHAPTERS[at];
  const first = beat === 'own' ? undefined : chapter?.first;
  const own = useMemo(() => (first ? { ...first, title: byName(first.title, name) } : chapter), [chapter, first, name]);
  const said = stage === 'lamp'
    ? { title: 'One light leads everywhere', gold: 'light', line: 'Hold it and slide to a place, or just tap one. Each has something new.' }
    : own;
  useEffect(() => {
    if (chapter && own) AccessibilityInfo.announceForAccessibility(`${VISIBLE_TAB_TITLES[chapter.place]}. ${own.title}`);
  }, [chapter, own]);
  const isLast = at >= 0 && nextChapter(at, seen, WELCOME_CHAPTERS.length) === null;
  const inSky = chapter?.place === '(study)' || stage === 'lamp';
  const quiet = useMemo(() => (words ? [words] : []), [words]);

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]} testID="whats-new">
      {stage === 'opening' || stage === 'lamp' ? (
        <Opening days={days} falls={stage === 'lamp'} handed={handed} lampSight={lampSight} words={quiet} />
      ) : null}
      {stage === 'opening' || (stage === 'lamp' && !handed) ? (
        <Bookend
          gone={stage === 'lamp'}
          title="Unfold is new"
          gold="new"
          line={cameWithYou(days)}
          main="See what’s new"
          onMain={next}
          second="Not now"
          onSecond={close}
          left={column.left}
          width={column.width}
          tallest={height * 0.4}
          onPlace={setWords}
        />
      ) : null}

      {chapter?.place === '(today)' ? <TodayScene area={area} onSay={setOver} /> : null}
      {chapter?.place === '(study)' ? <SeriesScene foot={above + Spacing['4']} /> : null}
      {chapter?.place === '(bible)' ? <VerseScene area={middle} words={quiet} onSay={setOver} /> : null}
      {chapter?.place === '(ask)' ? <CompanionScene area={middle} beat={beat === 'own' ? 'ask' : 'shape'} onSay={setOver} /> : null}
      {chapter?.place === '(journal)' ? <JournalScene area={middle} onSay={setOver} /> : null}
      {chapter?.place === '(you)' ? <SkyScene area={area} onSay={setOver} /> : null}

      {said ? (
        <View pointerEvents="box-none" style={[styles.words, chapter?.place === '(study)' ? overPath : { left: column.left, width: column.width }, inSky ? { top: top + Spacing['2'] } : { bottom: above }, stage === 'lamp' && styles.overLamp]}>
          <GoesOut key={`${stage} ${beat === 'own'}`} gone={beat === 'between'}>
            <ChapterWords title={said.title} gold={said.gold} line={said.line} over={over} tallest={tallest} onPlace={setWords} onTall={(tall) => setWordsHeight((was) => (chapter?.first && beat === 'own' ? Math.max(was, tall) : tall))} onArrive={() => setArrived(stage)} />
          </GoesOut>
        </View>
      ) : null}
      {said ? (
        <View pointerEvents="box-none" style={[styles.next, { left: column.left, width: column.width, bottom: foot }]}>
          <AppearsWhen key={String(stage)} ready={arrived === stage && (stage !== 'lamp' || handed)} after={Narrative.reveal}>
            <Button variant="soft" size="lg" haptic={false} label={stage === 'lamp' ? START : isLast && beat === 'own' ? 'Finish' : 'Next'} onPress={next} />
          </AppearsWhen>
        </View>
      ) : null}

      {stage === 'end' ? (
        <Ending
          first={hasLamp ? lampSight : { ...DARK_SIGHT, x: lampSight.x }}
          words={quiet}
          left={column.left}
          width={column.width}
          tallest={height * 0.4}
          onPlace={setWords}
          onDone={() => { Touch.amen(); leave('seen', true); }}
        />
      ) : null}

      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }, veil]} />

      {said ? (
        <View pointerEvents="box-none" style={[styles.header, { top: insets.top, left: insets.left + Page.gutter, right: insets.right + Spacing['2'] }]}>
          {at >= 0 ? <TourDots at={seen.size - 1} count={WELCOME_CHAPTERS.length} /> : <View />}
          <Button variant="ghost" quiet size="md" haptic={false} label="Close" onPress={close} />
        </View>
      ) : null}
      {hasLamp && stage !== 'opening' && stage !== 'end' ? (
        <Lamp items={items} lane={lane} quiet={false} gone={stage === 'lamp' && !handed} opens={stage === 'lamp' && handed && arrived === 'lamp' && !isSpoken} onRect={nowhere} />
      ) : null}
    </View>
  );
}

/** Every day they have read round one light, which then goes down to where the lamp is. */
function Opening({ days, falls, handed, lampSight, words }: { days: number; falls: boolean; handed: boolean; lampSight: VerseSight; words: readonly WordsArea[] }) {
  const { width, height } = useWindowDimensions();
  useEffect(() => { soundPage(falls ? 'leaving' : 'welcome'); }, [falls]);
  // However it is left, the next sound finds the phone free.
  useEffect(() => ringOutFirstRun, []);
  useEffect(() => { if (handed) ringOutFirstRun(); }, [handed]);
  const x = lampSight.x ?? 0.5;
  const size = Math.min(width - 2 * Page.gutter, height * 0.44, Measure.panel);
  return (
    <>
      <VerseLights
        page={handed ? 'handed' : falls ? 'lamp' : 'opening'}
        sight={handed ? { ...lampSight, one: 0, field: 0 } : falls ? lampSight : { ...WELCOME_SIGHT, x }}
        first={{ ...DARK_SIGHT, x }}
        lasts={handed ? Narrative.sweep : FALLS}
        words={words}
        rests={handed}
      />
      <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.days, { left: width * x - size / 2, top: height * WELCOME_SIGHT.y - size / 2 }]}>
        <GoesOut gone={falls}>
          <DaysOfLight days={days} size={size} sun={false} />
        </GoesOut>
      </Animated.View>
    </>
  );
}

/** The light opens into the whole field, and the way into the app. */
function Ending({ first, words, left, width, tallest, onPlace, onDone }: {
  first: VerseSight;
  words: readonly WordsArea[];
  left: number;
  width: number;
  tallest: number;
  onPlace: (area: WordsArea) => void;
  onDone: () => void;
}) {
  useSceneSound('purchaseConfirmation');
  return (
    <>
      <VerseLights page="whats-new-end" sight={{ ...FIRST_RUN_SIGHTS.purchaseConfirmation.sight, x: first.x }} first={first} lasts={OPENS} words={words} />
      <Bookend
        title="It’s all yours"
        gold="yours"
        line="You can see this again in Settings, under Support."
        main="Open Today"
        onMain={onDone}
        left={left}
        width={width}
        tallest={tallest}
        onPlace={onPlace}
      />
    </>
  );
}

/** The first page and the last: words low on the page, and the way on under them. */
function Bookend({ gone = false, title, gold, line, main, onMain, second, onSecond, left, width, tallest, onPlace }: {
  /** The next stage has begun, and it goes out where it stands. */
  gone?: boolean;
  title: string;
  gold: string;
  line: string;
  main: string;
  onMain: () => void;
  second?: string;
  onSecond?: () => void;
  left: number;
  width: number;
  tallest: number;
  onPlace: (area: WordsArea) => void;
}) {
  const insets = useSafeAreaInsets();
  const [arrived, setArrived] = useState(false);
  const pressed = useRef(false);
  const once = (press: () => void) => () => {
    if (pressed.current) return;
    pressed.current = true;
    press();
  };
  return (
    <GoesOut gone={gone} style={[styles.words, styles.bookend, { left, width, bottom: Math.max(insets.bottom, Spacing['4']) }]}>
      <ChapterWords title={title} gold={gold} line={line} tallest={tallest} onPlace={onPlace} onArrive={() => setArrived(true)} />
      <AppearsWhen ready={arrived} after={Narrative.reveal} style={styles.actions}>
        <Button lit size="lg" fullWidth haptic={false} label={main} onPress={once(onMain)} />
        {second && onSecond ? <Button variant="ghost" quiet fullWidth haptic={false} label={second} onPress={once(onSecond)} /> : null}
      </AppearsWhen>
    </GoesOut>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { position: 'absolute', height: Size.action, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  words: { position: 'absolute' },
  /** The lamp lays its veil over the page, and these stay clear of it. */
  overLamp: { zIndex: Layer.above },
  next: { position: 'absolute', alignItems: 'center' },
  days: { position: 'absolute' },
  bookend: { gap: Spacing['8'] },
  actions: { alignSelf: 'center', width: '100%', maxWidth: Measure.action, gap: Spacing['2'] },
});
