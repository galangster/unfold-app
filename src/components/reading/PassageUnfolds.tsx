import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, findNodeHandle, StyleSheet, useWindowDimensions, View, type ScrollView, type Text as NativeText } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DotsThreeIcon } from '@/components/icons';
import { LightPool } from '@/components/light/LightPool';
import { MarginThread } from '@/components/light/MarginThread';
import { useLight } from '@/components/light/useLight';
import { ReaderText as Text } from '@/components/reading/ReaderText';
import { ScriptureVerseBlock, type ScriptureTextStyle } from '@/components/reading/ScriptureVerseBlock';
import { alpha } from '@/components/ui/utils/alpha';
import { Button } from '@/components/ui/Button';
import { CloseButton } from '@/components/ui/CloseButton';
import { PressScale } from '@/components/ui/PressScale';
import { beat, Move } from '@/constants/animations';
import { Glowing, LightMove } from '@/constants/light';
import { IconSize, IconWeight, Layer, Page, Size, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useHiddenTabBar } from '@/hooks/useHiddenTabBar';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useBibleChapter } from '@/hooks/useBibleChapter';
import type { VersePassage } from '@/lib/bible-api';
import { formatScriptureReference } from '@/lib/bible-constants';
import { layoutChapter, type BibleBlock } from '@/lib/bible-layout';
import { Touch } from '@/lib/haptics';
import { toSuperscript } from '@/lib/superscript';
import { useTheme } from '@/lib/theme';

/** Where the words of the passage stand in the window, and how they are set. */
export interface UnfoldFrom {
  top: number;
  left: number;
  width: number;
  height: number;
  passage: VersePassage;
  textStyle: ScriptureTextStyle;
}

interface PassageUnfoldsProps {
  from: UnfoldFrom;
  /** The widest a line of the reading gets. */
  readableWidth: number;
  /** The space beside the words of the reading. */
  pageSide: number;
  onClosed: () => void;
  onOpenBible: () => void;
  /** Saving, copying and explaining the passage. */
  onMore: () => void;
  /** The chapter can't be read on this phone. */
  onFailed: () => void;
}

/** The verses come out of the words once the page behind them has gone quiet. */
const AFTER_VEIL = beat(1);
/** On the way back the page returns once the verses are nearly in. */
const BEFORE_VEIL = beat(2);
const POOL_HEIGHT = 300;
/** How much wider than the words their light is. */
const POOL_REACH = 1.7;

/** The part of the chapter on one side of the passage, in its own paragraphs and lines. */
const blocksWhere = (blocks: readonly BibleBlock[], keep: (verse: number) => boolean) => blocks
  .map((block) => ({ ...block, pieces: block.pieces.filter(({ verse }) => keep(verse)) }))
  .filter(({ pieces }) => pieces.length > 0);

/**
 * The passage of a reading opens into its chapter without leaving the page: its
 * words stay where they are, and the verses before and after come out of it.
 * It fills whatever holds the reading, which on two pages is one of them.
 */
export function PassageUnfolds({ from, readableWidth, pageSide, onClosed, onOpenBible, onMore, onFailed }: PassageUnfoldsProps) {
  const { colors, isDark } = useTheme();
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { passage } = from;
  const textStyle = { ...from.textStyle, color: colors.text };
  useHiddenTabBar();
  const { data: verses, isError } = useBibleChapter({ bookId: passage.bookId, chapter: passage.chapter, translation: passage.translation, prefetch: false });
  const first = passage.verses[0].verse;
  const last = passage.verses[passage.verses.length - 1].verse;
  const blocks = useMemo(
    () => (verses ? layoutChapter({ bookId: passage.bookId, chapter: passage.chapter, verses, translation: passage.translation, layout: 'paragraphs' }) : []),
    [passage, verses],
  );

  const failed = isError || verses?.length === 0;
  useEffect(() => { if (failed) onFailed(); }, [failed, onFailed]);

  // ─── The page it fills ────────────────────────────────────────────────────
  const root = useRef<View>(null);
  const [page, setPage] = useState<{ x: number; y: number; width: number; height: number; /** The width it opened in. */ opened: number } | null>(null);
  const measure = useCallback(() => {
    root.current?.measureInWindow((x, y, width, height) => {
      if (width > 0) setPage((known) => ({ x, y, width, height, opened: known?.opened ?? width }));
    });
  }, []);
  // The words no longer lie on their own once the device is turned or folded, or the margins change.
  const [openedMeasure] = useState(readableWidth);
  const turned = page !== null && (page.width !== page.opened || readableWidth !== openedMeasure);
  const wide = page ? Math.min(page.width - pageSide * 2, readableWidth) : 0;
  const words = page && !turned
    ? { left: from.left - page.x, top: from.top - page.y, width: from.width }
    : { left: page ? (page.width - wide) / 2 : 0, top: Size.action, width: wide };
  const foot = page ? Math.max(0, insets.bottom - (windowHeight - page.y - page.height)) : insets.bottom;
  const [wordsHeight, setWordsHeight] = useState(from.height);

  // ─── Opening and closing ──────────────────────────────────────────────────
  const scroll = useRef<ScrollView>(null);
  const title = useRef<NativeText>(null);
  /** How far the verses before the passage reach. */
  const [above, setAbove] = useState<number | null>(null);
  const [length, setLength] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const leaving = useRef(false);
  const veil = useSharedValue(0);
  const out = useSharedValue(0);

  // Once the page is long enough to stand where the reading does, and again in the new place after a turn.
  const isLongEnough = above !== null && page !== null && length >= above + page.height - 1;
  useEffect(() => {
    if (isLongEnough && !leaving.current) scroll.current?.scrollTo({ y: above, animated: false });
  }, [above, isLongEnough]);
  useEffect(() => {
    if (!isLongEnough || isOpen || leaving.current) return;
    setIsOpen(true);
    veil.value = reducedMotion ? 1 : withTiming(1, Move.arrive);
    out.value = reducedMotion ? 1 : withDelay(AFTER_VEIL, withTiming(1, LightMove.gather));
  }, [isLongEnough, isOpen, out, reducedMotion, veil]);
  useEffect(() => {
    const heading = isOpen && title.current && findNodeHandle(title.current);
    if (heading) AccessibilityInfo.setAccessibilityFocus(heading);
  }, [isOpen]);

  const close = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    const gone = (done?: boolean) => { 'worklet'; if (done) runOnJS(onClosed)(); };
    if (turned || !isOpen) {
      out.value = withTiming(0, Move.settle);
      veil.value = withTiming(0, Move.settle, gone);
      return;
    }
    // The passage goes back to where it stood, and the reading is there under it.
    scroll.current?.scrollTo({ y: above ?? 0, animated: !reducedMotion });
    out.value = withTiming(0, Move.settle);
    veil.value = withDelay(reducedMotion ? 0 : BEFORE_VEIL, withTiming(0, Move.settle, gone));
  }, [above, isOpen, onClosed, out, reducedMotion, turned, veil]);
  // The reading stays behind when another tab is opened over it, and back belongs to that one then.
  useFocusEffect(useCallback(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    return () => back.remove();
  }, [close]));

  const ground = useAnimatedStyle(() => ({ opacity: veil.value }));
  // Turned, nothing lies under the words that they could go back to.
  const all = useAnimatedStyle(() => ({ opacity: turned ? veil.value : 1 }));
  const before = useAnimatedStyle(() => ({ opacity: out.value, transform: [{ translateY: (1 - out.value) * Spacing['10'] }] }));
  const after = useAnimatedStyle(() => ({ opacity: out.value, transform: [{ translateY: (out.value - 1) * Spacing['10'] }] }));
  const shown = useAnimatedStyle(() => ({ opacity: out.value }));

  const chapterOf = (keep: (verse: number) => boolean) => blocksWhere(blocks, keep).map(({ id, kind, inset, gap, pieces }, index) => (
    <Text
      key={id}
      style={[textStyle, {
        color: colors.textMuted,
        marginLeft: inset ? Spacing['5'] : 0,
        marginTop: index === 0 ? 0 : gap || kind === 'prose' ? Spacing['4'] : 0,
      }]}
    >
      {pieces.map(({ verse, text, opens }) => `${opens ? `${toSuperscript(verse)} ` : ''}${text.trim()}`).join(' ')}
    </Text>
  ));
  const poolWidth = words.width * POOL_REACH;

  return (
    <View
      ref={root}
      collapsable={false}
      onLayout={measure}
      // Until the chapter is here, the reading under it can still be touched.
      pointerEvents={isOpen ? 'auto' : 'none'}
      accessibilityViewIsModal={isOpen}
      onAccessibilityEscape={close}
      style={[StyleSheet.absoluteFill, styles.page]}
      testID="passage-unfolds"
    >
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }, ground]} />
      {page ? (
        <Animated.View style={[StyleSheet.absoluteFill, all]}>
          <Animated.ScrollView
            testID="unfold-chapter"
            ref={scroll as never}
            showsVerticalScrollIndicator={false}
            onContentSizeChange={(_width, height) => setLength(height)}
            // Until it stands where the reading does, the reading itself is seen.
            style={{ opacity: isOpen ? 1 : 0 }}
            contentContainerStyle={{
              paddingTop: words.top,
              paddingLeft: words.left,
              width: words.left + words.width,
              paddingBottom: foot + Spacing['32'],
              minHeight: (above ?? 0) + page.height,
            }}
          >
            {verses?.length ? (
              <Animated.View testID="unfold-before" onLayout={({ nativeEvent }) => setAbove(nativeEvent.layout.height)} style={[styles.before, before]}>
                <Text ref={title} accessibilityRole="header" style={[styles.chapter, { color: colors.text }]}>
                  {formatScriptureReference(passage.bookName, passage.chapter)}
                </Text>
                {chapterOf((verse) => verse < first)}
              </Animated.View>
            ) : null}
            <View onLayout={({ nativeEvent }) => setWordsHeight(nativeEvent.layout.height)}>
              <Animated.View pointerEvents="none" style={[styles.pool, { left: (words.width - poolWidth) / 2, top: (wordsHeight - POOL_HEIGHT) / 2 }, shown]}>
                <LightPool width={poolWidth} height={POOL_HEIGHT} color={light} strength={Glowing.passage[mode]} />
              </Animated.View>
              {isOpen ? <Animated.View style={shown}><MarginThread now top={0} bottom={wordsHeight} left={-Math.min(words.left, pageSide) / 2} delay={AFTER_VEIL} /></Animated.View> : null}
              <ScriptureVerseBlock passage={passage} textStyle={textStyle} mutedColor={colors.textMuted} isDark={isDark} />
            </View>
            <Animated.View style={[styles.after, after]}>{chapterOf((verse) => verse > last)}</Animated.View>
          </Animated.ScrollView>
          <Animated.View pointerEvents="box-none" style={[styles.head, shown]}>
            <LinearGradient pointerEvents="none" colors={[colors.background, alpha(colors.background, 0)]} locations={[0.55, 1]} style={StyleSheet.absoluteFill} />
            <PressScale accessibilityRole="button" accessibilityLabel="More for this passage" accessibilityHint="Save, copy or explain it" onPress={() => { Touch.tap(); onMore(); }} style={styles.more} testID="unfold-more">
              <DotsThreeIcon size={IconSize['2xl']} color={colors.textMuted} weight={IconWeight.firm} />
            </PressScale>
            <CloseButton on="page" accessibilityLabel="Back to your reading" onPress={() => { Touch.tap(); close(); }} testID="unfold-close" />
          </Animated.View>
          <Animated.View pointerEvents="box-none" style={[styles.foot, { paddingBottom: foot + Spacing['3'] }, shown]}>
            <LinearGradient pointerEvents="none" colors={[alpha(colors.background, 0), colors.background]} locations={[0, 0.4]} style={StyleSheet.absoluteFill} />
            <Button variant="soft" shape="pill" label="Read on in the Bible" onPress={onOpenBible} testID="unfold-read-on" />
          </Animated.View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { zIndex: Layer.menu },
  before: { paddingBottom: Spacing['4'] },
  chapter: { ...Type.block.title['2xl'], marginBottom: Spacing['4'] },
  after: { paddingTop: Spacing['4'] },
  pool: { position: 'absolute' },
  head: {
    position: 'absolute', top: 0, left: 0, right: 0, height: Size.action,
    paddingRight: Page.gutter - Spacing['3'], flexDirection: 'row', justifyContent: 'flex-end',
  },
  more: { width: Size.touch, height: Size.touch, alignItems: 'center', justifyContent: 'center' },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: Size.touch, alignItems: 'center' },
});
