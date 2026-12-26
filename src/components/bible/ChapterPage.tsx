/** @jsxImportSource react */
import { DEVICE_WORD } from '@/lib/device-word';
import React, { startTransition, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { StyleSheet, UIManager, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView, type ViewStyle } from 'react-native';
import { GestureDetector, type NativeGesture } from 'react-native-gesture-handler';
import Animated, {
  runOnJS, scrollTo, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { ChapterEnd } from '@/components/bible/ChapterEnd';
import { ChapterOpening } from '@/components/bible/ChapterOpening';
import { fitsMargin, threadPlace } from '@/components/bible/margin-number';
import { ReaderBlock, type BlockPlace, type ReaderInks, type ReaderPageType, type VersePlace } from '@/components/bible/ReaderBlock';
import { useVerseHold } from '@/components/bible/useVerseHold';
import { MarginThread } from '@/components/light/MarginThread';
import { VerseLight } from '@/components/bible/VerseLight';
import { LinesToCome, type LineToCome } from '@/components/light/LinesToCome';
import { Button } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { beat, Move } from '@/constants/animations';
import { Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useBibleChapter } from '@/hooks/useBibleChapter';
import { chapterAt } from '@/lib/bible-chapter-order';
import { BOOK_BY_ID, citationBookName } from '@/lib/bible-constants';
import type { BibleTranslation } from '@/lib/bible-db';
import { blocksWithin, chapterTitle, layoutChapter, type BiblePageLayout } from '@/lib/bible-layout';
import { nearestVerse, type VerseTarget } from '@/lib/bible-place';
import { clearOfFoot, firstInView, type VerseSpan } from '@/lib/bible-chosen-verses';
import { findVisibleVerseAnchor, isCurrentBibleLayoutReport, resolveBibleResizeVerseAnchor } from '@/lib/bible-reader-params';
import { markWordsSaid } from '@/lib/bible-said';
import { buildVerseColorMap } from '@/lib/bible-verse-highlight-map';
import { isRedLetterVerse, verseSpeakers } from '@/lib/red-letter-verses';
import { useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import type { StoryPart } from '@/lib/verse-story';

/** Room left above a verse the page opens at, below the bar. */
const ROOM_ABOVE = 12;
/** A verse the reader asked for stands lower, with the words before it in sight. */
const ROOM_ABOVE_FOUND = 96;
/** About two screens of words at the usual size: what a page shows before the rest is built. */
const FIRST_SCREENS = 1500;
/** The rest of a long chapter is built in parts, so no frame is held up. */
const NEXT_BLOCKS = 24;
const NEXT_BLOCKS_MS = 34;
/** The page turn is over by now, so building the rest can't disturb it. */
const AFTER_TURN_MS = 420;
/** Places come in one after another as the words are set. Wait for the last. */
const PLACES_SETTLE_MS = 40;
/** The page shows itself by now, whatever it is still waiting for. */
const LONGEST_HIDDEN_MS = 900;
/** By now a scroll the page made itself has come to rest. */
const OWN_GLIDE_MS = 700;
const OWN_JUMP_MS = 150;
const FOUND_LIGHT_MS = 2200;
/** The last words are in sight this close to the end of the scroll. */
const FOOT_REACH = 60;
/** Reaching the foot sooner than this is a flick through, not a reading. */
const SHORTEST_READING_MS = 6000;

/** The bars around the page, driven by its scroll on the UI thread. */
export interface ReaderChrome {
  /** The bars are away. */
  hidden: SharedValue<boolean>;
  /** Verses are chosen, so the scroll leaves the bars alone. */
  held: SharedValue<boolean>;
  /** How far the page has gone up, in points. */
  offset: SharedValue<number>;
  /** How much of the chapter has gone by, from 0 to 1. */
  progress: SharedValue<number>;
  onHidden: (hidden: boolean) => void;
}

export interface ChapterPageHandle {
  /** Goes along with a finger on the line of verses. `rests` once it has let go there. */
  follow: (verse: number, rests: boolean) => void;
}

interface ChapterPageProps extends ReaderPageType {
  ref?: Ref<ChapterPageHandle>;
  number: number;
  active: boolean;
  /** Its page turn is over. */
  settled: boolean;
  translation: BibleTranslation;
  pageLayout: BiblePageLayout;
  showNumbers: boolean;
  redLetters: boolean;
  inks: ReaderInks;
  layoutKey: string;
  width: number;
  /** The margin beside the words. */
  side: number;
  frameStyle: ViewStyle;
  contentStyle: ViewStyle;
  chosen: ReadonlySet<number>;
  /** How much of the foot of the page the verse tray covers. */
  coveredBelow: number;
  /** What the reader already has with this chapter. */
  story?: readonly StoryPart[];
  target: VerseTarget | null;
  chrome: ReaderChrome;
  scrollGesture: NativeGesture;
  onPressVerse: (verse: number) => void;
  /** A held finger is on a verse. `starts` for the first one it is on. */
  onHoldVerse: (verse: number, starts: boolean) => void;
  /** The verse at the top of the page, once a scroll comes to rest. */
  onReadTo: (number: number, verse: number) => void;
  onNext: () => void;
  onOpenNavigator: () => void;
}

const CHAPTER_TO_COME: readonly LineToCome[] = (['100%', '94%', '88%', '100%', '76%', '96%', '90%', '62%'] as const)
  .map((width) => ({ width, height: 18, gap: Spacing['3'] }));

function ChapterToCome() {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading chapter" style={styles.toCome}>
      <LinesToCome lines={CHAPTER_TO_COME} />
    </View>
  );
}

/** One chapter, with its own scroll. The pager keeps the ones beside it ready. */
export const ChapterPage = React.memo(function ChapterPage({
  ref,
  number, active, settled, translation, pageLayout, showNumbers, redLetters, inks, layoutKey, width, side, frameStyle, contentStyle,
  chosen, coveredBelow, story, target, chrome, scrollGesture, onPressVerse, onHoldVerse, onReadTo, onNext, onOpenNavigator,
  fontSize, lineHeight, fontFamily, fontScale,
}: ChapterPageProps) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const { bookId, chapter } = useMemo(() => chapterAt(number), [number]);
  const bookName = BOOK_BY_ID[bookId]?.name ?? '';
  const { verses, isLoading, isError, refetch } = useBibleChapter({ bookId, chapter, translation, prefetch: active });
  const contentKey = `${bookId}:${chapter}:${translation}:${pageLayout}`;
  const blocks = useMemo(
    () => layoutChapter({ bookId, chapter, verses, translation, layout: pageLayout }),
    [bookId, chapter, verses, translation, pageLayout],
  );
  const layout = useMemo(() => (redLetters ? markWordsSaid(blocks, {
    isRed: (verse) => isRedLetterVerse(bookId, chapter, verse),
    speakers: (verse) => verseSpeakers(bookId, chapter, verse),
  }) : blocks), [blocks, bookId, chapter, redLetters]);
  const title = useMemo(() => chapterTitle(bookId, chapter, verses), [bookId, chapter, verses]);

  // ─── The reader's marks ───────────────────────────────────────────────────
  const allHighlights = useUnfoldStore((s) => s.bibleHighlights);
  const highlights = useMemo(
    () => allHighlights.filter((h) => h.bookId === bookId && h.chapter === chapter),
    [allHighlights, bookId, chapter],
  );
  const colorsByVerse = useMemo(() => buildVerseColorMap(highlights), [highlights]);
  const notedVerses = useMemo(() => {
    const noted = new Set<number>();
    for (const h of highlights) {
      if (!h.note?.trim()) continue;
      for (let verse = h.verseStart; verse <= h.verseEnd; verse += 1) noted.add(verse);
    }
    return noted;
  }, [highlights]);

  // ─── Going to a verse ─────────────────────────────────────────────────────
  const rootRef = useRef<View>(null);
  const scrollRef = useRef<ScrollView | null>(null);
  const scrollNativeTargetRef = useRef<number | null>(null);
  const contentHeightRef = useRef(0);
  const viewHeightRef = useRef(0);
  const topsRef = useRef<Record<number, number>>({});
  const bottomsRef = useRef<Record<number, number>>({});
  const blocksRef = useRef(new Map<string, BlockPlace>());
  const draggingRef = useRef(false);
  /** How far the page had gone up when it last came to rest. */
  const restedAtRef = useRef(0);
  const anchorRef = useRef(1);
  /** The verse the page is first built around. */
  const opensAtRef = useRef(1);
  const wantRef = useRef<{ verse: number; found: boolean; glides: boolean; /** How far down the page it stands. */ stands?: number } | null>(null);
  const timersRef = useRef<{ go?: ReturnType<typeof setTimeout>; found?: ReturnType<typeof setTimeout>; rest?: ReturnType<typeof setTimeout>; light?: ReturnType<typeof setTimeout>; marks?: ReturnType<typeof setTimeout> }>({});
  const offset = useSharedValue(0);
  /** The page is scrolling itself, so the bars stay as they are. */
  const bySelf = useSharedValue(false);

  const [shown, setShown] = useState(0);
  const [placed, setPlaced] = useState(!(active && target !== null && target.verse > 1));
  const [foundVerse, setFoundVerse] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);

  const targetSeenRef = useRef<string | null>(null);
  if (active && target && targetSeenRef.current !== target.key) {
    // Primed during render: the first places can arrive before any effect runs.
    wantRef.current = { verse: target.verse, found: target.found, glides: targetSeenRef.current !== null || placed };
    anchorRef.current = target.verse;
    targetSeenRef.current = target.key;
    opensAtRef.current = Math.max(opensAtRef.current, target.verse);
  }

  const paddingTop = Number(contentStyle.paddingTop ?? 0);
  const chosenOnPage = () => {
    const spans: VerseSpan[] = [];
    if (active) for (const verse of [...chosen].sort((a, b) => a - b)) {
      const top = topsRef.current[verse];
      if (top !== undefined) spans.push({ verse, top, bottom: bottomsRef.current[verse] ?? top });
    }
    return spans;
  };
  const viewAt = (y: number) => ({ y, height: viewHeightRef.current, header: paddingTop });
  const tray = {
    /** Has the first chosen verse on the screen stay where it stands, once the verses have their new places. */
    hold: () => {
      const held = draggingRef.current ? null : firstInView(chosenOnPage(), viewAt(restedAtRef.current));
      if (held && !wantRef.current) wantRef.current = { ...held, found: false, glides: false };
      return held;
    },
    clear: (y: number) => (coveredBelow > 0 ? clearOfFoot(chosenOnPage(), viewAt(y), coveredBelow + ROOM_ABOVE) : y),
    /** The furthest down a verse can stand and still begin on the screen. */
    lowest: () => viewHeightRef.current - paddingTop - 1,
  };
  const trayRef = useRef(tray);
  trayRef.current = tray;

  const setKeysRef = useRef({ contentKey, layoutKey });
  if (setKeysRef.current.contentKey !== contentKey || setKeysRef.current.layoutKey !== layoutKey) {
    // A new text size, width, translation or layout moves every verse, so the
    // reader is brought back to the one they were on. The first chosen verse in
    // view stays where it stands on the screen.
    const verse = tray.hold()?.verse ?? resolveBibleResizeVerseAnchor({
      userScrollActive: draggingRef.current,
      layouts: topsRef.current,
      contentOffsetY: restedAtRef.current,
      headerOffset: ROOM_ABOVE,
      persistedPosition: { chapterKey: '', verse: anchorRef.current },
      chapterKey: '',
      entryVerse: 1,
    });
    draggingRef.current = false;
    anchorRef.current = verse;
    opensAtRef.current = Math.max(opensAtRef.current, verse);
    if (!wantRef.current) wantRef.current = { verse, found: false, glides: false };
    topsRef.current = {};
    bottomsRef.current = {};
    blocksRef.current.clear();
    setKeysRef.current = { contentKey, layoutKey };
  }

  const guided = useAnimatedRef<Animated.ScrollView>();
  const setScrollViewRef = useCallback((node: ScrollView | null) => {
    scrollRef.current = node;
    if (node) guided(node as unknown as Animated.ScrollView);
    if (node === null) scrollNativeTargetRef.current = null;
  }, [guided]);
  const scrollPageTo = useCallback((y: number, animated: boolean) => {
    draggingRef.current = false;
    restedAtRef.current = y;
    bySelf.value = true;
    if (timersRef.current.rest) clearTimeout(timersRef.current.rest);
    timersRef.current.rest = setTimeout(() => { bySelf.value = false; }, animated ? OWN_GLIDE_MS : OWN_JUMP_MS);
    if (scrollRef.current) scrollRef.current.scrollTo({ x: 0, y, animated });
    else if (scrollNativeTargetRef.current !== null) {
      UIManager.dispatchViewManagerCommand(scrollNativeTargetRef.current, 'scrollTo', [0, y, animated]);
    }
  }, [bySelf]);

  /** Goes to the wanted verse once the page knows where it is. */
  const goSoon = useCallback(() => {
    if (!wantRef.current) return;
    if (timersRef.current.go) clearTimeout(timersRef.current.go);
    timersRef.current.go = setTimeout(() => {
      const want = wantRef.current;
      if (!want) return;
      const verse = nearestVerse(verses, want.verse);
      const top = topsRef.current[verse];
      if (top === undefined || contentHeightRef.current < top) return;
      wantRef.current = null;
      // The first verse is reached from the top of the page, with the chapter's opening in sight.
      const y = want.stands !== undefined ? trayRef.current.clear(Math.max(0, top - Math.min(want.stands, trayRef.current.lowest())))
        : verse === 1 ? 0 : Math.max(0, top - (want.found ? ROOM_ABOVE_FOUND : ROOM_ABOVE));
      anchorRef.current = want.stands === undefined ? verse : findVisibleVerseAnchor(topsRef.current, y, ROOM_ABOVE) ?? verse;
      scrollPageTo(y, want.glides && !reducedMotion);
      setPlaced(true);
      if (want.found) {
        setFoundVerse(verse);
        if (timersRef.current.found) clearTimeout(timersRef.current.found);
        timersRef.current.found = setTimeout(() => setFoundVerse(null), FOUND_LIGHT_MS);
      }
    }, PLACES_SETTLE_MS);
  }, [reducedMotion, scrollPageTo, verses]);
  // Along the line of verses the page is drawn after the finger on the UI thread.
  const guide = useSharedValue(-1);
  useAnimatedReaction(() => guide.value, (y, before) => {
    if (y >= 0 && before !== null && y !== before) scrollTo(guided, 0, y, false);
  }, [guided]);
  useImperativeHandle(ref, () => ({
    follow: (wanted, rests) => {
      const verse = nearestVerse(verses, wanted);
      const top = topsRef.current[verse];
      if (top === undefined) {
        // Not built this far yet.
        wantRef.current = { verse, found: rests, glides: false };
        setShown(layout.length);
      } else {
        const range = Math.max(0, contentHeightRef.current - viewHeightRef.current);
        const y = verse === 1 ? 0 : Math.min(range, Math.max(0, top - ROOM_ABOVE_FOUND));
        wantRef.current = null;
        draggingRef.current = false;
        restedAtRef.current = y;
        anchorRef.current = verse;
        bySelf.value = true;
        if (timersRef.current.rest) clearTimeout(timersRef.current.rest);
        timersRef.current.rest = setTimeout(() => { bySelf.value = false; }, OWN_GLIDE_MS);
        guide.value = offset.value;
        guide.value = reducedMotion ? y : withTiming(y, Move.arrive);
      }
      if (!rests) return;
      onReadTo(number, verse);
      if (top === undefined) return;
      setFoundVerse(verse);
      if (timersRef.current.found) clearTimeout(timersRef.current.found);
      timersRef.current.found = setTimeout(() => setFoundVerse(null), FOUND_LIGHT_MS);
    },
  }), [bySelf, guide, layout.length, number, offset, onReadTo, reducedMotion, verses]);
  const handleScrollViewLayout = useCallback((event: LayoutChangeEvent) => {
    const { height } = event.nativeEvent.layout;
    // A window that turns can keep the width of its words and still lose height.
    const holds = height < viewHeightRef.current && trayRef.current.hold() !== null;
    viewHeightRef.current = height;
    const nativeTarget = (event.nativeEvent as { target?: number }).target;
    scrollNativeTargetRef.current = typeof nativeTarget === 'number' ? nativeTarget : null;
    if (holds) goSoon();
  }, [goSoon]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      if (timers.go) clearTimeout(timers.go);
      if (timers.found) clearTimeout(timers.found);
      if (timers.rest) clearTimeout(timers.rest);
      if (timers.light) clearTimeout(timers.light);
      if (timers.marks) clearTimeout(timers.marks);
    };
  }, []);
  // The page now being read says where it stands: a page turned back to is still where it was left.
  useEffect(() => {
    if (active) onReadTo(number, nearestVerse(verses, anchorRef.current));
  }, [active, number, onReadTo, target?.key, verses]);
  useEffect(() => { if (active) goSoon(); }, [active, goSoon, target?.key]);
  useEffect(() => {
    if (placed) return;
    const timer = setTimeout(() => setPlaced(true), LONGEST_HIDDEN_MS);
    return () => clearTimeout(timer);
  }, [placed]);

  /** The verses under the light, and how often their places have changed. */
  const litRef = useRef<number[]>([]);
  const [markPlaces, setMarkPlaces] = useState(0);
  const [litPlaces, setLitPlaces] = useState(0);
  const activeKeysRef = useRef({ contentKey, layoutKey });
  activeKeysRef.current = { contentKey, layoutKey };
  const hasStoryRef = useRef(false);
  hasStoryRef.current = Boolean(story?.length);
  const handlePlace = useCallback((reportContentKey: string, reportLayoutKey: string, places: VersePlace[], stands: BlockPlace) => {
    if (!isCurrentBibleLayoutReport({
      reportContentKey,
      reportLayoutKey,
      activeContentKey: activeKeysRef.current.contentKey,
      activeLayoutKey: activeKeysRef.current.layoutKey,
    })) return;
    blocksRef.current.set(stands.id, stands);
    for (const { verse, opens, top, bottom } of places) {
      if (opens) {
        topsRef.current[verse] = top;
        bottomsRef.current[verse] = bottom;
      } else {
        bottomsRef.current[verse] = Math.max(bottom, bottomsRef.current[verse] ?? 0);
      }
    }
    goSoon();
    if (timersRef.current.marks) clearTimeout(timersRef.current.marks);
    if (hasStoryRef.current) timersRef.current.marks = setTimeout(() => setMarkPlaces((count) => count + 1), PLACES_SETTLE_MS * 4);
    if (!places.some(({ verse }) => litRef.current.includes(verse))) return;
    if (timersRef.current.light) clearTimeout(timersRef.current.light);
    timersRef.current.light = setTimeout(() => setLitPlaces((count) => count + 1), PLACES_SETTLE_MS);
  }, [goSoon]);

  // ─── Building the chapter ─────────────────────────────────────────────────
  // The page is built as far as the first screens from the verse it opens at. The
  // rest follows once it is the one being read and has come to rest.
  const opensAt = nearestVerse(verses, opensAtRef.current);
  const firstCount = useMemo(
    () => blocksWithin(layout, FIRST_SCREENS * (20 / fontSize) ** 2, opensAt),
    [fontSize, layout, opensAt],
  );
  const count = Math.max(firstCount, shown);
  const complete = count >= layout.length;
  useEffect(() => { setShown(0); }, [contentKey]);
  useEffect(() => {
    if (!active || !settled || complete || layout.length === 0) return;
    const timer = setTimeout(() => {
      startTransition(() => setShown(Math.min(layout.length, count + NEXT_BLOCKS)));
    }, count === firstCount ? AFTER_TURN_MS / 4 : NEXT_BLOCKS_MS);
    return () => clearTimeout(timer);
  }, [active, complete, count, firstCount, layout.length, settled]);

  // ─── The chapter is read ──────────────────────────────────────────────────
  const finishBibleChapter = useUnfoldStore((s) => s.finishBibleChapter);
  const chaptersRead = useUnfoldStore((s) => s.bibleChaptersRead);
  const openedAtRef = useRef(0);
  useEffect(() => { if (active) openedAtRef.current = Date.now(); }, [active]);
  const finishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reachFoot = useCallback(() => {
    if (!active || finishTimer.current) return;
    const wait = Math.max(0, SHORTEST_READING_MS - (Date.now() - openedAtRef.current));
    finishTimer.current = setTimeout(() => {
      finishTimer.current = null;
      setFinished(true);
      finishBibleChapter(number);
    }, wait);
  }, [active, finishBibleChapter, number]);
  const leaveFoot = useCallback(() => {
    if (finishTimer.current) clearTimeout(finishTimer.current);
    finishTimer.current = null;
  }, []);
  useEffect(() => leaveFoot, [active, leaveFoot]);
  const wasRead = useRef(chaptersRead.includes(number)).current;
  const bookDone = useMemo(() => {
    const book = BOOK_BY_ID[bookId];
    if (!finished || !book || wasRead) return null;
    const first = number - chapter + 1;
    const read = new Set(chaptersRead);
    for (let at = first; at < first + book.chapterCount; at += 1) if (at !== number && !read.has(at)) return null;
    return book.chapterCount > 1 ? book.name : null;
  }, [bookId, chapter, chaptersRead, finished, number, wasRead]);

  /** A page can stand at its foot without a scroll: it fits the screen, or was left there. */
  const lookForFoot = useCallback(() => {
    if (!complete || layout.length === 0 || contentHeightRef.current === 0) return;
    if (restedAtRef.current >= contentHeightRef.current - viewHeightRef.current - FOOT_REACH) reachFoot();
    else leaveFoot();
  }, [complete, layout.length, leaveFoot, reachFoot]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as the page becomes the one being read. After that its size and its scroll say
  useEffect(() => { if (active) lookForFoot(); }, [active]);

  const handleContentSizeChange = useCallback((_width: number, height: number) => {
    contentHeightRef.current = height;
    goSoon();
    lookForFoot();
  }, [goSoon, lookForFoot]);

  // ─── Scrolling ────────────────────────────────────────────────────────────
  const atFoot = useSharedValue(false);
  const handleScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      'worklet';
      const y = event.contentOffset.y;
      const range = event.contentSize.height - event.layoutMeasurement.height;
      const moved = y - offset.value;
      offset.value = y;
      if (!active) return;
      chrome.offset.value = y;
      chrome.progress.value = range > 0 ? Math.min(1, Math.max(0, y / range)) : 1;
      const foot = complete && y >= range - FOOT_REACH;
      if (foot !== atFoot.value) {
        atFoot.value = foot;
        runOnJS(foot ? reachFoot : leaveFoot)();
      }
      if (chrome.held.value || bySelf.value) return;
      // The bars leave as the reader goes on and come back as they turn back or reach the top.
      const hide = y > 10 && moved > 5;
      const show = y <= 10 || moved < -5;
      if (hide && !chrome.hidden.value) {
        chrome.hidden.value = true;
        runOnJS(chrome.onHidden)(true);
      } else if (show && chrome.hidden.value) {
        chrome.hidden.value = false;
        runOnJS(chrome.onHidden)(false);
      }
    },
  }, [active, bySelf, chrome, complete, leaveFoot, reachFoot]);

  // A page that was read halfway and turned back to keeps its place, so the bars follow it.
  useEffect(() => {
    if (!active) return;
    chrome.offset.value = offset.value;
    const range = contentHeightRef.current - viewHeightRef.current;
    chrome.progress.value = range > 0 ? Math.min(1, offset.value / range) : 0;
  }, [active, chrome, offset]);

  const handleScrollSettled = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    restedAtRef.current = event.nativeEvent.contentOffset.y;
    if (draggingRef.current) {
      const verse = findVisibleVerseAnchor(topsRef.current, event.nativeEvent.contentOffset.y, ROOM_ABOVE);
      if (verse !== null) {
        anchorRef.current = verse;
        onReadTo(number, verse);
      }
    }
    draggingRef.current = false;
    lookForFoot();
  }, [lookForFoot, number, onReadTo]);
  /** A tap on the status bar. It ends no drag, so it says so itself. */
  const handleToTop = useCallback(() => {
    wantRef.current = null;
    restedAtRef.current = 0;
    anchorRef.current = 1;
    onReadTo(number, 1);
  }, [number, onReadTo]);
  const handleDrag = useCallback(() => {
    // The reader's own scroll wins over a verse the page was still on its way to.
    wantRef.current = null;
    draggingRef.current = true;
    bySelf.value = false;
  }, [bySelf]);

  // ─── Light on a verse ─────────────────────────────────────────────────────
  const dim = useSharedValue(0);
  const anyChosen = active && chosen.size > 0;
  useEffect(() => {
    dim.value = reducedMotion ? Number(anyChosen) : withTiming(anyChosen ? 1 : 0, Move.arrive);
  }, [anyChosen, dim, reducedMotion]);
  const lightPlace = useMemo(() => {
    const lit = anyChosen ? [...chosen] : foundVerse !== null ? [foundVerse] : [];
    const tops = lit.map((verse) => topsRef.current[verse]).filter((top) => top !== undefined);
    if (tops.length === 0) return null;
    return { top: Math.min(...tops), bottom: Math.max(...lit.map((verse) => bottomsRef.current[verse] ?? 0)) };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the places are in refs; `litPlaces` says they moved
  }, [anyChosen, chosen, foundVerse, litPlaces]);
  useEffect(() => { litRef.current = anyChosen ? [...chosen] : foundVerse !== null ? [foundVerse] : []; }, [anyChosen, chosen, foundVerse]);

  // A verse chosen low on the page is lifted clear of the tray, once no finger is on it.
  const clearTray = useCallback((from: number) => {
    const y = trayRef.current.clear(from);
    if (y > from) scrollPageTo(y, !reducedMotion);
  }, [reducedMotion, scrollPageTo]);
  /** Where the words begin in the column. A hold belongs to them, and not to the title or the card for the next chapter. */
  const wordsRef = useRef({ x: 0, y: 0 });
  const handleWordsLayout = useCallback((event: LayoutChangeEvent) => {
    const { x, y } = event.nativeEvent.layout;
    wordsRef.current = { x, y };
  }, []);
  const verseHold = useVerseHold({
    scroll: guided,
    offset,
    verseUnder: (fingerX, fingerY) => {
      const x = fingerX + wordsRef.current.x;
      const y = fingerY + wordsRef.current.y;
      let nearest: BlockPlace | null = null;
      let away = Infinity;
      for (const block of blocksRef.current.values()) {
        const distance = Math.max(block.top - y, y - block.bottom, 0);
        if (distance < away) [nearest, away] = [block, distance];
      }
      return nearest?.verseUnder(x, y) ?? null;
    },
    room: () => ({
      top: paddingTop,
      bottom: viewHeightRef.current - coveredBelow,
      range: Math.max(0, contentHeightRef.current - viewHeightRef.current),
    }),
    onHold: onHoldVerse,
    onLetGo: (y) => {
      restedAtRef.current = y;
      clearTray(y);
    },
  });
  const { heldRef } = verseHold;
  useEffect(() => {
    if (!heldRef.current) clearTray(offset.value);
  }, [anyChosen, chosen, clearTray, contentStyle.paddingTop, coveredBelow, heldRef, offset]);

  const seen = useSharedValue(placed ? 1 : 0);
  useEffect(() => {
    if (placed) seen.value = reducedMotion ? 1 : withTiming(1, Move.arrive);
  }, [placed, reducedMotion, seen]);
  const arriving = useAnimatedStyle(() => ({ opacity: seen.value }));

  const nextPlace = useMemo(() => {
    const next = chapterAt(number + 1);
    return next.bookId === 66 && next.chapter > (BOOK_BY_ID[66]?.chapterCount ?? 22) ? null : next;
  }, [number]);
  const { verses: nextVerses } = useBibleChapter({
    bookId: nextPlace?.bookId ?? bookId, chapter: nextPlace?.chapter ?? chapter, translation, prefetch: false,
  });
  const next = nextPlace ? {
    title: `${citationBookName(BOOK_BY_ID[nextPlace.bookId]?.name ?? '')} ${nextPlace.chapter}`,
    opening: nextVerses[0]?.text ?? null,
  } : null;

  /** One mark for each place. Today's reading is a thread as tall as its verses, and nothing older is drawn on it. */
  const marks = useMemo(() => {
    const placed = Object.keys(topsRef.current).map(Number).sort((a, b) => a - b);
    const drawn: { key: string; now: boolean; from: number; to: number; top: number; bottom: number; beside?: number }[] = [];
    for (const part of story ?? []) {
      // A note already has its own small dot after the verse's number.
      if (part.kind === 'note' || drawn.some(({ from, to }) => part.from <= to && part.to >= from)) continue;
      // The two translations don't have every verse alike, so a missing one gives way to its neighbor.
      const here = placed.filter((verse) => verse >= part.from && verse <= part.to);
      if (here.length === 0) continue;
      // Only a psalm's numbers stand in the margin. The last one is the widest.
      const numbered = showNumbers ? layout.findLast(({ kind, pieces: [first] }) => (
        kind === 'line' && first.opens && first.verse >= part.from && first.verse <= part.to && fitsMargin({ side, verse: first.verse, fontSize, fontScale })
      )) : undefined;
      drawn.push({ key: part.key, beside: numbered?.pieces[0].verse, now: part.today, from: part.from, to: part.to, top: topsRef.current[here[0]], bottom: bottomsRef.current[here[here.length - 1]] });
    }
    return drawn;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the places are in refs; `markPlaces` says they moved
  }, [fontScale, fontSize, layout, markPlaces, showNumbers, side, story]);

  const listOf = (pieces: { verse: number }[], keep: (verse: number) => boolean) => [
    ...new Set(pieces.map((piece) => piece.verse)),
  ].filter(keep).join(',');

  return (
    <GestureDetector gesture={scrollGesture}>
      <Animated.ScrollView
        ref={setScrollViewRef}
        onLayout={handleScrollViewLayout}
        onContentSizeChange={handleContentSizeChange}
        onScroll={handleScroll}
        onScrollBeginDrag={handleDrag}
        // iOS answers a tap on the status bar only while one scroll on screen asks for it.
        scrollsToTop={active}
        onScrollToTop={handleToTop}
        onScrollEndDrag={handleScrollSettled}
        onMomentumScrollBegin={handleDrag}
        onMomentumScrollEnd={handleScrollSettled}
        // Kept at 16 so the 5px direction thresholds mean the same speed on every display.
        scrollEventThrottle={16}
        style={styles.fill}
        contentContainerStyle={contentStyle}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={arriving}>
          <View ref={rootRef} collapsable={false} style={[frameStyle, { paddingHorizontal: side }]}>
            <VerseLight place={lightPlace} width={width} />
            {marks.map(({ key, now, beside, top, bottom }) => <MarginThread key={key} now={now} top={now ? top : top + lineHeight / 2} bottom={bottom - lineHeight / 3} left={beside === undefined ? side / 2 : threadPlace({ side, verse: beside, fontSize, fontScale })} delay={beat(3)} />)}
            <ChapterOpening
              key={`opening-${fontScale}`}
              bookName={citationBookName(bookName)}
              chapter={chapter}
              translation={translation}
              title={title}
              fontFamily={fontFamily}
              arrived={active && settled && placed}
              onPress={onOpenNavigator}
            />
            {isLoading ? <ChapterToCome /> : null}
            {!isLoading && layout.length === 0 ? (
              <View style={styles.failed}>
                <Text maxFontSizeMultiplier={0} style={[styles.failedText, { color: colors.textMuted }]}>
                  {isError ? 'This chapter didn’t open.' : `This chapter isn’t on your ${DEVICE_WORD} yet.`}
                </Text>
                <Button variant="secondary" label="Try again" onPress={() => { void refetch(); }} />
              </View>
            ) : null}
            {/* PERF: no inline closures here, and strings where a list is needed, so
                choosing a verse renders only the blocks it touches. */}
            <GestureDetector gesture={verseHold.gesture}>
              <View collapsable={false} onLayout={handleWordsLayout}>
                {layout.slice(0, count).map((block) => (
                  <ReaderBlock
                    key={`${contentKey}:${block.id}`}
                    block={block}
                    inks={inks}
                    verseByVerse={pageLayout === 'verses'}
                    showNumbers={showNumbers}
                    chosen={anyChosen ? listOf(block.pieces, (verse) => chosen.has(verse)) : ''}
                    marked={listOf(block.pieces, (verse) => Boolean(colorsByVerse[verse]))
                      .split(',').filter(Boolean).map((verse) => `${verse}:${colorsByVerse[Number(verse)]}`).join(',')}
                    noted={listOf(block.pieces, (verse) => notedVerses.has(verse))}
                    dim={dim}
                    contentKey={contentKey}
                    layoutKey={layoutKey}
                    side={side}
                    rootRef={rootRef}
                    onPress={onPressVerse}
                    onPlace={handlePlace}
                    fontSize={fontSize}
                    lineHeight={lineHeight}
                    fontFamily={fontFamily}
                    fontScale={fontScale}
                  />
                ))}
              </View>
            </GestureDetector>
            {complete && layout.length > 0 ? (
              <ChapterEnd key={`end-${fontScale}`} finished={finished} bookDone={bookDone} next={next} onNext={onNext} />
            ) : null}
          </View>
        </Animated.View>
      </Animated.ScrollView>
    </GestureDetector>
  );
});

const styles = StyleSheet.create({
  fill: { flex: 1 },
  toCome: { paddingTop: Spacing['6'] },
  failed: { alignItems: 'center', gap: Spacing['5'], paddingTop: Spacing['10'] },
  failedText: { ...Type.read.text.base, textAlign: 'center' },
});
