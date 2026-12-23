import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type React from 'react';
import { View, TouchableOpacity, StyleSheet, type LayoutChangeEvent } from 'react-native';
import { ReaderText as Text } from './ReaderText';
import { BookOpenIcon, BookmarkSimpleIcon, CaretRightIcon } from '@/components/icons';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  withSpring,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { FontFamily, FontSize as FontSizeTokens, Tracking, } from '@/constants/fonts';
import { BIBLE_STUDY_METHODS } from '@/constants/bible-study-methods';
import { useTheme } from '@/lib/theme';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { Radius } from '@/constants/radius';
import { useReadingFont } from '@/lib/useReadingFont';
import { DevotionalDay, FONT_SIZE_VALUES, FontSize, Highlight, Bookmark, useUnfoldStore } from '@/lib/store';
import { stripOuterQuotes } from '@/lib/cn';
import { actOutcomeNote, completionVariation } from '@/constants/daily-copy';
import { actNoteOrdinal, copySeed } from '@/lib/copy-variation';
import { fetchVerseLocal, fetchVerse, type VerseResult } from '@/lib/bible-api';
import { useCrossReferenceWords } from '@/hooks/useCrossReferenceWords';
import type { BibleTranslation } from '@/lib/bible-db';
import { ScriptureVerseBlock } from './ScriptureVerseBlock';
import { ScripturePracticeEntry } from './ScripturePracticeEntry';
import { DevotionalWebView } from './DevotionalWebView';
import type { DevotionalWebViewCommands, HighlightsChangedEvent } from './DevotionalWebView';
import { InlineReflectionJournal } from './InlineReflectionJournal';
import type { ReflectionKeyboardToolbarState } from './ReflectionQuestionNav';
import type { SavedScripturePassage } from '@/components/ScriptureTapSheet';
import { getReflectionTypography, type ReflectionTypography } from '@/lib/reflection-typography';
import { Typography } from '@/constants/typography';
import { bookmarkLanding } from '@/lib/bookmark-landing';
import { useSelectionBarOutsideTap } from './useSelectionBarOutsideTap';
import { Duration, Ease, Spring, beat } from '@/constants/animations';
import { alpha } from '@/components/ui/utils/alpha';
import { Button } from '@/components/ui/Button';
import { PressScale } from '@/components/ui/PressScale';

/** Reflection numbers sit a little above the reader's own text size. */
const REFLECTION_NUMBER_RATIO = 1.1;

/** Jump targets for the reader Contents sheet, in document order. */
export type ReaderSection = 'scripture' | 'devotional' | 'reflection' | 'act' | 'prayer';

export interface DisplayedScripture {
  reference: string;
  text: string;
  translation?: string;
}

interface DevotionalContentProps {
  day: DevotionalDay;
  fontSize: FontSize;
  isBookmarked?: boolean;
  onToggleBookmark?: (scripture: DisplayedScripture) => void;
  bookmarks?: Bookmark[];
  onHighlightsChanged?: (event: HighlightsChangedEvent) => void;
  onHighlightFailed?: () => void;
  onHighlightsLost?: (serials: string[]) => void;
  highlightCommandRef?: React.MutableRefObject<DevotionalWebViewCommands | null>;
  existingHighlights?: Highlight[];
  targetHighlight?: Highlight | null;
  onTargetHighlightLocated?: (contentY: number) => void;
  onContentReady?: (generation: number) => void;
  onWebViewLocations?: (paragraphYs: number[], layoutGeneration: number) => void;
  layoutGeneration?: number;
  targetBookmark?: Bookmark | null;
  onTargetBookmarkLocated?: (contentY: number) => void;
  onScriptureTap?: (reference: string, savedPassage?: SavedScripturePassage) => void;
  onBeginPractice?: () => void;
  devotionalId?: string;
  dayNumber?: number;
  onOpenJournal?: (focusQuestion?: number) => void;
  onStudyMethodPress?: (methodId: string) => void;
  scrollContentRef?: RefObject<View | null>;
  onReflectionInputFocus?: (contentY: number) => void;
  onReflectionKeyboardToolbarChange?: (toolbar: ReflectionKeyboardToolbarState | null) => void;
  /** Scroll to the act section once it lays out (act reminder tap). */
  focusAct?: boolean;
  onActLocated?: (contentY: number) => void;
  onActOutcome?: (outcome: 'done' | 'skipped') => void;
  /** Content y of each section as it lays out (reader Contents sheet). */
  onSectionLayout?: (section: ReaderSection, contentY: number, layoutGeneration: number) => void;
  /** A view with the frame of the reader's scroll viewport: bounds where the
   *  selection bar can sit. */
  viewportRef?: RefObject<View | null>;
  /** 'facing' leaves the reflection to a facing page beside the reading. */
  reflectionPlacement?: 'inline' | 'facing';
  reflectionInitialExpandedIndex?: number | null;
  onReflectionExpandedIndexChange?: (index: number | null) => void;
  /** False on a pane handoff, so the questions do not replay their entrance. */
  reflectionAnimateEntrance?: boolean;
  /** Opens a full-screen session for the closing prayer. */
  onStayWithPrayer?: () => void;
  /** Opens a full-screen session for the day's passage. */
  onStayWithPassage?: () => void;
}

/**
 * Elegant section divider -- three centered dots with fine rules on each side.
 * Used between major content sections for a book-like feel.
 */
function SectionDivider({ color, style }: { color: string; style?: object }) {
  return (
    <View style={[dcStyles.dividerContainer, style]}>
      <View style={[dcStyles.dividerLine, { backgroundColor: color }]} />
      <Text style={[dcStyles.dividerDots, { color }]}>
        {'···'}
      </Text>
      <View style={[dcStyles.dividerLine, { backgroundColor: color }]} />
    </View>
  );
}

/**
 * Section header for reader content blocks.
 */
function ReaderSectionHeader({ label, textColor, typography }: { label: string; textColor: string; typography: ReflectionTypography }) {
  return (
    <View style={dcStyles.ornamentalRow}>
      <Text
        accessibilityRole="header"
        style={[
          dcStyles.ornamentalLabel,
          { color: textColor, fontSize: typography.headingFontSize, lineHeight: typography.headingLineHeight },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

export function DevotionalContent({
  day,
  fontSize,
  isBookmarked,
  onToggleBookmark,
  bookmarks,
  onHighlightsChanged,
  onHighlightFailed,
  onHighlightsLost,
  highlightCommandRef,
  existingHighlights,
  targetHighlight,
  onTargetHighlightLocated,
  onWebViewLocations,
  onContentReady,
  layoutGeneration,
  targetBookmark,
  onTargetBookmarkLocated,
  onScriptureTap,
  onBeginPractice,
  devotionalId,
  dayNumber,
  onOpenJournal,
  onStudyMethodPress,
  scrollContentRef,
  onReflectionInputFocus,
  onReflectionKeyboardToolbarChange,
  focusAct,
  onActLocated,
  onActOutcome,
  onSectionLayout,
  viewportRef,
  reflectionPlacement = 'inline',
  reflectionInitialExpandedIndex,
  onReflectionExpandedIndexChange,
  reflectionAnimateEntrance,
  onStayWithPrayer,
  onStayWithPassage,
}: DevotionalContentProps) {
  const { colors, isDark } = useTheme();
  const actLocatedRef = useRef(false);
  const layoutCommitFrameRef = useRef<number | null>(null);
  const [reflectionLayoutCommitSignal, setReflectionLayoutCommitSignal] = useState(0);
  const handleActLayout = useCallback((event: LayoutChangeEvent) => {
    onSectionLayout?.('act', event.nativeEvent.layout.y, layoutGeneration ?? 0);
    if (!focusAct || actLocatedRef.current) return;
    actLocatedRef.current = true;
    onActLocated?.(event.nativeEvent.layout.y);
  }, [focusAct, layoutGeneration, onActLocated, onSectionLayout]);
  const fontSizes = FONT_SIZE_VALUES[fontSize];
  const reflectionTypography = getReflectionTypography(fontSize);
  const readingFont = useReadingFont();

  // The act note is drawn for this day's completion, at the order this device
  // holds for the day (actNoteOrdinal): the order its overlay took, or, for a
  // day finished on another device, before this build, or in onboarding, the
  // one it kept when its act was first marked here (its place in the history,
  // or the next order when another day holds that place). Two days one after
  // the other get different notes, on one day, across midnight, or with a
  // series deleted between them, unless their orders end up two or more apart
  // and meet across a lap of the bag. Worked out only once the act is marked,
  // and again only when the day or the history changes.
  const { readAt } = day;
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const actNote = useMemo(() => {
    if (!day.actOutcome) return null;
    const ordinal = actNoteOrdinal(devotionals, { devotionalId, dayNumber, readAt });
    return actOutcomeNote(day.actOutcome, completionVariation(copySeed(), ordinal));
  }, [day.actOutcome, devotionals, devotionalId, dayNumber, readAt]);

  // Fetch scripture with verse numbers from local DB, fallback to remote API.
  // The local result carries a per-verse `passage`, which makes the block
  // highlightable by verse in the reader's translation.
  const translation = useUnfoldStore((s) => s.bibleReaderSettings.translation) as BibleTranslation;
  const [versedScripture, setVersedScripture] = useState<VerseResult | null>(null);
  useEffect(() => {
    // Drop the previous passage first: the cancelled flag below blocks a stale
    // write, but without this reset the old verses render under the new
    // reference until (and permanently if not) the new fetch resolves.
    setVersedScripture(null);
    if (!day.scriptureReference) return;
    let cancelled = false;
    fetchVerseLocal(day.scriptureReference, translation).then(async (result) => {
      if (result?.text) {
        if (!cancelled) setVersedScripture(result);
      } else {
        // Fallback to remote API when Bible DB not downloaded
        try {
          const remote = await fetchVerse(day.scriptureReference, 'web');
          if (remote?.text && !cancelled) setVersedScripture(remote);
        } catch {
          // Silently fall back to AI text
        }
      }
    }).catch(() => {
      // Silently fall back to AI text
    });
    return () => { cancelled = true; };
  }, [day.scriptureReference, translation]);

  const displayScripture = versedScripture?.text ?? day.scriptureText;
  // Related passages follow the same rule: Bible words first, generated text last.
  const crossReferenceWords = useCrossReferenceWords(day.crossReferences, translation);
  const passage = versedScripture?.passage;
  const scriptureTextStyle = {
    fontFamily: readingFont.body,
    fontSize: fontSizes.scripture,
    color: isDark ? colors.text : colors.textMuted,
    lineHeight: fontSizes.scripture * 1.75,
  };
  const scriptureBlockTopRef = useRef<number | null>(null);
  const devotionalWebViewTopRef = useRef(0);
  const contentRootRef = useRef<View>(null);
  const scriptureSectionRef = useRef<View>(null);
  const devotionalSectionRef = useRef<View>(null);
  const reflectionSectionRef = useRef<View>(null);
  const actSectionRef = useRef<View>(null);
  const prayerSectionRef = useRef<View>(null);
  const locatedTopBookmarkRef = useRef<string | null>(null);
  // The id of a target bookmark whose words the page reported it cannot find.
  const [missingWordsId, setMissingWordsId] = useState<string | null>(null);
  const targetLanding = useMemo(() => (targetBookmark
    ? bookmarkLanding(targetBookmark, { scriptureReference: day.scriptureReference }, missingWordsId === targetBookmark.id)
    : null), [day.scriptureReference, missingWordsId, targetBookmark]);

  useEffect(() => {
    if (!targetBookmark || targetLanding?.on !== 'sheet') return;
    if (locatedTopBookmarkRef.current === targetBookmark.id) return;
    locatedTopBookmarkRef.current = targetBookmark.id;
    onScriptureTap?.(targetBookmark.scriptureReference, targetLanding.savedPassage);
  }, [onScriptureTap, targetBookmark, targetLanding]);

  const handleTargetBookmarkMissing = useCallback(() => {
    if (targetBookmark) setMissingWordsId(targetBookmark.id);
  }, [targetBookmark]);

  // The page's commands. The reader passes its own ref (undo, jumps); a
  // reading without one still needs a ref to close the selection bar.
  const ownCommandRef = useRef<DevotionalWebViewCommands | null>(null);
  const commandRef = highlightCommandRef ?? ownCommandRef;
  const { onPageTouchStart, readerTouchHandlers } = useSelectionBarOutsideTap(commandRef);

  const handleDevotionalWebViewLayout = useCallback((event: LayoutChangeEvent) => {
    devotionalWebViewTopRef.current = event.nativeEvent.layout.y;
    onSectionLayout?.('devotional', event.nativeEvent.layout.y, layoutGeneration ?? 0);
  }, [layoutGeneration, onSectionLayout]);

  const locateTopBookmark = useCallback((contentY: number) => {
    if (!targetBookmark || targetLanding?.on !== 'passage') return;
    if (locatedTopBookmarkRef.current === targetBookmark.id) return;
    locatedTopBookmarkRef.current = targetBookmark.id;
    onTargetBookmarkLocated?.(contentY);
  }, [onTargetBookmarkLocated, targetBookmark, targetLanding]);

  const handleScriptureBlockLayout = useCallback((event: LayoutChangeEvent) => {
    const y = event.nativeEvent.layout.y;
    scriptureBlockTopRef.current = y;
    onSectionLayout?.('scripture', y, layoutGeneration ?? 0);
    locateTopBookmark(y);
  }, [layoutGeneration, locateTopBookmark, onSectionLayout]);

  const measureSection = useCallback((
    section: ReaderSection,
    sectionRef: RefObject<View | null>,
    reportGeneration: number,
  ) => {
    const root = contentRootRef.current;
    const target = sectionRef.current;
    if (!root || !target) return;
    target.measureLayout(
      root,
      (_x, y) => onSectionLayout?.(section, y, reportGeneration),
      () => {},
    );
  }, [onSectionLayout]);

  const handleLayoutGenerationCommitted = useCallback((reportGeneration: number) => {
    if (layoutCommitFrameRef.current !== null) {
      cancelAnimationFrame(layoutCommitFrameRef.current);
    }
    layoutCommitFrameRef.current = requestAnimationFrame(() => {
      layoutCommitFrameRef.current = null;
      measureSection('scripture', scriptureSectionRef, reportGeneration);
      measureSection('devotional', devotionalSectionRef, reportGeneration);
      measureSection('reflection', reflectionSectionRef, reportGeneration);
      measureSection('act', actSectionRef, reportGeneration);
      measureSection('prayer', prayerSectionRef, reportGeneration);
      onContentReady?.(reportGeneration);
      setReflectionLayoutCommitSignal((current) => current + 1);
    });
  }, [measureSection, onContentReady]);

  useEffect(() => () => {
    if (layoutCommitFrameRef.current !== null) {
      cancelAnimationFrame(layoutCommitFrameRef.current);
    }
  }, []);

  useEffect(() => {
    const scriptureBlockTop = scriptureBlockTopRef.current;
    if (scriptureBlockTop == null) return;
    locateTopBookmark(scriptureBlockTop);
  }, [locateTopBookmark]);

  const handleTargetHighlightLocated = useCallback((webViewY: number) => {
    onTargetHighlightLocated?.(devotionalWebViewTopRef.current + webViewY);
  }, [onTargetHighlightLocated]);

  const handleTargetBookmarkLocated = useCallback((webViewY: number) => {
    onTargetBookmarkLocated?.(devotionalWebViewTopRef.current + webViewY);
  }, [onTargetBookmarkLocated]);

  // Accent line grow animation -- editorial entrance
  const { reducedMotion } = useAccessibleAnimation();
  const accentLineWidth = useSharedValue(reducedMotion ? 36 : 0);
  useEffect(() => {
    if (reducedMotion) {
      accentLineWidth.value = 36;
      return;
    }
    accentLineWidth.value = 0;
    accentLineWidth.value = withDelay(
      beat(1),
      withTiming(36, { duration: Duration.slow, easing: Ease.out })
    );
  }, [accentLineWidth, reducedMotion]);

  const accentLineStyle = useAnimatedStyle(() => ({
    width: accentLineWidth.value,
  }));

  // Bookmark spring animation — clamped scale (damping 20 alone is ζ≈0.58; clamping enforces no-bounce)
  const bookmarkScale = useSharedValue(1);

  const handleBookmarkPress = useCallback(() => {
    bookmarkScale.value = 0.8;
    bookmarkScale.value = withSpring(1, Spring.release);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onToggleBookmark?.({
      reference: day.scriptureReference,
      text: displayScripture,
      // Only a fetched passage has a known translation. The day's own text has none.
      translation: versedScripture?.translation,
    });
  }, [bookmarkScale, day.scriptureReference, displayScripture, onToggleBookmark, versedScripture?.translation]);

  const bookmarkAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: bookmarkScale.value }],
  }));

  // Editorial scripture frame: quiet horizontal rules instead of a side stripe.
  const scriptureRuleColor = isDark
    ? alpha(colors.accent, 0.18)  // ~18% opacity on dark
    : alpha(colors.accent, 0.15); // ~15% opacity on light

  return (
    <View ref={contentRootRef} collapsable={false} {...readerTouchHandlers}>
      {/* Day title — fontSize is dynamic so keep inline */}
      <Text
        accessibilityRole="header"
        style={[
          dcStyles.dayTitle,
          {
            fontSize: fontSizes.title,
            color: colors.text,
            lineHeight: fontSizes.title * 1.2,
          },
        ]}
      >
        {day.title}
      </Text>

      {/* Accent line -- grows in from zero */}
      <Animated.View
        style={[
          dcStyles.accentLine,
          {
            backgroundColor: colors.accent,
            marginBottom: day.studyMethod ? Spacing[4] : Spacing[7],
          },
          accentLineStyle,
        ]}
      />

      {/* Study method row — tappable to open method info sheet */}
      {day.studyMethod && BIBLE_STUDY_METHODS[day.studyMethod] && (
        <PressScale
          style={[
            dcStyles.methodRow,
            {
              backgroundColor: colors.buttonBackground,
              borderColor: colors.borderFocused,
            },
          ]}
          onPress={() => onStudyMethodPress?.(day.studyMethod!)}
          activeOpacity={PressOpacity.default}
          accessibilityRole="button"
          accessibilityLabel={`Study method: ${BIBLE_STUDY_METHODS[day.studyMethod].name}. Tap for details.`}
        >
          <Text style={[dcStyles.methodName, { color: colors.textMuted }]}>
            {BIBLE_STUDY_METHODS[day.studyMethod].name}
          </Text>
          <CaretRightIcon size={IconSize.sm} color={isDark ? colors.text : colors.textMuted} weight="light" />
        </PressScale>
      )}

      {/* Scripture block */}
      <View
        testID="reading-scripture-section"
        ref={scriptureSectionRef}
        collapsable={false}
        onLayout={handleScriptureBlockLayout}
        style={[
          dcStyles.scriptureBlock,
          {
            borderTopColor: scriptureRuleColor,
            borderBottomColor: scriptureRuleColor,
          },
        ]}
      >
        {/* Reference + bookmark */}
        <View style={dcStyles.scriptureRefRow}>
          <TouchableOpacity
            activeOpacity={PressOpacity.default}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onScriptureTap?.(day.scriptureReference);
            }}
            hitSlop={{ top: 13, bottom: 13, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={`Open ${day.scriptureReference} in scripture view`}
          >
            <Text style={[dcStyles.scriptureRef, { color: colors.accent }]}>
              {day.scriptureReference}
            </Text>
          </TouchableOpacity>

          {onToggleBookmark && (
            <PressScale activeOpacity={PressOpacity.default}
              onPress={handleBookmarkPress}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessibilityRole="button"
              accessibilityLabel={isBookmarked ? `Remove ${day.scriptureReference} from saved` : `Save ${day.scriptureReference}`}
              accessibilityState={{ selected: Boolean(isBookmarked) }}
              style={dcStyles.bookmarkButton}
            >
              <Animated.View style={bookmarkAnimStyle}>
                <BookmarkSimpleIcon
                  size={IconSize.md}
                  color={isBookmarked ? colors.accent : colors.textSubtle}
                  weight={isBookmarked ? "fill" : "regular"}
                />
              </Animated.View>
            </PressScale>
          )}
        </View>

        {/* Scripture text — fontSize is dynamic. Verse-by-verse when the
            local Bible DB supplied the passage, so each verse is highlightable. */}
        {passage ? (
          <ScriptureVerseBlock passage={passage} textStyle={scriptureTextStyle} mutedColor={colors.textMuted} isDark={isDark} />
        ) : (
          <Text style={[scriptureTextStyle, { textAlign: 'left', minHeight: displayScripture ? 'auto' : 60 }]}>
            {displayScripture ? `\u201C${stripOuterQuotes(displayScripture)}\u201D` : `Scripture text not available for ${day.scriptureReference || 'this passage'}.`}
          </Text>
        )}
      </View>

      {onBeginPractice ? (
        <ScripturePracticeEntry
          reference={day.scriptureReference}
          onBegin={onBeginPractice}
        />
      ) : null}
      {displayScripture && onStayWithPassage ? (
        <TouchableOpacity
          activeOpacity={PressOpacity.default}
          onPress={onStayWithPassage}
          accessibilityRole="button"
          accessibilityHint="Opens this passage on its own, full screen"
          style={dcStyles.stayButton}
        >
          <Text style={[dcStyles.stayLabel, { color: colors.accent }]}>Stay with this passage</Text>
        </TouchableOpacity>
      ) : null}

      {/* Section divider: scripture -> body */}
      <SectionDivider color={colors.textMuted} style={{ marginTop: Spacing[5], marginBottom: Spacing[2] }} />

      <View
        ref={devotionalSectionRef}
        testID="reading-devotional-section"
        collapsable={false}
        onLayout={handleDevotionalWebViewLayout}
        onTouchStart={onPageTouchStart}
      >
        <DevotionalWebView
          day={day}
          fontSize={fontSize}
          onHighlightsChanged={onHighlightsChanged}
          onHighlightFailed={onHighlightFailed}
          onHighlightsLost={onHighlightsLost}
          commandRef={commandRef}
          existingHighlights={existingHighlights}
          targetHighlight={targetHighlight}
          onTargetHighlightLocated={handleTargetHighlightLocated}
          onContentLocations={onWebViewLocations}
          onLayoutGenerationCommitted={handleLayoutGenerationCommitted}
          layoutGeneration={layoutGeneration}
          targetBookmark={targetLanding?.inPage ? targetBookmark : null}
          onTargetBookmarkLocated={handleTargetBookmarkLocated}
          onTargetBookmarkMissing={handleTargetBookmarkMissing}
          onScriptureTap={onScriptureTap}
          devotionalId={devotionalId}
          dayNumber={dayNumber}
          dayTitle={day.title}
          bookmarks={bookmarks}
          viewportRef={viewportRef}
        />
      </View>

      {/* Cross References Section */}
      {day.crossReferences && day.crossReferences.length > 0 && (
        <View style={dcStyles.crossRefSection}>
          <View style={dcStyles.crossRefHeader}>
            <BookOpenIcon size={IconSize.md} color={colors.accent} weight="light" />
            <Text style={[dcStyles.crossRefLabel, { color: colors.accent }]}>
              Related Scripture
            </Text>
          </View>
          {day.crossReferences.map((ref) => (
            <View key={ref.reference} style={dcStyles.crossRefItem}>
              <TouchableOpacity
                activeOpacity={PressOpacity.default}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  onScriptureTap?.(ref.reference);
                }}
                hitSlop={{ top: 9, bottom: 9, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel={`Open ${ref.reference} in scripture view`}
              >
                <Text style={[dcStyles.crossRefReference, { color: colors.accent }]}>
                  {ref.reference}
                </Text>
              </TouchableOpacity>
              <Text
                style={{
                  fontFamily: readingFont.body,
                  fontSize: Math.round(fontSizes.body * 1.15),
                  color: isDark ? colors.text : colors.textMuted,
                  lineHeight: Math.round(fontSizes.body * 1.15) * 1.7,
                }}
              >
                {`\u201C${crossReferenceWords[ref.reference] ?? stripOuterQuotes(ref.text)}\u201D`}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* Reflection Questions Section */}
      {reflectionPlacement === 'inline' && day.reflectionQuestions && day.reflectionQuestions.length > 0 && (
        <View
          ref={reflectionSectionRef}
          testID="reading-reflection-section"
          collapsable={false}
          onLayout={(event) => onSectionLayout?.('reflection', event.nativeEvent.layout.y, layoutGeneration ?? 0)}
        >
          <SectionDivider color={colors.textMuted} style={{ marginTop: Spacing[12], marginBottom: Spacing[8] }} />

          {devotionalId && dayNumber && onOpenJournal ? (
            <InlineReflectionJournal
              questions={day.reflectionQuestions}
              devotionalId={devotionalId}
              dayNumber={dayNumber}
              onOpenFullJournal={onOpenJournal}
              fontSize={fontSize}
              scrollContentRef={scrollContentRef}
              onFocusInput={onReflectionInputFocus}
              layoutCommitSignal={reflectionLayoutCommitSignal}
              onKeyboardToolbarChange={onReflectionKeyboardToolbarChange}
              initialExpandedIndex={reflectionInitialExpandedIndex}
              onExpandedIndexChange={onReflectionExpandedIndexChange}
              animateEntrance={reflectionAnimateEntrance}
            />
          ) : (
            <View>
              <ReaderSectionHeader typography={reflectionTypography} label="For reflection" textColor={colors.text} />
              {day.reflectionQuestions.map((question, index) => (
                <View key={question} style={dcStyles.reflectionItem}>
                  <View style={dcStyles.reflectionRow}>
                    <Text
                      style={[
                        dcStyles.reflectionNumber,
                        {
                          fontSize: fontSizes.body * REFLECTION_NUMBER_RATIO,
                          color: colors.accent,
                        },
                      ]}
                    >
                      {index + 1}
                    </Text>
                    <Text
                      style={{
                        fontFamily: FontFamily.body,
                        fontSize: reflectionTypography.questionFontSize,
                        lineHeight: reflectionTypography.questionLineHeight,
                        color: colors.text,
                        flex: 1,
                      }}
                    >
                      {question}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      {/* Act Section — the day's one concrete same-day act */}
      {day.act && (
        <View ref={actSectionRef} testID="reading-act-section" collapsable={false} onLayout={handleActLayout}>
          <SectionDivider color={colors.textMuted} style={{ marginTop: Spacing[12], marginBottom: Spacing[8] }} />
          <ReaderSectionHeader typography={reflectionTypography} label="Today" textColor={colors.text} />
          <Text
            style={{
              fontFamily: FontFamily.body,
              fontSize: fontSizes.body,
              color: colors.text,
              lineHeight: fontSizes.body * 1.8,
              textAlign: 'left',
            }}
          >
            {day.act}
          </Text>
          {day.isRead && onActOutcome && (
            day.actOutcome ? (
              <Text style={[dcStyles.actOutcomeNote, { color: colors.textMuted }]}>
                {actNote}
              </Text>
            ) : (
              <View style={dcStyles.actOutcomeRow}>
                <Button
                  size="md"
                  shape="pill"
                  haptic={false}
                  label="I did it"
                  onPress={() => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); onActOutcome('done'); }}
                />
                <PressScale
                  activeOpacity={PressOpacity.default}
                  accessibilityRole="button"
                  accessibilityLabel="Not today"
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    onActOutcome('skipped');
                  }}
                  style={[dcStyles.actOutcomeButton, { borderColor: colors.border }]}
                >
                  <Text style={[dcStyles.actOutcomeButtonText, { color: colors.textMuted }]}>Not today</Text>
                </PressScale>
              </View>
            )
          )}
        </View>
      )}

      {/* Closing Prayer Section */}
      {day.closingPrayer && (
        <View
          ref={prayerSectionRef}
          testID="reading-prayer-section"
          collapsable={false}
          style={dcStyles.prayerSection}
          onLayout={(event) => onSectionLayout?.('prayer', event.nativeEvent.layout.y, layoutGeneration ?? 0)}
        >
          <SectionDivider color={colors.textMuted} style={{ marginTop: 0, marginBottom: Spacing[8] }} />
          <ReaderSectionHeader typography={reflectionTypography} label="A prayer" textColor={colors.text} />
          <Text
            style={{
              fontFamily: readingFont.body,
              fontSize: fontSizes.body,
              color: colors.text,
              lineHeight: fontSizes.body * 1.8,
              textAlign: 'left',
            }}
          >
            {day.closingPrayer}
          </Text>
        </View>
      )}
      {day.closingPrayer && onStayWithPrayer ? (
        <TouchableOpacity
          activeOpacity={PressOpacity.default}
          onPress={onStayWithPrayer}
          accessibilityRole="button"
          accessibilityHint="Opens this prayer on its own, full screen"
          style={dcStyles.stayButton}
        >
          <Text style={[dcStyles.stayLabel, { color: colors.accent }]}>Stay with this prayer</Text>
        </TouchableOpacity>
      ) : null}

      {/* Carry line — what leaves the page with the reader */}
      {day.carryLine && (
        <Text
          style={{
            fontFamily: readingFont.body,
            fontSize: fontSizes.body,
            color: colors.textMuted,
            lineHeight: fontSizes.body * 1.8,
            textAlign: 'center',
            paddingHorizontal: Spacing[8],
            marginTop: Spacing[10],
          }}
        >
          {day.carryLine}
        </Text>
      )}
    </View>
  );
}

const dcStyles = StyleSheet.create({
  actOutcomeRow: {
    flexDirection: 'row',
    gap: Spacing['2.5'],
    paddingHorizontal: Spacing[4],
    marginTop: Spacing[5],
  },
  actOutcomeButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: Spacing['2.5'],
    paddingHorizontal: Spacing[5],
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  actOutcomeButtonText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSizeTokens.sm,
  },
  actOutcomeNote: {
    fontFamily: FontFamily.ui,
    fontSize: FontSizeTokens.sm,
    paddingHorizontal: Spacing[4],
    marginTop: Spacing[4],
  },
  dividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Spacing['10'],
    paddingHorizontal: Spacing['10'],
  },
  dividerLine: {
    flex: 1,
    height: 0.5,
    opacity: 0.2,
  },
  dividerDots: {
    fontFamily: FontFamily.ui,
    fontSize: FontSizeTokens.xs,
    opacity: 0.35,
    letterSpacing: Tracking.ornament,
    marginHorizontal: Spacing['4'],
  },
  ornamentalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    marginBottom: Spacing['4'],
  },
  ornamentalLabel: {
    fontFamily: FontFamily.display,
    textAlign: 'left',
  },
  dayTitle: {
    fontFamily: FontFamily.display,
    marginBottom: Spacing['5'],
    letterSpacing: Tracking.snug,
  },
  accentLine: {
    height: 1.5,
    borderRadius: Radius.full,
  },
  methodRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Radius.sm,
    paddingVertical: Spacing['2.5'],
    paddingHorizontal: Spacing['3'],
    marginBottom: Spacing['5'],
  },
  methodName: {
    ...Typography.cardMeta,
    flex: 1,
  },
  scriptureBlock: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing[1],
    paddingVertical: Spacing['5'],
    marginBottom: Spacing['2'],
  },
  scriptureRefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing['3.5'],
    gap: Spacing['2.5'],
  },
  scriptureRef: {
    ...Typography.cardMeta,
  },
  bookmarkButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  crossRefSection: {
    marginTop: Spacing[11],
  },
  crossRefHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing['4'],
  },
  crossRefLabel: {
    ...Typography.cardMeta,
    marginLeft: Spacing['2.5'],
  },
  crossRefItem: {
    marginBottom: Spacing['5'],
    paddingLeft: Spacing[1],
  },
  crossRefReference: {
    ...Typography.cardMeta,
    marginBottom: Spacing[2],
  },
  reflectionItem: {
    marginBottom: Spacing['6'],
    paddingLeft: Spacing['5'],
    paddingRight: Spacing['2'],
  },
  reflectionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  reflectionNumber: {
    fontFamily: FontFamily.display,
    marginRight: Spacing['3'],
    marginTop: Spacing.px,
    minWidth: 16,
  },
  prayerSection: {
    marginTop: Spacing['12'],
  },
  stayButton: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: Spacing['3'] },
  stayLabel: { ...Typography.uiMd },
});
