import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, State } from 'react-native-gesture-handler';
import Animated, { interpolate, runOnJS, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlsoReading } from '@/components/bible/AlsoReading';
import { PickerGrid } from '@/components/bible/PickerGrid';
import { PickerSearch } from '@/components/bible/PickerSearch';
import { VerseStrip } from '@/components/bible/VerseStrip';
import { CaretLeftIcon, MagnifyingGlassIcon } from '@/components/icons';
import { LightPool } from '@/components/light/LightPool';
import { useLight } from '@/components/light/useLight';
import { alpha } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { BesideLamp } from '@/components/navigation/BesideLamp';
import { CloseButton } from '@/components/ui/CloseButton';
import { FloatingSurface } from '@/components/ui/FloatingSurface';
import { PressScale } from '@/components/ui/PressScale';
import { beat, Move, PRESS_SCALE } from '@/constants/animations';
import { Glowing } from '@/constants/light';
import { Corner } from '@/constants/radius';
import { IconSize, IconWeight, Layer, Measure, Page, Size, Spacing } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { TextCap, Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useSideRail } from '@/hooks/useSideRail';
import { adaptiveFloatLane } from '@/lib/adaptive-layout';
import { Arrive, Leave } from '@/lib/arrive';
import { BOOK_BY_ID } from '@/lib/bible-constants';
import { getChapterVerseCount, type BibleTranslation } from '@/lib/bible-db';
import { chaptersReadByBook } from '@/lib/bible-progress';
import { Touch } from '@/lib/haptics';
import { LAMP_RISE } from '@/lib/lamp';
import { besideLamp, booksGrid, hasRoomAbove, numbersGrid, pickAt, pickCell, pickPlace, type PickGrid, type PickRoom } from '@/lib/place-picker';
import { useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';

/** A finger that rests on a book this long goes on to its chapters, and on a chapter to its verses (ms). */
const RESTS = { books: 430, chapters: 620, verses: 0 } as const;
/** What opens under a finger is chosen only once the finger moves this far. */
const MOVES_ON = 14;
/** Less than this is a tap on the button, more is a slide. */
const SLIDES = 10;
/** The title, with a button on either side. */
const HEAD = Size.touch + Spacing['3'];
/** The places in other books, over the books. */
const OTHERS = Size.touch + Spacing['2'];
const PILL = Size.touch;
/** On a phone this narrow the longest names need smaller letters. */
const NARROW = 390;
/** About as wide as a letter on the place button. A name that needs more room than there is gets its short form. */
const LETTER = 8.5;
/** From here on the picker stands at the right, by the thumb. */
const BY_THE_THUMB = 900;
/** The page opens first, then what may be asked for next is made ready (ms). */
const READY_AFTER = 900;

type Stage =
  | { kind: 'books' }
  | { kind: 'chapters'; bookId: number }
  | { kind: 'verses'; bookId: number; chapter: number; count: number };
type Point = { x: number; y: number };
const BOOKS: Stage = { kind: 'books' };

const stageId = (stage: Stage) => (stage.kind === 'books' ? 'books'
  : stage.kind === 'chapters' ? `${stage.bookId}` : `${stage.bookId}:${stage.chapter}`);

interface PlacePickerProps {
  bookId: number;
  chapter: number;
  translation: BibleTranslation;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onGo: (bookId: number, chapter: number, verse?: number) => void;
  /** The page follows a finger along the verses. `rests` once it has let go. */
  onScrub: (verse: number, rests: boolean) => void;
  /** How to use the button still has to be said. */
  teaches: boolean;
  /** 0 with the reader's bars in place, 1 once they have left. */
  away: SharedValue<number>;
  isAway: boolean;
  /** Its page is the one on screen. */
  inFront: boolean;
  /** Something else stands at the foot of the page. */
  hidden: boolean;
  /** Something stands beside the page, this wide. */
  beside: number;
}

/**
 * The way to any place in the Bible. A button by the thumb says where the reader
 * is. Tap it for the books, or hold it and slide: resting on a book opens its
 * chapters under the finger, resting on a chapter opens its verses, and letting
 * go goes there.
 */
export const PlacePicker = memo(function PlacePicker({ bookId, chapter, translation, open, onOpen, onClose, onGo, onScrub, teaches, away, isAway, inFront, hidden, beside }: PlacePickerProps) {
  const { colors } = useTheme();
  const { light, mode } = useLight();
  const { reducedMotion, entering, exiting } = useAccessibleAnimation();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const sideRail = useSideRail();
  const layout = useAdaptiveLayout();
  const lampLane = adaptiveFloatLane(layout);

  // ─── Where it stands ──────────────────────────────────────────────────────
  const free = window.width - insets.left - insets.right;
  const width = Math.min(free, Measure.page);
  const left = insets.left + (window.width >= BY_THE_THUMB ? free - width - Spacing['4'] : (free - width) / 2);
  const height = window.height - insets.top;
  const room = useMemo<PickRoom>(
    () => ({ width, top: HEAD, bottom: height - Math.max(insets.bottom, Spacing['2']) - Spacing['1'] }),
    [height, insets.bottom, width],
  );
  const hasOthers = useUnfoldStore((state) => state.bibleReadingHistory.some((place) => place.bookId !== bookId));
  const showsOthers = hasOthers && hasRoomAbove(room, OTHERS);
  const books = useMemo(
    () => booksGrid(showsOthers ? { ...room, top: room.top + OTHERS } : room, Spacing['2']),
    [room, showsOthers],
  );

  // ─── What it shows ────────────────────────────────────────────────────────
  const [stage, setStage] = useState<Stage>(BOOKS);
  const [near, setNear] = useState<Point | null>(null);
  const [over, setOver] = useState(-1);
  const [searching, setSearching] = useState(false);
  const grid = useMemo(() => (stage.kind === 'books' ? books : numbersGrid({
    id: stageId(stage),
    count: stage.kind === 'chapters' ? BOOK_BY_ID[stage.bookId]?.chapterCount ?? 1 : stage.count,
    room,
    edge: Spacing['3'],
    near,
  })), [books, near, room, stage]);
  const chaptersRead = useUnfoldStore((state) => state.bibleChaptersRead);
  const read = useMemo(() => chaptersReadByBook(chaptersRead), [chaptersRead]);

  // The books are drawn before they are asked for, so they are there as the finger lands.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), READY_AFTER);
    return () => clearTimeout(timer);
  }, []);

  // ─── The finger ───────────────────────────────────────────────────────────
  const shown = useSharedValue(0);
  const pressed = useSharedValue(0);
  const onGrid = useSharedValue<PickGrid>(grid);
  const hot = useSharedValue(-1);
  const finger = useSharedValue<Point>({ x: 0, y: 0 });
  /** Where the finger was when something opened under it. */
  const rests = useSharedValue<Point | null>(null);
  const landed = useSharedValue<Point>({ x: 0, y: 0 });
  const slid = useSharedValue(false);
  const lightX = useSharedValue(0);
  const lightY = useSharedValue(0);
  const lightWidth = useSharedValue(0);
  const lightHeight = useSharedValue(0);
  const lit = useSharedValue(0);

  useEffect(() => { onGrid.value = grid; }, [grid, onGrid]);
  useEffect(() => { shown.value = reducedMotion ? Number(open) : withTiming(Number(open), open ? Move.arrive : Move.leave); }, [open, reducedMotion, shown]);

  const stageRef = useRef(stage);
  const touch = useRef<{ rest?: ReturnType<typeof setTimeout>; count: number; down: boolean }>({ count: 0, down: false });
  const counts = useRef(new Map<string, Promise<number>>());
  const versesIn = useCallback((inBook: number, inChapter: number) => {
    const key = `${translation}:${inBook}:${inChapter}`;
    const known = counts.current.get(key);
    if (known) return known;
    // It answers 0 while there is no Bible to count in, which can change.
    const asked = getChapterVerseCount(inBook, inChapter, translation).then((count) => {
      if (count === 0) counts.current.delete(key);
      return count;
    });
    counts.current.set(key, asked);
    return asked;
  }, [translation]);

  const show = useCallback((next: Stage, at: Point | null) => {
    if (touch.current.rest) clearTimeout(touch.current.rest);
    stageRef.current = next;
    hot.value = -1;
    lit.value = 0;
    setOver(-1);
    setNear(at);
    setStage(next);
  }, [hot, lit]);

  // It leaves as it was and is back at the books once it is out of sight.
  useEffect(() => {
    if (open) return;
    const timer = setTimeout(() => {
      show(BOOKS, null);
      setSearching(false);
    }, Move.leave.duration);
    return () => clearTimeout(timer);
  }, [open, show]);
  useEffect(() => () => { if (touch.current.rest) clearTimeout(touch.current.rest); }, []);

  const begin = useCallback(() => {
    touch.current.count += 1;
    touch.current.down = true;
    if (stageRef.current.kind !== 'books') show(BOOKS, null);
    setSearching(false);
    Touch.opens();
    onOpen();
  }, [onOpen, show]);

  // After a jump to a chapter its verses stand by for a moment.
  const [strip, setStrip] = useState<{ bookId: number; chapter: number; count: number } | null>(null);
  const endStrip = useCallback(() => setStrip(null), []);
  const showsStrip = strip !== null && strip.bookId === bookId && strip.chapter === chapter && strip.count > 1 && !open && !isAway;
  const arrive = useCallback((toBook: number, toChapter: number, verse?: number) => {
    onGo(toBook, toChapter, verse);
    setStrip(null);
    // A verse was named, or the reader goes on where they stopped in another book.
    if (verse !== undefined) return;
    void versesIn(toBook, toChapter).then((count) => setStrip({ bookId: toBook, chapter: toChapter, count }));
  }, [onGo, versesIn]);
  const go = useCallback((toBook: number, toChapter: number, verse?: number) => {
    Touch.arrives();
    arrive(toBook, toChapter, verse);
  }, [arrive]);
  // It has done its part once the reader scrolls on, or goes elsewhere.
  useEffect(() => { if (isAway || open || hidden) setStrip(null); }, [hidden, isAway, open]);

  /** On to the chapters of a book or the verses of a chapter. */
  const deeper = useCallback(async (index: number, at: Point | null) => {
    const from = stageRef.current;
    const mark = touch.current.count;
    const opens = async (inBook: number, inChapter: number) => {
      const count = await versesIn(inBook, inChapter);
      // The finger has moved on, or lifted, while the verses were counted.
      if (count === 0 || stageRef.current !== from || touch.current.count !== mark) return;
      show({ kind: 'verses', bookId: inBook, chapter: inChapter, count }, at);
      Touch.press();
    };
    if (from.kind === 'books') {
      const book = BOOK_BY_ID[index + 1];
      if (!book) return;
      if (book.chapterCount === 1) return opens(book.id, 1);
      show({ kind: 'chapters', bookId: book.id }, at);
      Touch.press();
    } else if (from.kind === 'chapters') {
      return opens(from.bookId, index + 1);
    }
  }, [show, versesIn]);

  const choose = useCallback((index: number, at: Point | null = null) => {
    const from = stageRef.current;
    if (from.kind === 'verses') go(from.bookId, from.chapter, index + 1);
    else if (from.kind === 'chapters') go(from.bookId, index + 1);
    else if (BOOK_BY_ID[index + 1]?.chapterCount === 1) go(index + 1, 1);
    else void deeper(index, at);
  }, [deeper, go]);

  const openVerses = useCallback((index: number) => { void deeper(index, null); }, [deeper]);

  const comesOver = useCallback((gridId: string, index: number) => {
    const from = stageRef.current;
    if (gridId !== stageId(from)) return;
    const held = touch.current;
    held.count += 1;
    if (held.rest) clearTimeout(held.rest);
    setOver(index);
    if (index < 0) return;
    Touch.select();
    if (from.kind === 'verses') return;
    if (from.kind === 'chapters') void versesIn(from.bookId, index + 1);
    const mark = held.count;
    held.rest = setTimeout(() => {
      if (!held.down || held.count !== mark) return;
      const at = finger.value;
      rests.value = at;
      void deeper(index, at);
    }, RESTS[from.kind]);
  }, [deeper, finger, rests, versesIn]);

  const lifts = useCallback((end: { gridId: string; index: number; rested: boolean; slid: boolean; fromButton: boolean; cancelled: boolean; at: Point }) => {
    const held = touch.current;
    held.count += 1;
    held.down = false;
    if (held.rest) clearTimeout(held.rest);
    setOver(-1);
    const from = stageRef.current;
    if (end.cancelled) {
      if (end.fromButton) onClose();
    } else if (end.index >= 0 && end.gridId === stageId(from)) {
      choose(end.index, end.at);
    } else if (end.rested || end.gridId !== stageId(from)) {
      // Lifted right after the verses opened: the chapter is what was meant.
      if (from.kind === 'verses') go(from.bookId, from.chapter);
    } else if (end.fromButton && end.slid) {
      onClose();
    }
  }, [choose, go, onClose]);

  const moves = useMemo(() => {
    const glow = (index: number) => {
      'worklet';
      if (index < 0) {
        lit.value = withTiming(0, Move.leave);
        return;
      }
      const cell = pickCell(onGrid.value, index);
      const glides = lit.value > 0.1 && !reducedMotion;
      lightX.value = glides ? withTiming(cell.x, Move.answer) : cell.x;
      lightY.value = glides ? withTiming(cell.y, Move.answer) : cell.y;
      lightWidth.value = cell.width;
      lightHeight.value = cell.height;
      lit.value = withTiming(1, Move.answer);
    };
    const follow = (absoluteX: number, absoluteY: number) => {
      'worklet';
      const at = { x: absoluteX - left, y: absoluteY - insets.top };
      finger.value = at;
      if (rests.value) {
        if (Math.hypot(at.x - rests.value.x, at.y - rests.value.y) < MOVES_ON) return;
        rests.value = null;
      }
      const index = pickAt(onGrid.value, at.x, at.y);
      if (index === hot.value) return;
      hot.value = index;
      glow(index);
      runOnJS(comesOver)(onGrid.value.id, index);
    };
    const end = (fromButton: boolean, cancelled: boolean) => {
      'worklet';
      const result = { gridId: onGrid.value.id, index: hot.value, rested: rests.value !== null, slid: slid.value, fromButton, cancelled, at: finger.value };
      hot.value = -1;
      rests.value = null;
      glow(-1);
      runOnJS(lifts)(result);
    };
    return { follow, end };
  }, [comesOver, finger, hot, insets.top, left, lifts, lightHeight, lightWidth, lightX, lightY, lit, onGrid, reducedMotion, rests, slid]);

  // The button answers as the finger lands, before anyone knows if this is a tap or a slide.
  const fromButton = useMemo(() => Gesture.Pan()
    .minDistance(0)
    .maxPointers(1)
    .shouldCancelWhenOutside(false)
    .onBegin((event) => {
      slid.value = false;
      rests.value = null;
      hot.value = -1;
      landed.value = { x: event.absoluteX, y: event.absoluteY };
      pressed.value = withTiming(1, Move.answer);
      shown.value = reducedMotion ? 1 : withTiming(1, Move.arrive);
      runOnJS(begin)();
    })
    .onUpdate((event) => {
      if (!slid.value && Math.hypot(event.absoluteX - landed.value.x, event.absoluteY - landed.value.y) < SLIDES) return;
      slid.value = true;
      moves.follow(event.absoluteX, event.absoluteY);
    })
    .onFinalize((event) => {
      pressed.value = withTiming(0, Move.leave);
      moves.end(true, event.state === State.CANCELLED);
    }), [begin, hot, landed, moves, pressed, reducedMotion, rests, shown, slid]);

  const lands = useCallback(() => {
    touch.current.down = true;
  }, []);
  const onPage = useMemo(() => Gesture.Pan()
    .enabled(open)
    .minDistance(0)
    .maxPointers(1)
    .shouldCancelWhenOutside(false)
    .onBegin((event) => {
      slid.value = true;
      rests.value = null;
      hot.value = -1;
      runOnJS(lands)();
      moves.follow(event.absoluteX, event.absoluteY);
    })
    .onUpdate((event) => moves.follow(event.absoluteX, event.absoluteY))
    .onFinalize((event) => moves.end(false, event.state === State.CANCELLED)), [hot, lands, moves, open, rests, slid]);

  // ─── Its own buttons ──────────────────────────────────────────────────────
  const back = useCallback(() => {
    Touch.tap();
    const from = stageRef.current;
    if (searching) setSearching(false);
    else if (from.kind === 'verses' && (BOOK_BY_ID[from.bookId]?.chapterCount ?? 1) > 1) show({ kind: 'chapters', bookId: from.bookId }, null);
    else show(BOOKS, null);
  }, [searching, show]);
  const close = useCallback(() => {
    Touch.tap();
    onClose();
  }, [onClose]);
  const isFirst = stage.kind === 'books' && !searching;
  useEffect(() => {
    if (!open) return;
    const pressedBack = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isFirst) onClose();
      else back();
      return true;
    });
    return () => pressedBack.remove();
  }, [back, isFirst, onClose, open]);
  const openFoundBook = useCallback((found: number) => {
    setSearching(false);
    choose(found - 1);
  }, [choose]);

  // ─── How it looks ─────────────────────────────────────────────────────────
  const page = useAnimatedStyle(() => ({ opacity: shown.value }));
  const rising = useAnimatedStyle(() => ({
    transform: reducedMotion ? [] : [{ translateY: (1 - shown.value) * Spacing['3'] }, { scale: interpolate(shown.value, [0, 1], [0.985, 1]) }],
  }));
  const pillLook = useAnimatedStyle(() => ({
    opacity: 1 - away.value,
    transform: [{ translateY: away.value * Spacing['4'] }, { scale: 1 - pressed.value * (1 - PRESS_SCALE) }],
  }));
  const spot = useAnimatedStyle(() => ({
    opacity: lit.value,
    width: lightWidth.value,
    height: lightHeight.value,
    transform: [{ translateX: lightX.value }, { translateY: lightY.value }],
  }));

  const place = pickPlace(bookId, chapter);
  const openBook = stage.kind === 'books' ? null : BOOK_BY_ID[stage.bookId]?.name ?? '';
  const title = stage.kind === 'books' ? BOOK_BY_ID[over + 1]?.name ?? 'Books'
    : stage.kind === 'chapters' ? (over < 0 ? openBook : pickPlace(stage.bookId, over + 1))
      : over < 0 ? `${pickPlace(stage.bookId, stage.chapter)}, which verse?` : `${pickPlace(stage.bookId, stage.chapter)}:${over + 1}`;
  // The flows in .maestro find these by name, and their check reads a testID only as plain text.
  const corner = isFirst
    ? { testID: 'bible-navigator-find', label: 'Search the Bible', Icon: MagnifyingGlassIcon, onPress: () => { Touch.tap(); setSearching(true); } }
    : { testID: 'bible-navigator-back', label: stage.kind === 'verses' ? 'All chapters' : 'All books', Icon: CaretLeftIcon, onPress: back };
  const halo = width / 2;

  const pillBottom = Math.max(insets.bottom, Spacing['2']) + LAMP_RISE - PILL / 2;
  // What stands beside the page covers that edge of the screen.
  const edge = beside > 0 ? 0 : insets.right;
  const pageWidth = window.width - beside - insets.left - edge;
  const pill = besideLamp({ left: insets.left + Spacing['4'], right: window.width - beside - edge - Spacing['4'], lamp: lampLane.left + lampLane.width / 2 });
  const words = place.length * LETTER + Spacing['4'] * 2 > pill.width ? `${(BOOK_BY_ID[bookId]?.abbreviation ?? '').replace(/^(\d)/, '$1 ')} ${chapter}` : place;
  // One line, and on an open folding phone it stays off the fold.
  const stripLane = beside > 0
    ? { left: insets.left + (pageWidth - Math.min(pageWidth - Spacing['4'] * 2, Measure.page)) / 2, width: Math.min(pageWidth - Spacing['4'] * 2, Measure.page) }
    : adaptiveFloatLane(layout, { margin: Spacing['4'], maxWidth: Measure.page });
  const button = (
    <GestureDetector gesture={fromButton}>
      <Animated.View
        testID="reader-open-navigator"
        pointerEvents={isAway || open ? 'none' : 'auto'}
        accessible={!open}
        accessibilityRole="button"
        accessibilityLabel={`${place}. Books and chapters`}
        accessibilityHint="Opens every book of the Bible"
        accessibilityActions={Platform.OS === 'android' ? [{ name: 'activate' }] : []}
        onAccessibilityTap={begin}
        onAccessibilityAction={begin}
        hitSlop={Spacing['2']}
        style={[styles.pillPlace, {
          right: window.width - pill.right,
          bottom: pillBottom,
          maxWidth: pill.width,
        }, pillLook]}
      >
        <FloatingSurface style={styles.pill}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={TextCap.label} style={[styles.pillText, { color: colors.text }]}>{words}</Text>
        </FloatingSurface>
      </Animated.View>
    </GestureDetector>
  );
  const foot = hidden ? null : (
    <>
      {showsStrip && strip ? (
        <View pointerEvents="box-none" style={[styles.strip, { bottom: pillBottom + PILL + Spacing['3'], left: stripLane.left, width: stripLane.width }]}>
          <VerseStrip key={`${strip.bookId}:${strip.chapter}`} count={strip.count} width={stripLane.width} onScrub={onScrub} onDone={endStrip} />
        </View>
      ) : null}
      {teaches && !showsStrip && !open ? (
        <Animated.View
          entering={entering(Arrive.rise(beat(4)))}
          exiting={exiting(Leave.quick())}
          pointerEvents="none"
          style={[styles.hint, { right: window.width - pill.right, bottom: pillBottom + PILL + Spacing['2'] }]}
        >
          <Animated.View style={pillLook}>
            <FloatingSurface style={styles.hintBox}>
              <Text maxFontSizeMultiplier={TextCap.control} style={[styles.hintText, { color: colors.textMuted }]}>Tap it, or hold and slide</Text>
            </FloatingSurface>
          </Animated.View>
        </Animated.View>
      ) : null}
      {button}
    </>
  );

  return (
    <View pointerEvents="box-none" style={styles.layer}>
      {sideRail ? foot : <BesideLamp inFront={inFront}>{foot}</BesideLamp>}

      {ready || open ? (
        <Animated.View
          testID="bible-navigator"
          pointerEvents={open ? 'auto' : 'none'}
          accessibilityViewIsModal={open}
          accessibilityElementsHidden={!open}
          importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
          onAccessibilityEscape={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }, page]}
        >
          <Animated.View style={[styles.panel, { left, width, top: insets.top, height }, rising]}>
            {searching ? (
              <PickerSearch translation={translation} top={HEAD} bottom={insets.bottom + Page.gutter} onOpen={arrive} onOpenBook={openFoundBook} />
            ) : (
              <>
                <GestureDetector gesture={onPage}>
                  <View collapsable={false} style={StyleSheet.absoluteFill}>
                    <Animated.View pointerEvents="none" style={[styles.spot, spot]}>
                      <View style={[styles.halo, { width: halo, height: halo, marginLeft: -halo / 2, marginTop: -halo / 2 }]}>
                        <LightPool width={halo} color={light} strength={Glowing.passage[mode]} />
                      </View>
                      <View style={[styles.chosen, { backgroundColor: alpha(colors.accent, Tint.wash) }]} />
                    </Animated.View>
                    <PickerGrid
                      key={grid.id}
                      grid={grid}
                      of={stage.kind === 'books' ? 'Book' : stage.kind === 'chapters' ? 'Chapter' : 'Verse'}
                      current={stage.kind === 'books' ? bookId : stage.kind === 'chapters' && stage.bookId === bookId ? chapter : undefined}
                      read={stage.kind === 'chapters' ? read[stage.bookId] : undefined}
                      names={width > Measure.dialog ? 'large' : width < NARROW ? 'small' : 'usual'}
                      reachable={open}
                      onChoose={choose}
                      onVerses={stage.kind === 'chapters' ? openVerses : undefined}
                    />
                  </View>
                </GestureDetector>
                {showsOthers && stage.kind === 'books' ? (
                  <View style={[styles.others, { top: books.y - OTHERS }]}><AlsoReading row openBookId={bookId} onOpen={arrive} /></View>
                ) : null}
                <View pointerEvents="none" style={styles.head}>
                  <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={TextCap.display} style={[styles.title, { color: colors.text }]}>{title}</Text>
                </View>
              </>
            )}
            <PressScale
              onPress={corner.onPress}
              testID={corner.testID}
              accessibilityRole="button"
              accessibilityLabel={corner.label}
              style={[styles.button, styles.start]}
            >
              <corner.Icon size={IconSize.xl} color={colors.text} weight={IconWeight.base} />
            </PressScale>
            <CloseButton onPress={close} accessibilityLabel="Close books and chapters" style={[styles.button, styles.end]} />
          </Animated.View>
        </Animated.View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, zIndex: Layer.float },
  pillPlace: { position: 'absolute' },
  strip: { position: 'absolute' },
  hint: { position: 'absolute' },
  hintBox: { paddingHorizontal: Spacing['3'], paddingVertical: Spacing['1.5'] },
  hintText: { ...Type.line.text.footnote },
  pill: { height: PILL, borderRadius: Corner.buttonMain, paddingHorizontal: Spacing['4'], justifyContent: 'center' },
  pillText: { ...Type.line.title.lg },
  panel: { position: 'absolute' },
  head: { position: 'absolute', top: 0, left: Size.touch + Spacing['2'], right: Size.touch + Spacing['2'], height: Size.touch, justifyContent: 'center' },
  title: { ...Type.line.title.headline, textAlign: 'center' },
  button: { position: 'absolute', top: 0, width: Size.touch, height: Size.touch, alignItems: 'center', justifyContent: 'center' },
  start: { left: Spacing['1.5'] },
  end: { right: Spacing['1.5'] },
  others: { position: 'absolute', left: 0, right: 0 },
  spot: { position: 'absolute', left: 0, top: 0 },
  halo: { position: 'absolute', left: '50%', top: '50%' },
  chosen: { ...StyleSheet.absoluteFill, borderRadius: Corner.card },
});
