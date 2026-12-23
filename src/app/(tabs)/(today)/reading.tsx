import { useCalendarNow } from '@/hooks/useCalendarNow';
/** @jsxImportSource react */
import { emitDayCompletionCueAfterSave } from '@/lib/day-completion-cue';
import { clearBookOpening } from '@/lib/book-opening';
import { markBookReaderReadyWithSnapshot } from '@/lib/book-opening-capture';
import { acknowledgeDailyGenerationResume, acknowledgeVerifiedDailyGenerationResume, hasDailyGenerationReadOnlyVerdict } from '@/lib/daily-generation-recovery';
import { getDailyGenerationNotice, getPausedSeriesDayNotice } from '@/lib/daily-generation-messages';
import { useState, useCallback, useMemo, useEffect, useLayoutEffect, useRef } from 'react';
import { useAutoHide } from '@/hooks/useAutoHide';
import { View, ActivityIndicator, AccessibilityInfo, Alert, StyleSheet, TouchableOpacity, Keyboard, ScrollView, UIManager, Modal, type LayoutChangeEvent } from 'react-native';
import { ReaderText as Text } from '@/components/reading/ReaderText';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useKeyboardFoldedPanes } from '@/hooks/useKeyboardFoldedPanes';
import { ADAPTIVE_READABLE_MEASURE, adaptiveFrameStyle, adaptivePaneLane, resolveAdaptivePanes } from '@/lib/adaptive-layout';
import { FacingPanes } from '@/components/ui/FacingPanes';
import { useRouter, useLocalSearchParams, useIsFocused } from 'expo-router';
import { useModalNavigation } from '@/hooks/useModalNavigation';
import { qaMethodReadingsHref } from '@/lib/qa-method-readings-route';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useAnimatedScrollHandler,
  withTiming,
  withRepeat,
  withSequence,
  runOnJS,
  FadeIn,
  FadeOut,
  SlideInDown,
  SlideOutDown,
  useReducedMotion,
  type SharedValue,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import NetInfo from '@react-native-community/netinfo';
import * as Haptics from 'expo-haptics';
import { BookmarkSimpleIcon, ArrowsClockwiseIcon, CaretDownIcon, BookOpenIcon, CaretLeftIcon, HouseIcon, CheckIcon, UploadSimpleIcon, TextAaIcon } from '@/components/icons';
import { LinearGradient } from 'expo-linear-gradient';
import { FontFamily, FontSize, Tracking, Leading } from '@/constants/fonts';
import { useUIState } from '@/lib/ui-state';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize, KEYBOARD_CLEARANCE } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { Shadow } from '@/constants/shadows';
import { Delay, Duration, Ease, Loop, PRESS_SCALE } from '@/constants/animations';
import { useTheme } from '@/lib/theme';
import { updateSyncedDevotionals, useUnfoldStore } from '@/lib/store';
import { UndoToast } from '@/components/UndoToast';
import type { Highlight, Bookmark, DevotionalDay, JournalEntry } from '@/lib/store';
import { refreshDailyReminder } from '@/lib/notifications';
import { continueGeneratingDays, isFullGenerationActive } from '@/lib/devotional-service';
import { syncDevotionalDayRead } from '@/lib/devotional-read-sync';
import { commitDevotionalPullCursor, pullDevotionalContent } from '@/lib/devotional-sync-pull';
import {
  syncCheckCooldown,
  SyncPullRateLimitedError,
  type SyncCheckCooldown,
} from '@/lib/sync-pull-backoff';
import { applyPulledDevotionalContent, findExactPulledReading, findPulledActiveReading } from '@/lib/devotional-pulled-content';
import { peekSyncOutbox } from '@/lib/sync-outbox';
import { canPulledSeriesTakeEmptyToday } from '@/lib/devotional-resume-selection';
import {
  captureSyncSession,
  isSyncSessionCurrent,
  SyncSessionInvalidatedError,
} from '@/lib/sync-session-fence';
import { isCanonicalProgressiveDevotional, shouldUseLegacyDirectContinuation } from '@/lib/reading-generation-policy';
import {
  getHighestContiguousRenderableDayNumber,
  selectNextRenderableDevotionalDay,
  selectRenderableDevotionalDay,
  summarizeRenderableDevotionalDays,
} from '@/lib/devotional-canonical-days';
import {
  blockedForwardMessage,
  countReadsBefore,
  getLockedTodayDayNumber,
  getPausedSeriesMissingDayKind,
  getSelectableDayLimit,
  isDevotionalDaySelectable,
  isPausedSeries,
  resolveInitialReadingDayNumber,
} from '@/lib/devotional-day-access';
import { nextConfirmedAbsentKey, shouldWatchForGeneratedDay } from '@/lib/generated-day-watch';
import { localDayKey } from '@/lib/home-devotional-state';
import { getPausedSeriesContinuationDay, type PausedSeriesRecoveryContext } from '@/lib/paused-series-recovery';
import { createPausedSeriesResume, type PausedSeriesResume } from '@/lib/paused-series-resume';
import { useGeneratedDayWatch } from '@/hooks/useGeneratedDayWatch';
import { useReadBudgetBlocked } from '@/hooks/useReadBudgetBlocked';
import { getServerOwnedSeriesTotalDays } from '@/lib/devotional-series-boundary';
import { isTransientGenerationError, toFriendlyRemainingDaysGenerationError } from '@/lib/generation-errors';
import { logBugEvent, logBugError } from '@/lib/bug-logger';
import { logger } from '@/lib/logger';
import { CompletionCelebration } from '@/components/CompletionCelebration';
import { getCompletionDismissRoute, type CompletionDismissTarget } from '@/lib/completion-dismiss-route';
import { completionAnnouncement, getCompletionNextStep, resolveWeekCompletion } from '@/lib/completion-next-step';
import { readSeriesWeeks, withholdsWeekPromise } from '@/lib/series-weeks';
import { markActOutcome } from '@/lib/act-outcome';
import { copySeed, takeCompletionOrdinal } from '@/lib/copy-variation';
import { useCrossTabBack } from '@/hooks/useCrossTabBack';
import { resolveStackRoute, tabGroupToFrom, type TabGroup } from '@/lib/tab-stack-routes';
import { readAutoTrialIntent, transitionAutoTrialIntent } from '@/lib/auto-trial-intent';
import { trackAutoTrialCompleted } from '@/lib/auto-trial-telemetry';
// ShareDevotionalModal removed — pull quote share now uses /share-card route
import {
  DevotionalContent,
  type DisplayedScripture,
  type ReaderSection,
} from '@/components/reading/DevotionalContent';
import { ReflectionQuestionNav, type ReflectionKeyboardToolbarState } from '@/components/reading/ReflectionQuestionNav';
import { READER_PAGE_PADDING, ReflectionFacingPage } from '@/components/reading/ReflectionFacingPage';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { TomorrowPreview } from '@/components/reading/TomorrowPreview';
import { ScripturePracticeSheet, buildPracticeBibleHref } from '@/components/reading/ScripturePracticeSheet';
import { getScripturePractice } from '@/constants/scripture-practices';
import { isQaToolsEnabled } from '@/lib/qa-tools';
import { endAmbientReflection } from '@/lib/ambient-audio-coordination';
import { isAmbientAudioEnabled } from '@/lib/ambient-audio-feature';
import { AmbientMusicEntry } from '@/components/ambient/AmbientMusicEntry';
import { isScripturePracticeEnabled } from '@/lib/scripture-practice-feature';
import {
  getPracticePassage, readingPracticeReturn,
  type PracticeTarget,
} from '@/lib/scripture-practice';
import type { DevotionalWebViewCommands, HighlightsChangedEvent } from '@/components/reading/DevotionalWebView';
import { AnalyticsEvents, logEvent } from '@/lib/analytics';
import { addAppBreadcrumb } from '@/lib/sentry';
import { StudyMethodSheet } from '@/components/reading/StudyMethodSheet';
import { ReaderOutlineSheet } from '@/components/reading/ReaderOutlineSheet';
import {
  applyParagraphReport,
  applySectionLayoutReport,
  beginReaderLayoutGeneration,
  canRestoreReaderAnchor,
  createVersionedParagraphLocations,
  createVersionedSectionLocations,
  decideExplicitLocationCallback,
  resolveExplicitReaderTargetKey,
  resolveReaderReflowScrollY,
  resolveReflectionFocusAnchor,
  resolveVisibleReaderAnchor,
  shouldApplyPassiveReflowRestore,
  type ReaderScrollAnchor,
} from '@/lib/reader-scroll-anchor';
import { requestReviewAfterCompletion } from '@/lib/review-prompt';
import type { ReviewCompletion } from '@/lib/review-prompt-policy';
import { countReadDaysWithinBoundary } from '@/lib/series-path';
import { useGlobalAudioPlayer } from '@/hooks/useGlobalAudioPlayer';
import { useAudioPlayerState } from '@/lib/audio-player-state';
import { beginQuestionAbout } from '@/lib/ask-companion';
import { ScriptureTapSheet, type SavedScripturePassage } from '@/components/ScriptureTapSheet';
import { findBookmarkByIdentity } from '@/lib/bookmark-identity';
import { DevotionalReaderPreferencesSheet } from '@/components/reading/DevotionalReaderPreferencesSheet';
import { getDefaultVoice, streamDevotionalAudio, buildTtsText } from '@/lib/tts-service';
import { syncWidgets, startReadingSession } from '@/lib/widget-bridge';
import { resolveRitualCompletion } from '@/lib/ritual-session';
import { getDeviceTimezone } from '@/lib/device-timezone';
import { PremiumFeatureSheet } from '@/components/PremiumFeatureSheet';
import { usePremiumNudge } from '@/hooks/usePremiumNudge';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { alpha } from '@/components/ui';
import { Fixed } from '@/constants/colors';
import { SideRailButton, SideRailGroup, SideRailTools } from '@/components/SideRail';
import { PressScale } from '@/components/ui/PressScale';
import { useSideRail } from '@/hooks/useSideRail';
import { nextTabBarHidden } from '@/lib/tab-bar-scroll';

const AUTO_RETRY_MAX_ATTEMPTS = 3;
const AUTO_RETRY_BASE_DELAY_MS = 15000;
const LIBRARY_TARGET_TOP_INSET = 220;
/** Section jumps land the heading near the top, under the reader chrome. */
const SECTION_TARGET_TOP_INSET = 24;
/** Room the reflection toolbar keeps above the home indicator when the keyboard is closed. */
const REFLECTION_TOOLBAR_CLEARANCE = 64;
/** Height of the scroll progress line under the reader header. */
const READING_PROGRESS_BAR_HEIGHT = 2;
/** Scrolled this far, the day label above the title is off the page. */
const RAIL_DAY_LABEL_SHOWS_AT = 48;

function parsePositiveInteger(value?: string | string[]): number | null {
  if (!value) return null;
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

// ── Thin scroll progress bar pinned directly under the header ────
function ReadingProgressBar({ progress, accentColor }: { progress: SharedValue<number>; accentColor: string }) {
  const barStyle = useAnimatedStyle(() => ({
    width: `${Math.min(100, progress.value * 100)}%`,
    opacity: progress.value > 0.005 ? 1 : 0,
  }));
  return (
    <View style={{ height: READING_PROGRESS_BAR_HEIGHT, backgroundColor: 'transparent' }}>
      <Animated.View style={[{ height: READING_PROGRESS_BAR_HEIGHT, borderRadius: Radius.bar, backgroundColor: accentColor }, barStyle]} />
    </View>
  );
}

// ── Reader loading skeleton ──────────────────────────────────────
// Serif-toned placeholder blocks that match the reader's type rhythm
// (display title → scripture reference → scripture block → body
// paragraphs), so a loading screen reads as "content arriving" rather
// than blank dividers that look like a crash. Reduce-motion shows a
// static poster (no shimmer); otherwise a single gentle opacity breath.
function ReaderSkeletonBlock({
  width,
  height,
  color,
  pulse,
  marginBottom = 0,
}: {
  width: number | `${number}%`;
  height: number;
  color: string;
  pulse: SharedValue<number>;
  marginBottom?: number;
}) {
  const style = useAnimatedStyle(() => ({ opacity: pulse.value }));
  return (
    <Animated.View
      style={[
        { width, height, borderRadius: Radius.tag, backgroundColor: color, marginBottom },
        style,
      ]}
    />
  );
}

function ReaderLoadingSkeleton({ colors }: { colors: any }) {
  const reducedMotion = useReducedMotion();
  const pulse = useSharedValue(reducedMotion ? 0.5 : 0.35);

  useEffect(() => {
    if (reducedMotion) return;
    // Gentle breath only — no bounce, no spring; a slow opacity sweep that
    // settles. withTiming keeps it on the timing curve the motion law allows.
    pulse.value = withRepeat(
      withSequence(
        withTiming(0.6, { duration: Loop.breath, easing: Ease.loop }),
        withTiming(0.35, { duration: Loop.breath, easing: Ease.loop }),
      ),
      -1,
      false,
    );
  }, [reducedMotion, pulse]);

  // Slightly warmer than the divider so blocks read as "type", not chrome.
  const block = alpha(colors.text, 0.07);
  const accentBlock = alpha(colors.accent, 0.1);

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading reading"
      style={{ paddingHorizontal: Spacing['6'], paddingTop: Spacing['10'] }}
    >
      {/* Display title — two lines, matches display-serif title rhythm */}
      <ReaderSkeletonBlock width="86%" height={30} color={block} pulse={pulse} marginBottom={12} />
      <ReaderSkeletonBlock width="58%" height={30} color={block} pulse={pulse} marginBottom={28} />

      {/* Scripture reference chip — accent-toned, like the live ref row */}
      <ReaderSkeletonBlock width={132} height={16} color={accentBlock} pulse={pulse} marginBottom={18} />

      {/* Scripture block — three lines of body rhythm */}
      <ReaderSkeletonBlock width="100%" height={15} color={block} pulse={pulse} marginBottom={12} />
      <ReaderSkeletonBlock width="94%" height={15} color={block} pulse={pulse} marginBottom={12} />
      <ReaderSkeletonBlock width="70%" height={15} color={block} pulse={pulse} marginBottom={28} />

      {/* Divider rhythm */}
      <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: alpha(colors.textMuted, 0.4), marginBottom: Spacing[7] }} />

      {/* Body paragraph — four lines */}
      <ReaderSkeletonBlock width="100%" height={15} color={block} pulse={pulse} marginBottom={12} />
      <ReaderSkeletonBlock width="97%" height={15} color={block} pulse={pulse} marginBottom={12} />
      <ReaderSkeletonBlock width="100%" height={15} color={block} pulse={pulse} marginBottom={12} />
      <ReaderSkeletonBlock width="64%" height={15} color={block} pulse={pulse} marginBottom={0} />
    </View>
  );
}

export function maybeCompleteAutoTrialOnLastDay(i: {
  completingLastDay: boolean;
  devotionalId: string | null | undefined;
  nowMs: number;
}): void {
  if (!i.completingLastDay || !i.devotionalId) return;
  const current = readAutoTrialIntent();
  if (!current || current.devotionalId !== i.devotionalId) return;
  const next = transitionAutoTrialIntent('completed', {}, { nowMs: i.nowMs });
  if (!next) return;
  trackAutoTrialCompleted({
    entry: current.entry,
    trial_days: current.trialDays,
  });
}

type SyncCheckOutcome = 'found' | 'missing' | 'failed' | 'rate-limited' | 'skipped';

export function ReadingScreen({ hostTab = '(today)' }: { hostTab?: TabGroup } = {}) {
  const calendarNow = useCalendarNow();
  const calendarDayKey = localDayKey(calendarNow);
  const readBudgetBlocked = useReadBudgetBlocked();
  const router = useRouter();
  const isReadingFocused = useIsFocused();
  const params = useLocalSearchParams<{ bookOpening?: string; dayNumber?: string; dayRequest?: string; devotionalId?: string; highlightId?: string; bookmarkId?: string; readOnly?: string; focus?: string; from?: string; practice?: string; practiceMethod?: string }>();
  const { handleBack: navigateReaderBack } = useCrossTabBack();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const adaptiveLayout = useAdaptiveLayout();

  // Clear reveal transition flag AFTER reading screen has painted to prevent
  // home screen from flashing behind during the transition handoff.
  useEffect(() => {
    const { revealTransitioning, setRevealTransitioning } = useUIState.getState();
    if (revealTransitioning) {
      // Delay clearing the flag so the reading screen has time to fully render
      // on top of the home screen before the blank-home fallback disappears.
      const t = setTimeout(() => {
        setRevealTransitioning(false);
      }, 650);
      return () => clearTimeout(t);
    }
  }, []);
  const scrollViewRef = useRef<ScrollView | null>(null);
  const readerViewportRef = useRef<View | null>(null);
  const readingContentRef = useRef<View | null>(null);
  const readingContentTopRef = useRef(0);
  const readerScrollNativeTargetRef = useRef<number | null>(null);
  const targetScrollRequestIdRef = useRef(0);
  const [reflectionToolbar, setReflectionToolbar] = useState<ReflectionKeyboardToolbarState | null>(null);
  const reflectionToolbarRef = useRef<ReflectionKeyboardToolbarState | null>(null);
  const handleReflectionToolbarChange = useCallback((toolbar: ReflectionKeyboardToolbarState | null) => {
    reflectionToolbarRef.current = toolbar;
    setReflectionToolbar(toolbar);
  }, []);


  const currentDevotionalId = useUnfoldStore((s) => s.currentDevotionalId);
  const setCurrentDevotional = useUnfoldStore((s) => s.setCurrentDevotional);
  const markDayAsRead = useUnfoldStore((s) => s.markDayAsRead);
  const advanceDay = useUnfoldStore((s) => s.advanceDay);
  const updateDevotionalDays = useUnfoldStore((s) => s.updateDevotionalDays);
  const setResumeContext = useUnfoldStore((s) => s.setResumeContext);
  const clearResumeContext = useUnfoldStore((s) => s.clearResumeContext);
  const setScripturePracticeReturn = useUnfoldStore((s) => s.setScripturePracticeReturn);
  const user = useUnfoldStore((s) => s.user);
  const addBookmark = useUnfoldStore((s) => s.addBookmark);
  const removeBookmark = useUnfoldStore((s) => s.removeBookmark);
  const reconcileDayHighlights = useUnfoldStore((s) => s.reconcileDayHighlights);
  const bookmarks = useUnfoldStore((s) => s.bookmarks);
  const highlights = useUnfoldStore((s) => s.highlights);
  const journalEntries = useUnfoldStore((s) => s.journalEntries);

  const recordStreakRead = useUnfoldStore((s) => s.recordStreakRead);
  const beginRitualSession = useUnfoldStore((s) => s.beginRitualSession);

  const premiumPolicy = usePremiumAccessPolicy();
  const isPremium = premiumPolicy === 'granted';
  const { startAudio, stopAudio } = useGlobalAudioPlayer();

  // Premium nudge system (audio teaser on reading screen)
  const { nudge: premiumNudge, onAction: nudgeAction, onDismiss: nudgeDismiss } = usePremiumNudge({ screen: 'reading' });

  const devotionals = useUnfoldStore((s) => s.devotionals);

  // Honor ?devotionalId=… so deep links (e.g., from the library) open the
  // correct devotional instead of whatever happens to be current in the store.
  // We resolve the effective devotional locally from the param *immediately*
  // Reading history must not replace the active series used by Today.
  const effectiveDevotionalId = params.devotionalId ?? currentDevotionalId;
  const effectiveDevotionalIdRef = useRef(effectiveDevotionalId);
  effectiveDevotionalIdRef.current = effectiveDevotionalId;
  const isViewingActiveSeries = Boolean(
    effectiveDevotionalId && effectiveDevotionalId === currentDevotionalId,
  );

  // Derive via useMemo instead of inline .find() in a Zustand selector.
  // .find() inside a selector returns a new reference on every store update,
  // which causes infinite re-renders when used as a useEffect dependency.
  const currentDevotional = useMemo(
    () => devotionals.find((d) => d.id === effectiveDevotionalId),
    [devotionals, effectiveDevotionalId],
  );

  const requestedDayNumber = parsePositiveInteger(params.dayNumber);

  const [viewingDay, setViewingDay] = useState(() => {
    // Read fresh state from the store to ensure the param devotional is used
    // even before the effect-based store sync has flushed.
    const devs = useUnfoldStore.getState().devotionals;
    const d = devs.find((x) => x.id === effectiveDevotionalId);
    return resolveInitialReadingDayNumber(d, requestedDayNumber);
  });
  const lastResolvedRouteKeyRef = useRef<string | null>(null);
  // shareModalOpen removed — share now navigates to /share-card route
  const [audioToast, setAudioToast] = useState<{ visible: boolean; message: string } | null>(null);
  const [showReadingSettings, setShowReadingSettings] = useState(false);
  const [showPremiumSheet, setShowPremiumSheet] = useState(false);
  const [showOutlineSheet, setShowOutlineSheet] = useState(false);
  // Content y of each reader section, reported by DevotionalContent as it lays out.
  const [sectionOffsets, setSectionOffsets] = useState<Partial<Record<ReaderSection, number>>>({});
  const [premiumFeature, setPremiumFeature] = useState<'audio' | 'series' | 'general'>('audio');
  const [isPreparingAudio, setIsPreparingAudio] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [showCelebration, setShowCelebration] = useState(false);
  const completionCueVisible = useRef(false);
  completionCueVisible.current = isReadingFocused && showCelebration;
  useEffect(() => () => { completionCueVisible.current = false; }, []);
  const [scriptureSheetRef, setScriptureSheetRef] = useState<{
    reference: string;
    savedPassage?: SavedScripturePassage;
  } | null>(null);
  const [celebrationType, setCelebrationType] = useState<'day' | 'series'>('day');
  // This completion's place in the reader's history: the readings finished
  // before it, and past the last overlay this device opened. The overlay
  // draws its copy by it, once, when the day completes.
  const [celebrationOrdinal, setCelebrationOrdinal] = useState(0);
  const [isRetrying, setIsRetrying] = useState(false);
  const [isCheckingForSyncedDay, setIsCheckingForSyncedDay] = useState(false);
  const [dailySyncRecoveryKey, setDailySyncRecoveryKey] = useState<string | null>(null);
  // `${devotionalId}:${day}` that a successful full pull confirmed is not on the server.
  const [confirmedMissingDayKey, setConfirmedMissingDayKey] = useState<string | null>(null);
  const [discoveredAbsentKey, setDiscoveredAbsentKey] = useState<string | null>(null);
  const [checkCooldown, setCheckCooldown] = useState<SyncCheckCooldown | null>(null);
  // "Prepare Remaining Readings" is a secondary escape hatch — only worth
  // showing once the primary "Check for Day X" action has actually been
  // tried (or has failed).
  const [hasAttemptedSyncCheck, setHasAttemptedSyncCheck] = useState(false);
  const [isHydratingMissingDevotional, setIsHydratingMissingDevotional] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  const [isGeneratingMore, setIsGeneratingMore] = useState(false);
  const [autoRetryTick, setAutoRetryTick] = useState(0);
  const [, setAutoRetryAttempt] = useState(0);
  const [autoRetryNextAt, setAutoRetryNextAt] = useState<number | null>(null);
  const [autoRetrySecondsLeft, setAutoRetrySecondsLeft] = useState<number | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [isWaitingForConnection, setIsWaitingForConnection] = useState(false);
  const [bookmarkToast, setBookmarkToast] = useState(false);
  // Highlight feedback with a one-tap Undo. The document is the source of
  // truth: Undo replays the inverse change into the WebView and the store
  // follows through the silent HIGHLIGHTS_CHANGED that comes back.
  const [highlightToast, setHighlightToast] = useState<{ message: string; undo: () => void } | null>(null);
  const highlightCommandRef = useRef<DevotionalWebViewCommands | null>(null);
  // Undo replays a change into the open page by character position, so it
  // belongs to the page it came from. Leaving that page ends its toast, and an
  // Undo that still arrives for it is dropped.
  const highlightPage = `${effectiveDevotionalId ?? ''}:${viewingDay}`;
  const highlightPageRef = useRef(highlightPage);
  useLayoutEffect(() => {
    highlightPageRef.current = highlightPage;
    setHighlightToast(null);
  }, [highlightPage]);
  const [lockedDayToast, setLockedDayToast] = useState<string | null>(null);
  const [selectedStudyMethod, setSelectedStudyMethod] = useState<string | undefined>(undefined);
  const [targetScrollRequest, setTargetScrollRequest] = useState<{ id: number; y: number; key: string } | null>(null);
  const [layoutGeneration, setLayoutGeneration] = useState(1);
  const [studyMethodVisible, setStudyMethodVisible] = useState(false);
  const [practiceVisible, setPracticeVisible] = useState(false);
  const [practicePreviewMethodId, setPracticePreviewMethodId] = useState<string | null>(null);
  const pendingReviewRef = useRef<ReviewCompletion | null>(null);
  const autoBackgroundKickoffRef = useRef<Record<string, number>>({});
  const autoRetryAttemptsRef = useRef<Record<string, number>>({});
  const autoRetryTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const syncRecoveryAttemptRef = useRef<Record<string, boolean>>({});
  const missingDevotionalHydrationAttemptRef = useRef<Record<string, boolean>>({});
  const missingDevotionalHydrationOwnerRef = useRef<string | null>(null);
  // Series whose pull failed: offline, a 5xx. That says nothing about the
  // series, so the screen offers Try again instead of saying it is not here.
  const missingDevotionalPullFailedRef = useRef<Record<string, true>>({});
  const [missingDevotionalRetryKey, setMissingDevotionalRetryKey] = useState(0);
  const readingMountedRef = useRef(true);
  const activeReadingLookupRef = useRef<AbortController | null>(null);
  const [activeReadingLookup, setActiveReadingLookup] = useState<{ key: string; error?: string } | null>(null);
  const pausedRecoveryContextRef = useRef<PausedSeriesRecoveryContext | null>(null);
  const continuationDialogRef = useRef<PausedSeriesRecoveryContext | null>(null);
  const continuationPendingRef = useRef<PausedSeriesResume | null>(null);
  const [continuationPhase, setContinuationPhase] = useState<'confirming' | 'resuming' | null>(null);
  const isContinuingSeries = continuationPhase === 'resuming';
  const [continuationError, setContinuationError] = useState<string | null>(null);

  const cancelActiveReadingLookup = useCallback(() => {
    const request = activeReadingLookupRef.current;
    activeReadingLookupRef.current = null;
    request?.abort();
    if (readingMountedRef.current) setActiveReadingLookup(null);
  }, []);

  const cancelContinuation = useCallback(() => {
    cancelActiveReadingLookup();
    continuationPendingRef.current?.cancel();
    continuationPendingRef.current = null;
    continuationDialogRef.current = null;
    setContinuationPhase(null);
    setContinuationError(null);
  }, [cancelActiveReadingLookup]);

  const handleReaderBack = useCallback(() => {
    cancelContinuation();
    navigateReaderBack();
  }, [cancelContinuation, navigateReaderBack]);

  useEffect(() => {
    const pending = continuationPendingRef.current;
    if (!pending) return;
    if (pending?.isViewCurrent() && pending.isSelectionCompatible()) return;
    cancelContinuation();
  }, [effectiveDevotionalId, viewingDay, currentDevotionalId, isReadingFocused, devotionals, cancelContinuation]);

  useEffect(() => {
    continuationDialogRef.current = null;
    if (!continuationPendingRef.current) {
      setContinuationPhase(null);
      setContinuationError(null);
    }
  }, [effectiveDevotionalId, viewingDay, currentDevotionalId, isReadingFocused]);

  const translateX = useSharedValue(0);
  const contentOpacity = useSharedValue(1);
  const scrollProgress = useSharedValue(0);
  const latestReaderScrollY = useSharedValue(0);
  const readerScrollYRef = useRef(0);
  const userScrollActiveRef = useRef(false);
  const layoutGenerationRef = useRef(1);
  const readerRootRef = useRef<View>(null);
  const sectionLocationsRef = useRef(createVersionedSectionLocations(1));
  const paragraphLocationsRef = useRef(createVersionedParagraphLocations());
  const reflowAnchorRef = useRef<ReaderScrollAnchor | null>(null);
  const pendingReflowRestoreRef = useRef(false);
  const readerLayoutKeyRef = useRef('');
  const targetScrollRequestRef = useRef<{ id: number; y: number; key: string } | null>(null);
  const consumedExplicitKeyRef = useRef<string | null>(null);
  const explicitTargetKeyRef = useRef<string | null>(null);

  // Bookmark toast auto-dismiss after 2.5s
  useAutoHide(bookmarkToast, 2500, useCallback(() => setBookmarkToast(false), []));

  // Locked-day toast (blocked forward swipe) auto-dismiss after 2.5s
  useAutoHide(lockedDayToast != null, 2500, useCallback(() => setLockedDayToast(null), []));

  useEffect(() => {
    readingMountedRef.current = true;
    return () => {
      readingMountedRef.current = false;
      continuationPendingRef.current?.cancel();
    };
  }, []);

  // Button press micro-interaction — spring scale for Complete Day button
  const completeButtonScale = useSharedValue(1);
  const completeButtonAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: completeButtonScale.value }],
  }));

  const fontSize = user?.fontSize ?? 'medium';

  const totalDays = currentDevotional ? getServerOwnedSeriesTotalDays(currentDevotional) || 1 : 1;
  const renderableDays = useMemo(
    () => getHighestContiguousRenderableDayNumber(currentDevotional),
    [currentDevotional],
  );
  const selectableDayLimit = useMemo(
    () => getSelectableDayLimit(currentDevotional, calendarNow),
    [currentDevotional, calendarNow],
  );
  const lockedTodayDayNumber = useMemo(
    () => getLockedTodayDayNumber(currentDevotional, calendarNow),
    [currentDevotional, calendarNow],
  );
  const availableDays = selectableDayLimit > 0 ? selectableDayLimit : renderableDays;
  const renderableDay = useMemo(
    () => selectRenderableDevotionalDay(currentDevotional, viewingDay),
    [currentDevotional, viewingDay],
  );
  const currentDayData = renderableDay.status === 'ready' ? renderableDay.day : undefined;

  // The facing page (DESIGN.md, accepted 2026-09-14): on a paired window the
  // reflection questions and the response sit beside the reading, or below it
  // in a tall window. A row pairs every ready day, so the layout holds from
  // day to day. A day without questions faces a quiet page. A stacked column
  // pairs only when the inline journal would render.
  const hasReflectionQuestions = Boolean(currentDayData?.reflectionQuestions?.length);
  const canFaceReading = Boolean(currentDayData && effectiveDevotionalId && viewingDay);
  const facingPanes = canFaceReading ? resolveAdaptivePanes(adaptiveLayout, { stacked: hasReflectionQuestions }) : null;
  // The journal moves one commit after the panes change. The outgoing journal
  // saves its pending words on unmount first, so the incoming one reads them.
  const [reflectionFacing, setReflectionFacing] = useState(false);
  const wantsReflectionFacing = facingPanes !== null;
  useLayoutEffect(() => {
    setReflectionFacing(wantsReflectionFacing);
  }, [wantsReflectionFacing]);
  const reflectionPlacement = hasReflectionQuestions && (wantsReflectionFacing || reflectionFacing) ? 'facing' : 'inline';
  const facingScrollRef = useRef<ScrollView | null>(null);
  const sideRail = useSideRail();
  const readerPaneWidth = facingPanes?.axis === 'row' ? facingPanes.first : adaptiveLayout.width;
  // Below 440pt (382pt on a closed iPhone Duo) "Day 12 of 14" only fits on one line without the empty countdown slot.
  const readerHeaderStacks = adaptiveLayout.fontScale > 1.2 || readerPaneWidth < 375;
  const compactReaderHeader = !readerHeaderStacks && readerPaneWidth - insets.left - insets.right < 440;
  const readableWidth = facingPanes?.axis === 'row'
    ? Math.min(facingPanes.first - READER_PAGE_PADDING * 2, ADAPTIVE_READABLE_MEASURE)
    : adaptiveLayout.readableMaxWidth;
  const readingFrameStyle = adaptiveFrameStyle(readableWidth);
  // The raised desk keeps the reader header and progress line, so the way
  // back stays in reach. Only the reading scroll area folds away.
  const [readerHeaderHeight, setReaderHeaderHeight] = useState(0);
  const handleReaderHeaderLayout = useCallback((event: LayoutChangeEvent) => {
    setReaderHeaderHeight(event.nativeEvent.layout.height);
  }, []);
  // A tall window gives reflection the space above the keyboard when the
  // keyboard would leave its pane too short to write in. Reading stays mounted.
  const { panes: displayedPanes, folded: reflectionDeskRaised } = useKeyboardFoldedPanes(facingPanes, {
    enabled: reflectionFacing && reflectionToolbar !== null,
    keep: readerHeaderHeight + READING_PROGRESS_BAR_HEIGHT,
    insetBottom: adaptiveLayout.insetBottom,
    reducedMotion,
  });
  // A pane change unmounts the one journal and mounts it in the other pane.
  // Keep the open question of this day, so the new journal reopens it.
  const reflectionScope = `${effectiveDevotionalId ?? ''}:${viewingDay}`;
  const expandedReflectionRef = useRef<{ scope: string; index: number | null } | null>(null);
  if (expandedReflectionRef.current && expandedReflectionRef.current.scope !== reflectionScope) {
    expandedReflectionRef.current = null;
  }
  const initialExpandedReflection = expandedReflectionRef.current?.index;
  // A record for this day means a journal already showed it: a new mount is a
  // pane handoff, so the questions do not replay their entrance.
  const reflectionAnimateEntrance = expandedReflectionRef.current === null;
  const handleExpandedReflectionChange = useCallback((index: number | null) => {
    expandedReflectionRef.current = { scope: reflectionScope, index };
  }, [reflectionScope]);
  const practiceHostTab: PracticeTarget['hostTab'] = hostTab === '(study)' ? '(study)' : '(today)';
  const assignedPractice = getScripturePractice(currentDayData?.studyMethod);
  const canOfferPractice = Boolean(
    isScripturePracticeEnabled()
    && isViewingActiveSeries
    && currentDayData
    && (assignedPractice || (!currentDayData.studyMethod && isQaToolsEnabled())),
  );
  const requestedPracticeMethod = Array.isArray(params.practiceMethod)
    ? params.practiceMethod[0]
    : params.practiceMethod;
  const previewPractice = getScripturePractice(practicePreviewMethodId ?? undefined);
  const returnPractice = getScripturePractice(requestedPracticeMethod);
  const activePracticeMethodId = previewPractice
    ? practicePreviewMethodId
    : assignedPractice
      ? currentDayData?.studyMethod ?? null
      : returnPractice
        ? requestedPracticeMethod ?? null
        : isQaToolsEnabled() ? 'discovery_bible_study' : null;
  const practiceIdentity = useMemo(() => effectiveDevotionalId
    ? {
        devotionalId: effectiveDevotionalId,
        dayNumber: viewingDay,
        hostTab: practiceHostTab,
      }
    : null, [effectiveDevotionalId, viewingDay, practiceHostTab]);

  // Reactive bookmark check - fixes the bookmark icon not updating
  const isCurrentDayBookmarked = useMemo(() => {
    if (!effectiveDevotionalId || !currentDayData?.scriptureReference) return false;
    return Boolean(findBookmarkByIdentity(bookmarks, {
      devotionalId: effectiveDevotionalId,
      dayNumber: viewingDay,
      kind: 'scripture',
      key: currentDayData.scriptureReference,
    }));
  }, [bookmarks, currentDayData?.scriptureReference, effectiveDevotionalId, viewingDay]);

  // Get highlights for current day
  const currentDayHighlights = useMemo(() => {
    if (!effectiveDevotionalId) return [];
    return highlights.filter((h) => h.devotionalId === effectiveDevotionalId && h.dayNumber === viewingDay);
  }, [highlights, effectiveDevotionalId, viewingDay]);

  const targetHighlight = useMemo<Highlight | null>(() => {
    if (!params.highlightId || !effectiveDevotionalId) return null;
    const match = highlights.find((h) => h.id === params.highlightId);
    if (!match) return null;
    if (match.devotionalId !== effectiveDevotionalId || match.dayNumber !== viewingDay) return null;
    return match;
  }, [highlights, params.highlightId, effectiveDevotionalId, viewingDay]);

  const targetBookmark = useMemo<Bookmark | null>(() => {
    if (!params.bookmarkId || !effectiveDevotionalId) return null;
    const match = bookmarks.find((b) => b.id === params.bookmarkId);
    if (!match) return null;
    if (match.devotionalId !== effectiveDevotionalId || match.dayNumber !== viewingDay) return null;
    return match;
  }, [bookmarks, params.bookmarkId, effectiveDevotionalId, viewingDay]);

  const handleReaderScrollViewLayout = useCallback((event: LayoutChangeEvent) => {
    const target = (event.nativeEvent as { target?: number }).target;
    readerScrollNativeTargetRef.current = typeof target === 'number' ? target : null;
  }, []);

  const scrollReaderToY = useCallback((y: number, preserveAnchor = false) => {
    userScrollActiveRef.current = false;
    readerScrollYRef.current = y;
    if (!preserveAnchor) {
      reflowAnchorRef.current = resolveVisibleReaderAnchor({
        sectionOffsets: sectionLocationsRef.current.offsets,
        paragraphYs: paragraphLocationsRef.current.ys,
        webViewTop: sectionLocationsRef.current.offsets.devotional ?? 0,
        contentOffsetY: y,
        headerOffset: SECTION_TARGET_TOP_INSET,
      });
    }
    const ref = scrollViewRef.current as unknown as Record<string, unknown> | null;
    const proto = ref ? Object.getPrototypeOf(ref) as Record<string, unknown> | null : null;
    const options = { x: 0, y, animated: true };
    const nativeRef = typeof ref?.getNativeScrollRef === 'function'
      ? (ref.getNativeScrollRef as () => unknown)()
      : null;
    const responder = typeof ref?.getScrollResponder === 'function'
      ? (ref.getScrollResponder as () => unknown)()
      : null;
    const inner = (ref?._component ?? ref?._nativeRef ?? ref?._ref ?? null) as Record<string, unknown> | null;

    let method = 'none';
    if (typeof ref?.scrollTo === 'function') {
      (ref.scrollTo as (value: typeof options) => void)(options);
      method = 'direct';
    } else if (typeof proto?.scrollTo === 'function') {
      (proto.scrollTo as (this: unknown, value: typeof options) => void).call(ref, options);
      method = 'proto';
    } else if (nativeRef && typeof (nativeRef as { scrollTo?: unknown }).scrollTo === 'function') {
      ((nativeRef as { scrollTo: (value: typeof options) => void }).scrollTo)(options);
      method = 'native';
    } else if (responder && typeof (responder as { scrollResponderScrollTo?: unknown }).scrollResponderScrollTo === 'function') {
      ((responder as { scrollResponderScrollTo: (value: typeof options) => void }).scrollResponderScrollTo)(options);
      method = 'responder';
    } else if (typeof inner?.scrollTo === 'function') {
      (inner.scrollTo as (value: typeof options) => void)(options);
      method = 'inner';
    } else if (readerScrollNativeTargetRef.current != null) {
      UIManager.dispatchViewManagerCommand(
        readerScrollNativeTargetRef.current,
        'scrollTo',
        [0, y, true],
      );
      return true;
    }

    return method !== 'none';
  }, []);

  const currentDayEntries = useMemo(
    () => journalEntries.filter((e) => e.devotionalId === effectiveDevotionalId && e.dayNumber === viewingDay),
    [journalEntries, effectiveDevotionalId, viewingDay],
  );

  const availableSections = useMemo(() => {
    const sections = new Set(Object.keys(sectionOffsets) as ReaderSection[]);
    if (reflectionFacing && hasReflectionQuestions) sections.add('reflection');
    return sections;
  }, [sectionOffsets, reflectionFacing, hasReflectionQuestions]);

  useEffect(() => {
    setSectionOffsets({});
    sectionLocationsRef.current = createVersionedSectionLocations(layoutGenerationRef.current);
    paragraphLocationsRef.current = createVersionedParagraphLocations();
    reflowAnchorRef.current = null;
    pendingReflowRestoreRef.current = false;
    consumedExplicitKeyRef.current = null;
    targetScrollRequestRef.current = null;
    setTargetScrollRequest(null);
  }, [viewingDay, effectiveDevotionalId]);

  const tryRestoreAfterReflow = useCallback(() => {
    if (!pendingReflowRestoreRef.current) return;
    if (!shouldApplyPassiveReflowRestore({
      explicitPending: targetScrollRequestRef.current !== null,
    })) {
      pendingReflowRestoreRef.current = false;
      return;
    }
    const sections = sectionLocationsRef.current;
    const paragraphs = paragraphLocationsRef.current;
    if (!canRestoreReaderAnchor(reflowAnchorRef.current, sections, paragraphs)) return;
    const y = resolveReaderReflowScrollY({
      explicitTargetY: null,
      anchor: reflowAnchorRef.current,
      sectionOffsets: sections.offsets,
      paragraphYs: paragraphs.ys,
      webViewTop: sections.offsets.devotional ?? 0,
      headerOffset: SECTION_TARGET_TOP_INSET,
    });
    if (y === null) return;
    pendingReflowRestoreRef.current = false;
    scrollReaderToY(y, true);
  }, [scrollReaderToY]);

  const handleSectionLayout = useCallback((
    section: ReaderSection,
    contentY: number,
    reportGeneration: number,
  ) => {
    const current = sectionLocationsRef.current;
    const next = applySectionLayoutReport(
      current,
      section,
      contentY,
      reportGeneration,
    );
    if (next === current) return;
    sectionLocationsRef.current = next;
    setSectionOffsets(next.offsets);
    tryRestoreAfterReflow();
  }, [tryRestoreAfterReflow]);

  const openJournalForDay = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({
      pathname: resolveStackRoute(hostTab, 'journal'),
      params: {
        devotionalId: effectiveDevotionalId ?? currentDevotionalId,
        dayNumber: String(viewingDay),
      },
    });
  }, [router, hostTab, effectiveDevotionalId, currentDevotionalId, viewingDay]);

  const handleJumpToSection = useCallback((section: ReaderSection) => {
    const y = sectionOffsets[section];
    setShowOutlineSheet(false);
    if (section === 'reflection' && reflectionFacing) {
      Haptics.selectionAsync();
      facingScrollRef.current?.scrollTo({ y: 0, animated: !reducedMotion });
      return;
    }
    if (y === undefined) return;
    Haptics.selectionAsync();
    scrollReaderToY(Math.max(0, y - SECTION_TARGET_TOP_INSET));
  }, [sectionOffsets, scrollReaderToY, reflectionFacing, reducedMotion]);

  // A sheet-initiated jump scrolls once; the deep-link retry ladder in
  // handleTargetHighlightLocated is for a document still laying out.
  const sheetJumpPendingRef = useRef(false);
  const handleJumpToHighlight = useCallback((highlight: Highlight) => {
    setShowOutlineSheet(false);
    Haptics.selectionAsync();
    sheetJumpPendingRef.current = true;
    highlightCommandRef.current?.scrollToHighlight(highlight);
  }, []);

  const handleOpenEntry = useCallback((entry: JournalEntry) => {
    setShowOutlineSheet(false);
    router.push({ pathname: resolveStackRoute(hostTab, 'journal-detail'), params: { entryId: entry.id } });
  }, [router, hostTab]);

  const handleWriteReflection = useCallback(() => {
    setShowOutlineSheet(false);
    openJournalForDay();
  }, [openJournalForDay]);

  const handleOpenJournal = useCallback((focusQuestion?: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (isViewingActiveSeries && effectiveDevotionalId && currentDevotional) {
      setResumeContext({
        route: 'journal',
        devotionalId: effectiveDevotionalId,
        dayNumber: viewingDay,
        devotionalTitle: currentDevotional.title,
        dayTitle: currentDayData?.title,
      });
    }
    router.push({
      pathname: resolveStackRoute(hostTab, 'journal'),
      params: {
        devotionalId: effectiveDevotionalId ?? '',
        dayNumber: viewingDay.toString(),
        ...(focusQuestion != null ? { focusQuestion: String(focusQuestion) } : {}),
      },
    });
  }, [isViewingActiveSeries, effectiveDevotionalId, currentDevotional, currentDayData?.title, setResumeContext, router, hostTab, viewingDay]);

  const openStay = useCallback((focus: 'prayer' | 'passage') => {
    if (!effectiveDevotionalId) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({
      pathname: '/stay',
      params: { devotionalId: effectiveDevotionalId, dayNumber: String(viewingDay), focus },
    });
  }, [router, effectiveDevotionalId, viewingDay]);
  const handleStayWithPrayer = useCallback(() => openStay('prayer'), [openStay]);
  const handleStayWithPassage = useCallback(() => openStay('passage'), [openStay]);

  const explicitTargetKey = resolveExplicitReaderTargetKey({
    highlightId: targetHighlight?.id,
    bookmarkId: targetBookmark?.id,
    focusAct: params.focus === 'act',
  });
  explicitTargetKeyRef.current = explicitTargetKey;
  targetScrollRequestRef.current = targetScrollRequest;

  const handleTargetHighlightLocated = useCallback((contentY: number) => {
    const y = Math.max(0, contentY + readingContentTopRef.current - LIBRARY_TARGET_TOP_INSET);
    if (sheetJumpPendingRef.current) {
      sheetJumpPendingRef.current = false;
      pendingReflowRestoreRef.current = false;
      scrollReaderToY(y);
      return;
    }
    const decision = decideExplicitLocationCallback({
      targetKey: explicitTargetKeyRef.current,
      pendingKey: targetScrollRequestRef.current?.key ?? null,
      consumedKey: consumedExplicitKeyRef.current,
    });
    if (decision === 'ignore' || explicitTargetKeyRef.current === null) return;
    pendingReflowRestoreRef.current = false;
    targetScrollRequestIdRef.current += 1;
    const request = {
      id: targetScrollRequestIdRef.current,
      y,
      key: explicitTargetKeyRef.current,
    };
    targetScrollRequestRef.current = request;
    setTargetScrollRequest(request);
  }, [scrollReaderToY]);

  useEffect(() => {
    if (!isReadingFocused) reflectionToolbarRef.current?.onDone();
    handleReflectionToolbarChange(null);
    return () => {
      reflectionToolbarRef.current?.onDone();
      reflectionToolbarRef.current = null;
    };
  }, [isReadingFocused, effectiveDevotionalId, viewingDay, handleReflectionToolbarChange]);

  const handleReflectionInputFocus = useCallback((contentY: number) => {
    const y = Math.max(0, contentY + readingContentTopRef.current - LIBRARY_TARGET_TOP_INSET);
    reflowAnchorRef.current = resolveReflectionFocusAnchor();
    scrollReaderToY(y, true);
  }, [scrollReaderToY]);

  useEffect(() => {
    if (!targetScrollRequest) return;

    // WebView target messages can arrive before the parent ScrollView ref or
    // final content height has committed. Retry from this request identity
    // only. Content-size and layout-version events must not replay it.
    const request = targetScrollRequest;
    const delays = [0, 250, 650, 1200, 1800, 2600];
    const timers = delays.map((delay) => setTimeout(() => {
      scrollReaderToY(request.y);
    }, delay));
    const expire = setTimeout(() => {
      consumedExplicitKeyRef.current = request.key;
      targetScrollRequestRef.current = null;
      setTargetScrollRequest(null);
    }, 2600);

    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      clearTimeout(expire);
    };
  }, [scrollReaderToY, targetScrollRequest]);

  // The target placement, not the one-commit journal handoff, so pairing
  // starts or ends one reflow.
  const readerLayoutKey = `${readableWidth}:${wantsReflectionFacing ? 'facing' : 'inline'}:${adaptiveLayout.fontScale}:${fontSize}:${user?.readingFont ?? ''}`;
  if (readerLayoutKeyRef.current !== readerLayoutKey) {
    if (readerLayoutKeyRef.current !== '') {
      const started = beginReaderLayoutGeneration({
        nextGeneration: layoutGenerationRef.current + 1,
        previousAnchor: userScrollActiveRef.current ? null : reflowAnchorRef.current,
        sections: sectionLocationsRef.current,
        paragraphs: paragraphLocationsRef.current,
        contentOffsetY: userScrollActiveRef.current ? latestReaderScrollY.value : readerScrollYRef.current,
        headerOffset: SECTION_TARGET_TOP_INSET,
      });
      userScrollActiveRef.current = false;
      layoutGenerationRef.current = started.generation;
      sectionLocationsRef.current = started.sections;
      paragraphLocationsRef.current = started.paragraphs;
      // Keep the semantic position through intermediate window sizes.
      reflowAnchorRef.current = started.anchor;
      pendingReflowRestoreRef.current = reflowAnchorRef.current !== null;
      if (layoutGeneration !== started.generation) {
        setLayoutGeneration(started.generation);
      }
    }
    readerLayoutKeyRef.current = readerLayoutKey;
  }

  const handleWebViewLocations = useCallback((paragraphYs: number[], reportGeneration: number) => {
    paragraphLocationsRef.current = applyParagraphReport(
      paragraphLocationsRef.current,
      paragraphYs,
      reportGeneration,
      layoutGenerationRef.current,
    );
    tryRestoreAfterReflow();
  }, [tryRestoreAfterReflow]);

  const expectedDays = Math.max(user?.devotionalLength ?? 0, totalDays);
  // Only show retry banner if this specific series has ungenerated days
  // Compare against totalDays (the series plan), not expectedDays (user preference)
  // Progressive mode generates days one at a time — don't show batch retry banner
  const showIncompleteJourneyRetry = renderableDays < totalDays && currentDevotional?.generationMode !== 'progressive';
  const retryCtaButtonBg = colors.accent;
  const retryCtaButtonText = colors.background;
  const btnText = retryCtaButtonText;
  const retryCtaButtonBorder = colors.border;

  const canGoBack = viewingDay > 1;
  const canGoForward = viewingDay < availableDays;
  const isLastDay = viewingDay === totalDays;
  // Week framing of a chaptered series, or null for a legacy series (R6).
  const seriesWeeks = useMemo(
    () => readSeriesWeeks(currentDevotional?.seriesArc, { totalDays }),
    [currentDevotional?.seriesArc, totalDays],
  );
  const isDayCompleted = currentDayData?.isRead ?? false;

  // Tomorrow preview data — next renderable day in the series.
  const tomorrowDayData = useMemo(
    () => selectNextRenderableDevotionalDay(currentDevotional, viewingDay) ?? null,
    [currentDevotional, viewingDay],
  );

  const tomorrowTeaser = useMemo(() => {
    if (!tomorrowDayData?.bodyText) return null;
    // Strip markdown syntax so we get clean prose, not raw **bold** or *italic*
    const stripped = tomorrowDayData.bodyText
      .replace(/\*{1,2}([^*]+)\*{1,2}/g, '$1')
      .replace(/^---$/gm, '')
      .trim();
    const firstSentence = stripped.match(/^.+?[.!?]/s);
    return firstSentence ? firstSentence[0].trim() : stripped.slice(0, 130) + '\u2026';
  }, [tomorrowDayData]);

  // Audio narration disabled — TTS pipeline not yet production-ready
  // useEffect(() => {
  //   if (!isPremium || !currentDayData) return;
  //   const voiceId = user?.preferredVoice || getDefaultVoice();
  //   const fullText = buildTtsText(currentDayData);
  //   prefetchDevotionalAudio(fullText, voiceId);
  // }, [isPremium, currentDayData, user?.preferredVoice]);

  // Network state for offline-aware retry behavior.
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected && state.isInternetReachable !== false);
      setIsOnline(online);

      void logBugEvent('reading-network', online ? 'network-online' : 'network-offline', {
        isConnected: state.isConnected,
        isInternetReachable: state.isInternetReachable,
        type: state.type,
      });

      if (online) {
        // Kick retry loop immediately when connection comes back.
        setIsWaitingForConnection(false);
        setAutoRetryTick((tick) => tick + 1);
      }
    });

    return () => unsubscribe();
  }, []);

  // Countdown UI for scheduled auto-retry.
  // Only tick when the countdown is actually visible to avoid re-rendering
  // the full reading screen every second while user is actively reading.
  useEffect(() => {
    const countdownVisible = !currentDayData || (isCompleted && showIncompleteJourneyRetry);
    if (!autoRetryNextAt || !countdownVisible) return;

    const updateCountdown = () => {
      const seconds = Math.max(0, Math.ceil((autoRetryNextAt - Date.now()) / 1000));
      setAutoRetrySecondsLeft(seconds);
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [autoRetryNextAt, currentDayData, isCompleted, showIncompleteJourneyRetry]);

  // Cleanup pending auto-retry timers when leaving screen
  useEffect(() => {
    return () => {
      Object.values(autoRetryTimersRef.current).forEach((timer) => clearTimeout(timer));
      autoRetryTimersRef.current = {};
    };
  }, []);

  useEffect(() => {
    if (!isReadingFocused || !isViewingActiveSeries || !effectiveDevotionalId) return;
    if (!currentDayData || currentDayData.isRead) return;
    beginRitualSession({
      kind: 'reading',
      devotionalId: effectiveDevotionalId,
      dayNumber: viewingDay,
    });
  }, [
    isReadingFocused,
    isViewingActiveSeries,
    effectiveDevotionalId,
    viewingDay,
    currentDayData,
    beginRitualSession,
  ]);

  // Reset isCompleted when changing days
  useEffect(() => {
    setIsCompleted(isDayCompleted);
  }, [viewingDay, isDayCompleted]);

  // Stop audio when navigating between days
  useEffect(() => {
    const audioDevotionalId = useAudioPlayerState.getState().devotionalId;
    if (audioDevotionalId) {
      stopAudio();
    }
  }, [viewingDay, stopAudio]);

  // Respect deep-linked day number (used by Resume card), but never let a
  // stale route reopen tomorrow after today's reading has already completed.
  // Apply each route dayNumber once; after that, manual swipes own viewingDay.
  // The day menu sends a new request with each choice, so picking the day the
  // route already names opens it even after a swipe.
  useEffect(() => {
    if (!currentDevotional || !requestedDayNumber) return;
    const routeKey = `${effectiveDevotionalId ?? currentDevotional.id}:${requestedDayNumber}:${params.dayRequest ?? ''}`;
    if (lastResolvedRouteKeyRef.current === routeKey) return;
    lastResolvedRouteKeyRef.current = routeKey;

    const resolvedDay = resolveInitialReadingDayNumber(
      currentDevotional,
      requestedDayNumber,
    );
    setViewingDay((current) => (current === resolvedDay ? current : resolvedDay));
  }, [currentDevotional, effectiveDevotionalId, requestedDayNumber, params.dayRequest]);

  // If currentDay advances to tomorrow while this screen is mounted, keep the
  // reader anchored to today's completed reading instead of exposing tomorrow.
  useEffect(() => {
    if (lockedTodayDayNumber != null && viewingDay > lockedTodayDayNumber) {
      setViewingDay(lockedTodayDayNumber);
    }
  }, [lockedTodayDayNumber, viewingDay]);

  // Persist latest reading context so Home can offer one-tap resume.
  // History views must not overwrite Today's resume pointer.
  useEffect(() => {
    if (!isViewingActiveSeries || !effectiveDevotionalId || !currentDevotional) return;

    setResumeContext({
      route: 'reading',
      devotionalId: effectiveDevotionalId,
      dayNumber: viewingDay,
      devotionalTitle: currentDevotional.title,
      dayTitle: currentDayData?.title,
      // NOTE: Do NOT set touchedAt here. touchedAt is only set by reveal.tsx
      // to trigger the auto-navigate effect in index.tsx. Setting it here
      // causes an infinite loop: reading sets resumeContext → home detects
      // fresh touchedAt → home clears + pushes to reading → loop.
    });
  }, [
    isViewingActiveSeries,
    effectiveDevotionalId,
    currentDevotional?.title,
    currentDayData?.title,
    viewingDay,
    setResumeContext,
  ]);

  const closePractice = useCallback(() => {
    setPracticeVisible(false);
    if (practiceIdentity && isViewingActiveSeries) {
      setScripturePracticeReturn({
        target: { ...practiceIdentity, methodId: assignedPractice?.id ?? 'discovery_bible_study' },
        destination: 'reading',
      });
    }
    if (params.practice === '1') {
      router.setParams({ practice: '', practiceMethod: '' });
    }
  }, [params.practice, router, practiceIdentity, isViewingActiveSeries, assignedPractice?.id, setScripturePracticeReturn]);

  const hidePractice = useCallback(() => {
    setPracticeVisible(false);
    if (params.practice === '1') {
      router.setParams({ practice: '', practiceMethod: '' });
    }
  }, [params.practice, router]);

  const { navigateAfterDismiss, onDismiss: onPracticeDismiss } = useModalNavigation(practiceVisible, hidePractice);
  const openSampleReadings = useCallback(() => {
    navigateAfterDismiss(() => router.push(qaMethodReadingsHref()));
  }, [navigateAfterDismiss, router]);

  const openPracticeBible = useCallback((reference: string) => {
    const passage = getPracticePassage(reference);
    if (!passage || !practiceIdentity) return;
    if (isViewingActiveSeries && activePracticeMethodId) {
      setScripturePracticeReturn({
        target: { ...practiceIdentity, methodId: activePracticeMethodId },
        destination: 'practice',
      });
    }
    navigateAfterDismiss(() => router.navigate(buildPracticeBibleHref(passage)));
  }, [
    activePracticeMethodId,
    isViewingActiveSeries,
    practiceIdentity,
    navigateAfterDismiss,
    router,
    setScripturePracticeReturn,
  ]);

  const beginPractice = useCallback(() => {
    setPracticeVisible(true);
  }, []);

  useEffect(() => {
    setPracticePreviewMethodId(null);
    setPracticeVisible(false);
  }, [effectiveDevotionalId, viewingDay]);

  const hasPracticeDay = Boolean(currentDayData);
  const assignedPracticeId = assignedPractice?.id;
  useEffect(() => {
    if (!isScripturePracticeEnabled() || !isReadingFocused || !isViewingActiveSeries || !practiceIdentity || !hasPracticeDay) return;
    setScripturePracticeReturn(readingPracticeReturn(
      useUnfoldStore.getState().scripturePracticeReturn,
      { ...practiceIdentity, methodId: assignedPracticeId ?? 'discovery_bible_study' },
    ));
  }, [isReadingFocused, isViewingActiveSeries, practiceIdentity, hasPracticeDay, assignedPracticeId, setScripturePracticeReturn]);

  useEffect(() => {
    if (params.practice !== '1' || !isScripturePracticeEnabled() || !isReadingFocused || !isViewingActiveSeries || !currentDayData) return;
    const requested = getScripturePractice(requestedPracticeMethod) ? requestedPracticeMethod : currentDayData.studyMethod;
    if (!getScripturePractice(requested)) return;
    setPracticePreviewMethodId(currentDayData.studyMethod === requested ? null : requested ?? null);
    setPracticeVisible(true);
    router.setParams({ practice: '', practiceMethod: '' });
  }, [currentDayData, params.practice, requestedPracticeMethod, isReadingFocused, isViewingActiveSeries, router]);


  const goToDay = useCallback((day: number) => {
    if (day >= 1 && day <= availableDays) {
      cancelContinuation();
      addAppBreadcrumb('reading', 'changed-day');
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      // Quick fade out → change day → fade in. Start fade-in only after the
      // fade-out callback runs; assigning a second animation immediately can
      // cancel the callback before setViewingDay fires.
      contentOpacity.value = withTiming(0, { duration: Duration.instant, easing: Ease.out }, (finished) => {
        if (!finished) return;
        runOnJS(setViewingDay)(day);
        contentOpacity.value = withTiming(1, { duration: Duration.normal, easing: Ease.out });
      });
    }
  }, [availableDays, contentOpacity, cancelContinuation]);

  const handlePrevious = useCallback(() => {
    if (viewingDay > 1) {
      goToDay(viewingDay - 1);
    }
  }, [viewingDay, goToDay]);

  const handleNext = useCallback(() => {
    if (viewingDay < availableDays) {
      goToDay(viewingDay + 1);
    }
  }, [viewingDay, availableDays, goToDay]);

  const handleToggleBookmark = useCallback((scripture: DisplayedScripture) => {
    if (!effectiveDevotionalId || !currentDevotional || !currentDayData) return;

    const identity = {
      devotionalId: effectiveDevotionalId,
      dayNumber: viewingDay,
      kind: 'scripture' as const,
      key: scripture.reference,
    };
    const existingBookmark = findBookmarkByIdentity(bookmarks, identity);

    if (existingBookmark) {
      removeBookmark(existingBookmark.id);
    } else {
      addBookmark({
        devotionalId: effectiveDevotionalId,
        devotionalTitle: currentDevotional.title,
        dayNumber: viewingDay,
        dayTitle: currentDayData.title,
        kind: identity.kind,
        key: identity.key,
        scriptureReference: scripture.reference,
        scriptureText: scripture.text,
        translation: scripture.translation,
      });
      // Show bookmark toast on save only
      setBookmarkToast(true);
    }
    // Haptic removed — DevotionalContent handles it (Medium weight)
  }, [effectiveDevotionalId, currentDevotional, viewingDay, currentDayData, bookmarks, addBookmark, removeBookmark]);

  const handlePlayAudio = useCallback(async () => {
    if (!isPremium) {
      setPremiumFeature('audio');
      setShowPremiumSheet(true);
      return;
    }
    if (!currentDayData || isPreparingAudio) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    useUnfoldStore.getState().setHasUsedAudio();

    // Show loading state immediately — play button becomes spinner
    setIsPreparingAudio(true);

    // Show audio player sheet in loading state right away
    const metadata = {
      title: currentDayData?.title ?? 'Devotional',
      seriesTitle: currentDevotional?.title ?? '',
      devotionalId: effectiveDevotionalId ?? '',
      dayNumber: viewingDay,
    };
    useAudioPlayerState.getState().startAudio('', metadata);

    try {
      const voiceId = user?.preferredVoice || getDefaultVoice();
      const fullText = buildTtsText(currentDayData);
      const result = await streamDevotionalAudio(fullText, voiceId);

      // Start Live Activity only after audio is ready
      startReadingSession({
        devotionalTitle: currentDevotional?.title ?? 'Unfold',
        dayTitle: currentDayData?.title ?? 'Reading',
        dayNumber: viewingDay,
        totalDays: totalDays,
        totalMinutes: user?.readingDuration ?? 5,
        isListening: true,
      });

      // Feed the real audio URL — auto-plays
      startAudio(result.audioUrl, metadata);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg === 'TTS_AUTH_REQUIRED' || msg.includes('401')) {
        logger.warn('[Reading] Audio auth error (token may have expired)');
        setAudioToast({ visible: true, message: 'Audio unavailable — please try again' });
        setTimeout(() => setAudioToast(null), 3000);
      } else {
        logger.error('[Reading] Failed to load audio:', e);
        setAudioToast({ visible: true, message: 'Audio unavailable — try again later' });
        setTimeout(() => setAudioToast(null), 3000);
      }
      // Dismiss the loading sheet on error
      useAudioPlayerState.getState().stopAudio();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setIsPreparingAudio(false);
    }
  }, [isPremium, currentDayData, currentDevotional, effectiveDevotionalId, user?.preferredVoice, viewingDay, totalDays, user?.readingDuration, startAudio, isPreparingAudio]);

  const handleStudyMethodPress = useCallback((methodId: string) => {
    // Audio continues playing behind the study method sheet (spec requirement)
    setSelectedStudyMethod(methodId);
    setStudyMethodVisible(true);
  }, []);

  const handleHighlightsChanged = useCallback((event: HighlightsChangedEvent) => {
    if (!effectiveDevotionalId || !currentDevotional || !currentDayData) return;

    reconcileDayHighlights(
      { devotionalId: effectiveDevotionalId, devotionalTitle: currentDevotional.title, dayNumber: viewingDay, dayTitle: currentDayData.title },
      event.removed,
      event.added,
    );

    if (event.silent) {
      // A replay saves a change the reader made on the page a font switch
      // replaced. It was not an Undo, and its own event was never logged.
      if (event.reason === 'replay') return;
      const name = event.reason === 'heal' ? AnalyticsEvents.HIGHLIGHT_HEALED : AnalyticsEvents.HIGHLIGHT_UNDONE;
      logEvent(name, { added: event.added.length, removed: event.removed.length });
      if (event.reason === 'heal') addAppBreadcrumb('highlights', 'Re-anchored highlights after text change', { devotionalId: effectiveDevotionalId, day: viewingDay, count: event.added.length });
      return;
    }

    const primary = event.added.find((a) => a.serial === event.primarySerial);
    if (event.reason === 'remove') {
      logEvent(AnalyticsEvents.HIGHLIGHT_REMOVED, { removed: event.removed.length });
    } else {
      logEvent(AnalyticsEvents.HIGHLIGHT_CREATED, { color: primary?.color ?? 'yellow', chars: primary?.text.length ?? 0, recolor: event.reason === 'recolor' });
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const message = { create: 'Highlighted', remove: 'Highlight removed', recolor: 'Color changed', undo: '', heal: '', replay: '' }[event.reason];
    const page = highlightPageRef.current;
    setHighlightToast({
      message,
      undo: () => {
        if (highlightPageRef.current === page) {
          highlightCommandRef.current?.applyInverse({ added: event.added, removed: event.removed, docId: event.docId });
        }
        setHighlightToast(null);
      },
    });
  }, [effectiveDevotionalId, currentDevotional, viewingDay, currentDayData, reconcileDayHighlights]);

  const handleHighlightsLost = useCallback((serials: string[]) => {
    if (!effectiveDevotionalId) return;
    logEvent(AnalyticsEvents.HIGHLIGHT_LOST, { count: serials.length });
    addAppBreadcrumb('highlights', 'Stored highlight text not found in document', { devotionalId: effectiveDevotionalId, day: viewingDay, count: serials.length });
  }, [effectiveDevotionalId, viewingDay]);

  const handleHighlightFailed = useCallback(() => {
    logEvent(AnalyticsEvents.HIGHLIGHT_FAILED);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setAudioToast({ visible: true, message: 'Couldn’t highlight that. Try selecting it again.' });
    setTimeout(() => setAudioToast(null), 3000);
  }, []);

  const contentStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const scrollContentStyle = useAnimatedStyle(() => ({
    opacity: contentOpacity.value,
  }));

  const dismissKeyboardForSwipe = useCallback(() => {
    Keyboard.dismiss();
  }, []);

  // The reason is fixed when the swipe is blocked, so moving to another day
  // while the toast shows does not rewrite it.
  const showBlockedForwardToast = useCallback(() => {
    setLockedDayToast(blockedForwardMessage(currentDevotional, viewingDay, totalDays, !isViewingActiveSeries));
  }, [currentDevotional, viewingDay, totalDays, isViewingActiveSeries]);

  const panGesture = useMemo(() =>
    Gesture.Pan()
      // Reserve the leading edge for the native stack back gesture.
      .hitSlop({ left: -24 })
      .activeOffsetX([-20, 20])
      .enabled(reflectionToolbar === null)
      .onStart(() => {
        runOnJS(dismissKeyboardForSwipe)();
      })
      .onUpdate((event) => {
        translateX.value = event.translationX * 0.3;
      })
      .onEnd((event, success) => {
        if (!success) return;

        const goBack = event.translationX > 80 && viewingDay > 1;
        const goForward = event.translationX < -80 && viewingDay < availableDays;

        if (goBack) {
          runOnJS(handlePrevious)();
        } else if (goForward) {
          runOnJS(handleNext)();
        } else {
          // Rubber-band snap back with subtle haptic
          runOnJS(Haptics.selectionAsync)();
          // A deliberate forward swipe with no day left to advance to is the
          // locked-day case — surface why nothing happened instead of just
          // the haptic.
          if (event.translationX < -80 && viewingDay >= availableDays) {
            runOnJS(showBlockedForwardToast)();
          }
        }
        translateX.value = withTiming(0, { duration: Duration.normal });
      })
      .onFinalize((_event, success) => {
        if (!success) {
          translateX.value = withTiming(0, { duration: Duration.normal });
        }
      }),
    [viewingDay, availableDays, reflectionToolbar, handlePrevious, handleNext, dismissKeyboardForSwipe, showBlockedForwardToast]
  );

  const handleShare = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // Navigate to share-card route (same design as scripture share)
    const quoteText = currentDayData?.quotableLine || currentDayData?.title || '';
    const dayLabel = currentDayData?.title || '';
    router.push({
      pathname: '/share-card',
      params: {
        text: quoteText,
        reference: dayLabel,
      },
    });
  }, [currentDayData, currentDevotional, viewingDay, router]);

  // Reading on hides the tab bar and scrolling back shows it, as in the Bible.
  // The side rail covers no text, so it stays.
  const tabBarScrollY = useSharedValue(0);
  const tabBarScrollHidden = useSharedValue(false);
  const commitTabBarHidden = useCallback((hidden: boolean) => {
    useUIState.getState().setTabBarHidden(hidden);
  }, []);
  // Beside the side rail the day label scrolls off with the page, so the rail names the day from there.
  const [dayLabelGone, setDayLabelGone] = useState(false);
  const dayLabelGoneShared = useSharedValue(false);
  const hidesTabBarOnScroll = isReadingFocused && !sideRail;
  useEffect(() => {
    if (!hidesTabBarOnScroll) return;
    return () => {
      if (!tabBarScrollHidden.value) return;
      tabBarScrollHidden.value = false;
      commitTabBarHidden(false);
    };
  }, [commitTabBarHidden, hidesTabBarOnScroll, tabBarScrollHidden]);

  // UI-thread scroll handler — tracks progress bar + scroll hint visibility.
  // The old JS handler spawned a withTiming per event at 60Hz and set state on
  // every frame; progress now writes directly on the UI thread and the hint
  // flips via runOnJS only when its hysteresis threshold is actually crossed.
  // (The native scroll target for scrollTo fallbacks comes from onLayout.)
  const saveReaderScrollY = useCallback((contentOffsetY: number) => {
    if (!userScrollActiveRef.current) return;
    readerScrollYRef.current = contentOffsetY;
    reflowAnchorRef.current = resolveVisibleReaderAnchor({
      sectionOffsets: sectionLocationsRef.current.offsets,
      paragraphYs: paragraphLocationsRef.current.ys,
      webViewTop: sectionLocationsRef.current.offsets.devotional ?? 0,
      contentOffsetY,
      headerOffset: SECTION_TARGET_TOP_INSET,
    });
    userScrollActiveRef.current = false;
  }, []);
  const handleScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      const offsetY = event.contentOffset.y;
      latestReaderScrollY.value = offsetY;
      if (hidesTabBarOnScroll) {
        const hidden = nextTabBarHidden({
          hidden: tabBarScrollHidden.value,
          offsetY,
          previousY: tabBarScrollY.value,
          viewportHeight: event.layoutMeasurement.height,
          contentHeight: event.contentSize.height,
        });
        if (hidden !== tabBarScrollHidden.value) {
          tabBarScrollHidden.value = hidden;
          runOnJS(commitTabBarHidden)(hidden);
        }
      }
      tabBarScrollY.value = offsetY;
      const labelGone = offsetY > RAIL_DAY_LABEL_SHOWS_AT;
      if (labelGone !== dayLabelGoneShared.value) {
        dayLabelGoneShared.value = labelGone;
        runOnJS(setDayLabelGone)(labelGone);
      }
      const scrollable = event.contentSize.height - event.layoutMeasurement.height;
      if (scrollable > 0) {
        scrollProgress.value = Math.min(1, Math.max(0, offsetY / scrollable));
      }
    },
  });

  const handleComplete = useCallback(() => {
    const existingDay = useUnfoldStore.getState().devotionals
      .find((row) => row.id === effectiveDevotionalId)?.days?.find((row) => row.dayNumber === viewingDay);
    if (!existingDay || existingDay.isRead) return;
    const soundEnding = endAmbientReflection();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setIsCompleted(true);

    if (effectiveDevotionalId) {
      const store = useUnfoldStore.getState();
      const clock = resolveRitualCompletion({
        session: store.ritualSessions.reading,
        identity: {
          kind: 'reading',
          devotionalId: effectiveDevotionalId,
          dayNumber: viewingDay,
        },
        completedTimeZone: getDeviceTimezone(),
      });
      // Counted at the read time this day is about to get, and never below one
      // past the last overlay this device opened, so a series deleted since
      // cannot move the count back onto that overlay. The order is kept for
      // this day too, before it is marked read, so its act note
      // (DevotionalContent) draws at the same place.
      setCelebrationOrdinal(takeCompletionOrdinal(
        countReadsBefore(store.devotionals, clock.at),
        { devotionalId: effectiveDevotionalId, dayNumber: viewingDay },
      ));
      markDayAsRead(effectiveDevotionalId, viewingDay, clock.iso);
      if (currentDevotional && currentDayData) {
        void syncDevotionalDayRead({
          devotional: currentDevotional,
          day: currentDayData,
          readAt: clock.iso,
          isOnline,
        }).then((result) => {
          if (result === 'queued') {
            addAppBreadcrumb('reading', 'read-state-queued-offline', { dayNumber: viewingDay });
          }
        }).catch((err) => {
          logger.warn('[reading] Failed to sync read state:', err instanceof Error ? err.message : err);
          void logBugError('reading', err, {
            phase: 'sync-read-state',
            devotionalId: effectiveDevotionalId,
            dayNumber: viewingDay,
          });
        });
      }

      // Clear resume context since user just completed this day
      if (isViewingActiveSeries) {
        clearResumeContext();
      }
      setScripturePracticeReturn(null);
      setPracticeVisible(false);

      // Use the server-owned series boundary; user devotionalLength is only a new-series preference.
      const expectedTotal = totalDays;
      const completingLastDay = viewingDay >= expectedTotal;
      if (currentDevotional?.currentDay === viewingDay && viewingDay < expectedTotal) {
        advanceDay(effectiveDevotionalId);
      }
      setCelebrationType(completingLastDay ? 'series' : 'day');
      setShowCelebration(true);
      completionCueVisible.current = isReadingFocused;
      void emitDayCompletionCueAfterSave(effectiveDevotionalId, viewingDay, () => completionCueVisible.current, soundEnding);

      // Set flag for premium nudge system when series completes
      if (completingLastDay && currentDevotional?.title) {
        useUnfoldStore.getState().justCompletedSeriesTitle = null; // clear first
        useUnfoldStore.setState({ justCompletedSeriesTitle: currentDevotional.title });
      }
      maybeCompleteAutoTrialOnLastDay({
        completingLastDay,
        devotionalId: effectiveDevotionalId,
        nowMs: Date.now(),
      });

      // Announce completion to screen reader
      // Days 7, 14 and 21 of a chaptered series name the finished week (row 20).
      const announcement = completionAnnouncement(seriesWeeks, viewingDay, completingLastDay);
      AccessibilityInfo.announceForAccessibility(announcement);

      if (viewingDay < expectedTotal) {
        refreshDailyReminder();
      }

      recordStreakRead(clock.at);
      store.clearRitualSession('reading');
      syncWidgets();

      const completedState = useUnfoldStore.getState();
      pendingReviewRef.current = {
        totalDaysCompleted: completedState.devotionals.reduce((sum, devotional) =>
          sum + countReadDaysWithinBoundary(devotional), 0),
        currentStreak: completedState.streakCurrent,
        justCompletedSeries: completingLastDay,
      };
    }
  }, [isReadingFocused, isOnline, effectiveDevotionalId, isViewingActiveSeries, viewingDay, totalDays, user?.devotionalLength, currentDevotional, currentDayData, markDayAsRead, advanceDay, clearResumeContext, setScripturePracticeReturn, recordStreakRead, syncWidgets, seriesWeeks]);

  // Only the open overlay reads the step, so a hidden render skips the draw.
  const completionNextStep = showCelebration
    ? getCompletionNextStep(currentDevotional, viewingDay, celebrationType, new Date(), copySeed(), celebrationOrdinal)
    : null;
  // The restrained week moment after day 7, 14 or 21 of a chaptered series.
  // It never replaces the series celebration on the last day.
  // Only the current series gets new days, and none unless premium is granted (R4).
  const weekSeriesPaused = withholdsWeekPromise(isPausedSeries(currentDevotional, currentDevotionalId), premiumPolicy);
  const weekMoment = useMemo(
    () => (showCelebration && celebrationType === 'day'
      ? resolveWeekCompletion(currentDevotional, seriesWeeks, viewingDay, new Date(), { seriesPaused: weekSeriesPaused })
      : null),
    [showCelebration, celebrationType, currentDevotional, seriesWeeks, viewingDay, weekSeriesPaused],
  );
  const completionDismissTarget = getCompletionDismissRoute(celebrationType, params.from, hostTab);
  const completionReturnLabel = completionDismissTarget === '/(tabs)/(study)'
    ? 'Return to Study'
    : 'Return to Today';
  const dismissCelebration = (target: CompletionDismissTarget | null = completionDismissTarget) => {
    completionCueVisible.current = false;
    setShowCelebration(false);
    const pending = pendingReviewRef.current;
    pendingReviewRef.current = null;
    if (target) router.replace(target);
    if (pending) void requestReviewAfterCompletion(pending);
  };

  const generateRemainingDays = useCallback(async (
    options?: { navigateToNextDay?: boolean; withHaptics?: boolean }
  ): Promise<{ ok: boolean; retriable: boolean }> => {
    const navigateToNextDay = options?.navigateToNextDay ?? false;
    const withHaptics = options?.withHaptics ?? false;

    if (
      !user ||
      !currentDevotional ||
      isGeneratingMore ||
      params.readOnly === '1' ||
      !isViewingActiveSeries
    ) {
      return { ok: false, retriable: false };
    }

    if (!isOnline) {
      void logBugEvent('reading-generation', 'continue-generation-blocked-offline', {
        devotionalId: currentDevotional.id,
      });
      if (withHaptics) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      }
      setIsWaitingForConnection(true);
      return { ok: false, retriable: true };
    }

    // If initial full-series generation is still running, don't start a duplicate continuation job.
    if (isFullGenerationActive(currentDevotional.id)) {
      void logBugEvent('reading-generation', 'continue-generation-skipped-full-job-active', {
        devotionalId: currentDevotional.id,
      });
      return { ok: false, retriable: true };
    }

    // Progressive/canonical devotionals must never use the legacy direct
    // /api/generate/devotional continuation path. Missing days are recovered
    // by sync pull or queued through /api/jobs/generate-day instead.
    if (!shouldUseLegacyDirectContinuation(currentDevotional)) {
      void logBugEvent('reading-generation', 'legacy-continuation-skipped-canonical', {
        devotionalId: currentDevotional.id,
        generationMode: currentDevotional.generationMode,
        hasSeriesArc: Boolean(currentDevotional.seriesArc),
        hasProgressiveMemory: Boolean(currentDevotional.progressiveMemory),
        hasSeriesStartDate: Boolean(currentDevotional.seriesStartDate),
      });
      return { ok: false, retriable: false };
    }

    const session = captureSyncSession();
    setIsGeneratingMore(true);

    if (withHaptics) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }

    try {
      const targetTotalDays = currentDevotional.generationMode === 'progressive'
        ? getServerOwnedSeriesTotalDays(currentDevotional)
        : Math.max(...[currentDevotional.totalDays, user.devotionalLength]);
      const fixedDevotional = { ...currentDevotional, totalDays: targetTotalDays };
      const allDays = await continueGeneratingDays(
        fixedDevotional,
        {
          spiritualSeeking: user.spiritualSeeking ?? '',
          readingDuration: user.readingDuration,
          bibleTranslation: user.bibleTranslation ?? 'BSB',
        },
        (day) => {
          if (!isSyncSessionCurrent(session)) return;
          const current = useUnfoldStore.getState().devotionals.find((d) => d.id === currentDevotional.id);
          if (current) {
            const updated = [...current.days];
            if (!updated.some((d) => d.dayNumber === day.dayNumber)) {
              updated.push(day);
              updateDevotionalDays(currentDevotional.id, updated);
            }
          }
        },
        session,
      );

      if (!isSyncSessionCurrent(session)) {
        return { ok: false, retriable: false };
      }

      updateDevotionalDays(currentDevotional.id, allDays, currentDevotional.title);

      void logBugEvent('reading-generation', 'continue-generation-success', {
        devotionalId: currentDevotional.id,
        beforeDays: currentDevotional.days.length,
        afterDays: allDays.length,
      });

      if (withHaptics) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }

      if (navigateToNextDay) {
        const nextDay = currentDevotional.days.length + 1;
        if (allDays.some((d) => d.dayNumber === nextDay)) {
          setViewingDay(nextDay);
        }
      }

      return { ok: true, retriable: false };
    } catch (err) {
      if (err instanceof SyncSessionInvalidatedError || !isSyncSessionCurrent(session)) {
        return { ok: false, retriable: false };
      }
      const message = err instanceof Error ? err.message : String(err);
      const retriable = isTransientGenerationError(message);
      logger.error('[Reading] Generate more failed:', message);
      void logBugError('reading-generation', err, {
        devotionalId: currentDevotional.id,
        retriable,
      });
      if (withHaptics) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
      return { ok: false, retriable };
    } finally {
      if (isSyncSessionCurrent(session)) {
        setIsGeneratingMore(false);
      }
    }
  }, [user, currentDevotional, isGeneratingMore, isOnline, updateDevotionalDays, params.readOnly, isViewingActiveSeries]);

  // Manual CTA from completion screen
  const handleGenerateMore = useCallback(async () => {
    await generateRemainingDays({ navigateToNextDay: true, withHaptics: true });
  }, [generateRemainingDays]);

  // Stable primitives for the auto-generate effect — avoids re-triggering on
  // Zustand object reference changes when sync updates create new state objects.
  const devoId = currentDevotional?.id;
  const devoTotalDays = currentDevotional?.totalDays ?? 0;
  const devoDaysCount = currentDevotional?.days?.length ?? 0;

  // Auto-continue generation in the background when Day 1 is ready but remaining days are missing.
  // Includes capped retry with backoff for transient network/service failures.
  useEffect(() => {
    if (
      !user ||
      !devoId ||
      !isPremium ||
      isGeneratingMore ||
      params.readOnly === '1' ||
      !isViewingActiveSeries
    ) {
      return;
    }

    const devotionalId = devoId;
    const expectedTotalDays = currentDevotional?.generationMode === 'progressive'
      ? getServerOwnedSeriesTotalDays(currentDevotional)
      : Math.max(...[devoTotalDays, user.devotionalLength]);
    const needsMoreDays = devoDaysCount < expectedTotalDays;

    if (!needsMoreDays) {
      autoRetryAttemptsRef.current[devotionalId] = 0;
      setAutoRetryAttempt(0);
      setAutoRetryNextAt(null);
      setAutoRetrySecondsLeft(null);
      setIsWaitingForConnection(false);
      if (autoRetryTimersRef.current[devotionalId]) {
        clearTimeout(autoRetryTimersRef.current[devotionalId]);
        delete autoRetryTimersRef.current[devotionalId];
      }
      return;
    }

    if (!isOnline) {
      void logBugEvent('reading-generation', 'auto-retry-paused-offline', {
        devotionalId,
        availableDays: devoDaysCount,
        expectedTotalDays,
      });
      setIsWaitingForConnection(true);
      setAutoRetryNextAt(null);
      setAutoRetrySecondsLeft(null);
      return;
    }

    setIsWaitingForConnection(false);

    const lastKickoffDayCount = autoBackgroundKickoffRef.current[devotionalId];
    if (lastKickoffDayCount === devoDaysCount) return;

    autoBackgroundKickoffRef.current[devotionalId] = devoDaysCount;

    void (async () => {
      const result = await generateRemainingDays({ navigateToNextDay: false, withHaptics: false });

      if (result.ok) {
        autoRetryAttemptsRef.current[devotionalId] = 0;
        setAutoRetryAttempt(0);
        setAutoRetryNextAt(null);
        setAutoRetrySecondsLeft(null);
        setIsWaitingForConnection(false);
        return;
      }

      if (!isOnline) {
        delete autoBackgroundKickoffRef.current[devotionalId];
        setIsWaitingForConnection(true);
        setAutoRetryNextAt(null);
        setAutoRetrySecondsLeft(null);
        return;
      }

      if (!result.retriable) {
        // Keep the ref so the guard prevents re-entry on next effect cycle
        setAutoRetryNextAt(null);
        setAutoRetrySecondsLeft(null);
        return;
      }

      // Allow re-attempts for retriable errors only
      delete autoBackgroundKickoffRef.current[devotionalId];

      const attempts = (autoRetryAttemptsRef.current[devotionalId] ?? 0) + 1;
      autoRetryAttemptsRef.current[devotionalId] = attempts;

      if (attempts > AUTO_RETRY_MAX_ATTEMPTS) {
        void logBugEvent('reading-generation', 'auto-retry-cap-reached', {
          devotionalId,
          attempts,
          maxAttempts: AUTO_RETRY_MAX_ATTEMPTS,
        }, 'warn');
        setAutoRetryNextAt(null);
        setAutoRetrySecondsLeft(null);
        return;
      }

      const delayMs = Math.min(AUTO_RETRY_BASE_DELAY_MS * attempts, 60000);
      void logBugEvent('reading-generation', 'auto-retry-scheduled', {
        devotionalId,
        attempt: attempts,
        maxAttempts: AUTO_RETRY_MAX_ATTEMPTS,
        delayMs,
      });

      setAutoRetryAttempt(attempts);
      setAutoRetryNextAt(Date.now() + delayMs);
      setAutoRetrySecondsLeft(Math.ceil(delayMs / 1000));

      if (autoRetryTimersRef.current[devotionalId]) {
        clearTimeout(autoRetryTimersRef.current[devotionalId]);
      }

      autoRetryTimersRef.current[devotionalId] = setTimeout(() => {
        setAutoRetryNextAt(null);
        setAutoRetrySecondsLeft(null);
        setAutoRetryTick((tick) => tick + 1);
      }, delayMs);
    })();
  }, [user, devoId, devoTotalDays, devoDaysCount, isPremium, isGeneratingMore, generateRemainingDays, autoRetryTick, isOnline, params.readOnly, isViewingActiveSeries]);

  useEffect(() => {
    if (!checkCooldown) return;
    const timer = setTimeout(() => setCheckCooldown(null), Math.max(0, checkCooldown.until - Date.now()));
    return () => clearTimeout(timer);
  }, [checkCooldown]);

  const recoverSyncedDay = useCallback(async (source: 'auto' | 'manual' = 'manual'): Promise<SyncCheckOutcome> => {
    if (readBudgetBlocked) return 'rate-limited';
    if (!currentDevotional || currentDayData || isCheckingForSyncedDay) return 'skipped';

    const attemptKey = `${currentDevotional.id}:${viewingDay}`;
    const isProgressiveDay = isCanonicalProgressiveDevotional(currentDevotional);
    if (source === 'auto' && syncRecoveryAttemptRef.current[attemptKey]) {
      if (isProgressiveDay) setDailySyncRecoveryKey(attemptKey);
      return 'skipped';
    }
    if (source === 'auto') {
      syncRecoveryAttemptRef.current[attemptKey] = true;
    }

    setIsCheckingForSyncedDay(true);
    if (source === 'manual') {
      setRetryError(null);
      setHasAttemptedSyncCheck(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }

    const session = captureSyncSession();
    const isRecoveryCurrent = () => readingMountedRef.current && isSyncSessionCurrent(session);

    try {
      // A day we expected is missing locally: the cursor cannot be trusted
      // to have covered it, so distrust it and pull the whole devotional.
      const pulled = await pullDevotionalContent(currentDevotional.id, { forceFull: true });
      if (!isRecoveryCurrent()) {
        return 'skipped';
      }
      const isReadOnlyRecovery = isProgressiveDay
        && hasDailyGenerationReadOnlyVerdict(session, currentDevotional.id);
      const targetDay = isReadOnlyRecovery
        ? findExactPulledReading(currentDevotional.id, viewingDay, pulled, currentDevotional)
        : pulled.days.find((day) => day.dayNumber === viewingDay);
      if (isReadOnlyRecovery) {
        // This is a handoff to reading options, not consent to switch series.
        // The reader can recover its exact saved day without applying a full
        // selection/lifecycle update or advancing the full-pull cursor.
        if (targetDay) updateDevotionalDays(currentDevotional.id, [targetDay]);
      } else {
        applyPulledDevotionalContent({
          devotionalId: currentDevotional.id,
          pulled,
          updateDevotionalDays,
          updateDevotionals: updateSyncedDevotionals,
        });
        commitDevotionalPullCursor(pulled);
      }
      if (targetDay) {
        void logBugEvent('reading-sync-recovery', 'recovered-missing-day-from-sync-pull', {
          devotionalId: currentDevotional.id,
          viewingDay,
          pulledDays: pulled.days.length,
          source,
        });
        if (source === 'manual') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
        return 'found';
      }

      if (!isRecoveryCurrent()) {
        return 'skipped';
      }
      setConfirmedMissingDayKey(attemptKey);
      if (source === 'manual' && !isProgressiveDay) {
        setRetryError('This reading is still being prepared. Try again in a moment, or prepare the next reading below.');
      }
      return 'missing';
    } catch (err) {
      if (err instanceof SyncSessionInvalidatedError || !isRecoveryCurrent()) {
        return 'skipped';
      }
      if (err instanceof SyncPullRateLimitedError) {
        // The per-user read budget is spent. Wait out its window instead of
        // reporting backpressure to Sentry as an error.
        void logBugEvent('reading-sync-recovery', 'sync-pull-rate-limited', {
          viewingDay,
          source,
          retryAfterSeconds: err.retryAfterSeconds,
        }, 'warn');
        if (source === 'manual') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        }
        return 'rate-limited';
      }
      void logBugError('reading-sync-recovery', err, {
        devotionalId: currentDevotional.id,
        viewingDay,
        source,
      });
      if (source === 'manual') {
        setRetryError('Could not refresh this reading. Please try again.');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
      return 'failed';
    } finally {
      if (readingMountedRef.current && isSyncSessionCurrent(session)) {
        if (isProgressiveDay) setDailySyncRecoveryKey(attemptKey);
        setIsCheckingForSyncedDay(false);
      }
    }
  }, [currentDevotional, currentDayData, isCheckingForSyncedDay, readBudgetBlocked, updateDevotionalDays, viewingDay]);

  useEffect(() => {
    if (!currentDevotional || currentDayData || isCheckingForSyncedDay || !isReadingFocused || readBudgetBlocked) return;
    void recoverSyncedDay('auto');
  }, [currentDevotional, currentDayData, isCheckingForSyncedDay, isReadingFocused, readBudgetBlocked, recoverSyncedDay]);

  // Canonical progressive days use the same authoritative job recovery as
  // Today. Legacy batch series keep the direct continuation path above.
  const seriesTitle = currentDevotional?.title;
  const applyWatchedDay = useCallback((devotionalId: string, day: DevotionalDay) => {
    updateDevotionalDays(devotionalId, [day], seriesTitle);
    void logBugEvent('reading-sync-recovery', 'recovered-missing-day-while-watching', {
      devotionalId,
      viewingDay: day.dayNumber,
    });
  }, [updateDevotionalDays, seriesTitle]);
  // Re-asked when the local day turns, so a missing day left open overnight
  // is watched once it is due without a store write.
  const shouldWatchViewingDay = useMemo(
    () => shouldWatchForGeneratedDay(currentDevotional, viewingDay, calendarNow),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- calendarDayKey stands in for calendarNow
    [currentDevotional, viewingDay, calendarDayKey],
  );
  const dailyRecoveryKey = currentDevotional ? `${currentDevotional.id}:${viewingDay}` : null;
  const dailyGeneration = useGeneratedDayWatch({
    devotionalId: currentDevotional?.id,
    dayNumber: viewingDay,
    // The job lookup spends the same read budget as the pull, so it waits out a rate limit.
    enabled: shouldWatchViewingDay
      && isReadingFocused
      && dailySyncRecoveryKey === dailyRecoveryKey
      && !readBudgetBlocked,
    canMutate: premiumPolicy === 'granted'
      && params.readOnly !== '1'
      && currentDevotional?.id === currentDevotionalId
      && shouldWatchViewingDay,
    onDay: applyWatchedDay,
  });

  useEffect(() => {
    const verdict = dailyGeneration.state;
    setDiscoveredAbsentKey((previous) => nextConfirmedAbsentKey(
      previous, dailyRecoveryKey,
      verdict.status === 'blocked' && verdict.reason === 'series-read-only' && verdict.discovered
        ? { status: 'idle', discovered: true } : verdict,
    ));
  }, [dailyGeneration.state, dailyRecoveryKey]);

  const pausedRecoveryContext: PausedSeriesRecoveryContext = {
    devotional: currentDevotional,
    currentDevotionalId,
    dayNumber: viewingDay,
    confirmedMissingDayKey,
    discoveredAbsentKey,
    generationState: dailyGeneration.state.status === 'blocked'
      && dailyGeneration.state.reason === 'series-read-only' && dailyGeneration.state.discovered
      ? { status: 'idle', discovered: true } : dailyGeneration.state,
    isCheckingForSyncedDay,
    isFocused: isReadingFocused,
    isOnline,
    readBudgetBlocked,
  };
  pausedRecoveryContextRef.current = pausedRecoveryContext;
  const continuationDay = getPausedSeriesContinuationDay(pausedRecoveryContext, calendarNow);

  useLayoutEffect(() => () => {
    if (activeReadingLookupRef.current) cancelActiveReadingLookup();
  }, [effectiveDevotionalId, viewingDay, params.dayRequest, currentDevotionalId, isReadingFocused, isOnline, readBudgetBlocked, cancelActiveReadingLookup]);

  // Both actions own the same selection. Guard at tap time as well as in
  // render: the other handler can still fire before disabled reaches native.
  const seriesActionInFlight = () => Boolean(
    activeReadingLookupRef.current || continuationDialogRef.current || continuationPendingRef.current,
  );

  const openVerifiedActiveReading = async () => {
    if (!dailyRecoveryKey || !effectiveDevotionalId || seriesActionInFlight() || !isOnline || readBudgetBlocked) return;
    const sourceId = effectiveDevotionalId;
    const key = dailyRecoveryKey;
    const activeAtTap = useUnfoldStore.getState().currentDevotionalId;
    const session = captureSyncSession();
    const request = new AbortController();
    const stillHere = () => {
      const latest = pausedRecoveryContextRef.current;
      const currentSource = useUnfoldStore.getState().devotionals.find((series) => series.id === sourceId);
      return activeReadingLookupRef.current === request && readingMountedRef.current && !request.signal.aborted && isSyncSessionCurrent(session)
        && latest?.isFocused && latest.isOnline && !latest.readBudgetBlocked
        && latest.devotional?.id === sourceId && latest.dayNumber === viewingDay
        && selectRenderableDevotionalDay(currentSource, viewingDay).status !== 'ready';
    };
    activeReadingLookupRef.current = request;
    setActiveReadingLookup({ key });
    const applyOnlyReading = (id: string, pulled: Awaited<ReturnType<typeof pullDevotionalContent>>) => {
      applyPulledDevotionalContent({
        devotionalId: id, pulled, updateDevotionalDays,
        updateDevotionals: (update) => useUnfoldStore.setState((state) => ({
          // Passing no current series prevents applying unrelated sibling lifecycle changes.
          devotionals: update(state.devotionals),
        })),
      });
      commitDevotionalPullCursor(pulled);
    };
    const options = { forceFull: true, includeActiveAlternative: true, timeoutMs: 8_000, signal: request.signal };
    try {
      const source = await pullDevotionalContent(sourceId, options);
      if (!stillHere() || useUnfoldStore.getState().currentDevotionalId !== activeAtTap) return;
      const heldSource = useUnfoldStore.getState().devotionals.find((series) => series.id === sourceId);
      const exact = findExactPulledReading(sourceId, viewingDay, source, heldSource);
      if (exact) {
        // Recover just the requested day; do not advance the full-pull cursor.
        updateDevotionalDays(sourceId, [exact]);
        return;
      }
      const pulled = source.activeAlternative;
      const target = pulled?.devotional;
      if (!pulled || !target || target.id === sourceId) {
        // A different device may have resumed the original series after the
        // refusal. A fresh matching clock can clear the refusal without this
        // button preparing content or switching the local selection.
        const accepted = source.devotional;
        const held = useUnfoldStore.getState().devotionals;
        const noPendingLifecycle = !peekSyncOutbox().some((change) =>
          change.table === 'devotionals' && (change.deleted || Boolean(change.data.archivedStateAt)));
        if (activeAtTap === sourceId && heldSource && accepted?.id === sourceId
          && accepted.archivedAt === null && !heldSource.archivedAt && noPendingLifecycle
          && (heldSource.archivedStateAt ?? '') <= (accepted.archivedStateAt ?? '')
          && canPulledSeriesTakeEmptyToday(sourceId, held.map((series) => series.id === sourceId
            ? { ...series, createdAt: accepted.createdAt ?? series.createdAt, archivedStateAt: accepted.archivedStateAt }
            : series), source.canonicalSeries)
          && acknowledgeVerifiedDailyGenerationResume(session, sourceId, source)) {
          router.navigate('/(tabs)/(today)');
          return;
        }
        throw new Error('No verified active reading');
      }
      const day = findPulledActiveReading(target.id, pulled, useUnfoldStore.getState().devotionals);
      if (day === null) throw new Error('Active reading not ready');
      applyOnlyReading(target.id, pulled);
      // This explicit tap aligns local Today with the proved server target.
      // Do not archive the source, write progress, or start any generation here.
      setCurrentDevotional(target.id);
      if (useUnfoldStore.getState().currentDevotionalId !== target.id) throw new Error('Active selection refused');
      acknowledgeDailyGenerationResume(session, target.id);
      router.setParams({ devotionalId: target.id, dayNumber: String(day), readOnly: '' });
      setViewingDay(day);
    } catch {
      if (stillHere()) {
        setActiveReadingLookup({ key, error: 'Couldn’t open the active reading. Try again, or go back.' });
        setCheckCooldown(syncCheckCooldown(Date.now()));
      }
    } finally {
      if (activeReadingLookupRef.current === request) {
        activeReadingLookupRef.current = null;
        if (readingMountedRef.current) setActiveReadingLookup((state) => state?.key === key && !state.error ? null : state);
      }
    }
  };

  const handleContinueSeries = () => {
    if (!currentDevotional || continuationDay === null || seriesActionInFlight()) return;
    const devotionalId = currentDevotional.id;
    const activeId = currentDevotionalId;
    const session = captureSyncSession();
    const activeTitle = devotionals.find((series) => series.id === activeId)?.title;
    const confirmation = pausedRecoveryContext;
    continuationDialogRef.current = confirmation;
    setContinuationPhase('confirming');
    const closeConfirmation = () => {
      if (continuationDialogRef.current !== confirmation) return;
      continuationDialogRef.current = null;
      if (readingMountedRef.current) setContinuationPhase(null);
    };

    Alert.alert(
      'Continue this series?',
      activeTitle
        ? `“${currentDevotional.title}” will become your active series and “${activeTitle}” will be paused. Your progress in both series will be kept.`
        : `Continue “${currentDevotional.title}” from Day ${continuationDay}? Your saved progress will be kept.`,
      [
        { text: 'Cancel', style: 'cancel', onPress: closeConfirmation },
        { text: 'Continue this series', onPress: () => {
          if (continuationDialogRef.current !== confirmation) return;
          closeConfirmation();
          const isViewCurrent = () => {
            const context = pausedRecoveryContextRef.current;
            return readingMountedRef.current && isSyncSessionCurrent(session) && !!context?.isFocused
              && effectiveDevotionalIdRef.current === devotionalId && context.devotional?.id === devotionalId
              && context.dayNumber === viewingDay
              && (context.currentDevotionalId === devotionalId || selectRenderableDevotionalDay(context.devotional, viewingDay).status !== 'ready');
          };
          if (!isViewCurrent() || useUnfoldStore.getState().currentDevotionalId !== activeId
            || getPausedSeriesContinuationDay(pausedRecoveryContextRef.current!) !== continuationDay) return;
          const pending = createPausedSeriesResume({ devotionalId, expectedActiveId: activeId, session, isViewCurrent });
          continuationPendingRef.current = pending;
          setContinuationPhase('resuming');
          setContinuationError(null);
          void (async () => {
            try {
              await pending.run();
              if (continuationPendingRef.current !== pending || !isViewCurrent()) return;
              // Only activation enables the existing watcher. It retains ownership
              // of entitlement, job discovery, submission and stale delivery guards.
              router.setParams({ devotionalId, dayNumber: String(continuationDay), readOnly: '' });
              setViewingDay(continuationDay);
            } catch {
              if (continuationPendingRef.current === pending && isViewCurrent()) {
                setContinuationError('This series could not be continued yet. Please check your connection and try again.');
              }
            } finally {
              if (continuationPendingRef.current === pending) {
                continuationPendingRef.current = null;
                if (readingMountedRef.current) setContinuationPhase(null);
              }
            }
          })();
        } },
      ],
      { cancelable: true, onDismiss: closeConfirmation },
    );
  };

  useEffect(() => {
    const devotionalId = effectiveDevotionalId;
    if (!devotionalId || currentDevotional || readBudgetBlocked) return;
    if (missingDevotionalHydrationAttemptRef.current[devotionalId]) return;

    missingDevotionalHydrationAttemptRef.current[devotionalId] = true;
    missingDevotionalHydrationOwnerRef.current = devotionalId;
    setIsHydratingMissingDevotional(true);

    void (async () => {
      try {
        const session = captureSyncSession();
        const pulled = await pullDevotionalContent(devotionalId);
        if (!readingMountedRef.current || !isSyncSessionCurrent(session)) return;

        applyPulledDevotionalContent({
          devotionalId,
          pulled,
          updateDevotionalDays,
          updateDevotionals: updateSyncedDevotionals,
        });
        commitDevotionalPullCursor(pulled);
        if (missingDevotionalHydrationOwnerRef.current === devotionalId
          && effectiveDevotionalIdRef.current === devotionalId
          && params.readOnly !== '1' && !useUnfoldStore.getState().currentDevotionalId
          && canPulledSeriesTakeEmptyToday(devotionalId, useUnfoldStore.getState().devotionals, pulled.canonicalSeries)) {
          setCurrentDevotional(devotionalId);
        }

        void logBugEvent('reading-sync-recovery', 'hydrated-missing-devotional-from-sync-pull', {
          devotionalId,
          pulledDays: pulled.days.length,
          hasDevotionalMetadata: Boolean(pulled.devotional),
        });
      } catch (err) {
        if (err instanceof SyncPullRateLimitedError) {
          delete missingDevotionalHydrationAttemptRef.current[devotionalId];
          void logBugEvent('reading-sync-recovery', 'sync-pull-rate-limited', {
            phase: 'missing-devotional-hydration',
            retryAfterSeconds: err.retryAfterSeconds,
          }, 'warn');
        } else {
          missingDevotionalPullFailedRef.current[devotionalId] = true;
          void logBugError('reading-sync-recovery', err, {
            phase: 'missing-devotional-hydration',
            devotionalId,
          });
        }
      } finally {
        if (readingMountedRef.current && missingDevotionalHydrationOwnerRef.current === devotionalId) {
          missingDevotionalHydrationOwnerRef.current = null;
          setIsHydratingMissingDevotional(false);
        }
      }
    })();
  }, [effectiveDevotionalId, currentDevotional, params.readOnly, readBudgetBlocked, setCurrentDevotional, updateDevotionalDays, missingDevotionalRetryKey]);

  const retryMissingDevotionalPull = useCallback((devotionalId: string) => {
    delete missingDevotionalHydrationAttemptRef.current[devotionalId];
    delete missingDevotionalPullFailedRef.current[devotionalId];
    setMissingDevotionalRetryKey((key) => key + 1);
  }, []);

  // Coming back to the reader asks again after a failed pull. This runs on a
  // focus change only: a retry while the screen stays open would repeat a
  // failing pull in a loop.
  useEffect(() => {
    if (!isReadingFocused) return;
    const devotionalId = effectiveDevotionalIdRef.current;
    if (devotionalId && missingDevotionalPullFailedRef.current[devotionalId]) {
      retryMissingDevotionalPull(devotionalId);
    }
  }, [isReadingFocused, retryMissingDevotionalPull]);

  const fallbackBottomPadding = Math.max(insets.bottom + 96, 112);

  useEffect(() => {
    if (!params.bookOpening || !isReadingFocused) return;
    const openingId = params.bookOpening;
    const previous = useUIState.getState();
    previous.setTabBarHidden(true, 'instant');
    return () => {
      clearBookOpening(openingId);
      useUIState.getState().setTabBarHidden(previous.tabBarHidden, previous.tabBarHideMode);
    };
  }, [isReadingFocused, params.bookOpening]);

  const captureBookReader = useCallback((openingId: string | undefined) => {
    markBookReaderReadyWithSnapshot(openingId, readerRootRef);
  }, []);

  const handleBookContentReady = useCallback((generation: number) => {
    if (isReadingFocused && generation === layoutGenerationRef.current) captureBookReader(params.bookOpening);
  }, [captureBookReader, isReadingFocused, params.bookOpening]);

  useEffect(() => {
    if (!params.bookOpening || currentDayData || !isReadingFocused) return;
    const frame = requestAnimationFrame(() => captureBookReader(params.bookOpening));
    return () => cancelAnimationFrame(frame);
  }, [captureBookReader, params.bookOpening, currentDayData, isReadingFocused]);

  // Early returns after all hooks
  if (!currentDevotional) {
    const shouldShowMissingSeriesRecovery = Boolean(
      effectiveDevotionalId &&
        (isHydratingMissingDevotional || !missingDevotionalHydrationAttemptRef.current[effectiveDevotionalId]),
    );
    // While the series is hydrating, show a serif-toned reader skeleton instead
    // of a bare spinner so the screen reads as "your reading is arriving" rather
    // than an empty/crashed state. After hydration finishes empty, say what
    // happened and how to leave. After a failed pull, offer Try again.
    const missingDevotionalPullFailed = Boolean(
      effectiveDevotionalId && missingDevotionalPullFailedRef.current[effectiveDevotionalId],
    );
    if (shouldShowMissingSeriesRecovery) {
      return (
        <View style={{ flex: 1, backgroundColor: colors.background }}>
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom', 'left', 'right']}>
            <ReaderLoadingSkeleton colors={colors} />
          </SafeAreaView>
        </View>
      );
    }
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom', 'left', 'right']}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing['4'], paddingVertical: Spacing['3'] }}>
            <PressScale
              activeOpacity={PressOpacity.default}
              onPress={handleReaderBack}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              accessibilityHint="Closes this reading"
              style={{ padding: Spacing['2'] }}
            >
              <CaretLeftIcon size={IconSize['2xl']} color={colors.textMuted} weight="light" />
            </PressScale>
          </View>
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: Spacing[9] }}>
            <Text
              accessibilityRole="header"
              style={{
                fontFamily: FontFamily.display,
                fontSize: FontSize['2xl'],
                letterSpacing: Tracking.snug,
                color: colors.text,
                textAlign: 'center',
                marginBottom: Spacing['3.5'],
              }}
            >
              {missingDevotionalPullFailed ? 'This series couldn’t load.' : 'This series isn’t on the device.'}
            </Text>
            {missingDevotionalPullFailed && effectiveDevotionalId ? (
              <>
                <Text
                  style={{
                    fontFamily: FontFamily.ui,
                    fontSize: FontSize.subhead,
                    color: colors.textMuted,
                    textAlign: 'center',
                    marginBottom: Spacing[6],
                  }}
                >
                  Check your connection and try again.
                </Text>
                <TouchableOpacity
                  activeOpacity={PressOpacity.default}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    retryMissingDevotionalPull(effectiveDevotionalId);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Try again"
                  accessibilityHint="Checks for this series again"
                  style={{
                    backgroundColor: retryCtaButtonBg,
                    paddingVertical: Spacing[5],
                    paddingHorizontal: Spacing['7'],
                    borderRadius: Radius.card,
                    borderWidth: 1,
                    borderColor: retryCtaButtonBorder,
                    alignItems: 'center',
                    justifyContent: 'center',
                    minWidth: 200,
                    marginBottom: Spacing['3'],
                  }}
                >
                  <Text
                    style={{
                      fontFamily: FontFamily.uiSemiBold,
                      fontSize: FontSize.subhead,
                      color: btnText,
                    }}
                  >
                    Try again
                  </Text>
                </TouchableOpacity>
              </>
            ) : null}
            <TouchableOpacity
              activeOpacity={PressOpacity.default}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.navigate('/(tabs)/(today)');
              }}
              accessibilityRole="button"
              accessibilityLabel="Go to Today"
              accessibilityHint="Returns to the Today tab"
              style={{
                backgroundColor: retryCtaButtonBg,
                paddingVertical: Spacing[5],
                paddingHorizontal: Spacing['7'],
                borderRadius: Radius.card,
                borderWidth: 1,
                borderColor: retryCtaButtonBorder,
                alignItems: 'center',
                justifyContent: 'center',
                minWidth: 200,
              }}
            >
              <Text
                style={{
                  fontFamily: FontFamily.uiSemiBold,
                  fontSize: FontSize.subhead,
                  color: btnText,
                }}
              >
                Go to Today
              </Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  if (!currentDayData) {
    // Day hasn't been generated yet. Count only days that this screen can
    // actually render (same predicate as `renderableDay` above) rather than
    // raw stored records, so the copy and the "Go back" target stay truthful.
    const { readyDayCount: daysReady, fallbackDayNumber } = summarizeRenderableDevotionalDays(
      currentDevotional,
      viewingDay,
    );
    const usesDailyRecovery = isCanonicalProgressiveDevotional(currentDevotional);
    const dailyState = dailyGeneration.state;
    const needsActiveLookup = dailyState.status === 'blocked' && dailyState.reason === 'series-read-only';
    // Only the current series gets new days. Once a full pull confirms this
    // day of a paused series is not on the server, another check cannot produce
    // it. A job that was already running when the series was left still shows.
    const isPausedSeriesDay = usesDailyRecovery
      && !needsActiveLookup
      && !isViewingActiveSeries
      && confirmedMissingDayKey === dailyRecoveryKey
      && discoveredAbsentKey === dailyRecoveryKey
      && !isCheckingForSyncedDay
      && dailyState.status !== 'running'
      && dailyState.status !== 'slow';
    const notice = isPausedSeriesDay
      ? getPausedSeriesDayNotice(viewingDay, getPausedSeriesMissingDayKind(currentDevotional, viewingDay))
      : getDailyGenerationNotice(dailyState, viewingDay);
    const isDailyChecking = usesDailyRecovery
      && !isPausedSeriesDay
      && (dailyState.status === 'checking' || isCheckingForSyncedDay);
    const isDailyRunning = usesDailyRecovery && (dailyState.status === 'running' || dailyState.status === 'slow');
    const canRetryDailyJob = usesDailyRecovery
      && dailyState.status === 'failed'
      && dailyState.canRetry
      && dailyState.failureKind === 'job';
    const activeLookup = activeReadingLookup?.key === dailyRecoveryKey ? activeReadingLookup : null;
    const isOpeningActiveReading = Boolean(activeLookup && !activeLookup.error);
    const isContinuationDisabled = continuationPhase !== null || isOpeningActiveReading;
    const isCheckBusy = (usesDailyRecovery ? isDailyChecking : isCheckingForSyncedDay)
      || (needsActiveLookup && isOpeningActiveReading);
    // Each check is a full pull plus a job lookup against the per-user read
    // budget, so the button rests between checks instead of taking every tap.
    const isCheckResting = checkCooldown !== null && !canRetryDailyJob && (!needsActiveLookup || Boolean(activeLookup?.error));
    const isPrimaryActionDisabled = !isPausedSeriesDay && (isCheckBusy || isCheckResting || readBudgetBlocked
      || (needsActiveLookup && (!isOnline || continuationPhase !== null)));
    const primaryActionLabel = isPausedSeriesDay
      ? 'Open Today'
      : isCheckBusy
        ? 'Checking...'
        : readBudgetBlocked
          ? 'Try again in a minute'
          : needsActiveLookup
            ? isCheckResting ? 'Try again shortly' : 'Open active reading'
            : canRetryDailyJob
              ? 'Try again'
              : isCheckResting
                ? 'Checked just now'
                : `Check for Day ${viewingDay}`;
    const dailyHeadline = notice
      ? notice.title
      : dailyState.status === 'failed'
        ? dailyState.failureKind === 'job'
          ? 'We couldn’t prepare this reading'
          : 'We couldn’t match this reading'
        : dailyState.status === 'slow'
          ? `Still preparing Day ${viewingDay}`
          : dailyState.status === 'running'
            ? `Preparing Day ${viewingDay}`
            : dailyState.status === 'checking'
              ? `Looking for Day ${viewingDay}...`
              : 'Reading not ready yet';
    const dailyBody = notice
      ? continuationDay !== null
        ? `Make this your active series to continue from Day ${viewingDay}, or open Today to read your active series.`
        : needsActiveLookup ? 'This reading can’t be prepared in this series. Open your active reading to keep going.' : notice.body
      : dailyState.status === 'failed'
        ? dailyState.failureKind === 'job'
          ? canRetryDailyJob
            ? 'Your series is safe. Try this reading again when you’re ready.'
            : 'Your series is safe. Check again for the latest reading status.'
          : 'Check again so we can find the right reading for your series.'
        : dailyState.status === 'slow'
          ? 'This is taking longer than usual. You can leave and come back later.'
          : dailyState.status === 'running'
            ? 'We’ll keep working in the background. This reading will appear automatically.'
            : `Day ${viewingDay} isn’t ready yet.\n${daysReady} day${daysReady !== 1 ? 's' : ''} ready so far.`;

    const handleRetryGeneration = async () => {
      try {
        if (!user || isRetrying || isCheckingForSyncedDay) return;
        if (!isOnline) {
          void logBugEvent('reading-generation', 'manual-retry-blocked-offline', {
            viewingDay,
          }, 'warn');
          setRetryError('You appear to be offline. Reconnect and try again.');
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          return;
        }

        const session = captureSyncSession();
        const outcome = await recoverSyncedDay('manual');
        if (!isSyncSessionCurrent(session)) return;
        if (outcome === 'found' || outcome === 'rate-limited') return;

        void logBugEvent('reading-generation', 'manual-retry-started', {
          viewingDay,
        });

        setIsRetrying(true);
        setRetryError(null);
        setIsWaitingForConnection(false);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

        try {
          const targetTotalDays = Math.max(currentDevotional.totalDays, user.devotionalLength, viewingDay);
          const fixedDevotional = { ...currentDevotional, totalDays: targetTotalDays };
          const allDays = await continueGeneratingDays(
            fixedDevotional,
            {
              spiritualSeeking: user.spiritualSeeking ?? '',
              readingDuration: user.readingDuration,
              bibleTranslation: user.bibleTranslation ?? 'BSB',
            },
            (day) => {
              if (!isSyncSessionCurrent(session)) return;
              const current = useUnfoldStore.getState().devotionals.find((d) => d.id === currentDevotional.id);
              if (current) {
                const updated = [...current.days];
                if (!updated.some((d) => d.dayNumber === day.dayNumber)) {
                  updated.push(day);
                  updateDevotionalDays(currentDevotional.id, updated);
                }
              }
            },
            session,
          );
          if (!isSyncSessionCurrent(session)) return;
          updateDevotionalDays(currentDevotional.id, allDays, currentDevotional.title);
          void logBugEvent('reading-generation', 'manual-retry-success', {
            viewingDay,
            totalDaysAfterRetry: allDays.length,
          });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          // After generation, the store update triggers re-render automatically
        } catch (err) {
          if (err instanceof SyncSessionInvalidatedError || !isSyncSessionCurrent(session)) return;
          const msg = err instanceof Error ? err.message : 'Something went wrong';
          logger.error('[Reading] Retry generation failed:', msg);
          void logBugError('reading-generation', err, {
            viewingDay,
            phase: 'manual-retry',
          });
          setRetryError(toFriendlyRemainingDaysGenerationError(msg));
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        } finally {
          if (isSyncSessionCurrent(session)) {
            setIsRetrying(false);
          }
        }
      } catch (err) {
        if (err instanceof SyncSessionInvalidatedError) return;
        throw err;
      }
    };

    // Use shared button colors defined at top level

    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom', 'left', 'right']}>
          {/* Back header */}
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing['4'], paddingVertical: Spacing['3'] }}>
            <PressScale activeOpacity={PressOpacity.default}
              onPress={handleReaderBack}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              accessibilityHint="Return to home screen"
              style={{ padding: Spacing['2'] }}
            >
              <CaretLeftIcon size={IconSize['2xl']} color={colors.textMuted} weight="light" />
            </PressScale>
          </View>

          {/* Center content */}
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: Spacing[9], paddingBottom: fallbackBottomPadding * 0.35 }}>
            <Text
              accessibilityRole="header"
              style={{
                fontFamily: FontFamily.display,
                fontSize: FontSize['2xl'],
                letterSpacing: Tracking.snug,
                color: colors.text,
                textAlign: 'center',
                marginBottom: Spacing['3.5'],
              }}
            >
              {usesDailyRecovery
                ? dailyHeadline
                : isRetrying
                  ? 'Preparing...'
                  : isCheckingForSyncedDay
                    ? 'Looking for Day ' + viewingDay + '...'
                    : 'Reading not ready yet'}
            </Text>

            <Text
              style={{
                fontFamily: FontFamily.body,
                fontSize: FontSize.subhead,
                color: colors.textMuted,
                textAlign: 'center',
                lineHeight: Leading[24],
              }}
            >
              {usesDailyRecovery
                ? dailyBody
                : isRetrying
                ? 'Preparing the rest of this series.\nThis may take a moment.'
                : `Day ${viewingDay} isn’t ready yet.\n${daysReady} day${daysReady !== 1 ? 's' : ''} ready so far.`}
            </Text>

            {!usesDailyRecovery && isWaitingForConnection && !isRetrying && (
              <Text
                style={{
                  fontFamily: FontFamily.ui,
                  fontSize: FontSize.xs,
                  color: colors.textMuted,
                  textAlign: 'center',
                  marginTop: Spacing['2.5'],
                }}
              >
                Waiting for connection… we’ll retry automatically when you’re back online.
              </Text>
            )}

            {!usesDailyRecovery && !isWaitingForConnection && autoRetrySecondsLeft !== null && !isRetrying && (
              <Text
                style={{
                  fontFamily: FontFamily.ui,
                  fontSize: FontSize.xs,
                  color: colors.textMuted,
                  textAlign: 'center',
                  marginTop: Spacing['2.5'],
                }}
              >
                Trying again in {autoRetrySecondsLeft}s
              </Text>
            )}

            {(isRetrying || isDailyChecking || isDailyRunning) && (
              <ActivityIndicator
                color={colors.accent}
                size="large"
                style={{ marginTop: Spacing['6'] }}
              />
            )}

            {!usesDailyRecovery && retryError && !isRetrying && (
              <Text
                style={{
                  fontFamily: FontFamily.ui,
                  fontSize: FontSize.footnote,
                  color: colors.error,
                  textAlign: 'center',
                  marginTop: Spacing['3'],
                }}
              >
                {retryError}
              </Text>
            )}
          </View>

          {/* Bottom buttons - reserve space above the absolute tab bar */}
          {!isRetrying && (
            <View style={{ paddingHorizontal: Spacing['7'], paddingBottom: fallbackBottomPadding, gap: Spacing['3'] }}>
              {continuationDay !== null && (
                <TouchableOpacity
                  activeOpacity={PressOpacity.default}
                  onPress={handleContinueSeries}
                  disabled={isContinuationDisabled}
                  accessibilityRole="button"
                  accessibilityLabel="Continue this series"
                  accessibilityHint="Asks to make this your active series, keeping your saved progress"
                  accessibilityState={{ disabled: isContinuationDisabled, busy: isContinuingSeries }}
                  style={{
                    opacity: isContinuationDisabled ? 0.65 : 1,
                    backgroundColor: retryCtaButtonBg,
                    paddingVertical: Spacing['4'],
                    borderRadius: Radius.card,
                    borderWidth: 1,
                    borderColor: retryCtaButtonBorder,
                    alignItems: 'center',
                    minHeight: 44,
                  }}
                >
                  <Text style={{ fontFamily: FontFamily.uiSemiBold, fontSize: FontSize.subhead, color: btnText }}>
                    {isContinuingSeries ? 'Continuing…' : 'Continue this series'}
                  </Text>
                </TouchableOpacity>
              )}
              {needsActiveLookup && activeLookup?.error && (
                <Text accessibilityRole="alert" style={{ fontFamily: FontFamily.ui, color: colors.textMuted, textAlign: 'center' }}>
                  {activeLookup.error}
                </Text>
              )}
              {continuationError && (
                <Text accessibilityRole="alert" style={{ fontFamily: FontFamily.ui, color: colors.textMuted, textAlign: 'center' }}>
                  {continuationError}
                </Text>
              )}
              <TouchableOpacity activeOpacity={PressOpacity.default}
                onPress={async () => {
                  if (isPausedSeriesDay) {
                    cancelContinuation();
                    router.navigate('/(tabs)/(today)');
                    return;
                  }
                  if (needsActiveLookup) {
                    await openVerifiedActiveReading();
                    return;
                  }
                  if (usesDailyRecovery && canRetryDailyJob) {
                    await dailyGeneration.retry();
                    return;
                  }
                  const outcome = await recoverSyncedDay('manual');
                  if (outcome !== 'missing' && outcome !== 'failed') return;
                  if (usesDailyRecovery) await dailyGeneration.checkAgain();
                  setCheckCooldown(syncCheckCooldown(Date.now()));
                }}
                disabled={isPrimaryActionDisabled}
                accessibilityRole="button"
                accessibilityLabel={isPausedSeriesDay ? 'Open Today' : needsActiveLookup ? 'Open active reading' : canRetryDailyJob ? `Try preparing day ${viewingDay} again` : `Check for day ${viewingDay}`}
                accessibilityHint={isPausedSeriesDay ? 'Goes to your reading on Today' : needsActiveLookup ? 'Finds and opens the reading in your active series' : canRetryDailyJob ? 'Retries this failed reading job' : 'Checks the server for the latest devotional day'}
                accessibilityState={{
                  disabled: isPrimaryActionDisabled,
                  busy: isCheckBusy,
                }}
                style={{
                  backgroundColor: retryCtaButtonBg,
                  paddingVertical: Spacing[5],
                  borderRadius: Radius.card,
                  borderWidth: 1,
                  borderColor: retryCtaButtonBorder,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: Spacing['2.5'],
                  opacity: isPrimaryActionDisabled ? 0.65 : 1,
                }}
              >
                {isPausedSeriesDay ? (
                  <HouseIcon size={IconSize.md} color={btnText} weight="light" />
                ) : isCheckBusy ? (
                  <ActivityIndicator color={colors.background} size="small" />
                ) : (
                  <ArrowsClockwiseIcon size={IconSize.md} color={btnText} weight="light" />
                )}
                <Text
                  style={{
                    fontFamily: FontFamily.uiSemiBold,
                    fontSize: FontSize.subhead,
                    color: btnText,
                  }}
                >
                  {primaryActionLabel}
                </Text>
              </TouchableOpacity>

              {/* Generate button - secondary text-style escape hatch, only
                  offered once the primary check above has actually been
                  tried (or failed) so it doesn't compete for attention. */}
              {!usesDailyRecovery && (hasAttemptedSyncCheck || !!retryError) && (
                <TouchableOpacity activeOpacity={PressOpacity.default}
                  onPress={handleRetryGeneration}
                  disabled={isCheckingForSyncedDay || readBudgetBlocked}
                  accessibilityRole="button"
                  accessibilityLabel="Prepare remaining readings"
                  accessibilityHint={`Prepare the remaining ${expectedDays - daysReady} readings in your devotional`}
                  accessibilityState={{ disabled: isCheckingForSyncedDay || readBudgetBlocked }}
                  style={{
                    paddingVertical: Spacing['3'],
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: Spacing[2],
                    opacity: isCheckingForSyncedDay || readBudgetBlocked ? 0.65 : 1,
                  }}
                >
                  <ArrowsClockwiseIcon size={IconSize.sm} color={colors.textMuted} weight="light" />
                  <Text
                    style={{
                      fontFamily: FontFamily.uiMedium,
                      fontSize: FontSize.sm,
                      color: colors.textMuted,
                    }}
                  >
                    Prepare remaining readings
                  </Text>
                </TouchableOpacity>
              )}

              {/* Go back to last renderable day before this one - same solid button style */}
              {fallbackDayNumber !== null && (
                <TouchableOpacity activeOpacity={PressOpacity.default}
                  onPress={() => {
                    cancelContinuation();
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setViewingDay(fallbackDayNumber);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Go back to day ${fallbackDayNumber}`}
                  accessibilityHint="Return to the last available day"
                  style={{
                    backgroundColor: retryCtaButtonBg,
                    paddingVertical: Spacing['4'],
                    borderRadius: Radius.card,
                    borderWidth: 1,
                    borderColor: retryCtaButtonBorder,
                    alignItems: 'center',
                    opacity: 1,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: FontFamily.uiSemiBold,
                      fontSize: FontSize.subhead,
                      color: btnText,
                    }}
                  >
                    Go back to Day {fallbackDayNumber}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </SafeAreaView>
      </View>
    );
  }

  const openOutline = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setShowOutlineSheet(true);
  };
  const openReadingSettings = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setShowReadingSettings(true);
  };

  const openDayMenu = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({
      pathname: resolveStackRoute(hostTab, 'day-menu'),
      params: {
        devotionalId: effectiveDevotionalId ?? '',
        currentDay: viewingDay.toString(),
        ...(params.from ? { from: params.from } : {}),
        ...(params.readOnly ? { readOnly: params.readOnly } : {}),
      },
    });
  };

  // Tappable, opens the day-menu sheet. It sits in the header, or at the top of the page beside the side rail.
  const dayIndicator = (
    <TouchableOpacity
      activeOpacity={PressOpacity.default}
      onPress={openDayMenu}
      accessibilityRole="button"
      accessibilityLabel={`Day ${viewingDay} of ${totalDays}`}
      accessibilityHint="Opens day selector menu"
      style={{ ...(sideRail ? { alignSelf: 'flex-start' as const } : { flex: 1 }), minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing['1.5'], paddingHorizontal: sideRail ? 0 : Spacing[1] }}
    >
      <Text
        numberOfLines={compactReaderHeader ? 1 : 2}
        adjustsFontSizeToFit={compactReaderHeader}
        minimumFontScale={0.75}
        style={{
          flexShrink: 1,
          fontFamily: FontFamily.uiMedium,
          fontSize: FontSize.base,
          color: colors.text,
          textAlign: 'center',
        }}
      >
        Day {viewingDay} of {totalDays}
      </Text>
      <CaretDownIcon size={IconSize.sm} color={colors.textMuted} weight="bold" />
    </TouchableOpacity>
  );

  return (
    <View ref={readerRootRef} collapsable={false} style={{ flex: 1, backgroundColor: colors.background }} testID="devotional-reader-screen">
      <GestureDetector gesture={panGesture}>
        <Animated.View style={[{ flex: 1 }, contentStyle]}>
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'left', 'right']}>
            <FacingPanes
              panes={displayedPanes}
              first={
            <View style={reflectionDeskRaised ? { flex: 1, overflow: 'hidden' } : { flex: 1 }}>
            {/* Header */}
            <View key={adaptiveLayout.fontScale} testID="reader-header" onLayout={handleReaderHeaderLayout} style={[adaptiveFrameStyle(adaptiveLayout.clusterMaxWidth), { backgroundColor: colors.background }]}>
              {sideRail ? null : (
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: readerHeaderStacks ? 'wrap' : 'nowrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingHorizontal: Spacing['4'],
                  paddingVertical: Spacing['2.5'],
                }}
              >
              {/* Left: Back button */}
              <PressScale activeOpacity={PressOpacity.default}
                onPress={handleReaderBack}
                accessibilityRole="button"
                accessibilityLabel="Go back"
                style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
              >
                <CaretLeftIcon size={IconSize['2xl']} color={colors.text} weight="light" />
              </PressScale>

              {dayIndicator}

              {/* Right: Journal + Reading Settings */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: Spacing['0.5'], ...(readerHeaderStacks ? { width: '100%' as const } : {}) }}>
                {isAmbientAudioEnabled() ? <AmbientMusicEntry reserveCountdown={!compactReaderHeader} /> : null}
                {/* Contents / Highlights / Notes for this reading */}
                <PressScale activeOpacity={PressOpacity.default}
                  onPress={openOutline}
                  accessibilityRole="button"
                  accessibilityLabel="Contents and highlights"
                  accessibilityHint="Jump to a section, a highlight, or your reflections for this reading"
                  style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
                >
                  <BookOpenIcon
                    size={IconSize['2xl']}
                    color={colors.text}
                    weight="light"
                  />
                </PressScale>

                {/* Reading Settings (Aa) Button */}
                <PressScale activeOpacity={PressOpacity.default}
                  onPress={openReadingSettings}
                  testID="devotional-reader-settings-button"
                  accessibilityRole="button"
                  accessibilityLabel="Reading settings"
                  accessibilityHint="Adjust font size and reading font"
                  style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
                >
                  <TextAaIcon size={IconSize['2xl']} color={colors.text} weight="light" />
                </PressScale>

                {/* Audio Player Button — hidden until TTS pipeline is production-ready */}
              </View>
            </View>
              )}
            </View>

            {/* Scroll progress bar — animated thin line below header */}
            <ReadingProgressBar progress={scrollProgress} accentColor={colors.accent} />
            {/* Premium nudge banner — audio teaser */}
            {/* Content - scrollable with day-transition fade */}
            <Animated.View
              style={[{ flex: 1 }, scrollContentStyle]}
              accessibilityElementsHidden={reflectionDeskRaised}
              importantForAccessibility={reflectionDeskRaised ? 'no-hide-descendants' : 'auto'}
            >
            {/* The scroll viewport's frame, for the selection bar (neither Reanimated ref can be measured). */}
            <View ref={readerViewportRef} cssInterop={false} collapsable={false} pointerEvents="none" style={StyleSheet.absoluteFill} />
            <Animated.ScrollView
              ref={scrollViewRef}
              style={{ flex: 1 }}
              contentContainerStyle={{
                paddingHorizontal: READER_PAGE_PADDING,
                // Beside the side rail the day label takes the header's place, above the title.
                paddingTop: sideRail ? Spacing['16'] : Spacing['10'],
                paddingBottom: KEYBOARD_CLEARANCE,
              }}
              showsVerticalScrollIndicator={false}
              bounces={true}
              automaticallyAdjustKeyboardInsets={true}
              keyboardShouldPersistTaps="handled"
              onLayout={handleReaderScrollViewLayout}
              onScroll={handleScroll}
              onScrollBeginDrag={() => { userScrollActiveRef.current = true; }}
              onScrollEndDrag={(event) => saveReaderScrollY(event.nativeEvent.contentOffset.y)}
              onMomentumScrollBegin={() => { userScrollActiveRef.current = true; }}
              onMomentumScrollEnd={(event) => {
                // RN also ends the reader's own scrollTo (the reflow restore
                // after an Aa change, a jump) here. That scroll moved the page
                // under an open selection bar, so the bar is placed again.
                if (!userScrollActiveRef.current) highlightCommandRef.current?.refreshSelectionBar();
                saveReaderScrollY(event.nativeEvent.contentOffset.y);
              }}
              scrollEventThrottle={16}
            >
              {sideRail ? (
                <View style={{ position: 'absolute', top: Spacing['3'], left: READER_PAGE_PADDING }}>{dayIndicator}</View>
              ) : null}
              <View
                ref={readingContentRef}
                collapsable={false}
                onLayout={(event) => { readingContentTopRef.current = event.nativeEvent.layout.y; }}
                style={readingFrameStyle}
              >
              <DevotionalContent
                day={currentDayData}
                fontSize={fontSize}
                titleSharedTransitionTag={`devotional-title-${currentDevotional.id}-${viewingDay}`}
                isBookmarked={isCurrentDayBookmarked}
                onToggleBookmark={handleToggleBookmark}
                bookmarks={bookmarks}
                onStudyMethodPress={handleStudyMethodPress}
                onHighlightsChanged={handleHighlightsChanged}
                onHighlightFailed={handleHighlightFailed}
                onHighlightsLost={handleHighlightsLost}
                highlightCommandRef={highlightCommandRef}
                existingHighlights={currentDayHighlights}
                targetHighlight={targetHighlight}
                onTargetHighlightLocated={handleTargetHighlightLocated}
                onWebViewLocations={handleWebViewLocations}
                onContentReady={handleBookContentReady}
                layoutGeneration={layoutGeneration}
                onSectionLayout={handleSectionLayout}
                targetBookmark={targetBookmark}
                onTargetBookmarkLocated={handleTargetHighlightLocated}
                scrollContentRef={readingContentRef}
                viewportRef={readerViewportRef}
                onReflectionInputFocus={handleReflectionInputFocus}
                onReflectionKeyboardToolbarChange={handleReflectionToolbarChange}
                focusAct={params.focus === 'act'}
                onActLocated={handleTargetHighlightLocated}
                onActOutcome={(outcome) => {
                  if (!effectiveDevotionalId) return;
                  markActOutcome(effectiveDevotionalId, viewingDay, outcome);
                  logEvent('act_outcome', { outcome, source: 'reading' });
                }}
                onScriptureTap={(ref, savedPassage) => {
                  setScriptureSheetRef({ reference: ref, savedPassage });
                }}
                onBeginPractice={canOfferPractice ? beginPractice : undefined}
                devotionalId={effectiveDevotionalId ?? ''}
                dayNumber={viewingDay}
                onOpenJournal={handleOpenJournal}
                reflectionPlacement={reflectionPlacement}
                reflectionInitialExpandedIndex={initialExpandedReflection}
                onReflectionExpandedIndexChange={handleExpandedReflectionChange}
                reflectionAnimateEntrance={reflectionAnimateEntrance}
                // At every width, so closing the device keeps it.
                onStayWithPrayer={handleStayWithPrayer}
                onStayWithPassage={handleStayWithPassage}
              />

              {/* One section boundary before completion */}
              <View
                testID="reading-ending-rule"
                style={{
                  height: StyleSheet.hairlineWidth,
                  backgroundColor: colors.border,
                  marginTop: Spacing['6'],
                }}
              />

              {/* Complete action + labeled Share */}
              <Animated.View
                entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).delay(Delay.sm).easing(Ease.out)}
                style={{ marginTop: Spacing['4'] }}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    gap: Spacing['3'],
                    alignItems: 'center',
                  }}
                >
                  {isCompleted ? (
                    <View
                      testID="reading-day-completed-status"
                      accessible
                      accessibilityRole="text"
                      accessibilityLabel="Day completed"
                      style={{
                        flex: 1,
                        minHeight: 44,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: Spacing['2'],
                      }}
                    >
                      <CheckIcon size={IconSize.lg} color={colors.accent} weight="bold" />
                      <Text
                        style={{
                          fontFamily: FontFamily.uiSemiBold,
                          fontSize: FontSize.base,
                          color: colors.textMuted,
                          letterSpacing: Tracking.wider,
                        }}
                      >
                        Day completed
                      </Text>
                    </View>
                  ) : (
                    <Animated.View
                      style={[{
                        flex: 1,
                        backgroundColor: colors.accent,
                        borderRadius: Radius.md,
                        overflow: 'hidden',
                      }, completeButtonAnimStyle]}
                    >
                      <TouchableOpacity
                        activeOpacity={PressOpacity.default}
                        onPress={handleComplete}
                        onPressIn={() => {
                          completeButtonScale.value = reducedMotion ? 1 : withTiming(PRESS_SCALE, { duration: Duration.instant, easing: Ease.out });
                        }}
                        onPressOut={() => {
                          completeButtonScale.value = withTiming(1, { duration: Duration.fast, easing: Ease.out });
                        }}
                        testID="reading-complete-day"
                        accessibilityRole="button"
                        accessibilityLabel={isLastDay ? 'Complete series' : 'Complete day'}
                        style={{
                          paddingVertical: Spacing[5],
                          paddingHorizontal: Spacing['8'],
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexDirection: 'row',
                          gap: Spacing['2'],
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: FontFamily.uiSemiBold,
                            fontSize: FontSize.base,
                            color: colors.background,
                            textAlign: 'center',
                            letterSpacing: Tracking.wider,
                          }}
                        >
                          {isLastDay ? 'Complete series' : 'Complete day'}
                        </Text>
                      </TouchableOpacity>
                    </Animated.View>
                  )}

                  <TouchableOpacity
                    activeOpacity={PressOpacity.default}
                    onPress={handleShare}
                    testID="reading-share-action"
                    accessibilityRole="button"
                    accessibilityLabel="Share devotional"
                    style={{
                      minHeight: 44,
                      paddingHorizontal: Spacing['4'],
                      borderRadius: Radius.md,
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: colors.border,
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexDirection: 'row',
                      gap: Spacing['1.5'],
                    }}
                  >
                    <UploadSimpleIcon size={IconSize.md} color={colors.textMuted} weight="light" />
                    <Text
                      style={{
                        fontFamily: FontFamily.ui,
                        fontSize: FontSize.sm,
                        color: colors.textMuted,
                      }}
                    >
                      Share
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* One quiet way on from a finished day: the return the
                    completion celebration offers, in the reader's link style. */}
                {isCompleted ? (
                  <TouchableOpacity
                    activeOpacity={PressOpacity.default}
                    onPress={() => router.replace(completionDismissTarget)}
                    testID="reading-completed-return"
                    accessibilityRole="button"
                    style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: Spacing['2'] }}
                  >
                    <Text style={[Typography.uiMd, { color: colors.accent }]}>{completionReturnLabel}</Text>
                  </TouchableOpacity>
                ) : null}

                  {/* Show retry banner if devotional is incomplete - more days expected than available */}
                  {showIncompleteJourneyRetry && (
                    <View style={{ marginTop: Spacing[7], alignItems: 'center', paddingHorizontal: Spacing['5'] }}>
                      <Text
                        style={{
                          fontFamily: FontFamily.body,
                          fontSize: FontSize.sm,
                          color: colors.textMuted,
                          textAlign: 'center',
                          lineHeight: Leading[22],
                          marginBottom: (isWaitingForConnection || autoRetrySecondsLeft !== null) ? Spacing['2'] : Spacing['5'],
                        }}
                      >
                        The rest of this series is being prepared.
                      </Text>
                      {isWaitingForConnection && !isGeneratingMore && (
                        <Text
                          style={{
                            fontFamily: FontFamily.ui,
                            fontSize: FontSize.xs,
                            color: colors.textMuted,
                            textAlign: 'center',
                            marginBottom: Spacing['4'],
                          }}
                        >
                          Waiting for connection… we’ll retry automatically when you’re back online.
                        </Text>
                      )}
                      {!isWaitingForConnection && autoRetrySecondsLeft !== null && !isGeneratingMore && (
                        <Text
                          style={{
                            fontFamily: FontFamily.ui,
                            fontSize: FontSize.xs,
                            color: colors.textMuted,
                            textAlign: 'center',
                            marginBottom: Spacing['4'],
                          }}
                        >
                          Trying again in {autoRetrySecondsLeft}s
                        </Text>
                      )}
                      {isGeneratingMore ? (
                          <View style={{ alignItems: 'center', gap: Spacing['3'] }}>
                            <ActivityIndicator color={colors.accent} size="large" />
                            <Text
                              style={{
                                fontFamily: FontFamily.ui,
                                fontSize: FontSize.sm,
                                color: colors.textMuted,
                              }}
                            >
                              Preparing the rest of this series...
                            </Text>
                          </View>
                        ) : isPremium ? (
                          <TouchableOpacity activeOpacity={PressOpacity.default}
                            accessibilityRole="button"
                            onPress={handleGenerateMore}
                            disabled={readBudgetBlocked}
                            accessibilityState={{ disabled: readBudgetBlocked }}
                            style={{
                              backgroundColor: retryCtaButtonBg,
                              paddingVertical: Spacing['4'],
                              paddingHorizontal: Spacing['8'],
                              borderRadius: Radius.card,
                              borderWidth: 1,
                              borderColor: retryCtaButtonBorder,
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: Spacing['2.5'],
                              opacity: readBudgetBlocked ? 0.65 : 1,
                              minWidth: 240,
                            }}
                          >
                            <ArrowsClockwiseIcon size={IconSize.md} color={retryCtaButtonText} weight="light" />
                            <Text
                              style={{
                                fontFamily: FontFamily.uiSemiBold,
                                fontSize: FontSize.subhead,
                                color: retryCtaButtonText,
                              }}
                            >
                              Prepare remaining readings
                            </Text>
                          </TouchableOpacity>
                        ) : (
                          <TouchableOpacity activeOpacity={PressOpacity.default}
                            accessibilityRole="button"
                            onPress={() => {
                              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                              setPremiumFeature('series');
                              setShowPremiumSheet(true);
                            }}
                            style={{
                              backgroundColor: retryCtaButtonBg,
                              paddingVertical: Spacing['4'],
                              paddingHorizontal: Spacing['8'],
                              borderRadius: Radius.card,
                              borderWidth: 1,
                              borderColor: retryCtaButtonBorder,
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: Spacing['2.5'],
                              opacity: 1,
                              minWidth: 240,
                            }}
                          >
                            <Text
                              style={{
                                fontFamily: FontFamily.uiSemiBold,
                                fontSize: FontSize.subhead,
                                color: retryCtaButtonText,
                              }}
                            >
                              Continue with Premium
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                  )}

                  {/* Tomorrow Preview — shown after completing today's reading */}
                  {isCompleted && !showCelebration && tomorrowDayData && tomorrowTeaser && (
                    <Animated.View
                      entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).delay(Delay.md).easing(Ease.out)}
                    >
                      <TomorrowPreview
                        title={tomorrowDayData.title}
                        teaser={tomorrowTeaser}
                        colors={{
                          accent: colors.accent,
                          text: colors.text,
                          textMuted: colors.textMuted,
                          border: colors.border,
                        }}
                      />
                    </Animated.View>
                  )}

              </Animated.View>
              </View>
            </Animated.ScrollView>
            {/* A soft edge under the header: text fades as it scrolls under
                the header instead of being cut off. */}
            <LinearGradient
              testID="reader-header-fade"
              pointerEvents="none"
              colors={[colors.background, alpha(colors.background, 0)]}
              style={{ position: 'absolute', top: 0, left: 0, right: 0, height: Spacing['6'] }}
            />
            </Animated.View>
            </View>
              }
              second={displayedPanes && effectiveDevotionalId ? (
                <Animated.View style={[{ flex: 1 }, scrollContentStyle]}>
                  {reflectionFacing ? (
                    <ReflectionFacingPage
                      questions={currentDayData.reflectionQuestions ?? []}
                      devotionalId={effectiveDevotionalId}
                      dayNumber={viewingDay}
                      dayTitle={currentDayData.title}
                      quotableLine={currentDayData.quotableLine}
                      fontSize={fontSize}
                      onOpenFullJournal={handleOpenJournal}
                      onKeyboardToolbarChange={handleReflectionToolbarChange}
                      initialExpandedIndex={initialExpandedReflection}
                      onExpandedIndexChange={handleExpandedReflectionChange}
                      animateEntrance={reflectionAnimateEntrance}
                      scrollViewRef={facingScrollRef}
                      bottomInset={insets.bottom + REFLECTION_TOOLBAR_CLEARANCE}
                    />
                  ) : null}
                </Animated.View>
              ) : undefined}
            />
          </SafeAreaView>
        </Animated.View>
      </GestureDetector>

      <SideRailTools>
        <SideRailGroup quiet>
          <SideRailButton
            icon={<CaretLeftIcon size={IconSize['2xl']} color={colors.text} weight="light" />}
            label="Go back"
            onPress={handleReaderBack}
          />
        </SideRailGroup>
        <SideRailGroup quiet>
          <SideRailButton
            icon={<BookOpenIcon size={IconSize['2xl']} color={colors.text} weight="light" />}
            label="Contents and highlights"
            hint="Jump to a section, a highlight, or your reflections for this reading"
            onPress={openOutline}
          />
          <SideRailButton
            icon={<TextAaIcon size={IconSize['2xl']} color={colors.text} weight="light" />}
            label="Reading settings"
            hint="Adjust font size and reading font"
            testID="devotional-reader-settings-button"
            onPress={openReadingSettings}
          />
          {isAmbientAudioEnabled() ? <AmbientMusicEntry placement="rail" /> : null}
        </SideRailGroup>
        {dayLabelGone ? (
          <SideRailGroup quiet>
            <SideRailButton
              icon={<Text numberOfLines={1} maxFontSizeMultiplier={1} style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm, color: colors.textMuted }}>Day {viewingDay}</Text>}
              label={`Day ${viewingDay} of ${totalDays}`}
              hint="Opens day selector menu"
              testID="side-rail-day"
              onPress={openDayMenu}
            />
          </SideRailGroup>
        ) : null}
      </SideRailTools>

      {isReadingFocused && reflectionToolbar ? (
        <KeyboardStickyView
          testID="reflection-keyboard-toolbar"
          accessible={false}
          offset={{ closed: -(insets.bottom + REFLECTION_TOOLBAR_CLEARANCE), opened: 0 }}
          style={[
            { position: 'absolute', left: insets.left, right: insets.right, bottom: 0, backgroundColor: colors.background },
            // Beside the reading, the toolbar belongs to the facing page only.
            displayedPanes?.axis === 'row' ? { ...adaptivePaneLane(adaptiveLayout, displayedPanes), right: undefined } : null,
          ]}
        >
          <ReflectionQuestionNav {...reflectionToolbar} />
        </KeyboardStickyView>
      ) : null}

      {/* Completion Celebration */}
      <CompletionCelebration
        visible={showCelebration}
        onDismiss={() => dismissCelebration()}
        week={weekMoment}
        nextStep={completionNextStep ? {
          ...completionNextStep,
          title: weekMoment?.nextLine ?? completionNextStep.title,
          primaryLabel: celebrationType === 'series'
            ? 'Choose next study'
            : completionNextStep.nextDay
              ? `Continue to Day ${completionNextStep.nextDay}`
              : completionReturnLabel,
          onPrimary: () => {
            const nextDay = completionNextStep.nextDay;
            const latest = useUnfoldStore.getState().devotionals.find((row) => row.id === effectiveDevotionalId);
            if (nextDay && isDevotionalDaySelectable(latest, nextDay)) {
              dismissCelebration(null);
              goToDay(nextDay);
            } else {
              dismissCelebration();
            }
          },
          secondaryLabel: completionNextStep.nextDay ? completionReturnLabel : 'Keep reflecting',
          onSecondary: () => dismissCelebration(completionNextStep.nextDay ? undefined : null),
        } : undefined}
        type={celebrationType}
        ordinal={celebrationOrdinal}
        seriesReflectionSummary={
          celebrationType === 'series'
            ? currentDevotional?.days.find((d) => d.dayNumber === viewingDay)?.seriesReflectionSummary
            : undefined
        }
      />

      {/* Share: now navigates to /share-card route */}

      {/* Audio player now rendered by AudioPlayerOverlay in root layout */}

      {/* Premium Toast Notification */}
      {audioToast?.visible && (
        <Animated.View
          entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
          exiting={reducedMotion ? undefined : FadeOut.duration(Duration.fast).easing(Ease.out)}
          style={[
            styles.toastContainer,
            { backgroundColor: Fixed.toolbarDarkRaised }
          ]}
        >
          <Text style={styles.toastText}>{audioToast.message}</Text>
        </Animated.View>
      )}

      {/* Blocked forward swipe (locked day) toast */}
      {lockedDayToast && (
        <Animated.View
          entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
          exiting={reducedMotion ? undefined : FadeOut.duration(Duration.fast).easing(Ease.out)}
          style={[
            styles.toastContainer,
            { backgroundColor: Fixed.toolbarDarkRaised }
          ]}
        >
          <Text style={styles.toastText}>
            {lockedDayToast}
          </Text>
        </Animated.View>
      )}

      {/* Scripture Tap Sheet */}
      <ScriptureTapSheet
        visible={!!scriptureSheetRef}
        onClose={() => setScriptureSheetRef(null)}
        reference={scriptureSheetRef?.reference ?? ''}
        savedPassage={scriptureSheetRef?.savedPassage}
        devotionalId={currentDevotional.id}
        dayNumber={viewingDay}
        dayTitle={currentDayData?.title}
        devotionalTitle={currentDevotional.title}
        onAsk={(reference) => {
          beginQuestionAbout(reference);
          router.navigate('/(tabs)/(ask)');
        }}
      />

      <PremiumFeatureSheet
        visible={showPremiumSheet}
        onClose={() => setShowPremiumSheet(false)}
        feature={premiumFeature}
      />

      <DevotionalReaderPreferencesSheet
        visible={showReadingSettings}
        onClose={() => setShowReadingSettings(false)}
        onOpenSavedContent={() => {
          router.push({
            pathname: resolveStackRoute(hostTab, 'my-content'),
            params: { tab: 'highlights', source: 'devotional', from: 'reader-settings' },
          });
        }}
        isPremium={isPremium}
        onLockedFontPress={() => {
          setPremiumFeature('general');
          setShowPremiumSheet(true);
        }}
      />

      {/* Highlight feedback toast with Undo */}
      <UndoToast
        visible={!!highlightToast}
        message={highlightToast?.message ?? ''}
        onUndo={highlightToast?.undo ?? (() => {})}
        onDismiss={() => setHighlightToast(null)}
        duration={5000}
      />

      {/* Bookmark saved toast — entire toast is tappable */}
      {bookmarkToast && (
        <TouchableOpacity
          activeOpacity={PressOpacity.soft}
          onPress={() => {
            setBookmarkToast(false);
            router.push({
              pathname: resolveStackRoute(hostTab, 'my-content'),
              params: { tab: 'bookmarks', from: tabGroupToFrom(hostTab) ?? 'home' },
            });
          }}
          accessibilityRole="link"
          accessibilityLabel="Bookmark saved. Tap to view in your library."
        >
          <Animated.View
            entering={reducedMotion ? undefined : SlideInDown.duration(Duration.slow).easing(Ease.out)}
            exiting={reducedMotion ? undefined : SlideOutDown.duration(Duration.fast).easing(Ease.out)}
            style={[
              styles.bookmarkToastContainer,
              { backgroundColor: Fixed.toolbarDark },
            ]}
          >
            <BookmarkSimpleIcon size={IconSize.md} color={colors.accent} weight="fill" />
            <Text style={styles.bookmarkToastText}>Saved to your library</Text>
            <Text style={[styles.bookmarkToastLink, { color: colors.accent }]}>View</Text>
          </Animated.View>
        </TouchableOpacity>
      )}

      {/* Study Method Info Sheet */}
      <ReaderOutlineSheet
        visible={showOutlineSheet}
        onClose={() => setShowOutlineSheet(false)}
        day={currentDayData}
        availableSections={availableSections}
        highlights={currentDayHighlights}
        entries={currentDayEntries}
        onJumpToSection={handleJumpToSection}
        onJumpToHighlight={handleJumpToHighlight}
        onOpenEntry={handleOpenEntry}
        onWriteReflection={handleWriteReflection}
      />

      <StudyMethodSheet
        methodId={selectedStudyMethod}
        visible={studyMethodVisible}
        onClose={() => setStudyMethodVisible(false)}
      />

      <Modal
        visible={practiceVisible}
        animationType={reducedMotion ? 'none' : 'fade'}
        presentationStyle="fullScreen"
        onRequestClose={closePractice}
        onDismiss={onPracticeDismiss}
      >
        {practiceIdentity && currentDayData ? (
          <ScripturePracticeSheet
            targetIdentity={practiceIdentity}
            methodId={activePracticeMethodId}
            assignedMethodId={currentDayData.studyMethod}
            day={currentDayData}
            visible={practiceVisible}
            onChangeMethod={setPracticePreviewMethodId}
            onClose={closePractice}
            onOpenSamples={openSampleReadings}
            onSkipPractice={closePractice}
            onOpenBible={openPracticeBible}
          />
        ) : null}
      </Modal>
    </View>
  );
}

export default function TodayReadingScreen() {
  return <ReadingScreen hostTab="(today)" />;
}

const styles = StyleSheet.create({
  toastContainer: {
    position: 'absolute',
    bottom: 120,
    left: '10%',
    right: '10%',
    paddingVertical: Spacing['2.5'],
    paddingHorizontal: Spacing['4'],
    borderRadius: Radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    ...Shadow.md,
  },
  toastText: {
    color: Fixed.white,
    fontSize: FontSize.footnote,
    fontWeight: '500',
    textAlign: 'center',
  },
  bookmarkToastContainer: {
    position: 'absolute',
    bottom: 100,
    left: 24,
    right: 24,
    borderRadius: Radius.card,
    paddingVertical: Spacing['3.5'],
    paddingHorizontal: Spacing[5],
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2.5'],
    ...Shadow.lg,
    zIndex: 200,
  },
  bookmarkToastText: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.sm,
    color: Fixed.white,
    flex: 1,
  },
  bookmarkToastLink: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.sm,
  },
});
