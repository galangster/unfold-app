/** @jsxImportSource react */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type NativeSyntheticEvent, type TextLayoutEventData, type TextStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { HOLD_MS } from '@/components/bible/useVerseHold';
import { BibleVerseText } from '@/components/bible/BibleVerseText';
import { INK_DRIES } from '@/components/light/InkStroke';
import { MarkerInk } from '@/components/light/MarkerInk';
import { AppText as Text } from '@/components/ui/AppText';
import { alpha } from '@/components/ui';
import { Move } from '@/constants/animations';
import { strokeFitFor } from '@/constants/bible-highlight-colors';
import { FontFamily, FontSize, Tracking } from '@/constants/fonts';
import { PressOpacity, Spacing, Stroke } from '@/constants/spacing';
import { Veil } from '@/constants/tint';
import type { BibleBlock } from '@/lib/bible-layout';
import { blockRuns, markLines, verseAt, verseTop, type BibleRun, type BibleSetLine } from '@/lib/bible-lines';
import type { BibleHighlightColor } from '@/lib/store';

/** A finger that moves further than this is turning the page or scrolling, not choosing a verse. */
const TAP_MAX_DISTANCE = 8;
/** How much of its ink a verse keeps while another one is chosen. */
const RESTING_INK = 0.46;
/** A line of poetry that wraps is set closer than two lines, so it reads as one. */
const POETRY_LEADING = 1.45;
/** The most of the page's margin that a psalm's verse numbers take. */
const NUMBER_MARGIN = Spacing['7'];
const NUMBER_GAP = Spacing['1.5'];
/** The name of a passage is a point larger than its words. */
const NAME_STEP = 1;
/** How far the second line of a couplet is set in, as a share of the text size. */
const INSET = 1.15;

export interface ReaderPageType {
  fontSize: number;
  lineHeight: number;
  fontFamily: string;
  /** The system text size. It keys the native Text hosts: iOS can paint larger Dynamic
   *  Type glyphs before a host invalidates its measured bounds, which dropped the last
   *  line of a verse when the size changed with the reader open. A new host re-measures. */
  fontScale: number;
}

export interface ReaderInks {
  isDark: boolean;
  text: string;
  /** Verse numbers: quieter than the words, still readable. */
  number: string;
  accent: string;
  red: string;
  /** Words that lie on a highlight. */
  onInk: { text: string; red: string };
}

export type VersePlace = { verse: number; opens: boolean; top: number; bottom: number };
/** Where the block stands in the column, and which of its verses is under a finger there. */
export type BlockPlace = { id: string; top: number; bottom: number; verseUnder: (x: number, y: number) => number | null };

interface ReaderBlockProps extends ReaderPageType {
  block: BibleBlock;
  inks: ReaderInks;
  /** Each verse stands alone, for a screen reader or for a reader who likes it so. */
  verseByVerse: boolean;
  showNumbers: boolean;
  /** Verses of this block by number, as "3,4". Strings, so an untouched block does not render again. */
  chosen: string;
  /** Highlighted verses of this block, as "3:yellow,4:blue". */
  marked: string;
  noted: string;
  /** 1 while a verse is chosen anywhere in the chapter. */
  dim: SharedValue<number>;
  contentKey: string;
  layoutKey: string;
  /** The page's margin beside the words. */
  side: number;
  rootRef: React.RefObject<View | null>;
  onPress: (verse: number) => void;
  onPlace: (contentKey: string, layoutKey: string, places: VersePlace[], stands: BlockPlace) => void;
}

const NO_LINES: BibleSetLine[] = [];
const numbers = (list: string): ReadonlySet<number> => new Set(list ? list.split(',').map((entry) => parseInt(entry, 10)) : []);

/** Words set out of sight, to learn how wide they are. */
function Measured({ runs, style, fontSize, fontFamily, onWidth }: {
  runs: BibleRun[];
  style: TextStyle;
  fontSize: number;
  fontFamily: string;
  onWidth: (width: number) => void;
}) {
  return (
    <Text
      numberOfLines={1}
      maxFontSizeMultiplier={0}
      accessibilityElementsHidden
      importantForAccessibility="no"
      onLayout={(event) => onWidth(event.nativeEvent.layout.width)}
      style={[style, styles.measured]}
    >
      <Runs runs={runs} fontSize={fontSize} fontFamily={fontFamily} />
    </Text>
  );
}

function Runs({ runs, fontSize, fontFamily, color, numberColor, noteColor }: {
  runs: readonly BibleRun[];
  fontSize: number;
  fontFamily: string;
  color?: (run: BibleRun) => string;
  numberColor?: (verse: number) => string;
  noteColor?: string;
}) {
  return runs.map((run, index) => (
    <Text
      key={index}
      style={run.kind === 'words'
        ? { fontFamily, color: color?.(run) }
        : { ...numberType(fontSize), color: run.kind === 'note' ? noteColor : numberColor?.(run.verse) }}
    >
      {run.kind === 'words' && run.text.includes(NAME) ? withName(run.text, fontSize, fontFamily) : run.text}
    </Text>
  ));
}

const NAME = 'LORD';

/** The name of God in small capitals, as a printed Bible sets it. */
function withName(text: string, fontSize: number, fontFamily: string) {
  return text.split(NAME).map((part, index) => (
    <React.Fragment key={index}>
      {index > 0 ? <>L<Text style={{ fontFamily, fontSize: Math.round(fontSize * 0.8), letterSpacing: Tracking.wider }}>ORD</Text></> : null}
      {part}
    </React.Fragment>
  ));
}

const numberSize = (fontSize: number) => Math.max(FontSize.micro, Math.round(fontSize * 0.55));
const numberType = (fontSize: number) => ({ fontSize: numberSize(fontSize), fontFamily: FontFamily.uiMedium });

type Ink = { key: string; seed: number; line: number; order: number; color: BibleHighlightColor; fresh: boolean; before: BibleRun[] | null; through: BibleRun[] | null };

/** The marker's strokes behind the words, one for each line a highlight covers. */
function BlockInk({ inks, lines, type, fontSize, fontScale, isDark, fontFamily }: {
  inks: Ink[];
  lines: BibleSetLine[];
  type: TextStyle;
  fontSize: number;
  /** The lines come as the phone set them, already grown by the system's text size. */
  fontScale: number;
  isDark: boolean;
  fontFamily: string;
}) {
  const [widths, setWidths] = useState<Record<string, number>>({});
  const fit = strokeFitFor(fontFamily);
  const learn = (key: string, width: number) => {
    setWidths((known) => (known[key] === width ? known : { ...known, [key]: width }));
  };
  // Named by the words themselves, so a new text size or a new line break is measured again.
  const nameOf = (runs: BibleRun[]) => `${type.fontSize}:${runs.map((run) => run.text).join('')}`;
  return (
    <>
      {inks.map((ink) => {
        const line = lines[ink.line];
        const start = ink.before ? widths[nameOf(ink.before)] : 0;
        const end = ink.through ? widths[nameOf(ink.through)] : line?.width;
        return (
          <React.Fragment key={ink.key}>
            {[ink.before, ink.through].map((runs, index) => (runs ? (
              <Measured key={index} runs={runs} style={type} fontSize={fontSize} fontFamily={fontFamily} onWidth={(width) => learn(nameOf(runs), width)} />
            ) : null))}
            {line && start !== undefined && end !== undefined && end > start ? (
              <MarkerInk
                line={{ ...line, x: line.x + start, width: end - start }}
                fontSize={fontSize * fontScale}
                fit={fit}
                color={ink.color}
                isDark={isDark}
                seed={ink.seed}
                order={ink.order}
                drawn={ink.fresh}
                snug={ink.before !== null}
              />
            ) : null}
          </React.Fragment>
        );
      })}
    </>
  );
}

/**
 * One paragraph or one line of a psalm. PERF: every prop is a primitive or keeps
 * its identity, so choosing a verse renders only the blocks it touches.
 */
export const ReaderBlock = React.memo(function ReaderBlock({
  block, inks, verseByVerse, showNumbers, chosen, marked, noted, dim, contentKey, layoutKey, side, rootRef,
  onPress, onPlace, fontSize, lineHeight, fontFamily, fontScale,
}: ReaderBlockProps) {
  const first = block.pieces[0];
  const nameSize = fontSize + NAME_STEP;
  const poetry = block.kind === 'line';
  const chosenVerses = useMemo(() => numbers(chosen), [chosen]);
  const notedVerses = useMemo(() => numbers(noted), [noted]);
  const inked = useMemo(() => numbers(marked), [marked]);
  const holdsChosen = chosen !== '';

  // A psalm's numbers stand in the margin, so its lines start at one edge. Larger
  // text sizes don't leave them room there.
  const numberRoom = Math.min(NUMBER_MARGIN, side);
  const marginFits = `${first.verse}`.length * numberSize(fontSize) * fontScale * 0.64 < numberRoom - Spacing['1'];
  const numberInMargin = poetry && marginFits;
  const runs = useMemo(() => blockRuns(block, { noted: notedVerses, numberInMargin, showNumbers }), [block, notedVerses, numberInMargin, showNumbers]);

  const leading = poetry ? Math.min(lineHeight, Math.round(fontSize * POETRY_LEADING)) : lineHeight;
  const type: TextStyle = { fontSize, lineHeight: leading, fontFamily, letterSpacing: Tracking.wide };

  // PERF: onTextLayout fires for every block as a chapter opens, but only a block with
  // a highlight draws from it. The lines wait in a ref and become state only then.
  const measuredLines = useRef<BibleSetLine[]>(NO_LINES);
  const [lines, setLines] = useState<BibleSetLine[]>(NO_LINES);
  const boxRef = useRef<View>(null);
  const hasInk = marked !== '';

  const report = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    boxRef.current?.measureLayout(root, (x, y, _width, height) => {
      const set = measuredLines.current;
      const total = runs.reduce((sum, run) => sum + run.text.length, 0);
      const topOf = (verse: number) => {
        const measured = verseTop(runs, set, verse);
        if (measured !== null) return measured;
        // Before the lines are known, a verse is about as far down as its share of the words.
        let before = 0;
        for (const run of runs) {
          if (run.verse === verse) break;
          before += run.text.length;
        }
        return (before / Math.max(1, total)) * height;
      };
      onPlace(contentKey, layoutKey, block.pieces.map((piece, index) => {
        const next = block.pieces[index + 1];
        return {
          verse: piece.verse,
          opens: piece.opens,
          top: y + topOf(piece.verse),
          bottom: y + (next ? topOf(next.verse) + leading : height),
        };
      }), {
        id: block.id, top: y, bottom: y + height,
        verseUnder: (fingerX, fingerY) => verseAt(runs, measuredLines.current, fingerX - x, fingerY - y),
      });
    }, () => {});
  }, [block, contentKey, layoutKey, leading, onPlace, rootRef, runs]);

  // Native resizing can finish before React receives the final window width.
  // Measure again after that commit, even when no new onLayout event fires.
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(report);
    return () => cancelAnimationFrame(frame);
  }, [report]);

  const handleTextLayout = useCallback((event: NativeSyntheticEvent<TextLayoutEventData>) => {
    const next = event.nativeEvent.lines;
    if (!next?.length) return;
    measuredLines.current = next.map(({ x, y, width, height, text }) => ({ x, y, width, height, text }));
    if (hasInk) setLines(measuredLines.current);
    report();
  }, [hasInk, report]);

  useLayoutEffect(() => {
    setLines(hasInk ? measuredLines.current : NO_LINES);
  }, [hasInk]);

  // A mark is drawn once, when it is made. One that was there when the chapter
  // opened, or that has already been drawn, is simply there.
  const [dry, setDry] = useState(marked);
  useEffect(() => {
    if (dry === marked) return;
    const timer = setTimeout(() => setDry(marked), INK_DRIES);
    return () => clearTimeout(timer);
  }, [dry, marked]);

  const inkList = useMemo(() => {
    if (!marked || lines.length === 0) return [];
    const dried = new Set(dry.split(','));
    const groups: { from: number; to: number; color: BibleHighlightColor; fresh: boolean; order: number }[] = [];
    for (const entry of marked.split(',')) {
      const [number, color] = entry.split(':') as [string, BibleHighlightColor];
      const verse = Number(number);
      const fresh = !dried.has(entry);
      const last = groups[groups.length - 1];
      if (last && last.to === verse - 1 && last.color === color && last.fresh === fresh) last.to = verse;
      else groups.push({ from: verse, to: verse, color, fresh, order: block.pieces.find((piece) => piece.verse === verse)?.part ?? 0 });
    }
    return groups.flatMap((group) => markLines(runs, lines, group.from, group.to).map((mark, index): Ink => ({
      ...mark, key: `${group.from}:${mark.line}:${group.color}`, seed: group.from * 31 + mark.line, order: group.order + index, color: group.color, fresh: group.fresh,
    })));
  }, [block.pieces, dry, lines, marked, runs]);

  const press = useSharedValue(1);
  const lit = useSharedValue(holdsChosen ? 1 : 0);
  useEffect(() => {
    lit.value = withTiming(holdsChosen ? 1 : 0, Move.arrive);
  }, [holdsChosen, lit]);
  const inkStyle = useAnimatedStyle(() => ({
    opacity: press.value * (1 - dim.value * (1 - lit.value) * (1 - RESTING_INK)),
  }));

  const answer = useCallback((x: number, y: number) => {
    const verse = verseAt(runs, measuredLines.current, x, y);
    if (verse !== null) onPress(verse);
  }, [onPress, runs]);

  // Holding a verse belongs to the page, since the finger goes on to other blocks.
  const gesture = useMemo(() => Gesture.Tap()
    .maxDuration(HOLD_MS)
    .maxDistance(TAP_MAX_DISTANCE)
    .onBegin(() => {
      'worklet';
      press.value = withTiming(PressOpacity.default, Move.answer);
    })
    .onEnd((event) => {
      'worklet';
      runOnJS(answer)(event.x, event.y);
    })
    .onFinalize(() => {
      'worklet';
      press.value = withTiming(1, Move.answer);
    }), [answer, press]);

  const colorOf = ({ verse, said }: BibleRun) => {
    const { red, text } = inked.has(verse) ? inks.onInk : inks;
    const ink = said ? red : text;
    return holdsChosen && !chosenVerses.has(verse) ? alpha(ink, RESTING_INK) : ink;
  };
  const numberColorOf = (verse: number) => (chosenVerses.has(verse) ? inks.accent : inks.number);

  return (
    <View
      collapsable={false}
      onLayout={report}
      style={{ marginTop: spaceAbove(block, { lineHeight, leading, verseByVerse }) }}
    >
      {block.name ? (
        <Text
          key={fontScale}
          maxFontSizeMultiplier={0}
          accessibilityRole="header"
          style={[styles.name, { color: inks.text, fontFamily, fontSize: nameSize, lineHeight: Math.round(nameSize * 1.4) }]}
        >
          {block.name}
        </Text>
      ) : null}
      <GestureDetector gesture={gesture}>
        <Animated.View
          ref={boxRef}
          collapsable={false}
          style={[block.inset ? { marginLeft: Math.round(fontSize * INSET) } : null, inkStyle]}
          {...(verseByVerse ? {
            accessible: true,
            testID: `bible-verse-${first.verse}`,
            accessibilityLabel: `Verse ${first.verse}: ${first.text}`,
            accessibilityState: { selected: holdsChosen },
            accessibilityHint: 'Double tap to select this verse for highlighting, notes, or sharing',
          } : null)}
        >
          <BlockInk inks={inkList} lines={lines} type={type} fontSize={fontSize} fontScale={fontScale} isDark={inks.isDark} fontFamily={fontFamily} />
          {showNumbers && numberInMargin && first.opens ? (
            <Text
              key={`number-${fontScale}`}
              maxFontSizeMultiplier={0}
              style={[styles.marginNumber, { left: -numberRoom - (block.inset ? Math.round(fontSize * INSET) : 0), width: numberRoom - NUMBER_GAP }, numberType(fontSize), { lineHeight: leading, color: numberColorOf(first.verse) }]}
            >
              {first.verse}
            </Text>
          ) : null}
          <BibleVerseText
            layoutKey={`${contentKey}:${layoutKey}:${noted}`}
            onTextLayout={handleTextLayout}
            style={[type, { color: inks.text }]}
          >
            <Runs runs={runs} fontSize={fontSize} fontFamily={fontFamily} color={colorOf} numberColor={numberColorOf} noteColor={inks.accent} />
          </BibleVerseText>
          {verseByVerse ? null : block.pieces.map((piece) => (piece.opens ? <VerseMarker key={piece.verse} block={block} verse={piece.verse} /> : null))}
        </Animated.View>
      </GestureDetector>
    </View>
  );
});

/** Nothing to see. It lets the device tests find a verse inside a paragraph. */
function VerseMarker({ block, verse }: { block: BibleBlock; verse: number }) {
  const lengths = block.pieces.map((piece) => piece.text.length);
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const index = block.pieces.findIndex((piece) => piece.verse === verse);
  const middle = lengths.slice(0, index).reduce((sum, length) => sum + length, 0) + lengths[index] / 2;
  return <View pointerEvents="none" testID={`bible-verse-${verse}`} style={[styles.marker, { top: `${(middle / total) * 100}%` }]} />;
}

function spaceAbove(block: BibleBlock, { lineHeight, leading, verseByVerse }: { lineHeight: number; leading: number; verseByVerse: boolean }): number {
  if (block.name) return Spacing['9'];
  if (verseByVerse) return Spacing['4'];
  if (block.kind === 'line') {
    // A little more before each verse, and a clear break before a stanza.
    const pause = block.gap ? 0.7 : block.pieces[0].opens && !block.inset ? 0.18 : 0;
    return lineHeight - leading + Math.round(lineHeight * pause);
  }
  return Math.round(lineHeight * (block.gap ? 0.9 : 0.5));
}

const styles = StyleSheet.create({
  name: { marginBottom: Spacing['3'], opacity: Veil.strong },
  marginNumber: { position: 'absolute', top: 0, textAlign: 'right' },
  measured: { position: 'absolute', top: 0, left: 0, opacity: 0 },
  marker: { position: 'absolute', left: 0, right: 0, height: Stroke.line },
});
