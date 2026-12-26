import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, Keyboard, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PathLand } from '@/components/light/PathLand';
import { giveLasts, usePathLand } from '@/components/light/usePathLand';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { DEVOTIONAL_TYPES } from '@/constants/devotional-types';
import { getFeeling, sayFeeling } from '@/constants/feelings';
import { Measure, Page, Size, Spacing } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useChapteredSeriesSwitch } from '@/hooks/useChapteredSeriesEnabled';
import { useFrozenWhile } from '@/hooks/useFrozenWhile';
import { generateDiagnosticQuestions } from '@/lib/devotional-service';
import { doorAt } from '@/lib/doors/catalog';
import { captureSyncSession, isSyncSessionCurrent } from '@/lib/sync-session-fence';
import { Touch } from '@/lib/haptics';
import { canSaveLifeContext, hasLifeContextAnswer } from '@/lib/life-context';
import { logger } from '@/lib/logger';
import { requestNewSeries } from '@/lib/new-series';
import { dayAtY, goalsFor, lampStart, landFor, lengthAt, lengthSpots, pathWord, WORD_SETS, wordAt, wordSpots, type PathPage } from '@/lib/path-land';
import { leavePath } from '@/lib/path-handover';
import { pathSounds } from '@/lib/path-sounds';
import { seriesLengthOptions } from '@/lib/series-length-options';
import type { DevotionalLength } from '@/lib/series-length';
import { forgetReplacedSeriesUnlessPending } from '@/lib/series-replacement';
import { useUnfoldStore, type UserProfile } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { usePathPage } from './land-page';
import { PATH_FOOT, PathFoot } from './PathFoot';
import { AskPage, FarPage, Minutes, TellPage, WordPage, type AskedBack } from './PathPages';
import { StudySheet, type Study } from './StudySheet';

type Stop = 'word' | 'tell' | 'ask' | 'far';

/** How long the light waits for a question to ask back, from the moment it is given their words (ms). Later than this, they are not kept. */
const WAITS_FOR_QUESTION = 5200;
/** Under Reduce Motion there is nothing to watch meanwhile. */
const WAITS_STILL = 2600;

/**
 * A new series, from the first question to the moment it is being written: one
 * place, one light. They carry it to a word and the land becomes that word's;
 * it takes in what they write; it walks as far as they want to go. The screen
 * that waits for the series goes on in the same land (`leavePath`).
 */
export function NewSeries() {
  const router = useRouter();
  /** `feeling`: a word just picked on the feelings page. `again`: the answers just given, to be changed. `door`: the one they came in through. */
  const { feeling, again, door } = useLocalSearchParams<{ feeling?: string; again?: string; door?: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { reducedMotion } = useAccessibleAnimation();
  const session = useRef(captureSyncSession());

  const [before] = useState(() => (again ? useUnfoldStore.getState().user : null));
  // What stands behind the door is chosen already, so they come in at the next question.
  const [through] = useState(() => doorAt(door));
  const [stop, setStop] = useState<Stop>(through ? 'tell' : 'word');
  // A word or a study, never both: an idea from Today is kept as a theme with the ordinary kind of series.
  const [studied] = useState<Study | undefined>(() => (through?.type ? { type: through.type, subject: through.subject } : before?.selectedType && before.selectedType !== 'personal' ? { type: before.selectedType, subject: before.selectedStudySubject } : undefined));
  const [theme, setTheme] = useState(through ? through.theme : studied ? undefined : before?.selectedTheme);
  const [set, setSet] = useState(() => Math.max(0, WORD_SETS.findIndex((words) => words.some((word) => word.id === theme))));
  const [study, setStudy] = useState(studied);
  const [studying, setStudying] = useState(false);
  const [situation, setSituation] = useState(() => {
    const picked = getFeeling(feeling);
    return useUnfoldStore.getState().newSeriesLifeDraft ?? (picked ? sayFeeling(picked) : before?.currentSituation ?? '');
  });
  const [giving, setGiving] = useState(false);
  const [asked, setAsked] = useState<AskedBack | null>(null);
  /** What they had written when it was asked. */
  const askedAbout = useRef('');
  const [answer, setAnswer] = useState('');
  // A long series is asked for anew each time, but one that is only being changed stays as long as it was.
  const [wanted, setWanted] = useState<DevotionalLength>(() => {
    const last = useUnfoldStore.getState().user?.devotionalLength ?? 7;
    return !before && last > 14 ? 14 : last;
  });
  const [minutes, setMinutes] = useState<UserProfile['readingDuration']>(() => useUnfoldStore.getState().user?.readingDuration ?? 15);
  const [going, setGoing] = useState(false);

  // The lengths stay as they are while they are being chosen from, even if the switch is read again.
  const chaptered = useChapteredSeriesSwitch();
  const lengths = useFrozenWhile(stop === 'far' && chaptered.settled, seriesLengthOptions(chaptered.enabled));
  // Thirty days and four weeks stand in for each other.
  const days = lengths.some(({ value }) => value === wanted) ? wanted : lengths[lengths.length - 1].value;

  // ── The land ──
  // Large text lifts the buttons, and the words beside the path stand over them.
  const [wordFoot, setWordFoot] = useState(0);
  const foot = Math.max(insets.bottom + PATH_FOOT, stop === 'word' ? wordFoot : 0);
  const page = usePathPage();
  const words = WORD_SETS[set];
  const spots = useMemo(() => wordSpots(page, words.length, foot), [foot, page, words.length]);
  const lengthValues = useMemo(() => lengths.map((option) => option.value), [lengths]);
  const ends = useMemo(() => lengthSpots(page, lengthValues), [lengthValues, page]);
  // A word the light only passes doesn't change the land.
  const [reached, setReached] = useState({ theme, type: study?.type });
  useEffect(() => {
    if (reached.theme === theme && reached.type === study?.type) return;
    const timer = setTimeout(() => {
      const to = { theme, type: study?.type };
      setReached(to);
      if (to.theme || to.type) pathSounds.land(landFor(to));
    }, LINGERS);
    return () => clearTimeout(timer);
  }, [reached, study?.type, theme]);
  const land = useMemo(() => landFor(reached), [reached]);
  const at = words.findIndex((word) => word.id === theme);
  const start = useMemo(() => lampStart(page, foot), [foot, page]);
  const lamp = spots[at]?.light ?? start;
  const written = useMemo(() => situation.trim().split(/\s+/).filter(Boolean).length, [situation]);
  const stage = going ? 'wait' : stop === 'word' ? 'word' : stop === 'far' ? 'far' : 'tell';
  const goals = useMemo(() => goalsFor({ stage, land, days, lamp, written }), [days, lamp, land, stage, written]);
  const scene = usePathLand({ page, goals, days, walks: going });

  /** The account the reader began with is still the one in the app. */
  const owns = useCallback(() => isSyncSessionCurrent(session.current), []);

  useEffect(() => {
    pathSounds.hold();
    return () => pathSounds.letGo();
  }, []);
  // Once the page before has gone, so a recording it held has let go of the sound.
  useEffect(() => pathSounds.follow(FULLER[stop]), [stop]);

  // ── Choosing ──
  const { ring } = scene;
  const choose = useCallback((index: number) => {
    const word = words[index];
    if (!word || word.id === theme) return;
    Touch.select();
    setTheme(word.id);
    setStudy(undefined);
    ring(spots[index].light.x, spots[index].light.y);
    pathSounds.step(index);
  }, [ring, spots, theme, words]);

  const reach = useCallback((value: number) => {
    const next = lengths.find((option) => option.value === value)?.value;
    if (!next || next === days) return;
    Touch.notch(lengthValues.indexOf(next) / Math.max(1, lengthValues.length - 1));
    setWanted(next);
    pathSounds.step(lengthValues.indexOf(next));
  }, [days, lengthValues, lengths]);

  // ── Carrying the light ──
  const last = useSharedValue(-1);
  const { carry, letGo } = scene;
  const longest = lengthValues[lengthValues.length - 1];
  const choices = !going && (stop === 'word' || stop === 'far');
  const carrying = useMemo(() => {
    const choosing = stop === 'word';
    const follow = (x: number, y: number) => {
      'worklet';
      if (choosing) {
        // Over the finger, where it can be seen, and never up into the sky.
        const up = Math.max(page.horizon + 12, y - LIFTED);
        carry({ x, y: up });
        const near = wordAt(spots, x, up);
        if (near >= 0 && near !== last.value) runOnJS(choose)(near);
        if (near >= 0) last.value = near;
      } else {
        const day = dayAtY(page, y - LIFTED / 2, longest);
        carry({ day });
        const nearest = lengthAt(page, lengthValues, y - LIFTED / 2);
        if (nearest !== last.value) runOnJS(reach)(nearest);
        last.value = nearest;
      }
    };
    const pan = Gesture.Pan()
      .enabled(choices)
      .maxPointers(1)
      .minDistance(6)
      .onStart(({ x, y }) => { last.value = -1; follow(x, y + page.horizon); })
      .onUpdate(({ x, y }) => follow(x, y + page.horizon))
      .onFinalize(() => letGo());
    const tap = Gesture.Tap()
      .enabled(choices)
      .onEnd(({ x, y }) => {
        last.value = -1;
        if (!choosing) runOnJS(reach)(lengthAt(page, lengthValues, y + page.horizon));
        else {
          const near = wordAt(spots, x, y + page.horizon);
          if (near >= 0) runOnJS(choose)(near);
        }
      });
    return Gesture.Race(pan, tap);
  }, [carry, choices, choose, last, lengthValues, letGo, longest, page, reach, spots, stop]);

  // ── From page to page ──
  const goTo = useCallback((next: Stop) => {
    setGiving(false);
    setStop(next);
  }, []);

  /** What waits while their words go into the light. */
  const pending = useRef<{ timers: ReturnType<typeof setTimeout>[]; cancelled: boolean } | null>(null);
  const settle = useCallback(() => {
    if (!pending.current) return;
    pending.current.cancelled = true;
    pending.current.timers.forEach(clearTimeout);
    pending.current = null;
  }, []);
  useEffect(() => settle, [settle]);

  const tell = (area: { y: number; height: number }) => {
    if (!owns()) return;
    Keyboard.dismiss();
    const said = situation.trim();
    if (!said) {
      Touch.press();
      useUnfoldStore.getState().setNewSeriesLifeDraft(null);
      setAsked(null);
      goTo('far');
      return;
    }
    // Read again and left as it was: the same question, with its answer.
    const about = JSON.stringify([said, theme, study]);
    if (asked && about === askedAbout.current) {
      Touch.press();
      goTo('ask');
      return;
    }
    settle();
    const places = placesOf(written, page, area);
    setGiving(true);
    scene.give(places);
    Touch.lit();
    pathSounds.give();
    AccessibilityInfo.announceForAccessibility('Taking in what you wrote');
    const mine = { timers: [] as ReturnType<typeof setTimeout>[], cancelled: false };
    pending.current = mine;
    let question: AskedBack | null = null;
    let seen = false;
    const go = () => {
      if (mine.cancelled) return;
      settle();
      if (question) {
        setAsked(question);
        setAnswer('');
      }
      // An answer that was given stays, with its question, when no other one comes.
      const asks = question !== null || (asked !== null && answer.trim() !== '');
      if (asks) askedAbout.current = about;
      else setAsked(null);
      goTo(asks ? 'ask' : 'far');
    };
    // Their words are all in the light, so whatever has come back can be asked.
    mine.timers.push(setTimeout(() => { seen = true; if (question) go(); }, reducedMotion ? 0 : giveLasts(places.length)));
    mine.timers.push(setTimeout(go, reducedMotion ? WAITS_STILL : WAITS_FOR_QUESTION));
    const { user } = useUnfoldStore.getState();
    generateDiagnosticQuestions({
      aboutMe: user?.aboutMe,
      currentSituation: said,
      growthGoals: user?.growthGoals,
      obstacles: user?.obstacles,
      relationshipWithGod: user?.relationshipWithGod,
      selectedThemes: theme ? [theme] : [],
      selectedType: study?.type,
    }, session.current).then((result) => {
      if (mine.cancelled || !owns()) return;
      question = result?.questions[0] ?? null;
      if (seen && question) go();
    }).catch((error) => logger.warn('[new-series] no question to ask back', error));
  };

  // Two quick taps come before the page knows of the first.
  const asking = useRef(false);
  const write = async () => {
    if (asking.current || !owns()) return;
    asking.current = true;
    Touch.opens();
    pathSounds.write();
    setGoing(true);
    const said = answer.trim();
    const kept = await requestNewSeries({
      theme: study ? undefined : theme,
      type: study?.type,
      subject: study?.subject,
      situation,
      answered: asked && said ? { question: asked.question, answer: said } : undefined,
      days,
      minutes,
    }).catch((error) => {
      logger.warn('[new-series] answers were not kept', error);
      return false;
    });
    if (!owns()) return;
    if (!kept) {
      asking.current = false;
      setGoing(false);
      return;
    }
    leavePath(scene.now.value);
    router.replace('/generating');
  };

  const back = useCallback(() => {
    if (going) return;
    Keyboard.dismiss();
    settle();
    if (giving) setGiving(false);
    else if (stop === 'far') goTo(asked ? 'ask' : 'tell');
    else if (stop === 'ask') goTo('tell');
    else if (stop === 'tell' && through) {
      if (owns()) forgetReplacedSeriesUnlessPending();
      router.replace({ pathname: '/doors', params: { from: through.place } });
    } else if (stop === 'tell') goTo('word');
    else {
      // Leaving before a new series is asked for keeps the current one.
      if (owns()) forgetReplacedSeriesUnlessPending();
      router.dismissTo('/(tabs)/(today)');
    }
  }, [asked, giving, goTo, going, owns, router, settle, stop, through]);
  useEffect(() => {
    const pressed = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => pressed.remove();
  }, [back]);

  const heading = stop === 'word' ? 'Where shall we walk?' : stop === 'tell' ? 'What’s going on?' : stop === 'ask' ? asked?.question ?? '' : 'How far shall we walk?';
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else AccessibilityInfo.announceForAccessibility(heading);
  }, [heading]);

  // ── What stands at the foot ──
  const field = useRef<{ y: number; height: number }>({ y: height * 0.26, height: Spacing[10] });
  const hasWritten = hasLifeContextAnswer(situation);
  const main = stop === 'word'
    ? { label: pathWord(theme)?.walk ?? (study ? studyLabel(study) : 'Just guide me'), press: () => { Touch.press(); goTo('tell'); } }
    : stop === 'tell'
      ? { label: hasWritten ? 'Continue' : 'Skip for now', press: () => tell(field.current) }
      : stop === 'ask'
        ? { label: answer.trim() ? 'Continue' : 'Skip for now', press: () => { Touch.press(); Keyboard.dismiss(); goTo('far'); } }
        : { label: 'Write my series', press: write };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]} testID="new-series">
      <PathLand page={page} seconds={scene.seconds} uniforms={scene.uniforms} />
      <GestureDetector gesture={carrying}>
        <View accessible={false} style={[styles.land, { top: page.horizon, bottom: foot }]} />
      </GestureDetector>

      <View pointerEvents="box-none" style={[styles.page, { top: insets.top }]}>
        {going ? <View style={styles.header} /> : <ScreenHeader onBack={back} />}
        {going ? null : stop === 'word' ? (
          <WordPage key="word" heading={heading} words={words} spots={spots} chosen={theme ?? null} onChoose={choose} width={width} top={insets.top + Size.action} />
        ) : stop === 'tell' ? (
          <TellPage
            key="tell"
            heading={heading}
            value={situation}
            giving={giving}
            foot={foot}
            onArea={(area) => { field.current = { y: insets.top + Size.action + area.y, height: area.height }; }}
            onChange={(text) => {
              if (!owns()) return;
              setSituation(text);
              // Unsent writing outlives a closed app until it is sent or skipped.
              useUnfoldStore.getState().setNewSeriesLifeDraft(text || null);
            }}
          />
        ) : stop === 'ask' && asked ? (
          <AskPage key="ask" asked={asked} value={answer} onChange={setAnswer} foot={foot} />
        ) : (
          <FarPage
            key="far"
            heading={heading}
            options={lengths}
            spots={ends}
            days={days}
            minutes={minutes}
            now={scene.now}
            onChoose={reach}
            width={width}
            top={insets.top + Size.action}
            sky={page.horizon - insets.top - Size.action}
          />
        )}
      </View>

      {going ? null : (
        <PathFoot
          label={main.label}
          onHeight={stop === 'word' ? setWordFoot : undefined}
          onPress={main.press}
          disabled={stop === 'tell' && !canSaveLifeContext(situation)}
          away={giving}
          over={stop === 'far' ? <Minutes minutes={minutes} onChange={setMinutes} /> : null}
          under={stop === 'word' ? (
            <>
              {/* Two at most: a third would wrap on most phones and lift the button over the nearest word. */}
              <Button variant="ghost" quiet label="More words" onPress={() => { setTheme(undefined); setSet((set + 1) % WORD_SETS.length); }} />
              {study && !theme
                ? <Button variant="ghost" quiet label="Just guide me" onPress={() => { setStudy(undefined); goTo('tell'); }} />
                : <Button variant="ghost" quiet label="Study the Bible" accessibilityHint="Choose a book, a person or a psalm to study" onPress={() => setStudying(true)} />}
            </>
          ) : null}
        />
      )}
      {studying && (
        <StudySheet
          visible
          onClose={() => setStudying(false)}
          onChoose={(chosen) => {
            setStudying(false);
            setStudy(chosen);
            setTheme(undefined);
            goTo('tell');
          }}
        />
      )}
    </View>
  );
}

/** How long the light stays at a word before the land becomes that word's (ms). */
const LINGERS = 220;
/** What the button says for a study: "Study Ruth", or the kind it is. */
const studyLabel = ({ type, subject }: Study) => (subject ? `Study ${subject}` : DEVOTIONAL_TYPES.find(({ id }) => id === type)?.name ?? 'Continue');
/** How far over a finger the light is held. */
const LIFTED = 30;
/** How much of the chord is there on each page. */
const FULLER: Record<Stop, number> = { word: 0.2, tell: 0.34, ask: 0.4, far: 0.52 };

/** About where the words are that someone wrote, over as many lines as they take. Writing that is longer than the sky gives its light from there. */
function placesOf(count: number, page: PathPage, area: { y: number; height: number }): { x: number; y: number }[] {
  const column = Math.min(page.width, Measure.page) - 2 * Page.gutter;
  const lines = Math.max(1, Math.round(area.height / LINE));
  const across = Math.min(column, count * WORD_WIDTH);
  const each = Math.max(1, Math.ceil(count / lines));
  return Array.from({ length: count }, (_, index) => ({
    x: (page.width - column) / 2 + (((index % each) + 0.5) / each) * across,
    y: Math.min(area.y + (Math.floor(index / each) + 0.5) * LINE, page.horizon),
  }));
}
const LINE = 34;
const WORD_WIDTH = 58;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  land: { position: 'absolute', left: 0, right: 0 },
  page: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  header: { height: Size.action },
});
