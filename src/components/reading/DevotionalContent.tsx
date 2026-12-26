import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import type React from 'react';
import { AccessibilityInfo, View, StyleSheet, findNodeHandle, type LayoutChangeEvent } from 'react-native';
import { ReaderText as Text } from './ReaderText';
import { BookOpenIcon, BookmarkSimpleIcon, CaretRightIcon } from '@/components/icons';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { FontFamily, Tracking, } from '@/constants/fonts';
import { BIBLE_STUDY_METHODS } from '@/constants/bible-study-methods';
import { useTheme } from '@/lib/theme';
import { Spacing, PressOpacity, IconSize, IconWeight, Layer, Reach, Size, Stroke } from '@/constants/spacing';
import { Corner } from '@/constants/radius';
import { Tint } from '@/constants/tint';
import { useReadingFont } from '@/lib/useReadingFont';
import { DevotionalDay, FONT_SIZE_VALUES, FontSize, Highlight, Bookmark, useUnfoldStore } from '@/lib/store';
import { stripOuterQuotes } from '@/lib/cn';
import { useActNote } from '@/hooks/useActNote';
import { fetchVerseLocal, fetchVerse, type VerseResult } from '@/lib/bible-api';
import { useCrossReferenceWords } from '@/hooks/useCrossReferenceWords';
import type { BibleTranslation } from '@/lib/bible-db';
import { dayTitleStyle } from './day-title';
import type { UnfoldFrom } from './PassageUnfolds';
import { ScriptureVerseBlock } from './ScriptureVerseBlock';
import { DevotionalWebView } from './DevotionalWebView';
import type { DevotionalWebViewCommands, HighlightsChangedEvent } from './DevotionalWebView';
import { InlineReflectionJournal } from './InlineReflectionJournal';
import { HelpNow } from './HelpNow';
import { EndingPrayer, OneThingAct, OneThingLabel, RestToday } from './ReadingEnding';
import { CrisisHelp } from '@/components/journal/CrisisHelp';
import { withoutAmen, type OneThing } from '@/lib/reading-ending';
import type { ReflectionKeyboardToolbarState } from './ReflectionQuestionNav';
import type { SavedScripturePassage } from '@/components/ScriptureTapSheet';
import { getReflectionTypography, type ReflectionTypography } from '@/lib/reflection-typography';
import { Type, Typography } from '@/constants/typography';
import { bookmarkLanding } from '@/lib/bookmark-landing';
import { useSelectionBarOutsideTap } from './useSelectionBarOutsideTap';
import { Spring, beat } from '@/constants/animations';
import { Button } from '@/components/ui/Button';
import { PressFade } from '@/components/ui/PressFade';
import { Caught } from '@/components/light/Caught';
import { LightOver } from '@/components/light/LightOver';
import { LitRule } from '@/components/light/LitRule';
import { useLight } from '@/components/light/useLight';
import { Glowing } from '@/constants/light';
import { PressScale } from '@/components/ui/PressScale';
import { Touch } from '@/lib/haptics';
import { labelReference } from '@/lib/bible-translations';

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
  /** The passage opens into its chapter from where it stands. Without it, or without the Bible on the phone, `onScriptureTap` answers. */
  onUnfold?: (from: UnfoldFrom) => void;
  day: DevotionalDay;
  fontSize: FontSize;
  /** What a wide page adds to the teaching's text size (`widePageExtra`). */
  bodyExtra?: number;
  /** The space beside the page. */
  pageSide?: number;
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
  /** Today's study method as something to move by hand. It takes the place of staying with the passage. */
  methodEntry?: { label: string; onOpen: () => void };
  /**
   * What the reading ends with (lib/reading-ending): one thing, then the
   * prayer, which the reader's Amen follows. Without it, every section shows,
   * as in the first reading of onboarding.
   */
  oneThing?: OneThing;
  /** The reader answered more than the first question, so all of them end the reading. */
  everyQuestion?: boolean;
  /** When the act returns as a reminder, in words. */
  actComesBack?: string | null;
  /** The reader's answer to the one question, shown above the prayer. */
  ownWords?: string;
  /** The last check-in was a hard one: help stays above the prayer, before and after Amen. */
  hardDay?: boolean;
  /** Moves the page to the prayer. */
  onGoToPrayer?: () => void;
  /** How far down the page the reader is, 0 to 1. Brings up the light behind the prayer. */
  readingProgress?: SharedValue<number>;
  /** Nothing plays as it comes: it is being drawn for a picture, or a picture of it was just here. */
  settled?: boolean;
  /** Opens the day to be heard, under its title. */
  listen?: ReactNode;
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
  bodyExtra,
  pageSide,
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
  methodEntry,
  oneThing,
  everyQuestion = false,
  actComesBack,
  ownWords,
  hardDay,
  onGoToPrayer,
  readingProgress,
  settled = false,
  onUnfold,
  listen,
}: DevotionalContentProps) {
  const { colors, isDark } = useTheme();
  const method = day.studyMethod ? BIBLE_STUDY_METHODS[day.studyMethod] : undefined;
  const prayerHeadingRef = useRef<View>(null);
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

  const actNote = useActNote(day, devotionalId, dayNumber);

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
    color: colors.text,
    lineHeight: fontSizes.scripture * 1.75,
  };
  const scriptureBlockTopRef = useRef<number | null>(null);
  const devotionalWebViewTopRef = useRef(0);
  const contentRootRef = useRef<View>(null);
  const wordsRef = useRef<View>(null);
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

  const { light, mode } = useLight();
  // Bookmark spring animation — clamped scale (damping 20 alone is ζ≈0.58; clamping enforces no-bounce)
  const bookmarkScale = useSharedValue(1);

  const handleBookmarkPress = useCallback(() => {
    bookmarkScale.value = 0.8;
    bookmarkScale.value = withSpring(1, Spring.release);
    Touch.press();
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

  // Only the first question ends the reading, unless others hold the reader's words. Kept as one array, because the
  // journal reloads its answers when the list changes.
  const oneQuestion = Boolean(oneThing) && !everyQuestion;
  const allQuestions = day.reflectionQuestions;
  const shownQuestions = useMemo(
    () => (oneQuestion ? allQuestions?.slice(0, 1) : allQuestions) ?? [],
    [allQuestions, oneQuestion],
  );
  const goToPrayer = onGoToPrayer && day.closingPrayer && !day.isRead ? (
    <Button
      testID="reading-go-to-prayer"
      variant="soft"
      haptic={false}
      label="Go on to the prayer"
      onPress={() => {
        onGoToPrayer();
        const heading = prayerHeadingRef.current && findNodeHandle(prayerHeadingRef.current);
        if (heading) AccessibilityInfo.setAccessibilityFocus(heading);
      }}
      style={dcStyles.goToPrayer}
    />
  ) : null;
  const actOutcome = day.isRead && onActOutcome && (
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
                  onPress={() => { Touch.lit(); onActOutcome('done'); }}
                />
                <Button
                  variant="secondary"
                  size="md"
                  shape="pill"
                  label="Not today"
                  onPress={() => {
                    onActOutcome('skipped');
                  }}
                />
              </View>
            )
          );

  return (
    <View ref={contentRootRef} collapsable={false} {...readerTouchHandlers}>
      {/* Day title — fontSize is dynamic so keep inline */}
      <Text
        accessibilityRole="header"
        style={[
          dcStyles.dayTitle,
          dayTitleStyle(fontSize),
          { color: colors.text },
        ]}
      >
        {day.title}
      </Text>

      <LitRule gap={method ? Spacing[4] : Spacing[7]} drawn={settled} />

      {listen}

      {/* The day's way to study. A tap explains it. */}
      {method ? (
        <PressScale
          style={[
            dcStyles.methodRow,
            {
              backgroundColor: colors.buttonBackground,
              borderColor: colors.borderFocused,
            },
          ]}
          onPress={() => onStudyMethodPress?.(method.id)}
          activeOpacity={PressOpacity.default}
          accessibilityRole="button"
          accessibilityLabel={`Study method: ${method.name}. Tap for details.`}
        >
          <Text style={[dcStyles.methodName, { color: colors.textMuted }]}>
            {method.name}
          </Text>
          <CaretRightIcon size={IconSize.sm} color={isDark ? colors.text : colors.textMuted} weight={IconWeight.base} />
        </PressScale>
      ) : null}

      {/* Scripture block */}
      <View
        testID="reading-scripture-section"
        ref={scriptureSectionRef}
        collapsable={false}
        onLayout={handleScriptureBlockLayout}
        style={dcStyles.scriptureBlock}
      >
        {/* Reference + bookmark */}
        <View style={dcStyles.scriptureRefRow}>
          <PressFade
            onPress={() => {
              Touch.tap();
              if (!passage || !onUnfold || !wordsRef.current) return onScriptureTap?.(day.scriptureReference);
              wordsRef.current.measureInWindow((left, top, width, height) => onUnfold({ left, top, width, height, passage, textStyle: scriptureTextStyle }));
            }}
            hitSlop={{ left: Reach.close, right: Reach.close }}
            style={dcStyles.scriptureRefLink}
            accessibilityRole="button"
            accessibilityLabel={`Open ${labelReference(day.scriptureReference, versedScripture?.translation)} in scripture view`}
          >
            <Text style={[dcStyles.scriptureRef, { color: colors.accent }]}>
              {labelReference(day.scriptureReference, versedScripture?.translation)}
            </Text>
          </PressFade>

          {onToggleBookmark && (
            <PressScale activeOpacity={PressOpacity.default}
              onPress={handleBookmarkPress}
              hitSlop={{ top: Reach.far, left: Reach.far, right: Reach.far }}
              accessibilityRole="button"
              accessibilityLabel={isBookmarked ? `Remove ${day.scriptureReference} from saved` : `Save ${day.scriptureReference}`}
              accessibilityState={{ selected: Boolean(isBookmarked) }}
              style={dcStyles.bookmarkButton}
            >
              <Animated.View style={bookmarkAnimStyle}>
                <Caught on={Boolean(isBookmarked)} size={IconSize.md} />
                <BookmarkSimpleIcon
                  size={IconSize.md}
                  color={isBookmarked ? colors.accent : colors.textSubtle}
                  weight={isBookmarked ? IconWeight.on : IconWeight.firm}
                />
              </Animated.View>
            </PressScale>
          )}
        </View>

        {/* Scripture text — fontSize is dynamic. Verse-by-verse when the
            local Bible DB supplied the passage, so each verse is highlightable. */}
        <View ref={wordsRef} collapsable={false}>
          <LightOver playKey={displayScripture && !settled ? day.dayNumber : null} color={light} strength={Glowing.behindWords[mode]} delay={beat(3)} />
          {passage ? (
            <ScriptureVerseBlock passage={passage} textStyle={scriptureTextStyle} mutedColor={colors.textMuted} isDark={isDark} />
          ) : (
            <Text style={[scriptureTextStyle, { textAlign: 'left', minHeight: displayScripture ? 'auto' : Size.row }]}>
              {displayScripture ? `\u201C${stripOuterQuotes(displayScripture)}\u201D` : `Scripture text not available for ${day.scriptureReference || 'this passage'}.`}
            </Text>
          )}
        </View>
      </View>

      {displayScripture && methodEntry ? (
        <Button
          variant="soft"
          size="md"
          haptic={false}
          label={methodEntry.label}
          accessibilityHint="Opens this passage full screen, to read by touch or as a page"
          onPress={methodEntry.onOpen}
          style={dcStyles.stayButton}
          testID="reading-method-entry"
        />
      ) : displayScripture && onStayWithPassage ? (
        <Button
          variant="soft"
          size="md"
          label="Stay with this passage"
          accessibilityHint="Opens this passage on its own, full screen"
          onPress={onStayWithPassage}
          style={dcStyles.stayButton}
        />
      ) : null}

      {/* Section divider: scripture -> body */}
      <SectionDivider color={colors.textMuted} style={{ marginTop: Spacing[8], marginBottom: Spacing[2] }} />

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
          bodyExtra={bodyExtra}
          pageSide={pageSide}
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
      {!oneThing && day.crossReferences && day.crossReferences.length > 0 && (
        <View style={dcStyles.crossRefSection}>
          <View style={dcStyles.crossRefHeader}>
            <BookOpenIcon size={IconSize.md} color={colors.accent} weight={IconWeight.base} />
            <Text style={[dcStyles.crossRefLabel, { color: colors.accent }]}>
              Related Scripture
            </Text>
          </View>
          {day.crossReferences.map((ref) => (
            <View key={ref.reference} style={dcStyles.crossRefItem}>
              <PressFade
                onPress={() => {
                  Touch.tap();
                  onScriptureTap?.(ref.reference);
                }}
                hitSlop={{ top: Spacing['2.5'], bottom: Spacing['2.5'], left: Reach.close, right: Reach.close }}
                accessibilityRole="button"
                accessibilityLabel={`Open ${labelReference(ref.reference, crossReferenceWords[ref.reference]?.translation)} in scripture view`}
              >
                <Text style={[dcStyles.crossRefReference, { color: colors.accent }]}>
                  {labelReference(ref.reference, crossReferenceWords[ref.reference]?.translation)}
                </Text>
              </PressFade>
              <Text
                style={{
                  fontFamily: readingFont.body,
                  // Smaller than the reading, so it follows the passage instead of matching it.
                  fontSize: Math.round(fontSizes.body * 0.94),
                  color: colors.textMuted,
                  lineHeight: Math.round(fontSizes.body * 1.5),
                }}
              >
                {`\u201C${crossReferenceWords[ref.reference]?.text ?? stripOuterQuotes(ref.text)}\u201D`}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* Reflection Questions Section */}
      {(!oneThing || oneThing === 'question') && reflectionPlacement === 'inline' && day.reflectionQuestions && day.reflectionQuestions.length > 0 && (
        <View
          ref={reflectionSectionRef}
          testID="reading-reflection-section"
          collapsable={false}
          onLayout={(event) => onSectionLayout?.('reflection', event.nativeEvent.layout.y, layoutGeneration ?? 0)}
        >
          {oneQuestion ? (
            <View style={dcStyles.oneThing}><OneThingLabel /></View>
          ) : (
            <SectionDivider color={colors.textMuted} style={{ marginTop: Spacing[12], marginBottom: Spacing[8] }} />
          )}

          {devotionalId && dayNumber && onOpenJournal ? (
            <InlineReflectionJournal
              questions={shownQuestions}
              single={oneQuestion}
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
              {shownQuestions.map((question, index) => (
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
          {oneThing && ownWords ? <CrisisHelp words={ownWords} /> : null}
          {oneThing ? goToPrayer : null}
        </View>
      )}

      {oneThing === 'rest' ? <RestToday fontSize={fontSize} /> : null}

      {/* Act Section — the day's one concrete same-day act */}
      {day.act && (!oneThing || oneThing === 'act') && (
        <View ref={actSectionRef} testID="reading-act-section" collapsable={false} onLayout={handleActLayout}>
          {oneThing ? (
            <View style={dcStyles.oneThing}>
              <OneThingAct act={day.act} comesBack={day.isRead ? null : actComesBack} fontSize={fontSize}>
                {actOutcome}
              </OneThingAct>
              {goToPrayer}
            </View>
          ) : (
            <>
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
              {actOutcome}
            </>
          )}
        </View>
      )}

      {hardDay ? <HelpNow /> : null}

      {/* Closing Prayer Section */}
      {day.closingPrayer && (
        <View
          ref={prayerSectionRef}
          testID="reading-prayer-section"
          collapsable={false}
          style={dcStyles.prayerSection}
          onLayout={(event) => onSectionLayout?.('prayer', event.nativeEvent.layout.y, layoutGeneration ?? 0)}
        >
          {oneThing ? (
            <EndingPrayer headingRef={prayerHeadingRef} prayer={day.isRead ? day.closingPrayer : withoutAmen(day.closingPrayer)} ownWords={ownWords} fontSize={fontSize} progress={readingProgress} />
          ) : (<>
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
          </>)}
        </View>
      )}
      {!oneThing && day.closingPrayer && onStayWithPrayer ? (
        <Button
          variant="soft"
          size="md"
          label="Stay with this prayer"
          accessibilityHint="Opens this prayer on its own, full screen"
          onPress={onStayWithPrayer}
          style={dcStyles.stayButton}
        />
      ) : null}

      {/* Carry line — what leaves the page with the reader */}
      {!oneThing && day.carryLine && (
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
  oneThing: { marginTop: Spacing['16'] },
  goToPrayer: { alignSelf: 'flex-start', marginTop: Spacing['4'] },
  actOutcomeRow: {
    flexDirection: 'row',
    gap: Spacing['2.5'],
    paddingHorizontal: Spacing[4],
    marginTop: Spacing[5],
  },
  actOutcomeNote: {
    ...Type.line.text.sm,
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
    height: Stroke.fine,
    opacity: Tint.lineStrong,
  },
  dividerDots: {
    ...Type.line.text.xs,
    opacity: Tint.bold,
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
  dayTitle: { marginBottom: Spacing['5'] },
  methodRow: {
    minHeight: Size.touch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Corner.rowTight,
    paddingVertical: Spacing['2.5'],
    paddingHorizontal: Spacing['3'],
    marginBottom: Spacing['5'],
  },
  methodName: {
    ...Typography.cardMeta,
    flex: 1,
  },
  // On the title's edge and without a frame: the line above it and the divider below already set it apart.
  scriptureBlock: {
    marginBottom: Spacing['4'],
  },
  scriptureRefRow: {
    // Over the light that comes up behind the verse. The verse starts right
    // below, so nothing in the row may reach past its foot for a touch.
    zIndex: Layer.above,
    flexDirection: 'row',
    alignItems: 'center',
    // The row is as tall as its button, which is the whole gap above the verse.
    minHeight: Size.touch,
    gap: Spacing['2.5'],
  },
  // As tall as the row, at any text size.
  scriptureRefLink: {
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  scriptureRef: {
    ...Typography.cardMeta,
  },
  bookmarkButton: {
    width: Size.touch,
    height: Size.touch,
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
  stayButton: { alignSelf: 'flex-start', marginTop: Spacing['4'] },
});
