/** @jsxImportSource react */
import React, { useState, useCallback, useMemo, useRef, useEffect, useLayoutEffect } from 'react';
import { View, TouchableOpacity, StyleSheet, TextInput, Platform, Keyboard, UIManager, type LayoutChangeEvent, type NativeSyntheticEvent, type NativeScrollEvent, type ScrollView } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { adaptiveFrameStyle, chapterSwipeMetrics } from '@/lib/adaptive-layout';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import Animated, { FadeIn, FadeOut, useSharedValue, useAnimatedStyle, useAnimatedScrollHandler, withTiming, withDelay, withSpring, withSequence, withRepeat,runOnJS, useReducedMotion } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import * as Clipboard from 'expo-clipboard';
import { MMKV } from 'react-native-mmkv';
import { CaretRightIcon, CaretLeftIcon, GearSixIcon, ListBulletsIcon, XIcon, BookOpenIcon, HighlighterCircleIcon, NotePencilIcon, NotepadIcon, UploadSimpleIcon, LockSimpleIcon } from '@/components/icons';
import { FontFamily, FontSize, Tracking, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { LinearGradient } from 'expo-linear-gradient';
import { HIGHLIGHT_COLORS, highlighterStrokeGradientFor, strokeFitFor } from '@/constants/bible-highlight-colors';
import { buildVerseColorMap } from '@/lib/bible-verse-highlight-map';
import { Spacing, IconSize, PressOpacity } from '@/constants/spacing';
import { Delay, Duration, Ease, Loop, Narrative, Spring, beat } from '@/constants/animations';
import { Shadow, elevated } from '@/constants/shadows';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore } from '@/lib/store';
import { planHighlightApplication, planHighlightRemoval } from '@/lib/bible-highlight-overlap';
import { useReadingFont } from '@/lib/useReadingFont';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { useBibleChapter } from '@/hooks/useBibleChapter';
import { buildBibleReaderLayoutKey, findVisibleVerseAnchor, isCurrentBibleLayoutReport, resolveActiveVerseScrollTarget, resolveBibleReaderLocation, resolveBibleResizeVerseAnchor, resolveInitialVerseAnchor, resolveRecordedVerseAnchor, resolveTargetVerse, resolveTranslationRefreshVerse, resolveVerseScrollTarget, shouldFlashVerseForScroll } from '@/lib/bible-reader-params';
import { useBibleDb } from '@/hooks/useBibleDb';
import { BIBLE_BOOKS, getNextChapter, getPreviousChapter, formatScriptureReference } from '@/lib/bible-constants';
import type { BibleTranslation } from '@/lib/bible-db';
import { BibleVerseText } from '@/components/bible/BibleVerseText';
import { ReadingSettingsSheet } from '@/components/bible/ReadingSettingsSheet';
import { BookChapterNavigator } from '@/components/bible/BookChapterNavigator';
import { DownloadBibleSheet } from '@/components/bible/DownloadBibleSheet';
import { BibleNoteSheet } from '@/components/bible/BibleNoteSheet';
import type { BibleHighlightColor } from '@/lib/store';
import { useUIState } from '@/lib/ui-state';
import { Sheet, alpha } from '@/components/ui';
import { stripHtml, isHtmlContent } from '@/lib/note-html';
import { isRedLetterVerse } from '@/lib/red-letter-verses';
import { getSectionHeadings } from '@/lib/bible-section-headings';
import {
  BIBLE_SELECTED_OVERLAY_BG,
  getBibleHighlightStrokeStyle,
  getBibleTextOverlayStyle,
  nextBibleTabBarStateAfterActions,
  type BibleTextLine,
} from '@/lib/bible-reader-visuals';
import { PremiumFeatureSheet } from '@/components/PremiumFeatureSheet';
import { ScriptureExplainSheet } from '@/components/ScriptureExplainSheet';
import { beginQuestionAbout } from '@/lib/ask-companion';
import { isHighlightColorFree } from '@/lib/premium-gating';
import { buildSelectedPassageForExplanation } from '@/lib/bible-reader-explain';
import type { ScriptureExplainRequest } from '@/lib/scripture-explain-api';
import { Fixed, DarkColors, LightColors } from '@/constants/colors';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { SideRailButton, SideRailGroup, SideRailTools } from '@/components/SideRail';
import { PressScale } from '@/components/ui/PressScale';
import { useSideRail, useTabBarContentHeight } from '@/hooks/useSideRail';
// VerseShareModal removed — now uses share-card route

/** A section heading is one point above the reader's own text size. */
const HEADING_STEP = 1;
const HEADER_HEIGHT = 52;

// Header overlap: content has paddingTop for the header, but onLayout Y is relative
// to the content container (after padding). scrollTo y=0 puts the first verse behind the header.
// Subtract a small offset so the target verse sits visibly below the header, not behind it.
// Module-scoped so the scroll-to-verse callbacks can keep empty dep arrays.
const headerOverlap = 12; // slight breathing room below the fixed header

/* ─────────────────────────────────────────────────────────
 * ANIMATION STORYBOARD — Bible Reader
 *
 *  Verse content:    400ms  fade in on chapter load
 *  Context bar:      180ms  enter (fade + slide up 8px, ease-out-quart)
 *                    100ms  exit (fade only)
 *  Verse flash:      spring in (stiffness 400, damping 20)
 *                    600ms  hold → 600ms fade out (ease-in-cubic)
 *  Toast:            200ms  enter (fade)
 *                    150ms  exit (fade)
 *  Swipe nav:        horizontal pan > 50px + velocity > 400
 *                    triggers chapter change (fade in via verse content)
 * ───────────────────────────────────────────────────────── */

const ANIM = {
  verseFade:     Duration.fast,     // verse content fade in (speed over delight)
  contextEnter:  Duration.fast,   // context bar enter (fade + slide)
  contextExit:   Duration.instant,   // context bar exit (fade only)
  flashHold:     Narrative.reveal,   // flash highlight hold before fade
  flashOut:      Narrative.reveal,   // flash highlight fade out
  toastEnter:    Duration.normal,   // toast fade in
  toastExit:     Duration.fast,   // toast fade out
};

const EASE_OUT_QUART = Ease.out;

// ─── Chapter swipe config ─────────────────────────────────────────────────
// Activate horizontal swipe only after deliberate 20px intent (protects taps + text selection)
const SWIPE_ACTIVATE_X = 20;
// Fail the pan gesture promptly if vertical scroll starts — ScrollView wins
const SWIPE_FAIL_Y = 15;
const SWIPE_VELOCITY_THRESHOLD = 500;
// Rubber-band divisor when there's no chapter to navigate to
const EDGE_RESISTANCE = 3;
// Duration of the "slide off screen" exit after commit
const NAV_EXIT_DURATION = Duration.fast;
// Spring back when gesture ends without commit (clamped, so it never overshoots)
const SWIPE_SPRING_BACK = Spring.release;

// ─── One-time chapter-swipe discoverability hint ──────────────────────────
// Chapter swipe has no visible affordance, so the edge arrow briefly peeks
// on its own the first time ever a chapter loads. Persisted so it shows once.
const bibleReaderHints = new MMKV({ id: 'unfold-bible-reader-hints' });
const HAS_SEEN_SWIPE_HINT_KEY = 'hasSeenChapterSwipeHint';
const SWIPE_HINT_PEEK_DURATION = Duration.normal;

/** Pure decision: should the one-time swipe hint play on this load? */
export function shouldPlaySwipeHint(params: {
  hasSeenHint: boolean;
  reducedMotion: boolean;
  canSwipe: boolean;
}): boolean {
  return !params.hasSeenHint && !params.reducedMotion && params.canSwipe;
}

// ─── Verse Item with per-line highlight via onTextLayout ────────────────────

// Max finger movement (px) before a tap is cancelled — prevents verse selection
// during swipe attempts. Creates clear zones:
//   0-8px  → tap (verse selected)
//   8-20px → dead zone (nothing fires)
//   20px+  → Pan activates (chapter swipe)
const VERSE_TAP_MAX_DISTANCE = 8;

// Shared "no measurement" value so setting it again is a no-op for React.
const EMPTY_LINES: BibleTextLine[] = [];

const CHAPTER_SKELETON_WIDTHS = ['100%', '94%', '88%', '100%', '76%', '96%', '90%', '62%'] as const;

function BibleChapterSkeleton({ colors }: { colors: { text: string } }) {
  const reducedMotion = useReducedMotion();
  const pulse = useSharedValue(reducedMotion ? 0.55 : 0.38);
  const pulseStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));

  useEffect(() => {
    if (reducedMotion) return;
    pulse.value = withRepeat(
      withSequence(
        withTiming(0.62, { duration: Loop.breath, easing: Ease.loop }),
        withTiming(0.38, { duration: Loop.breath, easing: Ease.loop }),
      ),
      -1,
      false,
    );
  }, [pulse, reducedMotion]);

  const block = alpha(colors.text, 0.07);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading chapter"
      style={styles.loadingContainer}
    >
      {CHAPTER_SKELETON_WIDTHS.map((width, index) => (
        <Animated.View
          key={index}
          style={[styles.loadingLine, { width, backgroundColor: block }, pulseStyle]}
        />
      ))}
    </View>
  );
}

// PERF: every prop below must be referentially stable across parent renders or
// React.memo is defeated and a single selection/toast/keyboard state change
// re-renders the whole chapter (176 rows in Psalm 119). That is why `onPress`
// and `onLayout` take the verse number instead of being pre-bound closures —
// the parent passes ONE useCallback-stable function to every row, and the row
// binds its own verse number inside.
const VerseItem = React.memo(function VerseItem({
  verse,
  sectionHeading,
  fontSize,
  lineHeight,
  fontFamily,
  fontScale,
  isSelected,
  highlightColor,
  hasNote,
  isFlashing,
  isRedLetter,
  isDark,
  textColor,
  numberColor,
  accentColor,
  contentKey,
  layoutKey,
  contentRootRef,
  onPress,
  onLayout,
}: {
  verse: { verse: number; text: string };
  /** Section heading rendered above this verse, if the chapter has one here. */
  sectionHeading?: string;
  fontSize: number;
  lineHeight: number;
  fontFamily: string;
  /**
   * The system text size. It keys the native Text hosts. iOS can paint larger
   * Dynamic Type glyphs before a host invalidates its measured bounds, which
   * dropped the last line of a verse when the text size changed with the reader
   * open; a new host re-measures. ReaderText does the same for the devotional
   * reader but also sets a 1.8 scaling cap, so it is not used here and the
   * Bible text keeps its current scaling.
   */
  fontScale: number;
  isSelected: boolean;
  highlightColor?: BibleHighlightColor;
  hasNote: boolean;
  isFlashing: boolean;
  isRedLetter: boolean;
  isDark: boolean;
  textColor: string;
  /** Verse numbers: quieter than the words, still readable. */
  numberColor: string;
  accentColor: string;
  contentKey: string;
  layoutKey: string;
  contentRootRef: React.RefObject<View | null>;
  onPress: (verseNum: number) => void;
  onLayout: (contentKey: string, layoutKey: string, verseNum: number, y: number) => void;
}) {
  // PERF: onTextLayout fires for every verse when the chapter mounts (176
  // times in Psalm 119) and again whenever a row's text re-lays out, but a row
  // only draws from it while it shows a selection/highlight overlay. The
  // measurement is parked in a ref and promoted to render state only while an
  // overlay is visible, so mounting a chapter no longer re-renders every row.
  const measuredLinesRef = useRef<BibleTextLine[]>(EMPTY_LINES);
  const [textLines, setTextLines] = useState<BibleTextLine[]>(EMPTY_LINES);
  const verseNum = verse.verse;
  const rowRef = useRef<View>(null);
  // Native resizing can finish before React receives the final window width.
  // Measure again after that commit, even when no new onLayout event fires.
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => {
      const root = contentRootRef.current;
      if (root) rowRef.current?.measureLayout(root, (_x, y) => {
        onLayout(contentKey, layoutKey, verseNum, y);
      }, () => {});
    });
    return () => cancelAnimationFrame(frame);
  }, [contentKey, layoutKey, contentRootRef, onLayout, verseNum]);
  const reducedMotion = useReducedMotion();

  // Flash animation: quick fade in → hold → smooth fade out
  const flashOpacity = useSharedValue(0);
  useEffect(() => {
    if (isFlashing) {
      if (reducedMotion) {
        // Skip the fade choreography — jump to the flash color, then clear after the hold.
        flashOpacity.value = 1;
        flashOpacity.value = withDelay(ANIM.flashHold, withTiming(0, { duration: 0 }));
        return;
      }
      // Fast fade in (200ms), then after holding, fade out over 600ms
      flashOpacity.value = withTiming(1, { duration: Duration.normal, easing: EASE_OUT_QUART }, () => {
        // After reaching full opacity, hold then fade out
        flashOpacity.value = withDelay(ANIM.flashHold,
          withTiming(0, { duration: ANIM.flashOut, easing: Ease.out }),
        );
      });
    } else {
      flashOpacity.value = 0;
    }
  }, [flashOpacity, isFlashing, reducedMotion]);

  const flashStyle = useAnimatedStyle(() => ({
    opacity: flashOpacity.value,
  }));

  // Press-down opacity feedback (replaces TouchableOpacity's activeOpacity)
  const pressOpacity = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({
    opacity: pressOpacity.value,
  }));

  // Tap gesture with maxDistance — cancels if finger moves >8px (swipe intent)
  const tapGesture = useMemo(() =>
    Gesture.Tap()
      .maxDistance(VERSE_TAP_MAX_DISTANCE)
      .onBegin(() => {
        'worklet';
        pressOpacity.value = withTiming(0.8, { duration: Duration.instant });
      })
      .onEnd(() => {
        'worklet';
        runOnJS(onPress)(verseNum);
      })
      .onFinalize(() => {
        'worklet';
        pressOpacity.value = withTiming(1, { duration: Duration.instant });
      }),
    [onPress, pressOpacity, verseNum],
  );

  // Row layout capture for scroll-to-verse. Bound here (not in the parent's
  // map callback) so the parent can pass one stable `onLayout` to every row.
  const handleLayout = useCallback(
    (e: LayoutChangeEvent) => onLayout(contentKey, layoutKey, verseNum, e.nativeEvent.layout.y),
    [contentKey, layoutKey, onLayout, verseNum],
  );

  const hasOverlay = isSelected || !!highlightColor;

  // Selection: subtle text-line mark, not a chunky inverted block.
  const selectionBg = isDark ? BIBLE_SELECTED_OVERLAY_BG.dark : BIBLE_SELECTED_OVERLAY_BG.light;

  // Saved highlight: the felt-tip stroke, same ink as the devotional.
  const stroke = highlightColor ? highlighterStrokeGradientFor(highlightColor, isDark) : undefined;
  const strokeFit = strokeFitFor(fontFamily);

  // Flash highlight color — white glow on dark, subtle gray on light
  const flashBg = (isDark ? DarkColors : LightColors).buttonBackgroundPressed;

  // Red-letter: bright warm red for Jesus's words
  const redLetterColor = isDark ? Fixed.redLetterDark : Fixed.redLetterLight;
  const selectedTextColor = isSelected ? (isDark ? Fixed.selectedVerseDark : Fixed.selectedVerseLight) : undefined;
  const displayText = selectedTextColor ?? (isRedLetter ? redLetterColor : textColor);

  const handleTextLayout = useCallback((e: any) => {
    const lines = e.nativeEvent.lines;
    if (lines?.length > 0) {
      const measured: BibleTextLine[] = lines.map((l: any) => ({
        x: l.x, y: l.y, width: l.width, height: l.height,
      }));
      measuredLinesRef.current = measured;
      // Only a visible overlay renders from the lines; hidden rows keep the
      // measurement in the ref without a state write (and a re-render).
      if (hasOverlay) setTextLines(measured);
    }
  }, [hasOverlay]);

  // Promote the parked measurement the moment an overlay is needed — a layout
  // effect so the rects land in the synchronous follow-up render — and drop it
  // when the overlay goes away so a stale measurement is never drawn. On mount
  // (no overlay) this sets the initial EMPTY_LINES again, which React skips.
  useLayoutEffect(() => {
    setTextLines(hasOverlay ? measuredLinesRef.current : EMPTY_LINES);
  }, [hasOverlay]);

  const verseNumSize = Math.max(11, Math.round(fontSize * 0.55));

  const headingSize = fontSize + HEADING_STEP;

  return (
    <View ref={rowRef} collapsable={false} onLayout={handleLayout}>
      {/* Section heading before this verse */}
      {sectionHeading ? (
        <Text key={fontScale} style={[
          styles.sectionHeading,
          {
            color: textColor,
            fontFamily,
            fontSize: headingSize,
            lineHeight: Math.round(headingSize * 1.4),
          },
        ]}>
          {sectionHeading}
        </Text>
      ) : null}
      <GestureDetector gesture={tapGesture}>
      <Animated.View
        style={[styles.verseRow, pressStyle]}
        accessible
        testID={`bible-verse-${verse.verse}`}
        accessibilityLabel={`Verse ${verse.verse}: ${verse.text}`}
        accessibilityState={{ selected: isSelected }}
        accessibilityHint="Double tap to select this verse for highlighting, notes, or sharing"
      >
        {/* Flash highlight overlay (full row, fades in then out) — always mounted so animation plays */}
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: flashBg, borderRadius: Radius.tag, marginHorizontal: -Spacing['1.5'], marginVertical: -Spacing['0.5'] },
            flashStyle,
          ]}
          pointerEvents="none"
        />

        {/* Per-line selection rectangles (behind text) */}
        {isSelected && textLines.map((line, i) => (
          <View
            key={i}
            style={[
              getBibleTextOverlayStyle(line, isDark ? 'selectedDark' : 'selectedLight'),
              { backgroundColor: selectionBg },
            ]}
          />
        ))}

        {/* Per-line highlighter stroke (behind text); selection paints over it */}
        {!isSelected && stroke && textLines.map((line, i) => (
          <LinearGradient
            key={i}
            colors={stroke.colors}
            locations={stroke.locations}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0.18 }} // ≈ the CSS stroke's 100deg
            pointerEvents="none"
            style={getBibleHighlightStrokeStyle(line, fontSize, strokeFit)}
          />
        ))}

        {/* Text */}
        <BibleVerseText
          layoutKey={`${contentKey}:${layoutKey}:${hasNote}`}
          onTextLayout={handleTextLayout}
          style={{
            fontSize,
            lineHeight,
            fontFamily,
            color: displayText,
            letterSpacing: Tracking.wide,
          }}
        >
          <Text style={{
            fontSize: verseNumSize,
            lineHeight,
            fontFamily: FontFamily.uiMedium,
            color: isSelected ? displayText : numberColor,
          }}>
            {verse.verse}{' '}
          </Text>
          {hasNote && (
            <Text
              style={{
                fontSize: Math.max(8, Math.round(fontSize * 0.5)),
                lineHeight,
                fontFamily: FontFamily.uiMedium,
                color: accentColor,
              }}
            >
              {'● '}
            </Text>
          )}
          {verse.text}
        </BibleVerseText>
      </Animated.View>
      </GestureDetector>
    </View>
  );
});

// ─── Main Screen ────────────────────────────────────────────────────────────

export default function BibleReaderScreen() {
  const { colors, isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const adaptiveLayout = useAdaptiveLayout();
  const swipeMetrics = useMemo(
    () => chapterSwipeMetrics(adaptiveLayout.readableMaxWidth),
    [adaptiveLayout.readableMaxWidth],
  );
  const swipeDistanceThreshold = swipeMetrics.distanceThreshold;
  const dragMax = swipeMetrics.dragMax;
  const arrowRevealDistance = swipeMetrics.arrowRevealDistance;
  const readerFrameStyle = adaptiveFrameStyle(adaptiveLayout.readableMaxWidth);
  const router = useRouter();
  const guardedBack = useGuardedBack();
  const params = useLocalSearchParams<{ bookId: string; chapter: string; verse?: string; fromSearch?: string }>();
  // P3-4: clamp to the canon (1–66) and to the book's real chapter count so an
  // out-of-range deep link lands on the nearest real chapter, not an empty query.
  const { bookId, chapter } = resolveBibleReaderLocation(params);

  const { isReady: isDbReady, isDownloading, progress: downloadProgress, download: downloadDb, error: downloadError } = useBibleDb();
  const bibleReaderSettings = useUnfoldStore((s) => s.bibleReaderSettings);
  const bibleHighlights = useUnfoldStore((s) => s.bibleHighlights);
  const addBibleHighlight = useUnfoldStore((s) => s.addBibleHighlight);
  const removeBibleHighlight = useUnfoldStore((s) => s.removeBibleHighlight);
  const updateBibleHighlightNote = useUnfoldStore((s) => s.updateBibleHighlightNote);
  const recordBibleReading = useUnfoldStore((s) => s.recordBibleReading);
  const bibleReadingHistory = useUnfoldStore((s) => s.bibleReadingHistory);

  const insets = useSafeAreaInsets();
  const [measuredHeaderHeight, setMeasuredHeaderHeight] = useState(0);
  const sideRail = useSideRail();
  const tabBarHeight = useTabBarContentHeight() + insets.bottom;
  const readingFont = useReadingFont();
  const book = useMemo(() => BIBLE_BOOKS.find((b) => b.id === bookId), [bookId]);
  const { verses, isLoading } = useBibleChapter({
    bookId,
    chapter,
    translation: bibleReaderSettings.translation as BibleTranslation,
  });

  const [selectedVerses, setSelectedVerses] = useState<Set<number>>(new Set());
  const [showActions, setShowActions] = useState(false);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showNavigator, setShowNavigator] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [flashVerse, setFlashVerse] = useState<number | null>(null);
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [noteText, setNoteText] = useState('');
  const noteInputRef = useRef<TextInput>(null);
  // Note viewer sheet — opened when tapping an inline note marker
  const [noteSheetHighlight, setNoteSheetHighlight] = useState<import('@/lib/store').BibleHighlight | null>(null);
  // Notebook notes anchored to the visible chapter (subtle header indicator)
  const [showChapterNotes, setShowChapterNotes] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  // Premium gating for highlight colors
  const premiumPolicy = usePremiumAccessPolicy();
  const isPremium = premiumPolicy === 'granted';
  const [showHighlightPremiumSheet, setShowHighlightPremiumSheet] = useState(false);
  // shareModalData removed — share navigates to /share-card route
  const [showExplainSheet, setShowExplainSheet] = useState(false);
  const [selectedExplanationInput, setSelectedExplanationInput] = useState<ScriptureExplainRequest | null>(null);
  // PERF: a ref, not state — nothing renders off it, and keeping it out of
  // render state is what lets `handleVerseLayout` stay referentially stable
  // (see VerseItem's memo contract).
  const pendingScrollVerseRef = useRef<number | null>(null);
  const pendingScrollFlashRef = useRef(false);
  const [scrollRequest, setScrollRequest] = useState<{ contentKey: string; layoutKey: string; verse: number; flash: boolean } | null>(null);
  const scrollRef = useRef<ScrollView | null>(null);
  const scrollNativeTargetRef = useRef<number | null>(null);
  const activeContentKeyRef = useRef('');
  const activeLayoutKeyRef = useRef('');
  const userScrollActiveRef = useRef(false);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const setScrollViewRef = useCallback((node: ScrollView | null) => {
    scrollRef.current = node;
    if (node === null) scrollNativeTargetRef.current = null;
  }, []);
  const handleScrollViewLayout = useCallback((event: LayoutChangeEvent) => {
    const target = (event.nativeEvent as { target?: number }).target;
    scrollNativeTargetRef.current = typeof target === 'number' ? target : null;
  }, []);
  const scrollReaderTo = useCallback((targetY: number, animated: boolean) => {
    userScrollActiveRef.current = false;
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ x: 0, y: targetY, animated });
    } else if (scrollNativeTargetRef.current !== null) {
      UIManager.dispatchViewManagerCommand(
        scrollNativeTargetRef.current,
        'scrollTo',
        [0, targetY, animated],
      );
    }
  }, []);
  const verseLayoutsRef = useRef<Record<number, number>>({});
  const verseContentRootRef = useRef<View>(null);
  const scrollContentReadyRef = useRef(false);
  const versesRef = useRef(verses);
  versesRef.current = verses;
  const verseLayoutsContentRef = useRef<{ chapterKey: string; contentKey: string; layoutKey: string }>({
    chapterKey: '',
    contentKey: '',
    layoutKey: '',
  });
  const chapterResumeRef = useRef<{
    chapterKey: string;
    savedVerse: number | null;
    savedVerseConsumed: boolean;
    entryVerse: number;
  }>({ chapterKey: '', savedVerse: null, savedVerseConsumed: false, entryVerse: 1 });
  const consumedExplicitTargetRef = useRef<string | null>(null);
  const persistedVerseAnchorRef = useRef<{ chapterKey: string; verse: number } | null>(null);
  const contentRestoreRef = useRef<{ contentKey: string; verse: number } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const setTabBarHidden = useUIState((state) => state.setTabBarHidden);
  const tabBarHiddenRef = useRef(false);
  // Track if tab bar was scroll-hidden BEFORE verse selection began.
  const wasScrollHiddenRef = useRef(false);

  // ─── Scroll-driven tab bar state (UI thread) ──────────────────────────────
  // Shared-value mirrors of the JS-side scroll bookkeeping. The scroll handler
  // runs as a worklet on the UI thread and only crosses back to JS on an actual
  // show/hide threshold crossing (previously a JS callback ran every 16ms and
  // read/wrote a global zustand store from the scroll path).
  const lastScrollY = useSharedValue(0);
  const tabBarHiddenSV = useSharedValue(false);
  const showActionsSV = useSharedValue(false);
  const { fontSize, lineHeightMultiplier } = bibleReaderSettings;

  // Invalidate cached verse Y positions when chapter changes. onLayout Ys are
  // specific to the rendered verses; carrying them across chapters would make
  // scroll-to-verse land on the wrong position (e.g., verse 9 of old chapter).
  const chapterKey = `${bookId}:${chapter}`;
  const readerContentKey = `${chapterKey}:${bibleReaderSettings.translation}`;
  const readerLayoutKey = buildBibleReaderLayoutKey({
    readableWidth: adaptiveLayout.readableMaxWidth,
    fontSize,
    lineHeightMultiplier,
    fontScale: adaptiveLayout.fontScale,
    fontFamily: readingFont.body,
  });
  activeContentKeyRef.current = readerContentKey;
  activeLayoutKeyRef.current = readerLayoutKey;
  if (chapterResumeRef.current.chapterKey !== chapterKey) {
    const savedVerse = resolveInitialVerseAnchor({
      bookId,
      chapter,
      history: bibleReadingHistory,
    });
    const explicitVerse = resolveTargetVerse(params.verse, undefined);
    chapterResumeRef.current = {
      chapterKey,
      savedVerse,
      savedVerseConsumed: false,
      entryVerse: explicitVerse ?? savedVerse ?? 1,
    };
  }
  if (verseLayoutsContentRef.current.contentKey !== readerContentKey) {
    const previousChapterKey = verseLayoutsContentRef.current.chapterKey;
    const persisted = persistedVerseAnchorRef.current;
    const restoreVerse = resolveTranslationRefreshVerse({
      hadPreviousContent: verseLayoutsContentRef.current.contentKey !== '',
      previousChapterKey,
      chapterKey,
      persistedPosition: persisted,
    });
    contentRestoreRef.current = restoreVerse === null
      ? null
      : { contentKey: readerContentKey, verse: restoreVerse };
    verseLayoutsRef.current = {};
    scrollContentReadyRef.current = false;
    pendingScrollVerseRef.current = null;
    pendingScrollFlashRef.current = false;
    verseLayoutsContentRef.current = { chapterKey, contentKey: readerContentKey, layoutKey: readerLayoutKey };
  } else if (verseLayoutsContentRef.current.layoutKey !== readerLayoutKey) {
    const liveVerse = resolveBibleResizeVerseAnchor({
      userScrollActive: userScrollActiveRef.current,
      layouts: verseLayoutsRef.current,
      contentOffsetY: lastScrollY.value,
      headerOffset: headerOverlap,
      persistedPosition: persistedVerseAnchorRef.current,
      chapterKey,
      entryVerse: chapterResumeRef.current.entryVerse,
    });
    userScrollActiveRef.current = false;
    persistedVerseAnchorRef.current = { chapterKey, verse: liveVerse };
    const restoreVerse = resolveTranslationRefreshVerse({
      hadPreviousContent: verseLayoutsContentRef.current.layoutKey !== '',
      previousChapterKey: verseLayoutsContentRef.current.chapterKey,
      chapterKey,
      persistedPosition: persistedVerseAnchorRef.current,
    });
    contentRestoreRef.current = restoreVerse === null
      ? contentRestoreRef.current
      : { contentKey: readerContentKey, verse: restoreVerse };
    verseLayoutsRef.current = {};
    scrollContentReadyRef.current = false;
    pendingScrollVerseRef.current = null;
    pendingScrollFlashRef.current = false;
    verseLayoutsContentRef.current = {
      ...verseLayoutsContentRef.current,
      layoutKey: readerLayoutKey,
    };
  }

  // Context bar slide-up animation
  const contextBarSlideY = useSharedValue(8);
  useEffect(() => {
    if (showActions) {
      contextBarSlideY.value = reducedMotion
        ? 0
        : withTiming(0, { duration: ANIM.contextEnter, easing: EASE_OUT_QUART });
    } else {
      contextBarSlideY.value = 8;
    }
  }, [contextBarSlideY, showActions, reducedMotion]);
  const contextBarSlideStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: contextBarSlideY.value }],
  }));

  // Track keyboard height so note input stays above keyboard
  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      (e) => setKeyboardHeight(e.endCoordinates.height)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardHeight(0)
    );
    return () => { showSub.remove(); hideSub.remove(); };
  }, []);

  // Single writer for tab bar visibility: keeps the global store, the JS ref
  // (read by the selection effects) and the UI-thread mirror in lockstep.
  const applyTabBarHidden = useCallback((hidden: boolean, mode?: 'slide' | 'instant') => {
    setTabBarHidden(hidden, mode);
    tabBarHiddenRef.current = hidden;
    tabBarHiddenSV.value = hidden;
  }, [setTabBarHidden, tabBarHiddenSV]);

  const restoreTabBarForClosedActions = useCallback(() => {
    const tabBarState = nextBibleTabBarStateAfterActions({
      showActions: false,
      wasScrollHiddenBeforeActions: wasScrollHiddenRef.current,
    });
    applyTabBarHidden(tabBarState.hidden, tabBarState.mode);
  }, [applyTabBarHidden]);

  const flashVerseBriefly = useCallback((verse: number, contentKey: string) => {
    if (activeContentKeyRef.current !== contentKey) return;
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    setFlashVerse(verse);
    flashTimerRef.current = setTimeout(() => {
      if (activeContentKeyRef.current === contentKey) setFlashVerse(null);
      flashTimerRef.current = null;
    }, 2000);
  }, []);

  // A content replacement invalidates delayed work from the prior chapter or
  // translation. Unmount uses the same cleanup path.
  useEffect(() => {
    if (scrollTimerRef.current) {
      clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = null;
    }
    if (flashTimerRef.current) {
      clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
    setFlashVerse(null);
    return () => {
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, [readerContentKey, readerLayoutKey]);

  // State-driven scroll-to-verse (runs after render when refs are guaranteed set)
  useEffect(() => {
    if (scrollRequest === null) return;
    const request = scrollRequest;
    setScrollRequest(null);
    if (!isCurrentBibleLayoutReport({
      reportContentKey: request.contentKey,
      reportLayoutKey: request.layoutKey,
      activeContentKey: activeContentKeyRef.current,
      activeLayoutKey: activeLayoutKeyRef.current,
    })) return;
    if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);

    // Delay to let navigator exit animation complete, then scroll
    scrollTimerRef.current = setTimeout(() => {
      scrollTimerRef.current = null;
      if (!isCurrentBibleLayoutReport({
        reportContentKey: request.contentKey,
        reportLayoutKey: request.layoutKey,
        activeContentKey: activeContentKeyRef.current,
        activeLayoutKey: activeLayoutKeyRef.current,
      })) return;
      const knownY = verseLayoutsRef.current[request.verse];
      if (knownY !== undefined) {
        scrollReaderTo(Math.max(0, knownY - headerOverlap), true);
        if (request.flash) flashVerseBriefly(request.verse, request.contentKey);
      }
    }, 300);
  }, [scrollRequest, scrollReaderTo, flashVerseBriefly]);

  // Build highlight map for this chapter
  const highlights = useMemo(
    () => bibleHighlights.filter((h) => h.bookId === bookId && h.chapter === chapter),
    [bibleHighlights, bookId, chapter],
  );

  const highlightMap = useMemo(() => buildVerseColorMap(highlights), [highlights]);

  // Map of verse → highlight with a non-empty note. Used to render the inline
  // note marker next to the verse number. If a verse has multiple overlapping
  // notes, the most recently updated one wins.
  const noteMap = useMemo(() => {
    const map: Record<number, import('@/lib/store').BibleHighlight> = {};
    const sorted = [...highlights].sort((a, b) => {
      const aTime = new Date(a.updatedAt ?? a.createdAt).getTime();
      const bTime = new Date(b.updatedAt ?? b.createdAt).getTime();
      return aTime - bTime; // oldest first so newer overwrites
    });
    for (const h of sorted) {
      if (!h.note || !h.note.trim()) continue;
      for (let v = h.verseStart; v <= h.verseEnd; v++) {
        map[v] = h;
      }
    }
    return map;
  }, [highlights]);

  // ─── Notebook notes anchored to this chapter ────────────────────────────
  // Read-side bridge between the Notebook and the Bible reader: the store's
  // getNotesForScripture owns the anchoring rules (bibleBookId/bibleChapter
  // or scriptureRefs). Memoized so it recomputes only when the chapter or
  // the Notebook data changes — never per scroll frame.
  const getNotesForScripture = useUnfoldStore((s) => s.getNotesForScripture);
  const notebookNotes = useUnfoldStore((s) => s.notes);
  const chapterNotebookNotes = useMemo(() => {
    // `notebookNotes` is referenced so edits/deletes in the Notebook refresh
    // the indicator; the getter reads the same slice from the store.
    void notebookNotes;
    return getNotesForScripture(bookId, chapter);
  }, [notebookNotes, getNotesForScripture, bookId, chapter]);

  const handleOpenChapterNotes = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setShowChapterNotes(true);
  }, []);

  const handleOpenNotebookNote = useCallback((noteId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setShowChapterNotes(false);
    router.push({
      pathname: '/(tabs)/(journal)/note-detail',
      params: { noteId },
    });
  }, [router]);

  // Parse verse param — clamped to the loaded chapter's last verse (P3-4).
  const explicitVerse = resolveTargetVerse(params.verse, verses);
  const explicitTargetKey = explicitVerse === null ? null : `${chapterKey}:${explicitVerse}`;
  const routeScrollTarget = resolveVerseScrollTarget({
    routeVerse: params.verse,
    explicitVerseConsumed: explicitTargetKey !== null && consumedExplicitTargetRef.current === explicitTargetKey,
    savedVerse: chapterResumeRef.current.savedVerse,
    savedVerseConsumed: chapterResumeRef.current.savedVerseConsumed,
    verses,
  });
  const contentRestore = contentRestoreRef.current;
  const scrollTarget = resolveActiveVerseScrollTarget({
    routeTarget: routeScrollTarget,
    refreshVerse: contentRestore?.verse ?? null,
    refreshContentKey: contentRestore?.contentKey ?? null,
    activeContentKey: readerContentKey,
    verses,
  });
  const scrollTargetVerse = scrollTarget?.verse ?? null;
  const scrollTargetSource = scrollTarget?.source ?? null;
  if (scrollTargetVerse !== null && verses && verses.length > 0 && !isLoading) {
    // Prime the target during render so a newly mounted verse row can consume
    // it from onLayout. Effects can run after the first native layout pass.
    pendingScrollVerseRef.current = scrollTargetVerse;
    pendingScrollFlashRef.current = shouldFlashVerseForScroll(scrollTargetSource);
  }

  // Record reading position on chapter change
  // Scroll-to-top is handled by navigateChapter / handleNavigatorSelect
  useEffect(() => {
    if (book) {
      const current = persistedVerseAnchorRef.current;
      const verse = resolveRecordedVerseAnchor({
        entryVerse: chapterResumeRef.current.entryVerse,
        currentVerse: current?.chapterKey === chapterKey ? current.verse : undefined,
        verses: versesRef.current,
      });
      persistedVerseAnchorRef.current = { chapterKey, verse };
      recordBibleReading({ bookId, bookName: book.name, chapter, verse, translation: bibleReaderSettings.translation });
    }
  }, [bookId, chapter, chapterKey, book, recordBibleReading, bibleReaderSettings.translation]);

  const persistVerseAnchor = useCallback((verse: number) => {
    if (!book) return;
    const boundedVerse = resolveTargetVerse(String(verse), verses) ?? 1;
    const persisted = persistedVerseAnchorRef.current;
    if (persisted?.chapterKey === chapterKey && persisted.verse === boundedVerse) return;

    persistedVerseAnchorRef.current = { chapterKey, verse: boundedVerse };
    recordBibleReading({
      bookId,
      bookName: book.name,
      chapter,
      verse: boundedVerse,
      translation: bibleReaderSettings.translation,
    });
  }, [book, bookId, chapter, chapterKey, verses, recordBibleReading, bibleReaderSettings.translation]);

  // Consume the chapter-entry fallback once. Explicit same-chapter targets
  // remain eligible later because they are resolved independently each render.
  useEffect(() => {
    if (scrollTargetVerse !== null && verses && verses.length > 0 && !isLoading) {
      chapterResumeRef.current.savedVerseConsumed = true;

      // A newly mounted target is consumed by onLayout. An existing same-chapter
      // layout needs an immediate scroll because its onLayout will not repeat.
      const knownY = verseLayoutsRef.current[scrollTargetVerse];
      if (
        pendingScrollVerseRef.current === scrollTargetVerse &&
        knownY !== undefined &&
        scrollContentReadyRef.current
      ) {
        pendingScrollVerseRef.current = null;
        const flash = pendingScrollFlashRef.current;
        pendingScrollFlashRef.current = false;
        scrollReaderTo(Math.max(0, knownY - headerOverlap), true);
        if (flash) flashVerseBriefly(scrollTargetVerse, readerContentKey);
      }
    }
  }, [scrollTargetVerse, verses, isLoading, scrollReaderTo, flashVerseBriefly, readerContentKey]);

  useEffect(() => {
    if (scrollTargetVerse === null || scrollTargetSource === null || !verses || verses.length === 0 || isLoading) return;
    if (scrollTargetSource === 'explicit') {
      consumedExplicitTargetRef.current = `${chapterKey}:${scrollTargetVerse}`;
      persistVerseAnchor(scrollTargetVerse);
    }
    if (scrollTargetSource === 'explicit' || scrollTargetSource === 'refresh') {
      contentRestoreRef.current = null;
    }
  }, [chapterKey, scrollTargetVerse, scrollTargetSource, persistVerseAnchor, verses, isLoading]);

  // Called from onLayout — scrolls to verse once its position is known.
  // Stable identity ([] deps): every verse row receives this same function, so
  // it never invalidates VerseItem's memo.
  const handleVerseLayout = useCallback((contentKey: string, layoutKey: string, verseNum: number, y: number) => {
    if (!isCurrentBibleLayoutReport({
      reportContentKey: contentKey,
      reportLayoutKey: layoutKey,
      activeContentKey: activeContentKeyRef.current,
      activeLayoutKey: activeLayoutKeyRef.current,
    })) return;
    verseLayoutsRef.current[verseNum] = y;
    if (pendingScrollVerseRef.current === verseNum) {
      pendingScrollVerseRef.current = null;
      const flash = pendingScrollFlashRef.current;
      pendingScrollFlashRef.current = false;
      setScrollRequest({ contentKey, layoutKey, verse: verseNum, flash });
    }
  }, []);

  const handleScrollContentSizeChange = useCallback(() => {
    if (isLoading || !verses || verses.length === 0) return;
    scrollContentReadyRef.current = true;
    const verse = pendingScrollVerseRef.current;
    if (verse === null || verseLayoutsRef.current[verse] === undefined) return;
    pendingScrollVerseRef.current = null;
    const flash = pendingScrollFlashRef.current;
    pendingScrollFlashRef.current = false;
    setScrollRequest({ contentKey: readerContentKey, layoutKey: readerLayoutKey, verse, flash });
  }, [isLoading, readerContentKey, readerLayoutKey, verses]);

  // ─── Verse selection ────────────────────────────────────────────────────────

  const handleVersePress = useCallback((verseNum: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setShowColorPicker(false);
    setSelectedVerses((prev) => {
      const next = new Set(prev);
      if (next.has(verseNum)) {
        next.delete(verseNum);
      } else {
        next.add(verseNum);
      }
      if (next.size === 0) {
        restoreTabBarForClosedActions();
      }
      setShowActions(next.size > 0);
      return next;
    });
  }, [restoreTabBarForClosedActions]);

  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(message);
    toastTimerRef.current = setTimeout(() => setToast(null), 1800);
  }, []);

  const handleHighlight = useCallback((color: BibleHighlightColor) => {
    if (!verses || selectedVerses.size === 0 || !book) return;

    const plan = planHighlightApplication({
      chapterHighlights: highlights,
      selectedVerses: Array.from(selectedVerses),
      color,
      translation: bibleReaderSettings.translation,
      bookId,
      bookName: book.name,
      chapter,
      verseText: (v) => verses.find((vr) => vr.verse === v)?.text ?? '',
    });

    for (const id of plan.toRemove) removeBibleHighlight(id);
    for (const h of plan.toAdd) addBibleHighlight(h);

    restoreTabBarForClosedActions();
    setSelectedVerses(new Set());
    setShowActions(false);
    setShowColorPicker(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, [verses, selectedVerses, book, bookId, chapter, addBibleHighlight, removeBibleHighlight, highlights, bibleReaderSettings.translation, restoreTabBarForClosedActions]);

  const handleCopy = useCallback(async () => {
    if (!verses || selectedVerses.size === 0 || !book) return;
    const sorted = Array.from(selectedVerses).sort((a, b) => a - b);
    const selectedTexts = sorted.map((v) => verses.find((vr) => vr.verse === v)?.text ?? '').join(' ');
    const refStr = formatScriptureReference(book.name, chapter, sorted[0], sorted[sorted.length - 1]);

    await Clipboard.setStringAsync(`${selectedTexts}\n— ${refStr} (${bibleReaderSettings.translation})`);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showToast(`${refStr} copied`);
    restoreTabBarForClosedActions();
    setSelectedVerses(new Set());
    setShowActions(false);
    setShowColorPicker(false);
  }, [verses, selectedVerses, book, chapter, bibleReaderSettings.translation, showToast, restoreTabBarForClosedActions]);

  const handleExplain = useCallback(() => {
    if (!verses || selectedVerses.size === 0 || !book) return;
    const input = buildSelectedPassageForExplanation({
      verses,
      selectedVerses,
      bookName: book.name,
      chapter,
      translation: bibleReaderSettings.translation,
    });
    if (!input) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedExplanationInput(input);
    setShowExplainSheet(true);
    restoreTabBarForClosedActions();
    setSelectedVerses(new Set());
    setShowActions(false);
    setShowColorPicker(false);
  }, [verses, selectedVerses, book, chapter, bibleReaderSettings.translation, restoreTabBarForClosedActions]);

  const handleShare = useCallback(() => {
    if (!verses || selectedVerses.size === 0 || !book) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const sorted = Array.from(selectedVerses).sort((a, b) => a - b);
    const selectedTexts = sorted.map((v) => verses.find((vr) => vr.verse === v)?.text ?? '').join(' ');
    const refStr = formatScriptureReference(book.name, chapter, sorted[0], sorted[sorted.length - 1]);

    router.push({
      pathname: '/share-card',
      params: {
        text: selectedTexts,
        reference: refStr,
        translation: bibleReaderSettings.translation,
        type: 'verse',
      },
    });
    restoreTabBarForClosedActions();
    setSelectedVerses(new Set());
    setShowActions(false);
    setShowColorPicker(false);
  }, [verses, selectedVerses, book, chapter, bibleReaderSettings.translation, router, restoreTabBarForClosedActions]);

  const handleRemoveHighlight = useCallback(() => {
    const plan = planHighlightRemoval({
      chapterHighlights: highlights,
      selectedVerses: Array.from(selectedVerses),
      translation: bibleReaderSettings.translation,
    });
    for (const id of plan.toRemove) removeBibleHighlight(id);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    restoreTabBarForClosedActions();
    setSelectedVerses(new Set());
    setShowActions(false);
    setShowColorPicker(false);
  }, [selectedVerses, highlights, removeBibleHighlight, bibleReaderSettings.translation, restoreTabBarForClosedActions]);

  const handleNote = useCallback(() => {
    if (!verses || selectedVerses.size === 0 || !book) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // If the selection overlaps a highlight that already has a non-empty note,
    // open the read-first bottom sheet. Otherwise open the inline composer.
    const sorted = Array.from(selectedVerses).sort((a, b) => a - b);
    const existingHL = highlights.find((h) =>
      sorted.some((v) => v >= h.verseStart && v <= h.verseEnd)
    );
    if (existingHL && existingHL.note && existingHL.note.trim()) {
      restoreTabBarForClosedActions();
      setSelectedVerses(new Set());
      setShowActions(false);
      setNoteSheetHighlight(existingHL);
      return;
    }
    setNoteText('');
    setShowNoteInput(true);
    setShowColorPicker(false);
    setTimeout(() => noteInputRef.current?.focus(), 100);
  }, [verses, selectedVerses, book, highlights, restoreTabBarForClosedActions]);

  /** Writes the note in the composer to its verses. Returns their reference. */
  const commitNote = useCallback(() => {
    if (!verses || selectedVerses.size === 0 || !book) return null;
    const sorted = Array.from(selectedVerses).sort((a, b) => a - b);
    const verseStart = sorted[0];
    const verseEnd = sorted[sorted.length - 1];

    // Find existing highlight for these verses
    const existingHL = highlights.find((h) =>
      sorted.some((v) => v >= h.verseStart && v <= h.verseEnd)
    );

    if (existingHL) {
      updateBibleHighlightNote(existingHL.id, noteText.trim());
    } else {
      // Note-only entry: no visual highlight, just a marker next to verse number.
      // color=null distinguishes "note" from "highlight" in the same data model.
      const selectedTexts = sorted.map((v) => verses.find((vr) => vr.verse === v)?.text ?? '').join(' ');
      addBibleHighlight({
        bookId,
        bookName: book.name,
        chapter,
        verseStart,
        verseEnd,
        text: selectedTexts,
        color: null,
        note: noteText.trim(),
        translation: bibleReaderSettings.translation,
      });
    }

    return formatScriptureReference(book.name, chapter, verseStart, verseEnd);
  }, [verses, selectedVerses, book, chapter, highlights, noteText, bookId, bibleReaderSettings.translation, addBibleHighlight, updateBibleHighlightNote]);

  const handleSaveNote = useCallback(() => {
    const refStr = commitNote();
    if (!refStr) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showToast(noteText.trim() ? `Note saved on ${refStr}` : `Note removed from ${refStr}`);
    setShowNoteInput(false);
    setNoteText('');
    restoreTabBarForClosedActions();
    setSelectedVerses(new Set());
    setShowActions(false);
  }, [commitNote, noteText, showToast, restoreTabBarForClosedActions]);

  // A half-written note is saved to its verses when the reader moves on, as
  // the note sheet does. Without this it stayed in the composer and turned up
  // under a verse of the next chapter, or was lost on leaving.
  const keepUnsavedNote = useCallback(() => {
    if (!showNoteInput) return;
    const refStr = noteText.trim() ? commitNote() : null;
    if (refStr) showToast(`Note saved on ${refStr}`);
    setShowNoteInput(false);
    setNoteText('');
  }, [commitNote, noteText, showNoteInput, showToast]);

  const saveNoteOnLeave = useRef<() => void>(() => {});
  saveNoteOnLeave.current = () => {
    if (showNoteInput && noteText.trim()) commitNote();
  };
  useEffect(() => () => saveNoteOnLeave.current(), []);

  // ─── Existing highlight color for selected verses ──────────────────────────

  const existingHighlightColor = useMemo((): BibleHighlightColor | undefined => {
    for (const v of selectedVerses) {
      if (highlightMap[v]) return highlightMap[v];
    }
    return undefined;
  }, [selectedVerses, highlightMap]);

  // ─── Chapter navigation ───────────────────────────────────────────────────

  const nextChapter = useMemo(() => getNextChapter(bookId, chapter), [bookId, chapter]);
  const prevChapter = useMemo(() => getPreviousChapter(bookId, chapter), [bookId, chapter]);
  const canGoNext = nextChapter !== null;

  const nextBookName = useMemo(() => {
    if (!nextChapter) return null;
    return BIBLE_BOOKS.find((b) => b.id === nextChapter.bookId)?.name ?? null;
  }, [nextChapter]);

  const navigateChapter = useCallback((dir: -1 | 1) => {
    const target = dir === 1 ? nextChapter : prevChapter;
    if (!target) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    keepUnsavedNote();
    restoreTabBarForClosedActions();
    setSelectedVerses(new Set());
    setShowActions(false);
    setShowColorPicker(false);
    scrollReaderTo(0, false);
    router.setParams({ bookId: String(target.bookId), chapter: String(target.chapter), verse: '1' });
  }, [nextChapter, prevChapter, router, keepUnsavedNote, restoreTabBarForClosedActions, scrollReaderTo]);

  const handleNavigatorSelect = useCallback((selectedBookId: number, selectedChapter: number, verse?: number) => {
    setShowNavigator(false);
    keepUnsavedNote();
    restoreTabBarForClosedActions();
    setSelectedVerses(new Set());
    setShowActions(false);
    setShowColorPicker(false);

    const sameChapter = selectedBookId === bookId && selectedChapter === chapter;

    if (verse && sameChapter) {
      persistVerseAnchor(verse);
      // Trigger scroll via state — useEffect handles it after render
      setScrollRequest({ contentKey: readerContentKey, layoutKey: readerLayoutKey, verse, flash: true });
      return;
    }

    if (!verse) {
      scrollReaderTo(0, false);
      if (sameChapter) persistVerseAnchor(1);
    }
    router.setParams({
      bookId: String(selectedBookId),
      chapter: String(selectedChapter),
      verse: String(verse ?? 1),
    });
  }, [router, bookId, chapter, readerContentKey, readerLayoutKey, restoreTabBarForClosedActions, persistVerseAnchor, scrollReaderTo, keepUnsavedNote]);

  // ─── Reading settings ─────────────────────────────────────────────────────

  const lineHeight = Math.round(fontSize * Math.max(lineHeightMultiplier, 1.8));

  const isCrossBook = nextChapter !== null && nextChapter.bookId !== bookId;
  const isEndOfBible = nextChapter === null && bookId === 66;

  // ─── Section headings for this chapter ──────────────────────────────────
  const sectionHeadings = useMemo(
    () => getSectionHeadings(bookId, chapter),
    [bookId, chapter],
  );
  // Build a map: verse number → heading that appears before it
  const headingBeforeVerse = useMemo(() => {
    const map: Record<number, string> = {};
    for (const h of sectionHeadings) {
      map[h.beforeVerse] = h.title;
    }
    return map;
  }, [sectionHeadings]);

  // ─── Swipe gesture for chapter navigation ─────────────────────────────────
  // Drag-following: content translates with finger + edge arrow indicators
  // reveal as drag progresses. Commit on distance OR velocity threshold.

  const dragX = useSharedValue(0);

  // Reset drag position whenever chapter changes (after navigation completes
  // or if the user jumps via the navigator). Guarantees new chapter content
  // renders centered, not off-screen from a prior swipe exit.
  useEffect(() => {
    dragX.value = 0;
  }, [bookId, chapter, dragX]);

  const contentTranslateStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: dragX.value }],
  }));

  // Left arrow fades in when dragging RIGHT (revealing previous chapter)
  const leftArrowStyle = useAnimatedStyle(() => {
    const progress = Math.min(1, Math.max(0, dragX.value) / arrowRevealDistance);
    return {
      opacity: progress,
      transform: [
        { translateX: -16 + progress * 16 },
        { scale: 0.85 + progress * 0.15 },
      ],
    };
  });

  // Right arrow fades in when dragging LEFT (revealing next chapter)
  const rightArrowStyle = useAnimatedStyle(() => {
    const progress = Math.min(1, Math.max(0, -dragX.value) / arrowRevealDistance);
    return {
      opacity: progress,
      transform: [
        { translateX: 16 - progress * 16 },
        { scale: 0.85 + progress * 0.15 },
      ],
    };
  });

  // The scroll view's native gesture, made explicit so the chapter-swipe pan
  // can declare a relation against it. Without this the native scroll wins
  // the arbitration for any swipe with a real vertical component — a casual
  // arced thumb flick scrolled a few px instead of turning the chapter, which
  // read as "swipe does nothing" (tester report, 2026-08-02). A ref to a plain
  // RN/Reanimated ScrollView silently no-ops in gesture relations; Gesture.Native
  // wrapping the scroll view is the composition RNGH actually honors.
  const nativeScrollGesture = useMemo(() => Gesture.Native(), []);

  const swipeGesture = useMemo(() =>
    Gesture.Pan()
      // Make the vertical scroll wait until this pan has failed. Cost: vertical
      // scrolls begin after ~SWIPE_FAIL_Y px instead of immediately; gain: an
      // arced flick turns the chapter instead of being stolen by the scroll.
      .blocksExternalGesture(nativeScrollGesture)
      .activeOffsetX([-SWIPE_ACTIVATE_X, SWIPE_ACTIVATE_X])
      .failOffsetY([-SWIPE_FAIL_Y, SWIPE_FAIL_Y])
      .onUpdate((e) => {
        'worklet';
        let tx = e.translationX;
        // Apply rubber-band resistance when there's no chapter to go to
        if (tx > 0 && !prevChapter) {
          tx = tx / EDGE_RESISTANCE;
        } else if (tx < 0 && !nextChapter) {
          tx = tx / EDGE_RESISTANCE;
        }
        // Damped resistance: drag follows finger up to dragMax, then tapers off
        // Formula: dragMax * tanh(tx / dragMax) — gives smooth asymptotic limit
        const sign = tx >= 0 ? 1 : -1;
        const abs = Math.abs(tx);
        const damped = dragMax * (abs / (abs + dragMax));
        dragX.value = sign * damped;
      })
      .onEnd((e) => {
        'worklet';
        const tx = e.translationX;
        const vx = e.velocityX;
        const goPrev = !!prevChapter && (tx > swipeDistanceThreshold || vx > SWIPE_VELOCITY_THRESHOLD);
        const goNext = !!nextChapter && (tx < -swipeDistanceThreshold || vx < -SWIPE_VELOCITY_THRESHOLD);

        if (goPrev && tx > 0) {
          if (reducedMotion) {
            // Skip the decorative settle-to-edge, jump straight to the next chapter.
            dragX.value = 0;
            runOnJS(navigateChapter)(-1);
          } else {
            // Quick settle to max drag distance, then navigate
            dragX.value = withTiming(
              dragMax,
              { duration: NAV_EXIT_DURATION, easing: EASE_OUT_QUART },
              () => { runOnJS(navigateChapter)(-1); },
            );
          }
        } else if (goNext && tx < 0) {
          if (reducedMotion) {
            // Skip the decorative settle-to-edge, jump straight to the next chapter.
            dragX.value = 0;
            runOnJS(navigateChapter)(1);
          } else {
            // Quick settle to max drag distance, then navigate
            dragX.value = withTiming(
              -dragMax,
              { duration: NAV_EXIT_DURATION, easing: EASE_OUT_QUART },
              () => { runOnJS(navigateChapter)(1); },
            );
          }
        } else if (reducedMotion) {
          // No commit — snap back to center instantly instead of springing
          dragX.value = 0;
        } else {
          // No commit — spring back to center (critically damped)
          dragX.value = withSpring(0, SWIPE_SPRING_BACK);
        }
      }),
    [prevChapter, nextChapter, navigateChapter, dragX, nativeScrollGesture, reducedMotion, dragMax, swipeDistanceThreshold],
  );

  // Chapter swipe is otherwise undiscoverable — peek the edge arrow once,
  // ever, the first time a chapter loads. The persisted flag (set the moment
  // this plays) keeps every later effect run — including later chapter
  // changes in this same session — a no-op.
  useEffect(() => {
    const hasSeenHint = bibleReaderHints.getBoolean(HAS_SEEN_SWIPE_HINT_KEY) ?? false;
    const canSwipe = !!prevChapter || !!nextChapter;
    if (!shouldPlaySwipeHint({ hasSeenHint, reducedMotion, canSwipe })) return;

    bibleReaderHints.set(HAS_SEEN_SWIPE_HINT_KEY, true);

    const peekTarget = nextChapter ? -arrowRevealDistance : arrowRevealDistance;
    dragX.value = withDelay(
      beat(3),
      withSequence(
        withTiming(peekTarget, { duration: SWIPE_HINT_PEEK_DURATION, easing: EASE_OUT_QUART }),
        withTiming(0, { duration: SWIPE_HINT_PEEK_DURATION, easing: EASE_OUT_QUART }),
      ),
    );
  }, [prevChapter, nextChapter, reducedMotion, dragX, arrowRevealDistance]);

  // ─── Tab bar hide/show on scroll ──────────────────────────────────────────

  // JS-side commit of a scroll-driven show/hide. Called via runOnJS ONLY on an
  // actual threshold crossing (a few times per scroll gesture), never per frame.
  // Mirrors the pre-Reanimated behavior: scroll-driven changes always animate
  // ('slide' — the store's default mode).
  const commitScrollTabBarHidden = useCallback((hidden: boolean) => {
    setTabBarHidden(hidden);
    tabBarHiddenRef.current = hidden;
  }, [setTabBarHidden]);

  const saveVisibleVerse = useCallback((contentOffsetY: number) => {
    const verse = findVisibleVerseAnchor(verseLayoutsRef.current, contentOffsetY, headerOverlap);
    if (verse !== null) persistVerseAnchor(verse);
  }, [persistVerseAnchor]);

  const handleScrollSettled = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (userScrollActiveRef.current) saveVisibleVerse(event.nativeEvent.contentOffset.y);
    userScrollActiveRef.current = false;
  }, [saveVisibleVerse]);

  // UI-thread scroll handler. Thresholds and direction logic are byte-for-byte
  // the previous JS implementation: top-of-list (y <= 10) always reveals,
  // >5px downward hides, >5px upward reveals, and while the context action bar
  // is up the scroll position is tracked but the tab bar is left alone.
  const handleScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      'worklet';
      const y = event.contentOffset.y;
      if (showActionsSV.value) { lastScrollY.value = y; return; }
      const diff = y - lastScrollY.value;
      if (y <= 10) {
        if (tabBarHiddenSV.value) {
          tabBarHiddenSV.value = false;
          runOnJS(commitScrollTabBarHidden)(false);
        }
      } else if (diff > 5 && !tabBarHiddenSV.value) {
        tabBarHiddenSV.value = true;
        runOnJS(commitScrollTabBarHidden)(true);
      } else if (diff < -5 && tabBarHiddenSV.value) {
        tabBarHiddenSV.value = false;
        runOnJS(commitScrollTabBarHidden)(false);
      }
      lastScrollY.value = y;
    },
  });

  useEffect(() => {
    return () => {
      setTabBarHidden(false);
    };
  }, [setTabBarHidden]);

  // Hide tab bar when context actions show — instant snap, no animation (prevents flash)
  useEffect(() => {
    // Mirror to the UI thread so the scroll worklet can skip tab bar work
    // while the context action bar owns the bottom of the screen.
    showActionsSV.value = showActions;

    const tabBarState = nextBibleTabBarStateAfterActions({
      showActions,
      wasScrollHiddenBeforeActions: wasScrollHiddenRef.current,
    });

    if (sideRail) {
      // The rail never hides on scroll, so closing the actions always brings it back.
      wasScrollHiddenRef.current = false;
      applyTabBarHidden(showActions, 'instant');
      return;
    }

    if (showActions) {
      // Remember if tab bar was already hidden from scrolling
      wasScrollHiddenRef.current = tabBarHiddenRef.current;
      // Instantly hide tab bar (context bar covers its spot)
      applyTabBarHidden(tabBarState.hidden, tabBarState.mode);
    } else {
      if (wasScrollHiddenRef.current) {
        // Tab bar was already scroll-hidden — keep it hidden, but force instant
        // mode so the context bar cannot briefly reveal content underneath.
        applyTabBarHidden(tabBarState.hidden, tabBarState.mode);
      } else {
        // Instantly restore tab bar — it renders on top of context bar (higher z),
        // so context bar unmount happens invisibly behind it. Zero flash.
        applyTabBarHidden(tabBarState.hidden, tabBarState.mode);
      }
    }
  }, [showActions, applyTabBarHidden, showActionsSV, sideRail]);

  // ─── Render ───────────────────────────────────────────────────────────────

  // In the header, or at the top of the page beside the side rail.
  const chapterTitle = (
    <TouchableOpacity
      onPress={() => setShowNavigator(true)}
      style={sideRail ? styles.railChapterTitle : styles.headerCenter}
      activeOpacity={PressOpacity.default}
      testID="reader-chapter-title"
      accessibilityLabel={`${book?.name ?? ''} chapter ${chapter}. Tap to navigate.`}
      accessibilityRole="button"
      hitSlop={8}
    >
      <Text key={adaptiveLayout.fontScale} style={[styles.headerBook, { color: colors.text, fontFamily: FontFamily.uiMedium }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
        {book?.name ?? ''}{' '}
        <Text maxFontSizeMultiplier={1.4} style={[styles.headerChapter, { color: colors.textMuted }]}>{chapter}</Text>
      </Text>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]} testID="bible-reader-screen">
      {/* Header — hidden when navigator is open to prevent double-header jitter */}
      {sideRail ? null : (
      <View onLayout={(event) => setMeasuredHeaderHeight(event.nativeEvent.layout.height)} style={[styles.header, {
        paddingTop: insets.top + Spacing['1'],
        paddingLeft: Math.max(insets.left, (adaptiveLayout.width - adaptiveLayout.clusterMaxWidth) / 2) + Spacing['4'],
        paddingRight: Math.max(insets.right, (adaptiveLayout.width - adaptiveLayout.clusterMaxWidth) / 2) + Spacing['4'],
        borderBottomColor: alpha(colors.text, 0.04),
        backgroundColor: colors.background,
        opacity: showNavigator ? 0 : 1,
      }]}>
        <View style={[styles.headerActions, { width: chapterNotebookNotes.length > 0 ? 88 : 44 }]} testID="reader-header-leading">
          {params.fromSearch === 'true' && (
            <PressScale
              onPress={guardedBack}
              style={styles.headerButton}
              accessibilityRole="button"
              accessibilityLabel="Back to search"
            >
              <CaretLeftIcon size={IconSize.xl} color={colors.text} weight="light" />
            </PressScale>
          )}
        </View>
        {chapterTitle}

        <View style={styles.headerActions} testID="reader-header-trailing">
          {chapterNotebookNotes.length > 0 && (
            <TouchableOpacity
              onPress={handleOpenChapterNotes}
              style={styles.headerButton}
              testID="reader-chapter-notes-badge"
              accessibilityRole="button"
              accessibilityLabel={`${chapterNotebookNotes.length} notebook ${chapterNotebookNotes.length === 1 ? 'note' : 'notes'} reference this chapter`}
              hitSlop={8}
            >
              <NotepadIcon size={IconSize.xl} color={colors.text} weight="light" />
              <View style={[styles.headerNoteBadge, { backgroundColor: colors.accent }]}>
                <Text style={[styles.headerNoteBadgeText, { color: colors.background }]}>
                  {chapterNotebookNotes.length}
                </Text>
              </View>
            </TouchableOpacity>
          )}
          <PressScale
            onPress={() => setShowSettings(true)}
            style={styles.headerButton}
            testID="reader-settings-button"
            accessibilityLabel="Reader settings"
            accessibilityRole="button"
            hitSlop={8}
          >
            <GearSixIcon size={IconSize.xl} color={colors.text} weight="light" />
          </PressScale>
        </View>
      </View>
      )}

      {/* Scroll content — wrapped in gesture detector for swipe chapter navigation */}
      <GestureDetector gesture={swipeGesture}>
      <Animated.View style={[styles.flex, contentTranslateStyle]}>
      <GestureDetector gesture={nativeScrollGesture}>
      <Animated.ScrollView
        ref={setScrollViewRef}
        onLayout={handleScrollViewLayout}
        onContentSizeChange={handleScrollContentSizeChange}
        onScroll={handleScroll}
        onScrollBeginDrag={() => { userScrollActiveRef.current = true; }}
        onScrollEndDrag={handleScrollSettled}
        onMomentumScrollBegin={() => { userScrollActiveRef.current = true; }}
        onMomentumScrollEnd={handleScrollSettled}
        // Kept at 16 (Animated.ScrollView would otherwise default to 1) so the
        // per-event 5px direction thresholds keep the exact sensitivity they
        // had with the old JS handler — at throttle 1 a 120Hz display would
        // halve the time window each threshold is measured over.
        scrollEventThrottle={16}
        style={styles.flex}
        contentContainerStyle={{ paddingTop: sideRail ? insets.top + Spacing['16'] : (measuredHeaderHeight || insets.top + HEADER_HEIGHT) + Spacing['4'], paddingBottom: tabBarHeight + Spacing['20'], paddingLeft: insets.left, paddingRight: insets.right }}
        showsVerticalScrollIndicator={false}
      >
        {sideRail ? (
          <View style={{ position: 'absolute', top: insets.top + Spacing['3'], left: insets.left + Spacing['8'] }}>{chapterTitle}</View>
        ) : null}
        <View ref={verseContentRootRef} collapsable={false} style={[readerFrameStyle, styles.versesContent]}>
        {!isDbReady ? (
          <View style={{ flex: 1 }}>
            <DownloadBibleSheet
              visible
              onComplete={() => {}}
              colors={colors}
              isDark={isDark}
              progress={downloadProgress}
              isDownloading={isDownloading}
              error={downloadError}
              onDownload={downloadDb}
            />
          </View>
        ) : isLoading ? (
          <BibleChapterSkeleton colors={colors} />
        ) : (
          <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(ANIM.verseFade).easing(Ease.out)}>
            {/* PERF: no inline closures here — `handleVersePress` and
                `handleVerseLayout` are useCallback-stable and every other prop
                is a primitive, so React.memo on VerseItem actually holds and a
                selection/toast/keyboard change re-renders only the affected
                rows instead of the whole chapter. */}
            {verses?.map((v) => (
              <VerseItem
                key={v.verse}
                verse={v}
                sectionHeading={headingBeforeVerse[v.verse]}
                fontSize={fontSize}
                lineHeight={lineHeight}
                fontFamily={readingFont.body}
                fontScale={adaptiveLayout.fontScale}
                isSelected={selectedVerses.has(v.verse)}
                highlightColor={highlightMap[v.verse]}
                hasNote={!!noteMap[v.verse]}
                isFlashing={flashVerse === v.verse}
                isRedLetter={isRedLetterVerse(bookId, chapter, v.verse)}
                isDark={isDark}
                textColor={colors.text}
                numberColor={colors.textMuted}
                accentColor={colors.accent}
                contentKey={readerContentKey}
                layoutKey={readerLayoutKey}
                contentRootRef={verseContentRootRef}
                onPress={handleVersePress}
                onLayout={handleVerseLayout}
              />
            ))}

            {/* End-of-chapter ornament and the prompts below it are keyed on
                fontScale like the verse text. */}
            <View key={`end-marker-${adaptiveLayout.fontScale}`} style={styles.endMarker}>
              <Text style={[styles.endOrnament, { color: colors.textHint }]}>
                {'\u00B7\u00B7\u00B7'}
              </Text>
            </View>

            {/* Next chapter prompt */}
            {isEndOfBible ? (
              <View key={`end-of-bible-${adaptiveLayout.fontScale}`} style={styles.endOfBibleContainer}>
                <Text style={[styles.endOfBibleText, { color: colors.textMuted }]}>
                  You've reached the end of the Bible
                </Text>
              </View>
            ) : canGoNext && (
              <PressScale
                accessibilityRole="button"
                key={`next-chapter-${adaptiveLayout.fontScale}`}
                onPress={() => navigateChapter(1)}
                style={[
                  styles.nextChapterPrompt,
                  {
                    borderColor: alpha(colors.accent, 0.24),
                    backgroundColor: alpha(colors.backgroundElevated, isDark ? 0.56 : 0.8),
                  },
                ]}
                activeOpacity={PressOpacity.default}
                accessibilityLabel={isCrossBook ? `Continue to ${nextBookName}` : `Continue to chapter ${nextChapter?.chapter}`}
              >
                {isCrossBook ? (
                  <View style={styles.crossBookPrompt}>
                    <Text style={[styles.nextChapterText, { color: colors.text }]}>Continue to {nextBookName}</Text>
                    <Text style={[styles.crossBookSubtitle, { color: colors.textMuted }]}>Chapter 1</Text>
                  </View>
                ) : (
                  <Text style={[styles.nextChapterText, { color: colors.text }]}>
                    Continue to chapter {nextChapter?.chapter}
                  </Text>
                )}
                <CaretRightIcon size={IconSize.sm} color={colors.accent} weight="bold" />
              </PressScale>
            )}
          </Animated.View>
        )}
        </View>
      </Animated.ScrollView>
      </GestureDetector>
      </Animated.View>
      </GestureDetector>

      {/* ─── Edge arrow indicators (appear during horizontal drag) ───────── */}
      <Animated.View
        pointerEvents="none"
        style={[styles.edgeArrow, styles.edgeArrowLeft, leftArrowStyle]}
      >
        <CaretLeftIcon size={IconSize.xl} color={colors.textMuted} weight="bold" />
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[styles.edgeArrow, styles.edgeArrowRight, rightArrowStyle]}
      >
        <CaretRightIcon size={IconSize.xl} color={colors.textMuted} weight="bold" />
      </Animated.View>

      {/* ─── Context Bar — replaces bottom tab bar when verses selected ──── */}
      {/* No opacity enter/exit: the bar must cover the bottom immediately so content never flashes through. */}
      {showActions && (
        <Animated.View
          style={[
            styles.contextBarFull,
            {
              // Near-opaque iOS system surface tone (not the app's warm text/border
              // palette) — chosen for max legibility under the action bar's
              // controls; alpha(colors.text, …) would tint it visibly warmer.
              backgroundColor: colors.backgroundElevated,
              paddingBottom: showNoteInput && keyboardHeight > 0 ? Spacing[2] : Math.max(insets.bottom, 8),
              paddingLeft: insets.left,
              paddingRight: insets.right,
              bottom: showNoteInput && keyboardHeight > 0 ? keyboardHeight - insets.bottom + 12 : 0,
              borderTopColor: alpha(colors.text, 0.08),
            },
            contextBarSlideStyle,
          ]}
        >
          {showColorPicker ? (
            /* Color picker mode */
            <View style={styles.contextRow}>
              {existingHighlightColor && (
                <PressScale onPress={handleRemoveHighlight} style={styles.contextColorButton} testID="bible-highlight-remove" accessibilityLabel="Remove highlight" accessibilityRole="button" hitSlop={8}>
                  <View style={[styles.contextRemoveCircle, {
                    backgroundColor: HIGHLIGHT_COLORS.find((c) => c.key === existingHighlightColor)?.color ?? DarkColors.textSubtle,
                  }]}>
                    <XIcon size={IconSize.xs} color={Fixed.white} weight="bold" />
                  </View>
                </PressScale>
              )}
              {HIGHLIGHT_COLORS.map((c) => {
                const isLocked = !isPremium && !isHighlightColorFree(c.key);
                return (
                  <PressScale
                    key={c.key}
                    onPress={() => {
                      if (isLocked) {
                        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                        setShowHighlightPremiumSheet(true);
                        return;
                      }
                      handleHighlight(c.key);
                    }}
                    style={styles.contextColorButton}
                    activeOpacity={PressOpacity.default}
                    testID={`bible-highlight-color-${c.key}`}
                    accessibilityLabel={isLocked ? `${c.key} highlight color, premium only` : `${c.key} highlight color`}
                    accessibilityRole="button"
                    hitSlop={8}
                  >
                    <View style={[styles.contextColorDot, { backgroundColor: c.color, opacity: isLocked ? 0.4 : 1 }]}>
                      {isLocked && (
                        <LockSimpleIcon size={IconSize.xs} color={Fixed.white} weight="fill" />
                      )}
                    </View>
                  </PressScale>
                );
              })}
            </View>
          ) : showNoteInput ? (
            /* Note input mode */
            <View style={styles.noteInputRow}>
              <Input
                ref={noteInputRef}
                testID="bible-verse-note-input"
                placeholder="Add a note..."
                value={noteText}
                onChangeText={setNoteText}
                multiline
                maxLength={1000}
                returnKeyType="done"
                blurOnSubmit
                onSubmitEditing={handleSaveNote}
                containerStyle={styles.noteInput}
              />
              <View style={styles.noteButtons}>
                <TouchableOpacity
                  onPress={() => { setShowNoteInput(false); setNoteText(''); }}
                  style={styles.noteCancelButton}
                  activeOpacity={PressOpacity.default}
                  testID="bible-verse-note-cancel"
                  accessibilityRole="button"
                  accessibilityLabel="Cancel note"
                >
                  <Text style={[styles.noteButtonText, { color: colors.textMuted }]}>Cancel</Text>
                </TouchableOpacity>
                <Button
                  size="sm"
                  label="Save"
                  haptic={false}
                  onPress={handleSaveNote}
                  testID="bible-verse-note-save"
                  accessibilityLabel="Save note"
                  hitSlop={8}
                />
              </View>
            </View>
          ) : (
            /* Main options — 4 icon buttons */
            <View style={styles.contextIconRow}>
              <TouchableOpacity onPress={handleExplain} style={styles.contextIconButton} activeOpacity={PressOpacity.default} hitSlop={6} accessibilityRole="button" accessibilityLabel="Explain" accessibilityShowsLargeContentViewer accessibilityLargeContentTitle="Explain">
                <BookOpenIcon size={IconSize['2xl']} color={colors.text} weight="light" />
                <Text numberOfLines={1} maxFontSizeMultiplier={CONTEXT_LABEL_MAX_SCALE} style={[styles.contextIconLabel, { color: colors.textMuted }]}>Explain</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setShowColorPicker(true)} style={styles.contextIconButton} activeOpacity={PressOpacity.default} testID="bible-verse-action-highlight" hitSlop={6} accessibilityRole="button" accessibilityLabel="Highlight" accessibilityShowsLargeContentViewer accessibilityLargeContentTitle="Highlight">
                <HighlighterCircleIcon size={IconSize['2xl']} color={colors.text} weight="light" />
                <Text numberOfLines={1} maxFontSizeMultiplier={CONTEXT_LABEL_MAX_SCALE} style={[styles.contextIconLabel, { color: colors.textMuted }]}>Highlight</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleNote} style={styles.contextIconButton} activeOpacity={PressOpacity.default} testID="bible-verse-action-note" hitSlop={6} accessibilityRole="button" accessibilityLabel="Note" accessibilityShowsLargeContentViewer accessibilityLargeContentTitle="Note">
                <NotePencilIcon size={IconSize['2xl']} color={colors.text} weight="light" />
                <Text numberOfLines={1} maxFontSizeMultiplier={CONTEXT_LABEL_MAX_SCALE} style={[styles.contextIconLabel, { color: colors.textMuted }]}>Note</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleShare} style={styles.contextIconButton} activeOpacity={PressOpacity.default} hitSlop={6} accessibilityRole="button" accessibilityLabel="Share" accessibilityShowsLargeContentViewer accessibilityLargeContentTitle="Share">
                <UploadSimpleIcon size={IconSize['2xl']} color={colors.text} weight="light" />
                <Text numberOfLines={1} maxFontSizeMultiplier={CONTEXT_LABEL_MAX_SCALE} style={[styles.contextIconLabel, { color: colors.textMuted }]}>Share</Text>
              </TouchableOpacity>
            </View>
          )}
        </Animated.View>
      )}

      {selectedExplanationInput && (
        <ScriptureExplainSheet
          visible={showExplainSheet}
          onClose={() => setShowExplainSheet(false)}
          reference={selectedExplanationInput.reference}
          passageText={selectedExplanationInput.passageText}
          translation={selectedExplanationInput.translation}
          source={selectedExplanationInput.source}
          onAsk={(reference) => {
            setShowExplainSheet(false);
            beginQuestionAbout(reference);
            router.navigate('/(tabs)/(ask)');
          }}
        />
      )}

      {/* Reading Settings Sheet */}
      <ReadingSettingsSheet
        visible={showSettings}
        onClose={() => setShowSettings(false)}
        tabBarHeight={tabBarHeight}
        savedVersesCount={bibleHighlights.length}
        isPremium={isPremium}
        onLockedFontPress={() => setShowHighlightPremiumSheet(true)}
        onOpenSavedVerses={() => {
          setShowSettings(false);
          router.push({
            pathname: '/(tabs)/(you)/my-content',
            params: { tab: 'highlights', source: 'bible', from: 'bible' },
          });
        }}
      />

      {/* Book & Chapter Navigator */}
      <BookChapterNavigator
        visible={showNavigator}
        currentBookId={bookId}
        currentChapter={chapter}
        translation={bibleReaderSettings.translation}
        onSelect={handleNavigatorSelect}
        onClose={() => setShowNavigator(false)}
      />

      {/* Verse share: now navigates to /share-card route */}

      {/* Copy toast */}
      {toast !== null && (
        <View style={styles.toast} pointerEvents="none">
          <Animated.View
            entering={reducedMotion ? undefined : FadeIn.duration(ANIM.toastEnter).easing(Ease.out)}
            exiting={reducedMotion ? undefined : FadeOut.duration(ANIM.toastExit).easing(Ease.out)}
            // Neutral near-black gray for contrast in both themes, not a tint
            // of the warm text/border palette — alpha(colors.text, …) reads
            // visibly warmer here, so this stays a raw token.
            style={[styles.toastPill, elevated('lg', isDark), { backgroundColor: Fixed.toolbarDark }]}
          >
            <Text style={styles.toastText}>{toast}</Text>
          </Animated.View>
        </View>
      )}
      {/* Premium upsell sheet for highlight colors */}
      <PremiumFeatureSheet
        visible={showHighlightPremiumSheet}
        onClose={() => setShowHighlightPremiumSheet(false)}
        feature="highlight"
      />
      {/* Notebook notes anchored to this chapter — lightweight list linking
          into note-detail (read-side bridge; same Sheet primitive as the
          Notebook's own action sheets) */}
      <Sheet
        visible={showChapterNotes}
        onClose={() => setShowChapterNotes(false)}
        bottomPadding={24}
      >
        <Text accessibilityRole="header" style={[styles.chapterNotesTitle, { color: colors.text }]} numberOfLines={1}>
          Notes on {book?.name ?? ''} {chapter}
        </Text>
        {chapterNotebookNotes.map((n) => {
          const plain = isHtmlContent(n.content) ? stripHtml(n.content) : n.content;
          const rowTitle = n.title.trim() || plain.split('\n')[0]?.slice(0, 60) || 'Untitled';
          const preview = n.title.trim() ? plain.trim() : plain.split('\n').slice(1).join('\n').trim();
          return (
            <TouchableOpacity
              key={n.id}
              onPress={() => handleOpenNotebookNote(n.id)}
              activeOpacity={PressOpacity.default}
              accessibilityRole="button"
              accessibilityLabel={`Open note: ${rowTitle}`}
              style={styles.chapterNotesRow}
            >
              <NotePencilIcon size={IconSize.lg} color={colors.accent} weight="light" />
              <View style={styles.chapterNotesRowBody}>
                <Text style={[styles.chapterNotesRowTitle, { color: colors.text }]} numberOfLines={1}>
                  {rowTitle}
                </Text>
                {preview ? (
                  <Text style={[styles.chapterNotesRowPreview, { color: colors.textMuted }]} numberOfLines={1}>
                    {preview}
                  </Text>
                ) : null}
              </View>
              <CaretRightIcon size={IconSize.sm} color={colors.textMuted} weight="light" />
            </TouchableOpacity>
          );
        })}
      </Sheet>
      {/* Scripture note viewer — opened by tapping the inline note marker */}
      <BibleNoteSheet
        highlight={noteSheetHighlight}
        onClose={() => setNoteSheetHighlight(null)}
        onSave={(id, note) => {
          updateBibleHighlightNote(id, note);
          setNoteSheetHighlight((prev) => (prev ? { ...prev, note } : prev));
        }}
        onDelete={(id) => {
          const target = bibleHighlights.find((h) => h.id === id);
          if (target && target.color !== null) {
            // Keep the highlight, just strip the note.
            updateBibleHighlightNote(id, '');
          } else {
            removeBibleHighlight(id);
          }
        }}
      />

      {showNavigator || showActions ? null : (
        <SideRailTools>
          {params.fromSearch === 'true' ? (
            <SideRailGroup quiet>
              <SideRailButton
                icon={<CaretLeftIcon size={IconSize['2xl']} color={colors.text} weight="light" />}
                label="Back to search"
                onPress={guardedBack}
              />
            </SideRailGroup>
          ) : null}
          <SideRailGroup quiet>
            <SideRailButton
              icon={<ListBulletsIcon size={IconSize['2xl']} color={colors.text} weight="light" />}
              label="Books and chapters"
              onPress={() => setShowNavigator(true)}
            />
            {chapterNotebookNotes.length > 0 ? (
              <SideRailButton
                icon={<NotepadIcon size={IconSize['2xl']} color={colors.accent} weight="light" />}
                label={`${chapterNotebookNotes.length} notebook ${chapterNotebookNotes.length === 1 ? 'note' : 'notes'} reference this chapter`}
                onPress={handleOpenChapterNotes}
              />
            ) : null}
            <SideRailButton
              icon={<GearSixIcon size={IconSize['2xl']} color={colors.text} weight="light" />}
              label="Reader settings"
              testID="reader-settings-button"
              onPress={() => setShowSettings(true)}
            />
          </SideRailGroup>
        </SideRailTools>
      )}
    </View>
  );
}

// ─── Styles ─────────────────────────────────────────────────────────────────

/** Four labels share one row, so they stop growing here. Holding one shows it large. */
const CONTEXT_LABEL_MAX_SCALE = 1.35;

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },

  // Header
  header: {
    position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing['4'], paddingVertical: Spacing['2'],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', minWidth: 44 },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerNoteBadge: {
    position: 'absolute',
    top: 7,
    right: 5,
    minWidth: 14,
    minHeight: 14,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing[1],
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerNoteBadgeText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.micro,
    lineHeight: Leading[12],
  },

  // Chapter Notebook-notes sheet
  chapterNotesTitle: {
    fontFamily: FontFamily.uiSemiBold,
    fontSize: FontSize.lg,
    marginBottom: Spacing['3'],
  },
  chapterNotesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['3'],
    paddingVertical: Spacing['3.5'],
  },
  chapterNotesRowBody: { flex: 1 },
  chapterNotesRowTitle: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.sm,
  },
  chapterNotesRowPreview: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.xs,
    lineHeight: Leading[18],
    marginTop: Spacing['0.5'],
  },
  headerCenter: { flex: 1, minWidth: 0, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  railChapterTitle: { minHeight: 44, justifyContent: 'center' },
  headerBook: { fontSize: FontSize.body },
  headerChapter: { fontFamily: FontFamily.ui, fontSize: FontSize.subhead },

  // Verses
  versesContent: { paddingHorizontal: Spacing['8'] },
  loadingContainer: { paddingTop: Spacing[2], gap: Spacing[3] },
  loadingLine: { height: 18, borderRadius: Radius.xs },
  verseRow: { paddingVertical: Spacing['2'] },

  // Section headings
  sectionHeading: {
    fontStyle: 'normal',
    marginTop: Spacing[7],
    marginBottom: Spacing['2'],
    opacity: 0.85,
  },

  // End of chapter
  endMarker: { alignItems: 'center', marginTop: Spacing[10], marginBottom: Spacing[5] },
  endOrnament: { fontFamily: FontFamily.ui, fontSize: FontSize.xl, letterSpacing: Tracking.ornament },
  nextChapterPrompt: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: Spacing['2'],
    minHeight: 44,
    paddingVertical: Spacing['3.5'],
    paddingHorizontal: Spacing[6],
    borderWidth: 1,
    borderRadius: Radius.card,
  },
  nextChapterText: { fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm },
  crossBookPrompt: { alignItems: 'center' },
  crossBookSubtitle: { fontFamily: FontFamily.ui, fontSize: FontSize.xs, marginTop: Spacing['0.5'] },
  endOfBibleContainer: { alignItems: 'center', paddingVertical: Spacing['4'] },
  endOfBibleText: { fontFamily: FontFamily.ui, fontSize: FontSize.sm, fontStyle: 'normal' },

  // Context bar — full-width bottom bar that replaces tab bar
  contextBarFull: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 50,
    borderTopWidth: StyleSheet.hairlineWidth,
    ...Shadow.sheet,
  },
  contextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing['2.5'],
    paddingHorizontal: Spacing['1'],
  },
  contextIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: Spacing['2'],
    paddingHorizontal: Spacing['6'],
  },
  contextIconButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing['0.5'],
    gap: Spacing['1'],
  },
  contextIconLabel: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.xs,
    letterSpacing: 0,
    marginTop: Spacing['0.5'],
  },
  // Note input mode
  noteInputRow: {
    padding: Spacing['3'],
    paddingHorizontal: Spacing['4'],
  },
  noteInput: { minHeight: 44, maxHeight: 100 },
  noteButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing['2.5'],
    marginTop: Spacing['2.5'],
  },
  noteCancelButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing['4'],
    paddingVertical: Spacing['2'],
  },
  noteButtonText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.sm,
  },
  contextRemoveCircle: {
    width: 24,
    height: 24,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contextColorButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing['0.5'],
  },
  contextColorDot: {
    width: 32,
    height: 32,
    borderRadius: Radius.lg,
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
  },

  // Edge arrow indicators (shown during horizontal chapter drag)
  edgeArrow: {
    position: 'absolute',
    top: '50%',
    marginTop: -Spacing[5],
    zIndex: 5,
  },
  edgeArrowLeft: { left: Spacing['3'] },
  edgeArrowRight: { right: Spacing['3'] },

  // Toast
  toast: {
    position: 'absolute', bottom: 100, left: 0, right: 0,
    alignItems: 'center', zIndex: 200,
  },
  toastPill: {
    paddingHorizontal: Spacing['5'], paddingVertical: Spacing['2.5'], borderRadius: Radius.xl,
    // Shadow comes from elevated('lg', isDark) at the call site — the
    // strongest tier, matching this pill's original hand-tuned strength.
  },
  toastText: {
    color: Fixed.white, fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.footnote, letterSpacing: Tracking.wide,
  },
});
