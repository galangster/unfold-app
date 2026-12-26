import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, Keyboard, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter, useSegments, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { runOnJS, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';
import { ExclusiveOfferSheet } from '@/components/ExclusiveOfferSheet';
import { HandsPrayingIcon, PlusIcon } from '@/components/icons';
import { PrayerWallLight } from '@/components/light/PrayerWallLight';
import { useFlow } from '@/components/light/useFlow';
import { wallStays, wordsView } from '@/components/light/prayer-wall-view';
import { EmptyState } from '@/components/ui/EmptyState';
import { PressScale } from '@/components/ui/PressScale';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Delay } from '@/constants/animations';
import { Lamps } from '@/constants/light';
import { IconSize, IconWeight, Page, Size, Spacing } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { useCreationGate } from '@/hooks/useCreationGate';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { usePrayedOn } from '@/hooks/usePrayedOn';
import { useHiddenTabBar } from '@/hooks/useHiddenTabBar';
import { useAmbientPlayerScrollPadding } from '@/lib/ambient-sound-chrome';
import { Touch } from '@/lib/haptics';
import { rebaseJournalDraft } from '@/lib/journal-entry-merge';
import { isLockedNow } from '@/lib/journal-lock';
import { todayInJournal } from '@/lib/journal-today';
import { markPrayed, prayerDay } from '@/lib/prayed-today';
import { prayerSound, type PrayerSound } from '@/lib/prayer-sounds';
import { lampSeed, nearSill, passesWords, scrollTo, wallHeight, wallLayout, WIDE } from '@/lib/prayer-wall';
import { gatherPrayers, howAnswered, keepPlaces, nextPrayer, type Prayer } from '@/lib/prayers';
import { useUnfoldStore } from '@/lib/store';
import { captureSyncSession, isSyncSessionCurrent } from '@/lib/sync-session-fence';
import { resolveJournalRoute, type TabGroup } from '@/lib/tab-stack-routes';
import { useTheme } from '@/lib/theme';
import { dropJournalDraft, keepJournalDraft, type JournalDraft } from '@/lib/writing-drafts';
import { OnePrayer } from './OnePrayer';
import { PrayerWords } from './PrayerWords';
import { useWallLight } from './useWallLight';
import { RowTouches, RowWords, type Cell } from './WallRows';

/** The whole wall, one prayer, its answer coming, a line on how, or a new one. */
type Doing = 'wall' | 'one' | 'answering' | 'how' | 'new';

/** The page keeps this much free at its foot, over the lamp of the app. */
const FOOT = 150;

/** Nothing stands over a prayer or under it, the lamp of the app least of all. */
function AloneOnThePage() {
  useHiddenTabBar();
  return null;
}

/** Every prayer in the journal, as lamps in one wall. */
export function PrayersPage({ hostTab }: { hostTab?: TabGroup }) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const { colors } = useTheme();
  const measure = useCallback(({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    setSize((was) => (was?.width === layout.width && was.height === layout.height ? was : { width: layout.width, height: layout.height }));
  }, []);
  return (
    <View style={[styles.page, { backgroundColor: colors.background }]} onLayout={measure}>
      {size ? <Wall width={size.width} height={size.height} hostTab={hostTab} /> : null}
    </View>
  );
}

function Wall({ width, height, hostTab }: { width: number; height: number; hostTab?: TabGroup }) {
  const router = useRouter();
  const segments = useSegments();
  const navigation = useNavigation();
  const leavePage = useGuardedBack();
  const { prayer: askedFor } = useLocalSearchParams<{ prayer?: string }>();
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const insets = useSafeAreaInsets();
  const { fontScale } = useAdaptiveLayout();
  const now = useCalendarNow();
  const prayedToday = usePrayedOn(now);

  const entries = useUnfoldStore((s) => s.journalEntries);
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const currentDevotionalId = useUnfoldStore((s) => s.currentDevotionalId);
  const addJournalEntry = useUnfoldStore((s) => s.addJournalEntry);
  const addPrayerRequest = useUnfoldStore((s) => s.addPrayerRequest);
  const togglePrayerAnswered = useUnfoldStore((s) => s.togglePrayerAnswered);
  const setPrayerHow = useUnfoldStore((s) => s.setPrayerHow);

  // Words come before the subscription check, as on the writing page.
  const { policy, gate, showExclusiveOffer, dismissOffer, handleOfferVerifiedExit } = useCreationGate();
  const [syncSession] = useState(captureSyncSession);
  const mayWrite = useCallback(() => isSyncSessionCurrent(syncSession) && (policy === 'unknown' || gate()), [gate, policy, syncSession]);

  // ── The wall, each prayer in its place for as long as the page is open ──
  const gathered = useMemo(() => gatherPrayers(entries), [entries]);
  const [places, setPlaces] = useState<readonly string[]>(() => gathered.map(({ key }) => key));
  const [lit, setLit] = useState<string>();
  const kept = useMemo(() => keepPlaces(places, gathered.map(({ key }) => key), lit), [gathered, lit, places]);
  if (kept !== places) setPlaces(kept);
  const prayers = useMemo(() => {
    const byKey = new Map(gathered.map((prayer) => [prayer.key, prayer]));
    return kept.flatMap((key) => byKey.get(key) ?? []);
  }, [gathered, kept]);
  const place = useMemo(() => todayInJournal(devotionals, currentDevotionalId, now), [currentDevotionalId, devotionals, now]);
  const cells = useMemo<readonly Cell[]>(() => (place ? [...prayers, null] : prayers), [place, prayers]);

  const [doing, setDoing] = useState<Doing>(() => (prayers.some(({ key }) => key === askedFor) ? 'one' : 'wall'));
  /** Whose lamp was stood before last. */
  const [left, setLeft] = useState<string>();
  const returned = useCallback(() => setLeft(undefined), []);
  const [openKey, setOpenKey] = useState<string | null>(() => (doing === 'one' ? askedFor ?? null : null));
  /** Opened for one prayer from another page, so back leads there. */
  const [straightHere, setStraightHere] = useState(doing === 'one');
  const open = openKey === null ? undefined : prayers.find(({ key }) => key === openKey);
  const at = doing === 'new' ? prayers.length : open ? prayers.indexOf(open) : -1;
  const near = doing !== 'wall';
  /** How long the words wait for the wall to go by (ms). */
  const [after, setAfter] = useState<number>(Lamps.words);

  const top = insets.top + Size.action;
  // On a closed iPhone Duo the menu stands at the side, and everything here stands beside it.
  const { left: clearLeft, right: clearRight } = insets;
  const sides = useMemo(() => ({ left: clearLeft, right: clearRight }), [clearLeft, clearRight]);
  const line = (width - clearLeft - clearRight >= WIDE ? Type.block.title.lg : Type.block.title.subhead).lineHeight * Math.min(fontScale, TextCap.app);
  const layout = useMemo(() => wallLayout({ width, height, sides, top, lineHeight: line, gutter: Page.gutter }), [height, line, sides, top, width]);
  const foot = useAmbientPlayerScrollPadding(FOOT);
  const footNear = useAmbientPlayerScrollPadding(insets.bottom);

  const seconds = useFlow(reducedMotion);
  const [opensAt] = useState(() => ({ near: at < 0 ? null : at, answered: Boolean(open?.isAnswered) }));
  const { light, wake, goTo, turnTo, goBack, follow, raise, kindle, answer, pray } = useWallLight({ still: reducedMotion, ...opensAt });
  useEffect(wake, [wake]);
  useEffect(() => {
    light.lamps.value = cells.flatMap((prayer) => (prayer
      ? [prayer.isAnswered ? 0 : 1, prayer.isAnswered ? 1 : 0, prayedToday.includes(prayer.id) ? 1 : 0, lampSeed(prayer.id)]
      : [0, 0, 0, 1]));
  }, [cells, light, prayedToday]);
  // Another phone's prayer can come in while one is open.
  useEffect(() => { if (at >= 0) follow(at); }, [at, follow]);
  // The lamp opens into its window, or closes again, wherever that was decided: here or on another phone.
  const isAnswered = open?.isAnswered;
  useEffect(() => { if (isAnswered !== undefined) answer(isAnswered); }, [answer, isAnswered, openKey]);

  const soundRef = useRef<PrayerSound | null>(null);
  const sound = useCallback(() => (soundRef.current ??= prayerSound()), []);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const forget = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  // ── Scrolling: the light, the words and the touches all go by one number ──
  const scroller = useAnimatedRef<Animated.ScrollView>();
  const { scroll } = light;
  const onScroll = useAnimatedScrollHandler((event) => { scroll.value = event.contentOffset.y; });
  const rowHeight = layout.cell.height;
  const [first, setFirst] = useState(0);
  useAnimatedReaction(
    () => Math.max(0, Math.floor(scroll.value / rowHeight)),
    (row, was) => { if (row !== was) runOnJS(setFirst)(row); },
    [rowHeight],
  );
  const tall = wallHeight(cells.length, layout);
  // Cut once, so a row that stays in view isn't drawn again as the wall goes by.
  const allRows = useMemo(() => Array.from({ length: Math.ceil(cells.length / layout.columns) }, (_, row) => (
    { row, cells: cells.slice(row * layout.columns, (row + 1) * layout.columns) }
  )), [cells, layout.columns]);
  const rows = allRows.slice(Math.max(0, first - 1), Math.max(0, first - 1) + Math.ceil(height / rowHeight) + 2);
  const view = useDerivedValue(() => wordsView(layout, light));
  const wallWords = useAnimatedStyle(() => ({
    opacity: wallStays(light),
    transform: [{ translateX: view.value.x }, { translateY: view.value.y }, { scale: view.value.grown }],
  }));
  const wallTitle = useAnimatedStyle(() => ({ opacity: wallStays(light) }));
  const bringIntoView = useCallback((index: number) => {
    const y = scrollTo(index, scroll.value, cells.length, layout, foot);
    scroll.value = y;
    scroller.current?.scrollTo({ y, animated: false });
  }, [cells.length, foot, layout, scroll, scroller]);

  // ── A line that is being written. It is kept however the page is left, and each letter as it is typed ──
  const [words, setWords] = useState('');
  type Writing = Omit<JournalDraft, 'field'> & ({ field: `how:${string}`; id: string } | { field: 'prayer:wall' });
  const writing = useRef<Writing | null>(null);
  const write = useCallback((text: string) => {
    if (!mayWrite()) return;
    setWords(text);
    const line = writing.current;
    if (!line) return;
    line.text = text;
    if (text === line.base) dropJournalDraft(line);
    else keepJournalDraft({ devotionalId: line.devotionalId, dayNumber: line.dayNumber, field: line.field, base: line.base, text });
  }, [mayWrite]);
  /** Takes the line back. What was saved before stays as it was. */
  const letGo = useCallback(() => {
    const line = writing.current;
    writing.current = null;
    if (line && isSyncSessionCurrent(syncSession)) dropJournalDraft(line);
  }, [syncSession]);
  /** Saves it, and says which prayer is new. */
  const settle = useCallback((): string | undefined => {
    const line = writing.current;
    if (!line || !isSyncSessionCurrent(syncSession)) {
      letGo();
      return undefined;
    }
    const text = line.text.trim();
    const { devotionalId, dayNumber } = line;
    if (line.field !== 'prayer:wall') {
      // Its page as it is now: a sync may have given that a new id meanwhile.
      const page = useUnfoldStore.getState().journalEntries.find((entry) => (
        entry.devotionalId === devotionalId && entry.dayNumber === dayNumber && entry.prayerRequests?.some(({ id }) => id === line.id)
      ));
      // Without it the words wait in their draft, and the next launch gives them a place.
      if (!page) {
        writing.current = null;
        return undefined;
      }
      // Another phone may have added to the line in the meantime.
      const saved = page.prayerRequests?.find(({ id }) => id === line.id)?.how ?? '';
      const how = text === line.base ? saved : rebaseJournalDraft(line.base, saved, text);
      if (how !== saved) setPrayerHow(page.id, line.id, how);
      letGo();
      return undefined;
    }
    letGo();
    if (!text) return undefined;
    const entryId = addJournalEntry({ devotionalId, dayNumber, content: '' });
    const had = new Set(gatherPrayers(useUnfoldStore.getState().journalEntries).map(({ key }) => key));
    addPrayerRequest(entryId, text);
    return gatherPrayers(useUnfoldStore.getState().journalEntries).find(({ key }) => !had.has(key))?.key;
  }, [addJournalEntry, addPrayerRequest, letGo, setPrayerHow, syncSession]);
  const settleRef = useRef(settle);
  useEffect(() => { settleRef.current = settle; }, [settle]);
  useEffect(() => () => {
    forget();
    settleRef.current();
    soundRef.current?.leave();
  }, [forget]);

  // Another page, or the lock, can come over this one while it stays open below.
  useFocusEffect(useCallback(() => () => {
    forget();
    pray(false);
    soundRef.current?.leave();
    soundRef.current = null;
    setDoing((was) => (was === 'answering' ? 'one' : was));
  }, [forget, pray]));

  // ── What the reader does ──
  const stand = useCallback((key: string) => {
    const index = prayers.findIndex((prayer) => prayer.key === key);
    if (index < 0) return;
    Touch.opens();
    setOpenKey(key);
    setAfter(passesWords(index, scroll.value, layout, 0) ? Lamps.passes : Lamps.words);
    setDoing('one');
    goTo(index, { isAnswered: prayers[index].isAnswered });
    sound().play('near');
  }, [goTo, layout, prayers, scroll, sound]);

  const beginNew = useCallback(() => {
    if (!place || !mayWrite()) return;
    writing.current = { field: 'prayer:wall', ...place, base: '', text: '' };
    setWords('');
    setOpenKey(null);
    setAfter(passesWords(prayers.length, scroll.value, layout, 1) ? Lamps.passes : Lamps.words);
    setDoing('new');
    goTo(prayers.length, { unlit: true, low: true });
  }, [goTo, layout, mayWrite, place, prayers.length, scroll]);

  /** From the wall itself, whose niche and plus play no touch of their own. */
  const lightNew = useCallback(() => {
    Touch.tap();
    beginNew();
  }, [beginNew]);

  const toWall = useCallback(() => {
    forget();
    Keyboard.dismiss();
    if (at >= 0) bringIntoView(at);
    setDoing('wall');
    setLeft(openKey ?? undefined);
    setOpenKey(null);
    goBack();
    soundRef.current?.leave();
    soundRef.current = null;
  }, [at, bringIntoView, forget, goBack, openKey]);

  /** The new prayer takes its light where its niche stood empty, and stays near. */
  const lightIt = useCallback(() => {
    const key = settle();
    Keyboard.dismiss();
    if (!key) {
      toWall();
      return;
    }
    Touch.lit();
    sound().play('lit');
    setLit(key);
    setAfter(0);
    setOpenKey(key);
    setDoing('one');
    raise(false);
    kindle();
  }, [kindle, raise, settle, sound, toWall]);

  const askHow = useCallback((prayer: Prayer) => {
    if (!mayWrite()) return;
    const was = howAnswered({ isAnswered: true, how: prayer.how });
    const { devotionalId, dayNumber, id } = prayer;
    writing.current = { field: `how:${id}`, devotionalId, dayNumber, id, base: was, text: was };
    setWords(was);
    setDoing('how');
    raise(true);
  }, [mayWrite, raise]);

  const keepHow = useCallback((save: boolean) => {
    if (save) {
      Touch.kept();
      sound().play('kept');
      settle();
    } else letGo();
    setAfter(0);
    Keyboard.dismiss();
    setDoing('one');
    raise(false);
  }, [letGo, raise, settle, sound]);

  const answered = useCallback(() => {
    if (!open || !mayWrite()) return;
    Touch.press();
    togglePrayerAnswered(open.entryId, open.id);
    setDoing('answering');
    sound().play('answered');
    AccessibilityInfo.announceForAccessibility('Answered');
    forget();
    if (!reducedMotion) timers.current.push(setTimeout(Touch.blooms, Lamps.opens));
    timers.current.push(setTimeout(() => {
      // The keyboard stays down under the journal's lock.
      if (isLockedNow()) setDoing('one');
      else askHow(open);
    }, Lamps.asks));
  }, [askHow, forget, mayWrite, open, reducedMotion, sound, togglePrayerAnswered]);

  const notAnswered = useCallback(() => {
    if (!open || !mayWrite()) return;
    togglePrayerAnswered(open.entryId, open.id);
  }, [mayWrite, open, togglePrayerAnswered]);

  const onHold = useCallback((on: boolean) => {
    pray(on);
    sound().hold(on);
  }, [pray, sound]);
  const onDone = useCallback(() => {
    if (!open) return;
    markPrayed(open.id, prayerDay(new Date()));
    Touch.kept();
    sound().play('amen');
    AccessibilityInfo.announceForAccessibility('Amen');
  }, [open, sound]);

  const onStroke = useCallback((way: 1 | -1) => {
    if (!open) return;
    const next = nextPrayer(way === 1 ? prayers : [...prayers].reverse(), open.key);
    if (!next) return;
    Touch.select();
    turnTo(prayers.indexOf(next));
    setAfter(0);
    setOpenKey(next.key);
    sound().play('near');
  }, [open, prayers, sound, turnTo]);

  const onDay = useCallback(() => {
    if (!open) return;
    Touch.tap();
    router.push({ pathname: resolveJournalRoute(segments, hostTab, 'journal-detail'), params: { entryId: open.entryId } } as Href);
  }, [hostTab, open, router, segments]);

  /** One step back. False when the page itself is to be left. */
  const stepBack = useCallback((): boolean => {
    if (doing === 'wall') return false;
    if (doing === 'new') {
      if (writing.current?.text.trim()) lightIt();
      else {
        settle();
        toWall();
      }
      return true;
    }
    settle();
    if (straightHere) return false;
    toWall();
    return true;
  }, [doing, lightIt, settle, straightHere, toWall]);
  const back = useCallback(() => {
    // A new prayer takes its light on the way, which is felt by itself.
    if (!(doing === 'new' && writing.current?.text.trim())) Touch.tap();
    if (!stepBack()) leavePage();
  }, [doing, leavePage, stepBack]);
  useFocusEffect(useCallback(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', stepBack);
    return () => listener.remove();
  }, [stepBack]));
  // A stroke from the edge leaves the page, so it rests while there is a step back inside it.
  const leaves = doing === 'wall' || (straightHere && doing === 'one');
  useEffect(() => { navigation.setOptions({ gestureEnabled: leaves }); }, [leaves, navigation]);
  // The one that was open is gone: deleted, or on a page that another phone took away.
  useEffect(() => {
    if (openKey !== null && !open) {
      settle();
      setStraightHere(false);
      toWall();
    }
  }, [open, openKey, settle, toWall]);

  const nothing = prayers.length === 0 && !near;
  const dayTitle = open ? devotionals.find(({ id }) => id === open.devotionalId)?.days.find(({ dayNumber }) => dayNumber === open.dayNumber)?.title : undefined;

  return (
    <>
      {nothing ? null : <PrayerWallLight layout={layout} light={light} seconds={seconds} cells={cells.length} />}
      {nothing ? (
        <View testID="no-prayers" style={[styles.nothing, sides, { paddingTop: top, paddingBottom: foot }]}>
          <EmptyState
            icon={HandsPrayingIcon}
            title="No prayers yet"
            message={place ? 'Each one you write is a lamp here. When it’s answered, it becomes a window.' : 'You write them on a day’s page in your journal, and they gather here.'}
            actionLabel={place ? 'Write a prayer' : undefined}
            onAction={beginNew}
          />
        </View>
      ) : (
        <View style={StyleSheet.absoluteFill} pointerEvents={near ? 'none' : 'auto'} accessibilityElementsHidden={near} importantForAccessibility={near ? 'no-hide-descendants' : 'auto'}>
          {/* On their way with the wall the names never reach the menu at a side. */}
          <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, sides, styles.clear]}>
            <Animated.View style={[styles.words, { top, left: -clearLeft, width }, wallWords]}>
              {rows.map((row) => <RowWords key={row.row} row={row.row} cells={row.cells} layout={layout} view={view} />)}
            </Animated.View>
          </View>
          <Animated.ScrollView
            ref={scroller}
            testID="prayer-wall"
            onScroll={onScroll}
            scrollEventThrottle={1}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ height: top + tall + foot }}
          >
            <View style={{ marginTop: top }}>
              {rows.map((row) => <RowTouches key={row.row} row={row.row} cells={row.cells} layout={layout} onOpen={stand} onLight={lightNew} returnsTo={near ? undefined : left} onReturned={returned} />)}
            </View>
          </Animated.ScrollView>
        </View>
      )}
      {near ? <AloneOnThePage /> : null}
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, sides]}>
        {open && (doing === 'one' || doing === 'answering') ? (
          <OnePrayer
            prayer={open}
            dayTitle={dayTitle}
            now={now}
            sill={nearSill(layout, 0)}
            low={layout.low}
            foot={footNear}
            after={after}
            answering={doing === 'answering'}
            alone={nextPrayer(prayers, open.key) === null}
            onHold={onHold}
            onPrayed={onDone}
            onStroke={onStroke}
            onAnswered={answered}
            onNotAnswered={notAnswered}
            onHow={() => askHow(open)}
            onDay={onDay}
          />
        ) : null}
        {doing === 'how' && open ? (
          <PrayerWords
            about={open.text.trim()}
            asks="How was it answered?"
            placeholder="A line to remember it by"
            value={words}
            onChange={write}
            keep="Keep it"
            onKeep={() => keepHow(true)}
            away="Skip"
            onAway={() => keepHow(false)}
            mayKeep={Boolean(words.trim()) || Boolean(open.how)}
            after={Delay.md}
            sill={nearSill(layout, 1)}
            foot={footNear}
          />
        ) : null}
        {doing === 'new' ? (
          <PrayerWords
            asks="What are you praying for?"
            placeholder="Pray for"
            value={words}
            onChange={write}
            keep="Light it"
            onKeep={lightIt}
            away="Cancel"
            onAway={() => {
              letGo();
              toWall();
            }}
            mayKeep={Boolean(words.trim())}
            after={after}
            sill={nearSill(layout, 1)}
            foot={footNear}
          />
        ) : null}
      </View>
      <View pointerEvents="box-none" style={[styles.header, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}>
        <ScreenHeader
          spansPages={layout.wide}
          title="Prayers"
          within={(rest) => (
            <Animated.View
              pointerEvents={near ? 'none' : 'auto'}
              accessibilityElementsHidden={near}
              importantForAccessibility={near ? 'no-hide-descendants' : 'auto'}
              style={[styles.title, wallTitle]}
            >
              {rest}
            </Animated.View>
          )}
          backLabel={near && !straightHere ? 'All prayers' : 'Back'}
          onBack={back}
          right={place && prayers.length > 0 ? (
            <PressScale onPress={lightNew} accessibilityRole="button" accessibilityLabel="Write a prayer" style={styles.add} testID="add-prayer">
              <PlusIcon size={IconSize.xl} color={colors.accent} weight={IconWeight.base} />
            </PressScale>
          ) : undefined}
        />
      </View>
      <ExclusiveOfferSheet visible={showExclusiveOffer} onDismiss={dismissOffer} onPurchaseSuccess={handleOfferVerifiedExit} surface="churned_sheet" context="churned" />
    </>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, overflow: 'hidden' },
  nothing: { ...StyleSheet.absoluteFill, justifyContent: 'center', paddingHorizontal: Spacing['4'] },
  clear: { overflow: 'hidden' },
  words: { position: 'absolute' },
  title: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  header: { position: 'absolute', left: 0, right: 0, top: 0 },
  add: { width: Size.touch, height: Size.touch, alignItems: 'center', justifyContent: 'center' },
});
