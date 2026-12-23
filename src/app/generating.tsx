import { AnimatedText } from '@/components/ui/AnimatedText';
import { useSuccessRevealCue } from '@/hooks/useSuccessRevealCue';
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { View, TouchableOpacity, AppState, AppStateStatus, AccessibilityInfo, ScrollView, StyleSheet, ActivityIndicator, Linking } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useRouter, useNavigation, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  FadeIn,
  FadeOut,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { BellIcon, BookOpenTextIcon, WarningCircleIcon } from '@/components/icons';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { FontFamily, FontSize, Leading, Tracking } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, IconSize, PressOpacity } from '@/constants/spacing';
import { Duration, Delay, Narrative, beat } from '@/constants/animations';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore } from '@/lib/store';
import { submitGenerationJob, pollJobStatus, retryJob, recoverCompletedGenerationResult, buildInitialArcUserContext } from '@/lib/generation-api';
import { bindReplacementSeries } from '@/lib/series-replacement';
import {
  clearInflightGenerationJob,
  markInflightJobLeftForHome,
  readInflightGenerationJob,
  requestAnsweredByInflightJob,
  supersedeInflightGenerationJob,
  writeInflightGenerationJob,
  GENERATING_SESSION_TITLE_PLACEHOLDER,
} from '@/lib/inflight-generation-job';
import {
  INITIAL_ARC_INVALID_RESULT_MESSAGE,
  INITIAL_ARC_JOB_NOT_FOUND_MESSAGE,
  INITIAL_ARC_UNKNOWN_STATUS_MESSAGE,
  INITIAL_ARC_UNREACHABLE_MESSAGE,
} from '@/lib/inflight-initial-arc-watch';
import { applyInitialArcResult, DeletedSeriesResultError, DEFAULT_SERIES_TITLE, requireCanonicalDevotionalId, type InitialArcResult } from '@/lib/initial-arc-result';
import {
  clearInitialGenerationRequestId,
  ensureInitialGenerationRequestId,
  readInitialGenerationRequestId,
} from '@/lib/initial-generation-request';
import {
  captureSyncSession,
  isGenerationSessionInvalidatedError,
  isSyncSessionCurrent,
} from '@/lib/generation-session';
import { seriesLengthPhrase } from '@/lib/series-length-copy';
import {
  classifyPollFailure,
  countConsecutiveNetworkErrors,
  evaluateGenerationDeadline,
  evaluateGenerationPoll,
  getNextPollDelayMs,
  resolveGenerationRetryAction,
  resolveGenerationSubmitFailure,
  resolveGoHomeCleanup,
  resolveLongRunningAfterMs,
  resolveRetryFailureCleanup,
  shiftPollStart,
  MAX_CONSECUTIVE_POLL_NETWORK_ERRORS,
  type GenerationDeadlineDecision,
  type ObservedJobState,
} from '@/lib/generation-poll-outcome';
import { isTransientGenerationError, toFriendlyOnboardingGenerationError } from '@/lib/generation-errors';
import { getServerOwnedSeriesTotalDays } from '@/lib/devotional-series-boundary';

import {
  areNotificationsEnabled,
} from '@/lib/notifications';
import { registerPushToken } from '@/lib/push-notifications';
import {
  getNotifyControlState,
  NOTIFY_NOTE_COPY,
  resolveAcceptedGenerationExitCopy,
  resolveNotifyPromisePlacement,
  resolveNotifyRequestOutcome,
  type NotifyRequestOutcome,
} from '@/lib/generating-notify-state';
import { resolveGeneratingWaitCopy } from '@/lib/generating-wait-copy';
import { NotifyNote } from '@/components/generating/NotifyNote';
import { GenerationPulse } from '@/components/generating/GenerationPulse';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { useAutoTrialGeneration } from '@/hooks/useAutoTrialGeneration';
import { useRerenderAt } from '@/hooks/useRerenderAt';
import { abandonAutoTrialIntentForDeletedSeries, readAutoTrialIntent } from '@/lib/auto-trial-intent';
import { resolveGeneratingEntry } from '@/lib/generating-entry';
import { resolveGeneratingCloseCopy, resolveGeneratingGoHomeLabel } from '@/lib/support-clarity';
import { resolveGeneratingPalette } from '@/lib/generating-palette';
import {
  canRetrySeriesReveal,
  seriesRevealRetryOpensAtMs,
  type SeriesRevealState,
} from '@/lib/series-reveal-machine';
import { askNotificationPermissionInContext } from '@/lib/notification-ask';
import { logBugEvent, logBugError } from '@/lib/bug-logger';
import { logger } from '@/lib/logger';
import { Typography } from '@/constants/typography';
import { RevealBackdrop } from '@/components/reveal/RevealBackdrop';
import { generatingStatusLines } from '@/constants/daily-copy';
import { copyVariationFor } from '@/lib/copy-variation';
import { DarkColors } from '@/constants/colors';
import { alpha } from '@/components/ui/utils/alpha';

// Soft copy once a job outlives its long-running threshold, which follows the
// series length (resolveLongRunningAfterMs). Time alone is never a
// failure: the server decides, and polling continues at the slow tier.
const LONG_RUNNING_MESSAGE = 'Still writing — taking a little longer';
// Grace period to wait for the persisted user to hydrate before erroring out
// instead of sitting on an infinite spinner.
const NO_USER_GRACE_MS = 5000;
const INITIAL_SUBMIT_RETRY_DELAY_MS = 1000;

// Sample devotional content shown as a preview while generating
const SAMPLE_PREVIEW = {
  themeTitle: 'Learning to Trust Again',
  scripture: 'Psalm 56:3\u20134',
  paragraphs: [
    'Trust is a choice we make before we feel it. It\u2019s saying, \u201CI don\u2019t know what You\u2019re doing, God, but I know who You are.\u201D',
    'Every devotional you receive will meet you where you are \u2014 not with platitudes, but with words that feel like they were written by someone who actually knows your story.',
  ],
  reflectionQuestion: 'What\u2019s one area of your life where you\u2019re being invited to trust before you understand?',
};

// Delay before showing the sample preview card (ms)
const SAMPLE_PREVIEW_DELAY_MS = 5000;

const MESSAGE_CYCLE_MS = 3800;

function autoTrialErrorMessage(state: Extract<SeriesRevealState, { kind: 'failed' | 'retry_exhausted' }>): string {
  if (state.reason === 'unreachable') return INITIAL_ARC_UNREACHABLE_MESSAGE;
  if (state.reason === 'invalid_result') return INITIAL_ARC_INVALID_RESULT_MESSAGE;
  if (state.reason === 'unknown_status') return INITIAL_ARC_UNKNOWN_STATUS_MESSAGE;
  return 'Generation failed on server';
}

/**
 * What an auto-trial wait reads from one read of the intent: the series
 * length, which a revealed series reports itself, and, while generating, when
 * the server accepted the job. The trial hook owns its polling, so that is
 * when the long-running clock starts.
 */
function readAutoTrialWait(
  generating: boolean,
  revealedId: string | null,
): { seriesDays: number | undefined; acceptedAtMs: number | null } {
  const intent = readAutoTrialIntent();
  const landed = revealedId
    ? useUnfoldStore.getState().devotionals.find((row) => row.id === revealedId)
    : undefined;
  const acceptedAtMs = Date.parse(intent?.submittedAt ?? '');
  return {
    seriesDays: getServerOwnedSeriesTotalDays(landed) || intent?.trialDays,
    acceptedAtMs: generating && Number.isFinite(acceptedAtMs) ? acceptedAtMs : null,
  };
}

function resolveEntryNow(params: {
  jobId?: string;
  devotionalId?: string;
  autoTrialIntentId?: string;
}) {
  const { generationSession, devotionals } = useUnfoldStore.getState();
  return resolveGeneratingEntry({
    inflight: readInflightGenerationJob(),
    params: {
      jobId: params.jobId,
      devotionalId: params.devotionalId,
      autoTrialIntentId: params.autoTrialIntentId,
    },
    sessionDevotionalId: generationSession.devotionalId,
    landedDevotionalIds: devotionals.map((row) => row.id),
    autoTrialIntent: readAutoTrialIntent(),
    initialGenerationRequestId: readInitialGenerationRequestId(),
  });
}

/** The server refused a retry: the job already spent every manual retry. */
function isRetryLimitRefusal(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'MAX_RETRIES_EXCEEDED';
}

export default function GeneratingScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  // Set only by a tapped generation_failed push, which names the job that died.
  const params = useLocalSearchParams<{
    jobId?: string;
    devotionalId?: string;
    autoTrialIntentId?: string;
  }>();
  const { colors: themeColors, isDark } = useTheme();
  const { entering, exiting } = useAccessibleAnimation();

  const colors = resolveGeneratingPalette(themeColors, isDark);

  const user = useUnfoldStore((s) => s.user);
  const hasUser = user != null;
  const startGenerationSession = useUnfoldStore((s) => s.startGenerationSession);
  const updateGenerationSessionProgress = useUnfoldStore((s) => s.updateGenerationSessionProgress);
  const failGenerationSession = useUnfoldStore((s) => s.failGenerationSession);
  const clearGenerationSession = useUnfoldStore((s) => s.clearGenerationSession);

  const [isComplete, setIsComplete] = useState(false);
  const [landedRevealId, setLandedRevealId] = useState<string | null>(null);
  useSuccessRevealCue('new-series-revealed', landedRevealId, 1, isComplete);
  const [devotionalTitle, setDevotionalTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [canRetryJob, setCanRetry] = useState(true);
  // Whether the error on screen is the server's verdict on the job (failed,
  // an unopenable result, an unknown status, no such job) rather than a
  // request that never got an answer. Set beside each of this screen's own
  // setError calls so a later client-side failure cannot inherit an earlier
  // verdict; the auto-trial handoff never sets it.
  const [errorIsServerVerdict, setErrorIsServerVerdict] = useState(false);

  // Job polling state
  const [pendingJobId, setPendingJobId] = useState<string | null>(null);
  const pollingRef = useRef(false);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const submitRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Incremented by every startPolling; a poll whose request was in flight when
  // polling stopped (background, unmount, retry) sees a newer run and exits
  // instead of re-arming a second timer chain next to the current one.
  const pollRunRef = useRef(0);
  const jobSubmittedRef = useRef(false);
  // The request id this screen sent and the server answered with a job. A
  // resumed record or a failure push names a job, not the request behind it,
  // so a verdict on such a job cannot retire a newer request id.
  const answeredRequestIdRef = useRef<string | null>(null);
  // Set by "Go home — we'll keep writing". A job that resolves after the
  // reader left (a submission, a retry, an adopted job) persists its record
  // already marked for Today and does not start a poll loop on a screen
  // nobody is looking at.
  const leftForHomeRef = useRef(false);
  const generationSessionRef = useRef(captureSyncSession());

  const stopOwnedPolling = () => {
    if (submitRetryTimerRef.current) {
      clearTimeout(submitRetryTimerRef.current);
      submitRetryTimerRef.current = null;
    }
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    pollingRef.current = false;
    pollRunRef.current += 1;
  };

  // Persist the job the server just returned — submitted, retried or adopted.
  // After "Go home — we'll keep writing" the record carries the marker so
  // Today keeps it and watches it instead of bouncing back here. One writer,
  // so no path can drop the marker; startPolling refuses the loop once Today
  // owns the watch. Reset invalidation must prevent that write.
  const recordJob = useCallback((jobId: string, devotionalId: string | undefined): void => {
    if (!isSyncSessionCurrent(generationSessionRef.current)) return;
    // The record keeps the request the server answered with this job, so a
    // screen that resumes it after a restart can retire that request.
    const previous = readInflightGenerationJob();
    const requestId = answeredRequestIdRef.current
      ?? (previous?.jobId === jobId ? previous.requestId : undefined);
    writeInflightGenerationJob({
      jobId,
      devotionalId,
      submittedAt: Date.now(),
      leftForHome: leftForHomeRef.current,
      ...(requestId ? { requestId } : {}),
    });
  }, []);
  // Consecutive unrecognized job statuses — bounded so we don't poll forever
  // against a status we don't understand.
  const unknownStatusCountRef = useRef(0);
  // Consecutive failed status requests — the only client-side give-up.
  const consecutiveNetworkErrorsRef = useRef(0);
  // The server's last word on the current job; drives retry / leave decisions.
  const observedJobStateRef = useRef<ObservedJobState>('unobserved');
  // When the app left the foreground; background time is not polling time.
  const backgroundedAtRef = useRef<number | null>(null);
  // Soft "still writing" state past the long-running threshold (never an error).
  const [isLongRunning, setIsLongRunning] = useState(false);

  // Track when polling started for the long-running threshold and poll cadence
  const pollStartTime = useRef(Date.now());

  // Track whether we are auto-retrying after returning from background
  const [isReconnecting, setIsReconnecting] = useState(false);

  // Announce to screen readers when generation is complete
  useEffect(() => {
    if (isComplete && devotionalTitle) {
      AccessibilityInfo.announceForAccessibility(`Your devotional "${devotionalTitle}" is ready. Begin reading.`);
    }
  }, [isComplete, devotionalTitle]);

  const [currentSeriesTitle, setCurrentSeriesTitle] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(true);
  const [autoTrialHandoffId] = useState(() => {
    const entry = resolveEntryNow(params);
    return entry.kind === 'auto-trial-handoff' ? entry.intentId : null;
  });
  const auto = useAutoTrialGeneration(autoTrialHandoffId);
  const autoState = auto.state;
  // Undefined unless the state is generating; null until the server accepts the job.
  const autoGeneratingJobId = autoState.kind === 'generating' ? autoState.jobId : undefined;
  const autoRevealedId = autoState.kind === 'revealed' ? autoState.devotionalId : null;
  // Keyed on the generating job, not the whole state: accepting the job writes
  // submittedAt while the state stays generating, and a poll's network-error
  // count changes nothing read here.
  const autoTrialWait = useMemo(
    () => (autoTrialHandoffId ? readAutoTrialWait(autoGeneratingJobId !== undefined, autoRevealedId) : null),
    [autoTrialHandoffId, autoGeneratingJobId, autoRevealedId],
  );
  const autoReadyDays = autoTrialWait?.seriesDays;
  const devotionalLength = user?.devotionalLength ?? 7;
  // The one series length the wait copy and both long-running clocks follow.
  const seriesDays = autoReadyDays ?? devotionalLength;
  const longRunningAfterMs = resolveLongRunningAfterMs(seriesDays);
  const autoSetUpSeries = auto.setUpSeries;
  // Try again stays hidden until a rate limit's retry time. Nothing else
  // renders the error screen then, so the screen renders itself.
  useRerenderAt(autoTrialHandoffId ? seriesRevealRetryOpensAtMs(autoState) : null);
  const autoAcceptedAtMs = autoTrialWait?.acceptedAtMs ?? null;
  useRerenderAt(autoAcceptedAtMs == null ? null : autoAcceptedAtMs + longRunningAfterMs);
  const showLongRunning = autoTrialHandoffId
    ? autoAcceptedAtMs != null && evaluateGenerationDeadline({
      elapsedMs: Date.now() - autoAcceptedAtMs,
      maxDurationMs: longRunningAfterMs,
      // The trial hook owns the network-error cap.
      consecutiveNetworkErrors: 0,
    }) === 'long-running'
    : isLongRunning;
  const canRetry = autoTrialHandoffId
    ? canRetrySeriesReveal(autoState, Date.now())
    : canRetryJob;
  useEffect(() => {
    if (!autoTrialHandoffId) return;
    if (autoState.kind === 'revealed') {
      setLandedRevealId(autoState.devotionalId);
      const landed = useUnfoldStore.getState().devotionals.find((row) => row.id === autoState.devotionalId);
      setDevotionalTitle(landed?.title ?? DEFAULT_SERIES_TITLE);
      setIsComplete(true);
      setIsGenerating(false);
      setError(null);
      return;
    }
    if (autoState.kind === 'declined') {
      autoSetUpSeries();
      return;
    }
    if (autoState.kind === 'failed') {
      setIsComplete(false);
      setIsGenerating(false);
      setError(autoTrialErrorMessage(autoState));
      return;
    }
    if (autoState.kind === 'retry_exhausted') {
      setIsComplete(false);
      setIsGenerating(false);
      setError(autoTrialErrorMessage(autoState));
      return;
    }
    setIsComplete(false);
    setIsGenerating(true);
    setError(null);
  }, [autoSetUpSeries, autoState, autoTrialHandoffId]);
  const notificationPromptTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Prevent swipe-back during generation. Error swipe is safe only after
  // beforeRemove clears a stale request ID.
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !!error });
  }, [navigation, error]);

  useEffect(() => {
    if (!isGenerating && !error) return;

    const unsubscribe = navigation.addListener('beforeRemove' as never, (e: { data: { action: { type: string } }; preventDefault: () => void }) => {
      const actionType = e.data.action.type;
      if (actionType === 'REPLACE') return;
      if (isGenerating) {
        logger.warn('[generating] Blocked external navigation during generation, action:', actionType);
        e.preventDefault();
        return;
      }
      clearInitialGenerationRequestId();
    });

    return unsubscribe;
  }, [navigation, isGenerating, error]);

  // Notification state
  const [notificationPermission, setNotificationPermission] = useState<'unknown' | 'granted' | 'denied'>('unknown');
  const [hasAskedPermission, setHasAskedPermission] = useState(false);
  const [showNotificationPrompt, setShowNotificationPrompt] = useState(false);
  // How the reader's "Notify me" tap ended; null until they tap.
  const [notifyOutcome, setNotifyOutcome] = useState<NotifyRequestOutcome | null>(null);

  // Sample preview state -- shows after a short delay to give users something to read
  const [showSamplePreview, setShowSamplePreview] = useState(false);

  // Contemplative status lines: this local day's draw, each shown once from
  // a start the bag picks, then the last one held instead of looping. A wait
  // on another day opens on a different line.
  const waitingMessages = useMemo(() => generatingStatusLines(copyVariationFor(new Date())), []);
  const [messageIndex, setMessageIndex] = useState(0);
  // A new attempt on this screen (Try again) starts the lines over in the
  // render that starts it, before anything commits, so a retry's first frame
  // is the first line and never the held one that says the work is nearly done.
  const [prevIsGenerating, setPrevIsGenerating] = useState(isGenerating);
  if (prevIsGenerating !== isGenerating) {
    setPrevIsGenerating(isGenerating);
    if (isGenerating) setMessageIndex(0);
  }
  const lastMessageIndex = waitingMessages.length - 1;
  const holdingLastMessage = messageIndex >= lastMessageIndex;

  // Step through the waiting messages, and stop once the last one holds.
  // The steps pause while 'Reconnecting…' covers the line, so the reader
  // does not miss lines nobody could see.
  useEffect(() => {
    if (!isGenerating || isComplete || isReconnecting || holdingLastMessage) return;
    const interval = setInterval(() => {
      setMessageIndex((prev) => Math.min(prev + 1, lastMessageIndex));
    }, MESSAGE_CYCLE_MS);
    return () => clearInterval(interval);
  }, [isGenerating, isComplete, isReconnecting, holdingLastMessage, lastMessageIndex]);

  // Show sample preview after a delay (only during initial loading, before complete)
  useEffect(() => {
    if (isComplete || !isGenerating) return;
    const timer = setTimeout(() => {
      setShowSamplePreview(true);
    }, SAMPLE_PREVIEW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isComplete, isGenerating]);

  // Check notification permission on mount
  useEffect(() => {
    const checkPermission = async () => {
      const enabled = await areNotificationsEnabled();
      setNotificationPermission(enabled ? 'granted' : 'denied');

      if (enabled) {
        // "Feel free to step away — we'll notify you" must be backed by a
        // token the server holds, so the note waits for the registration and
        // a failed one says so instead of promising. The session dedupe makes
        // the common case free.
        setNotifyOutcome('pending');
        const registration = await registerPushToken();
        setNotifyOutcome(resolveNotifyRequestOutcome({ granted: true, registration }));
      } else {
        notificationPromptTimerRef.current = setTimeout(() => {
          setShowNotificationPrompt(true);
        }, 6000);
      }
    };
    checkPermission();

    return () => {
      if (notificationPromptTimerRef.current) {
        clearTimeout(notificationPromptTimerRef.current);
        notificationPromptTimerRef.current = null;
      }
    };
  }, []);

  // Background notification state
  const [wasInBackground, setWasInBackground] = useState(false);
  const [pendingNotification, setPendingNotification] = useState<{ title: string } | null>(null);

  // Local notifications removed — server push handles delivery.
  // Clear pending state if generation completes.
  useEffect(() => {
    if (pendingNotification && wasInBackground) {
      setPendingNotification(null);
    }
  }, [pendingNotification, wasInBackground]);

  // ========== AppState: resume polling on foreground ==========
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState: AppStateStatus) => {
      if (nextAppState === 'background' || nextAppState === 'inactive') {
        setWasInBackground(true);
        if (backgroundedAtRef.current === null) backgroundedAtRef.current = Date.now();
        // Stop polling while backgrounded to save resources
        if (pollTimerRef.current) {
          clearTimeout(pollTimerRef.current);
          pollTimerRef.current = null;
        }
        pollingRef.current = false;
        return;
      }

      // Returning to foreground
      if (nextAppState === 'active') {
        // Background time does not count toward the long-running threshold —
        // the first foreground poll asks the server before any decision.
        if (backgroundedAtRef.current !== null) {
          pollStartTime.current = shiftPollStart(pollStartTime.current, backgroundedAtRef.current, Date.now());
          backgroundedAtRef.current = null;
        }
        // If we have a pending job and we're not already done/errored, do a single poll
        const currentJobId = pendingJobId;
        if (currentJobId && !isComplete && !error && !pollingRef.current) {
          logger.log('[generating] Returned to foreground with pending job, resuming poll');
          startPolling(currentJobId);
        }
      }
    });

    return () => subscription.remove();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingJobId, isComplete, error]);

  const handleRequestNotifications = async () => {
    if (notificationPromptTimerRef.current) {
      clearTimeout(notificationPromptTimerRef.current);
      notificationPromptTimerRef.current = null;
    }

    setHasAskedPermission(true);
    setNotifyOutcome(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setNotifyOutcome('pending');
    const result = await askNotificationPermissionInContext({
      trigger: 'generating',
      registration: 'await',
    });
    const granted = result !== 'denied';
    setNotificationPermission(granted ? 'granted' : 'denied');
    setShowNotificationPrompt(false);
    setNotifyOutcome(resolveNotifyRequestOutcome({
      granted,
      registration: result === 'registration_failed'
        ? 'failed'
        : result === 'registration_unavailable'
          ? 'skipped'
          : result === 'granted'
            ? 'registered'
            : null,
    }));
  };

  const handleOpenNotificationSettings = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    void Linking.openSettings();
  };

  // Back from Settings: pick up a permission the reader just switched on.
  // Back from anywhere after a failed registration: try the token once more.
  useEffect(() => {
    if (notifyOutcome !== 'denied' && notifyOutcome !== 'registration_failed') return;
    const subscription = AppState.addEventListener('change', (nextAppState: AppStateStatus) => {
      if (nextAppState !== 'active') return;
      void (async () => {
        if (!(await areNotificationsEnabled())) return;
        setNotificationPermission('granted');
        setNotifyOutcome('pending');
        const registration = await registerPushToken();
        setNotifyOutcome(resolveNotifyRequestOutcome({ granted: true, registration }));
      })();
    });
    return () => subscription.remove();
  }, [notifyOutcome]);

  const notifyControl = getNotifyControlState({
    permission: notificationPermission,
    hasAskedPermission,
    showNotificationPrompt,
    isComplete,
    outcome: notifyOutcome,
  });
  const notifyPromise = resolveNotifyPromisePlacement(notifyControl, seriesDays);

  const handleDismissNotificationPrompt = () => {
    if (notificationPromptTimerRef.current) {
      clearTimeout(notificationPromptTimerRef.current);
      notificationPromptTimerRef.current = null;
    }

    setHasAskedPermission(true);
    setShowNotificationPrompt(false);
  };

  // ========== GENERATION COMPLETE HANDLER ==========

  const handleGenerationComplete = useCallback((result: InitialArcResult, session = generationSessionRef.current) => {
    if (!isSyncSessionCurrent(session)) return;
    // Store, scripture bookkeeping, in-flight record and session are landed by
    // the shared helper (Today lands the same job the same way after "Go home").
    let applied;
    const requestId = answeredRequestIdRef.current;
    try {
      applied = applyInitialArcResult(result, {
        user,
        devotionalLength,
        session,
        answersCurrentRequest: requestId !== null && requestId === readInitialGenerationRequestId(),
      });
    } catch (err) {
      if (isGenerationSessionInvalidatedError(err)) return;
      if (err instanceof DeletedSeriesResultError) {
        // The reader deleted this series: its job is done, as on Today's
        // watch, and nothing is left to wait for here.
        clearInflightGenerationJob();
        if (requestId !== null && requestId === readInitialGenerationRequestId()) clearInitialGenerationRequestId();
        clearGenerationSession();
        abandonAutoTrialIntentForDeletedSeries(result.devotionalId ?? '', Date.now());
        router.replace('/(tabs)/(today)');
        return;
      }
      throw err;
    }
    const { devotionalId, seriesTitle, day1 } = applied;

    // Update UI state
    setLandedRevealId(devotionalId);
    setDevotionalTitle(seriesTitle);
    setCurrentSeriesTitle(seriesTitle);
    setPendingNotification({ title: seriesTitle });
    setIsGenerating(false);
    setIsComplete(true);
    setIsReconnecting(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    void logBugEvent('generation', 'server-generation-complete', {
      devotionalId,
      title: seriesTitle,
      dayTitle: day1.title,
    });
  }, [user, devotionalLength, clearGenerationSession, router]);

  // ========== POLLING LOGIC ==========

  const startPolling = useCallback((jobId: string) => {
    const session = generationSessionRef.current;
    // After "Go home — we'll keep writing" Today owns the watch. A job that
    // resolves on this unmounted screen — a submission, a retry, an adopted
    // job — has recorded itself for Today and must not poll here too.
    if (leftForHomeRef.current) {
      logger.log('[generating] Job resolved after the reader went home; Today owns the watch:', jobId);
      return;
    }
    if (!isSyncSessionCurrent(session)) return;
    if (pollingRef.current) return;
    pollingRef.current = true;
    const run = ++pollRunRef.current;
    unknownStatusCountRef.current = 0;
    consecutiveNetworkErrorsRef.current = 0;
    observedJobStateRef.current = 'unobserved';

    // Shared terminal-failure exit: stop polling and surface the error state
    // with a retry path (instead of an infinite spinner). The inflight record
    // is cleared only on a server verdict; a client-side network give-up keeps
    // it so Today can resume a job the server may still be running.
    const failTerminal = (
      message: string,
      phase: string,
      cause?: unknown,
      options: { keepInflight?: boolean } = {},
    ) => {
      pollingRef.current = false;
      if (!isSyncSessionCurrent(session)) return;
      logger.error(`[generating] ${phase}:`, message);
      if (!options.keepInflight) clearInflightGenerationJob();
      failGenerationSession(message);
      void logBugError('generation', cause instanceof Error ? cause : new Error(message), { jobId, phase });
      setIsGenerating(false);
      setIsReconnecting(false);
      setError(message);
      // Every caller but the network give-up is a verdict.
      setErrorIsServerVerdict(!options.keepInflight);
      setCanRetry(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    };

    // Liveness check. Time alone never fails the job: past the threshold the
    // UI softens to "still writing" and polling continues at the slow tier.
    // Only a run of failed status requests ends the wait client-side; a
    // server 'failed' status stays authoritative via evaluateGenerationPoll.
    const assessDeadline = (): GenerationDeadlineDecision => {
      const decision = evaluateGenerationDeadline({
        elapsedMs: Date.now() - pollStartTime.current,
        maxDurationMs: longRunningAfterMs,
        consecutiveNetworkErrors: consecutiveNetworkErrorsRef.current,
      });
      setIsLongRunning(decision === 'long-running');
      return decision;
    };

    const poll = async () => {
      assessDeadline();

      try {
        const status = await pollJobStatus(jobId, session);
        // Polling stopped (or restarted) while this request was in flight:
        // the response belongs to a chain that no longer exists.
        if (!pollingRef.current || pollRunRef.current !== run) return;
        if (!isSyncSessionCurrent(session)) return;
        consecutiveNetworkErrorsRef.current = countConsecutiveNetworkErrors(consecutiveNetworkErrorsRef.current, true);
        const { outcome, consecutiveUnknown } = evaluateGenerationPoll({
          status: status.status,
          result: status.result,
          error: status.error,
          canRetry: status.canRetry,
          fallbackDevotionalId: useUnfoldStore.getState().generationSession.devotionalId,
          dayNumber: 1,
          priorConsecutiveUnknown: unknownStatusCountRef.current,
        });
        unknownStatusCountRef.current = consecutiveUnknown;

        switch (outcome.kind) {
          case 'complete':
            observedJobStateRef.current = 'complete';
            pollingRef.current = false;
            handleGenerationComplete(outcome.result, session);
            return;

          case 'invalid-result':
            // Complete-without-result OR an unreconcilable result: terminal, not
            // a re-poll loop.
            observedJobStateRef.current = 'invalid-result';
            failTerminal(INITIAL_ARC_INVALID_RESULT_MESSAGE, 'server-poll-invalid-result');
            return;

          case 'failed': {
            // The server's verdict — the only thing that fails a job.
            observedJobStateRef.current = 'failed';
            pollingRef.current = false;
            if (!isSyncSessionCurrent(session)) return;
            const errorMsg = outcome.error;
            logger.error('[generating] Server job failed:', errorMsg);
            clearInflightGenerationJob();
            failGenerationSession(errorMsg);
            void logBugError('generation', new Error(errorMsg), { jobId, phase: 'server-poll' });
            setIsGenerating(false);
            setIsReconnecting(false);
            setError(errorMsg);
            setErrorIsServerVerdict(true);
            setCanRetry(outcome.canRetry);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
            return;
          }

          case 'unknown-terminal':
            observedJobStateRef.current = 'unknown-terminal';
            failTerminal(INITIAL_ARC_UNKNOWN_STATUS_MESSAGE, 'server-poll-unknown-status');
            return;

          case 'waiting':
          case 'unknown-retry':
          default:
            // Still pending / processing (or a tolerated unknown) -- poll again.
            // Cadence escalates with the job's age (3s -> 5s -> 8s, jittered
            // after the first minute); pollStartTime resets per job.
            observedJobStateRef.current = 'alive';
            pollTimerRef.current = setTimeout(poll, getNextPollDelayMs(Date.now() - pollStartTime.current));
            return;
        }
      } catch (err) {
        if (!pollingRef.current || pollRunRef.current !== run) return;
        if (isGenerationSessionInvalidatedError(err) || !isSyncSessionCurrent(session)) return;
        const errorMsg = err instanceof Error ? err.message : String(err);
        if (classifyPollFailure(err) === 'job-gone') {
          // The server answered and does not hold this job (404: a deleted
          // row, another environment or device id; 400: an id it cannot
          // parse). A verdict, not connectivity: the record is dropped and no
          // job is pending, so Try again submits fresh and Go home clears the
          // session, instead of keeping a record nothing will ever resolve.
          observedJobStateRef.current = 'unknown-terminal';
          setPendingJobId(null);
          failTerminal(INITIAL_ARC_JOB_NOT_FOUND_MESSAGE, 'server-poll-not-found', err);
          return;
        }
        consecutiveNetworkErrorsRef.current = countConsecutiveNetworkErrors(consecutiveNetworkErrorsRef.current, false);
        if (assessDeadline() === 'network-error') {
          // We cannot reach the server; that is not a verdict on the job, so
          // the inflight record survives for "Try again" (re-poll) and Today.
          failTerminal(INITIAL_ARC_UNREACHABLE_MESSAGE, 'server-poll-unreachable', err, { keepInflight: true });
          return;
        }
        logger.warn(
          `[generating] Poll error ${consecutiveNetworkErrorsRef.current}/${MAX_CONSECUTIVE_POLL_NETWORK_ERRORS} (will retry):`,
          errorMsg,
        );

        // Keep polling on transient errors -- the server job is still running
        // (doubled cadence, as before)
        pollTimerRef.current = setTimeout(poll, getNextPollDelayMs(Date.now() - pollStartTime.current) * 2);
      }
    };

    poll();
  }, [handleGenerationComplete, failGenerationSession, longRunningAfterMs]);

  // ========== JOB SUBMISSION ==========

  useEffect(() => {
    if (!user) {
      // The persisted user normally hydrates within a frame. If it never
      // arrives, don't sit on an infinite spinner — the network give-up lives
      // inside poll(), which never starts here. Surface the error state after a
      // short grace so the user still gets a retry / go-home path.
      const graceTimer = setTimeout(() => {
        if (jobSubmittedRef.current) return;
        logger.warn('[generating] No user after grace period — showing error state');
        setIsGenerating(false);
        setIsReconnecting(false);
        setError('We couldn’t load your details. Please try again.');
        setErrorIsServerVerdict(false);
        setCanRetry(true);
      }, NO_USER_GRACE_MS);
      return () => clearTimeout(graceTimer);
    }

    if (jobSubmittedRef.current) return;
    jobSubmittedRef.current = true;
    generationSessionRef.current = captureSyncSession();

    // Resume an in-flight job (app-kill recovery, or a record the reader once
    // left for Today — this screen owns the wait whenever it is on screen),
    // land on the job a failure push named, send a stale push home, or submit
    // fresh. The record carries no expiry: the first poll asks the server,
    // which alone decides the job's fate.
    // A push is judged stale against the generation session and the series
    // already in the store, never against currentDevotionalId: onboarding's
    // sample and a finished journey are "current" too, and read as moved on.
    if (autoTrialHandoffId) {
      return;
    }
    const entry = resolveEntryNow(params);
    if (entry.kind === 'resume') {
      const { inflight } = entry;
      logger.log('[generating] Resuming inflight job from MMKV:', inflight.jobId);
      // The request this job answered, so a verdict on it can retire that
      // request and no newer one.
      answeredRequestIdRef.current = requestAnsweredByInflightJob(inflight, readInitialGenerationRequestId());
      if (inflight.devotionalId) {
        startGenerationSession({ devotionalId: inflight.devotionalId, totalDays: user.devotionalLength });
      }
      setPendingJobId(inflight.jobId);
      pollStartTime.current = inflight.submittedAt;
      startPolling(inflight.jobId);
      return stopOwnedPolling;
    }

    if (entry.kind === 'stale-push') {
      // "We hit a snag" outlived the job it names: iOS keeps the push after
      // Start over already wrote a new series, or another job is in flight.
      // Try again on the old job would resurrect a superseded series, so
      // Today reconciles whatever is current or in flight instead.
      logger.log('[generating] Ignoring a failure push for a superseded job:', entry.jobId);
      void logBugEvent('generation', 'generation-failed-push-stale', { jobId: entry.jobId });
      router.replace('/(tabs)/(today)');
      return;
    }

    if (entry.kind === 'poll-from-push') {
      // The push named a job and every terminal exit clears the inflight
      // record, so poll that job by id instead of submitting a duplicate. The
      // push is not the verdict: iOS keeps it in Notification Center after a
      // retry or a fresh start already resolved the job, so the server's
      // status decides. A failed job lands with the server's error text and
      // retry budget, a complete one opens the devotional, a re-queued one
      // keeps waiting. Asserting failure here made Try again 409-loop on a
      // complete job and resurrect a superseded one.
      logger.log('[generating] Polling the job a failure push named:', entry.jobId);
      void logBugEvent('generation', 'generation-failed-push-landing', { jobId: entry.jobId });
      if (entry.devotionalId) {
        startGenerationSession({ devotionalId: entry.devotionalId, totalDays: user.devotionalLength });
      }
      setPendingJobId(entry.jobId);
      pollStartTime.current = Date.now();
      startPolling(entry.jobId);
      return stopOwnedPolling;
    }

    const origin = generationSessionRef.current;
    let effectActive = true;

    const submitJob = async (attempt = 0) => {
      try {
        void logBugEvent('generation', 'server-generation-start', { jobType: 'initial_arc' });
        // Persist before the POST so a close during submit can resume the same request.
        const requestId = ensureInitialGenerationRequestId();

        const { jobId, devotionalId: submittedDevotionalId } = await submitGenerationJob({
          requestId,
          dayNumber: 1,
          jobType: 'initial_arc',
          userContext: buildInitialArcUserContext(user),
          session: origin,
        });

        if (!isSyncSessionCurrent(origin)) return;
        answeredRequestIdRef.current = requestId;

        const devotionalId = requireCanonicalDevotionalId(submittedDevotionalId, 'initial devotional job submission');

        // Persist inflight job to MMKV for app-kill recovery. Written before
        // the session starts so Today, which re-reads the record when the
        // session changes, never sees the session without the record.
        recordJob(jobId, devotionalId);
        // A "Start a new series" choice waits for the series the server named
        // for this request: only its result ends the old one.
        bindReplacementSeries(devotionalId);
        startGenerationSession({ devotionalId, totalDays: user.devotionalLength });
        logger.log('[generating] Job submitted:', jobId);

        setPendingJobId(jobId);
        setIsReconnecting(false);
        updateGenerationSessionProgress({ title: GENERATING_SESSION_TITLE_PLACEHOLDER });

        // Reset poll start time and start polling
        pollStartTime.current = Date.now();
        startPolling(jobId);
      } catch (err) {
        if (isGenerationSessionInvalidatedError(err) || !isSyncSessionCurrent(origin)) return;
        const failure = resolveGenerationSubmitFailure(err);
        if (failure.kind === 'adopt-existing') {
          // The server already has a job for this user/day. Adopt it instead of
          // dead-ending on an error that would resubmit from scratch on retry.
          const existingJobId = failure.jobId;
          answeredRequestIdRef.current = readInitialGenerationRequestId();
          logger.log('[generating] Submission reports an existing job; adopting it:', existingJobId);
          void logBugEvent('generation', 'generation-adopt-existing-job', { existingJobId });
          const sessionDevotionalId = useUnfoldStore.getState().generationSession.devotionalId;
          try {
            // The completed result may already be available — recover it directly.
            const recovered = sessionDevotionalId
              ? await recoverCompletedGenerationResult({
                  devotionalId: sessionDevotionalId,
                  dayNumber: 1,
                  existingJobId,
                  session: origin,
                })
              : null;
            if (!isSyncSessionCurrent(origin)) return;
            if (recovered) {
              handleGenerationComplete(recovered, origin);
              return;
            }
          } catch (recoverErr) {
            if (isGenerationSessionInvalidatedError(recoverErr) || !isSyncSessionCurrent(origin)) return;
            logger.warn('[generating] Existing-job recovery failed; will poll instead:', recoverErr);
          }
          if (!isSyncSessionCurrent(origin)) return;
          // Not ready yet (or no known devotionalId) — poll the existing job.
          recordJob(existingJobId, sessionDevotionalId ?? undefined);
          setPendingJobId(existingJobId);
          setIsReconnecting(false);
          pollStartTime.current = Date.now();
          startPolling(existingJobId);
          return;
        }

        const errorMessage = failure.message;
        if (attempt === 0 && isTransientGenerationError(errorMessage)) {
          if (!effectActive) return;
          logger.warn('[generating] Initial job submission lost connection; retrying once:', errorMessage);
          setIsReconnecting(true);
          submitRetryTimerRef.current = setTimeout(() => {
            submitRetryTimerRef.current = null;
            if (!effectActive || !isSyncSessionCurrent(origin)) return;
            void submitJob(attempt + 1);
          }, INITIAL_SUBMIT_RETRY_DELAY_MS);
          return;
        }
        logger.error('[generating] Job submission failed:', errorMessage);
        clearInflightGenerationJob();
        failGenerationSession(errorMessage);
        void logBugError('generation', err, { jobType: 'initial_arc', phase: 'server-job-submission' });
        setIsGenerating(false);
        setIsReconnecting(false);
        setError(errorMessage);
        setErrorIsServerVerdict(false);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    };

    submitJob();

    return () => {
      effectActive = false;
      stopOwnedPolling();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasUser]);

  // ========== HANDLERS ==========

  const [isNavigating, setIsNavigating] = useState(false);

  const legacyBeginDayOne = () => {
    if (isNavigating) return;
    setIsNavigating(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    // Name the series that landed; without it Reading opens whatever is current.
    router.replace(landedRevealId
      ? { pathname: '/(tabs)/(today)/reading', params: { devotionalId: landedRevealId } }
      : '/(tabs)/(today)/reading');
  };

  const legacyTryAgain = async () => {
    if (isGenerating) return;
    void logBugEvent('generation', 'generation-user-retry', { pendingJobId });

    stopOwnedPolling();
    const origin = captureSyncSession();
    generationSessionRef.current = origin;

    setError(null);
    setIsReconnecting(true);
    setIsGenerating(true);

    // Reset poll start time for retry
    pollStartTime.current = Date.now();

    // Never create a duplicate series: with a known job the server's last word
    // on it decides between re-polling (client lost contact) and POST /retry
    // (server verdict). Only with no job at all do we submit, and the server
    // dedups that too (active-job 200 / completed-day 409 + existingJobId).
    const action = resolveGenerationRetryAction({ pendingJobId, observedState: observedJobStateRef.current });

    try {
      if (action.kind === 'resume-poll') {
        // The give-up kept the record, so nothing is written here; the
        // session moves off the failure while the same job is asked again.
        logger.log('[generating] Re-polling job after a client-side give-up:', action.jobId);
        updateGenerationSessionProgress({});
        startPolling(action.jobId);
      } else if (action.kind === 'retry-existing') {
        // Retry existing job on the server
        const { jobId } = await retryJob(action.jobId, origin);
        if (!isSyncSessionCurrent(origin)) return;
        logger.log('[generating] Job retried:', jobId);
        recordJob(jobId, useUnfoldStore.getState().generationSession.devotionalId ?? undefined);
        // The session sat on the failure while the job is running again.
        // Moving it back to running is also what tells Today, which re-reads
        // the record when the session moves, to swap the failed card for the
        // preparing one when the reader already went home.
        updateGenerationSessionProgress({ title: GENERATING_SESSION_TITLE_PLACEHOLDER });
        setPendingJobId(jobId);
        startPolling(jobId);
      } else {
        // No job ID -- resubmit from scratch
        jobSubmittedRef.current = false;
        clearGenerationSession();
        // Force re-run of the submission effect by resetting the ref
        // The useEffect watching `user` will pick this up since we reset the ref
        // We need a small state change to trigger re-evaluation
        setIsReconnecting(false);
        setIsGenerating(true);
        // Re-trigger submission
        if (user) {
          // Same builder as the primary path — a retried generation must not
          // silently lose the personalization fields (review finding: this
          // branch was missed in the buildInitialArcUserContext refactor).
          const requestId = ensureInitialGenerationRequestId();
          const { jobId, devotionalId: submittedDevotionalId } = await submitGenerationJob({
            requestId,
            dayNumber: 1,
            jobType: 'initial_arc',
            userContext: buildInitialArcUserContext(user),
            session: origin,
          });

          if (!isSyncSessionCurrent(origin)) return;
          answeredRequestIdRef.current = requestId;

          const devotionalId = requireCanonicalDevotionalId(submittedDevotionalId, 'retry initial devotional job submission');
          // Record before the session starts, as on first submission.
          recordJob(jobId, devotionalId);
          bindReplacementSeries(devotionalId);
          startGenerationSession({ devotionalId, totalDays: user.devotionalLength });
          logger.log('[generating] Re-submitted job:', jobId);
          setPendingJobId(jobId);
          startPolling(jobId);
        }
      }
    } catch (err) {
      if (isGenerationSessionInvalidatedError(err) || !isSyncSessionCurrent(origin)) return;
      const errorMessage = err instanceof Error ? err.message : String(err);
      logger.error('[generating] Retry failed:', errorMessage);
      // A failed retry request is not a verdict on the job: keep the record
      // for a known job so Today can resume it; clear it only with no job.
      if (resolveRetryFailureCleanup(action) === 'clear') clearInflightGenerationJob();
      failGenerationSession(errorMessage);
      setIsGenerating(false);
      setIsReconnecting(false);
      setError(errorMessage);
      // The server refusing a retry because the job spent them all is its
      // final verdict on that job, and no retry is left to offer. Any other
      // failure leaves the job unanswered.
      const retriesSpent = isRetryLimitRefusal(err);
      setErrorIsServerVerdict(retriesSpent);
      if (retriesSpent) setCanRetry(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  const legacySetUpSeries = () => {
    if (isGenerating) return;
    void logBugEvent('generation', 'generation-restart-onboarding');
    stopOwnedPolling();
    // The job is abandoned, not finished: the record stays, marked superseded,
    // so the "We hit a snag" push iOS keeps for it cannot poll it back to life
    // and re-run the answers the reader just walked away from. The fresh
    // submission's own write replaces it.
    supersedeInflightGenerationJob(pendingJobId);
    // Retiring the request also releases a waiting "Start a new series"
    // choice from the abandoned series: the new answers' series binds it.
    clearInitialGenerationRequestId();
    clearGenerationSession();
    setError(null);
    router.replace('/onboarding');
  };

  const legacyGoToToday = () => {
    if (isGenerating) return;
    void logBugEvent('generation', 'generation-abandoned-go-home');
    stopOwnedPolling();
    const cleanup = resolveGoHomeCleanup({ pendingJobId, observedState: observedJobStateRef.current });
    if (cleanup === 'clear') {
      clearInflightGenerationJob();
      clearGenerationSession();
      // The server has ruled on this request, and resubmitting its id only
      // returns the same job, so Today's create and resume taps looped back
      // here. A request that never got an answer keeps its id: the POST may
      // have created a job, and the same id finds it instead of a second one.
      // A verdict retires only the id this screen's submission was answered
      // under; an older push's job says nothing about a newer request.
      if (errorIsServerVerdict && answeredRequestIdRef.current === readInitialGenerationRequestId()) {
        clearInitialGenerationRequestId();
      }
    } else {
      // We only lost contact with the server; it may still own this job.
      // Keep the record, marked for Today so it watches the job from there
      // instead of reading app-kill recovery and bouncing back here, and move
      // the session off the failure the reader just left so Today shows the
      // preparing card while it asks the server itself.
      markInflightJobLeftForHome();
      updateGenerationSessionProgress({});
      logger.log('[generating] Leaving with a possibly live job in flight:', pendingJobId);
    }
    router.replace('/(tabs)/(today)');
  };

  // "Go home — we'll keep writing" (waiting state). The record stays, marked
  // leftForHome, so the server job keeps running and Today shows the
  // preparing card and watches it instead of bouncing back here. Nothing is
  // awaited and no permission prompt sits on this path: the tap must always
  // leave this screen.
  const legacyLeaveForHome = () => {
    leftForHomeRef.current = true;
    stopOwnedPolling();
    const record = markInflightJobLeftForHome();
    void logBugEvent('generation', 'generation-left-for-home', {
      jobId: record?.jobId ?? pendingJobId,
      notificationPermission,
      hasAskedPermission,
    });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.replace('/(tabs)/(today)');
  };

  const actions = autoTrialHandoffId ? {
    beginDayOne: auto.beginDayOne,
    tryAgain: auto.tryAgain,
    setUpSeries: auto.setUpSeries,
    goToToday: auto.goToToday,
    leaveForHome: auto.goToToday,
  } : {
    beginDayOne: legacyBeginDayOne,
    tryAgain: legacyTryAgain,
    setUpSeries: legacySetUpSeries,
    goToToday: legacyGoToToday,
    leaveForHome: legacyLeaveForHome,
  };
  const handleBeginReading = actions.beginDayOne;
  const handleRetry = actions.tryAgain;
  const handleRetryFromOnboarding = actions.setUpSeries;
  const handleGoHome = actions.goToToday;
  const handleLeaveForHome = actions.leaveForHome;

  // ========== RENDER: ERROR STATE ==========

  if (error) {
    const displayError = toFriendlyOnboardingGenerationError(error);
    // A server verdict is never a lost connection, whatever its text says. A
    // provider timeout reads like one, and hiding Start over for it left Go
    // home as the only way out once the retries were spent.
    const isConnectionError = !errorIsServerVerdict
      && displayError.toLowerCase().includes('connection');
    return (
      <View style={genStyles.transparentFlex}>
        <SafeAreaView style={genStyles.errorSafeArea}>
          {/* Error icon */}
          <View style={genStyles.errorIcon}>
            <WarningCircleIcon size={IconSize['3xl']} color={colors.accent} weight="light" />
          </View>

          <Text style={[genStyles.errorTitle, { color: colors.text }]}>
            {isConnectionError ? 'Lost\u00A0connection' : 'Something went\u00A0wrong'}
          </Text>
          <Text style={[genStyles.errorMessage, { color: colors.textMuted }]}>
            {displayError}
          </Text>

          {canRetry && (
            <TouchableOpacity activeOpacity={PressOpacity.default}
              onPress={handleRetry}
              disabled={isGenerating}
              accessibilityState={{ disabled: isGenerating }}
              accessibilityLabel="Try again"
              accessibilityRole="button"
              style={[genStyles.retryButton, { backgroundColor: colors.buttonBackground, opacity: isGenerating ? 0.6 : 1 }]}
            >
              <Text style={[genStyles.retryButtonText, { color: colors.contrastText }]}>
                Try again
              </Text>
            </TouchableOpacity>
          )}

          {!isConnectionError && (
            <TouchableOpacity activeOpacity={PressOpacity.default}
              onPress={handleRetryFromOnboarding}
              disabled={isGenerating}
              accessibilityState={{ disabled: isGenerating }}
              accessibilityLabel="Start over with new answers"
              accessibilityRole="button"
              style={[genStyles.startOverButton, { opacity: isGenerating ? 0.6 : 1 }]}
            >
              <Text style={[genStyles.startOverText, { color: colors.textMuted }]}>
                Start over with new answers
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity activeOpacity={PressOpacity.default}
            onPress={handleGoHome}
            disabled={isGenerating}
            accessibilityState={{ disabled: isGenerating }}
            accessibilityLabel="Go home"
            accessibilityRole="button"
            style={[genStyles.startOverButton, genStyles.startAligned, { opacity: isGenerating ? 0.6 : 1, marginTop: Spacing['2'] }]}
          >
            <Text style={[genStyles.startOverText, { color: colors.textMuted }]}>
              Go home
            </Text>
          </TouchableOpacity>
        </SafeAreaView>
      </View>
    );
  }

  // ========== RENDER: COMPLETE STATE ==========

  if (isComplete) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        {landedRevealId && <RevealBackdrop variant="prism" />}
        <SafeAreaView style={{ flex: 1, justifyContent: 'space-between' }} edges={['top', 'bottom']}>
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'flex-start', paddingHorizontal: Spacing['8'] }}>
            <Animated.View entering={entering(FadeIn.duration(Narrative.reveal).delay(Delay.sm))} style={{ marginBottom: Spacing['7'] }}>
              <Text
                style={{
                  ...Typography.cardMeta,
                  color: colors.textMuted,
                  textAlign: 'left',
                }}
              >
                Your {seriesLengthPhrase(autoReadyDays ?? user?.devotionalLength ?? 0)} series
              </Text>
            </Animated.View>

            <Animated.View entering={entering(FadeIn.duration(Narrative.sweep).delay(beat(2)))}>
              <Text
                style={{
                  fontFamily: FontFamily.display,
                  fontSize: FontSize['4xl'],
                  color: colors.text,
                  textAlign: 'left',
                  lineHeight: Leading[48],
                  letterSpacing: Tracking.display,
                }}
              >
                {devotionalTitle}
              </Text>
            </Animated.View>

            {/* Decorative accent line */}
            <Animated.View
              entering={entering(FadeIn.duration(Narrative.reveal).delay(beat(4)))}
              style={{
                width: 40,
                height: 2,
                backgroundColor: colors.accent,
                marginTop: Spacing['10'],
                marginBottom: Spacing['10'],
                borderRadius: Radius.full,
              }}
            />

            <AnimatedText
              entering={entering(FadeIn.duration(Narrative.reveal).delay(beat(5)))}
              style={{
                fontFamily: FontFamily.bodyItalic,
                fontSize: FontSize.base,
                color: colors.textMuted,
                textAlign: 'left',
                lineHeight: Leading[24],
              }}
            >
              {'Crafted with care,\nready when\u00A0you\u00A0are.'}
            </AnimatedText>
          </View>

          <View style={{ paddingHorizontal: Spacing['6'], paddingBottom: Spacing['4'] }}>
            <TouchableOpacity activeOpacity={PressOpacity.default}
              onPress={handleBeginReading}
              disabled={isNavigating}
              accessibilityState={{ disabled: isNavigating }}
              accessibilityLabel="Begin Day 1"
              accessibilityRole="button"
              style={{
                backgroundColor: colors.accent,
                paddingVertical: Spacing[5],
                borderRadius: Radius['2xl'],
                opacity: isNavigating ? 0.6 : 1,
              }}
            >
              <Text
                style={{
                  fontFamily: FontFamily.uiMedium,
                  fontSize: FontSize.body,
                  color: colors.background,
                  textAlign: 'center',
                }}
              >
                Begin Day 1
              </Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  // ========== RENDER: LOADING / GENERATING STATE ==========

  return (
    <View style={{ flex: 1, backgroundColor: 'transparent' }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'flex-start',
            alignItems: 'center',
            paddingTop: Spacing['6'],
            paddingHorizontal: Spacing['8'],
            paddingBottom: Spacing['10'],
          }}
          showsVerticalScrollIndicator={false}
        >

          <View style={genStyles.rippleContainer}>
            <GenerationPulse color={colors.accent} active={isGenerating && !isComplete} />
          </View>

          {/* Rotating contemplative message -- swapped for reconnecting msg when
              auto-retrying, or for the soft "still writing" line once the job
              outlives the long-running threshold (never an error). */}
          <View style={{ minHeight: 28, width: '100%', maxWidth: 420, justifyContent: 'center', marginBottom: Spacing['3'] }}>
            {isReconnecting ? (
              <AnimatedText
                key="reconnecting"
                entering={entering(FadeIn.duration(Narrative.reveal))}
                style={{
                  fontFamily: FontFamily.bodyItalic,
                  fontSize: FontSize.body,
                  color: colors.text,
                  textAlign: 'center',
                }}
              >
                {'Reconnecting\u2026'}
              </AnimatedText>
            ) : showLongRunning ? (
              <AnimatedText
                key="long-running"
                entering={entering(FadeIn.duration(Narrative.reveal))}
                accessibilityLiveRegion="polite"
                style={{
                  fontFamily: FontFamily.bodyItalic,
                  fontSize: FontSize.body,
                  color: colors.text,
                  textAlign: 'center',
                }}
              >
                {LONG_RUNNING_MESSAGE}
              </AnimatedText>
            ) : (
              <AnimatedText
                key={messageIndex}
                entering={entering(FadeIn.duration(Narrative.reveal))}
                exiting={exiting(FadeOut.duration(Duration.slow))}
                style={{
                  fontFamily: FontFamily.bodyItalic,
                  fontSize: FontSize.body,
                  color: colors.text,
                  textAlign: 'center',
                }}
              >
                {waitingMessages[messageIndex]}
              </AnimatedText>
            )}
          </View>

          {/* Fixed wait estimate. It sits outside the keyed message above, so
              a message change never remounts it and VoiceOver reads it once. */}
          <Text style={[genStyles.waitLine, { color: colors.textMuted }]}>
            {resolveGeneratingWaitCopy(seriesDays, notifyPromise)}
          </Text>

          {/* Series title reveal -- shows when server returns title from arc.
              Ternary, not `&&`: the empty-string default would otherwise be
              emitted as a bare text node inside this View. */}
          {currentSeriesTitle ? (
            <Animated.View
              entering={entering(FadeIn.duration(Narrative.linger))}
              style={{ width: '100%', maxWidth: 420, alignItems: 'center', marginBottom: Spacing['3'] }}
            >
              <Text
                style={{
                  fontFamily: FontFamily.display,
                  fontSize: FontSize.headline,
                  color: colors.text,
                  textAlign: 'center',
                  lineHeight: Leading[36],
                  letterSpacing: Tracking.snug,
                }}
              >
                {currentSeriesTitle}
              </Text>
            </Animated.View>
          ) : null}

          {/* The exit stays above notification updates so its position is stable. */}
          {isGenerating && !isComplete && (
            <Animated.View
              entering={entering(FadeIn.duration(Narrative.reveal).delay(beat(6)))}
              style={genStyles.waitingActions}
            >
              <TouchableOpacity
                activeOpacity={PressOpacity.default}
                onPress={handleLeaveForHome}
                accessibilityRole="button"
                accessibilityLabel={resolveGeneratingGoHomeLabel(pendingJobId != null)}
                accessibilityHint={pendingJobId ? resolveAcceptedGenerationExitCopy(notifyPromise) : undefined}
                style={pendingJobId
                  ? [genStyles.continueButton, { backgroundColor: colors.buttonBackground }]
                  : genStyles.secondaryAction}
              >
                <Text style={pendingJobId
                  ? [genStyles.continueButtonText, { color: colors.contrastText }]
                  : [genStyles.secondaryActionText, { color: colors.textMuted }]}
                >
                  {resolveGeneratingGoHomeLabel(pendingJobId != null)}
                </Text>
              </TouchableOpacity>
              <Text style={[genStyles.exitNote, { color: colors.textMuted }]}>
                {pendingJobId
                  ? resolveAcceptedGenerationExitCopy(notifyPromise)
                  : resolveGeneratingCloseCopy(false)}
              </Text>

              {notifyControl === 'prompt' && (
                <Animated.View
                  entering={entering(FadeIn.duration(Duration.normal))}
                  style={genStyles.notificationPrompt}
                >
                  {/* Keep the notification prompt unboxed. */}
                  <View style={genStyles.notificationHeading}>
                    <BellIcon size={IconSize.md} color={colors.textMuted} weight="light" />
                    <Text style={[genStyles.notificationPromptText, { color: colors.textMuted }]}>
                      Want a nudge when it’s ready?
                    </Text>
                  </View>
                  <View style={genStyles.notificationChoices}>
                    <TouchableOpacity
                      activeOpacity={PressOpacity.default}
                      onPress={handleRequestNotifications}
                      accessibilityLabel="Notify me when ready"
                      accessibilityRole="button"
                      style={[genStyles.notificationOptIn, { borderColor: colors.border }]}
                    >
                      <Text style={[genStyles.secondaryActionText, { color: colors.text }]}>
                        Notify me
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      activeOpacity={PressOpacity.default}
                      onPress={handleDismissNotificationPrompt}
                      accessibilityLabel="I'll wait"
                      accessibilityRole="button"
                      style={genStyles.secondaryAction}
                    >
                      <Text style={[genStyles.secondaryActionText, { color: colors.textMuted }]}>
                        I’ll wait
                      </Text>
                    </TouchableOpacity>
                  </View>
                </Animated.View>
              )}

              {notifyControl === 'pending' && (
                <NotifyNote
                  entering={entering(FadeIn.duration(Duration.normal).delay(beat(2)))}
                  colors={colors}
                  text={NOTIFY_NOTE_COPY.pending}
                  icon={<ActivityIndicator size="small" color={colors.textMuted} />}
                />
              )}

              {notifyControl === 'denied' && (
                <NotifyNote
                  entering={entering(FadeIn.duration(Duration.normal))}
                  colors={colors}
                  text={NOTIFY_NOTE_COPY.denied}
                  gap={Spacing['1']}
                >
                  <TouchableOpacity
                    activeOpacity={PressOpacity.default}
                    onPress={handleOpenNotificationSettings}
                    accessibilityRole="button"
                    accessibilityLabel="Open Settings to turn on notifications"
                    style={genStyles.secondaryAction}
                  >
                    <Text style={[genStyles.secondaryActionText, { color: colors.text }]}>
                      Open Settings
                    </Text>
                  </TouchableOpacity>
                </NotifyNote>
              )}

              {(notifyControl === 'registration-failed' || notifyControl === 'registration-unavailable') && (
                <NotifyNote
                  entering={entering(FadeIn.duration(Duration.normal))}
                  colors={colors}
                  text={NOTIFY_NOTE_COPY[notifyControl]}
                />
              )}

              {/* An accepted job says the promise in its exit copy, a long series on the wait line. */}
              {notifyPromise === 'exit' && !pendingJobId && (
                <NotifyNote
                  entering={entering(FadeIn.duration(Duration.normal))}
                  colors={colors}
                  text="We’ll notify you when your first devotional is ready."
                />
              )}

              {(notifyControl === 'link'
                || notifyControl === 'registration-failed'
                || notifyControl === 'registration-unavailable') && (
                <TouchableOpacity
                  activeOpacity={PressOpacity.default}
                  onPress={handleRequestNotifications}
                  accessibilityRole="button"
                  accessibilityLabel="Notify me when ready"
                  style={genStyles.secondaryAction}
                >
                  <Text style={[genStyles.secondaryActionText, { color: colors.textMuted }]}>
                    {notifyControl === 'link' ? 'Notify me when it’s ready' : 'Try notifications again'}
                  </Text>
                </TouchableOpacity>
              )}
            </Animated.View>
          )}

          {/* ========== SAMPLE DEVOTIONAL PREVIEW ========== */}
          {/* Shows after a delay to give users a taste of the devotional format */}
          {showSamplePreview && !isComplete && isGenerating && (
            <Animated.View
              entering={entering(FadeIn.duration(Narrative.linger))}
              style={{
                marginTop: Spacing['10'],
                width: '100%',
                maxWidth: 420,
                alignItems: 'flex-start',
              }}
            >
              {/* Label */}
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  marginBottom: Spacing['4'],
                }}
              >
                <BookOpenTextIcon
                  size={IconSize.md}
                  color={colors.accent}
                  weight="light"
                  style={{ marginRight: Spacing['2'] }}
                />
                <Text
                  style={{
                    fontFamily: FontFamily.uiMedium,
                    fontSize: FontSize.footnote,
                    color: colors.textMuted,
                    flexShrink: 1,
                    lineHeight: Leading[20],
                  }}
                >
                  A sample while you wait
                </Text>
              </View>

              {/* Preview card */}
              <GlassSurface
                radius={Radius.lg}
                style={{
                  width: '100%',
                  padding: Spacing['6'],
                }}
              >
                {/* Scripture reference */}
                <Text
                  style={{
                    ...Typography.cardMeta,
                    color: colors.accent,
                    marginBottom: Spacing['2'],
                  }}
                >
                  {SAMPLE_PREVIEW.scripture}
                </Text>

                {/* Theme title */}
                <Text
                  style={{
                    fontFamily: FontFamily.display,
                    fontSize: FontSize.xl,
                    color: colors.text,
                    marginBottom: Spacing['4'],
                    lineHeight: Leading[28],
                  }}
                >
                  {SAMPLE_PREVIEW.themeTitle}
                </Text>

                {/* Divider */}
                <View
                  style={{
                    height: 1,
                    backgroundColor: colors.border,
                    marginBottom: Spacing['4'],
                  }}
                />

                {/* Devotional paragraphs */}
                {SAMPLE_PREVIEW.paragraphs.map((paragraph, index) => (
                  <Text
                    key={`${paragraph.slice(0, 20)}-${index}`}
                    style={{
                      fontFamily: FontFamily.body,
                      fontSize: FontSize.subhead,
                      color: colors.text,
                      lineHeight: Leading[24],
                      marginBottom: index < SAMPLE_PREVIEW.paragraphs.length - 1 ? Spacing['3'] : Spacing['5'],
                      opacity: 0.9,
                    }}
                  >
                    {paragraph}
                  </Text>
                ))}

                {/* Reflection question — hairline-framed wash, matching the
                    reader's blockquote treatment (no left sliver) */}
                <View
                  style={{
                    backgroundColor: alpha(DarkColors.accent, 0.06),
                    borderRadius: Radius.md,
                    paddingVertical: Spacing['4'],
                    paddingHorizontal: Spacing['5'],
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: alpha(DarkColors.accent, 0.22),
                  }}
                >
                  <Text
                    style={{
                      ...Typography.cardMeta,
                      color: colors.accent,
                      marginBottom: Spacing['2'],
                    }}
                  >
                    Reflect
                  </Text>
                  <Text
                    style={{
                      fontFamily: FontFamily.bodyItalic,
                      fontSize: FontSize.sm,
                      color: colors.textMuted,
                      lineHeight: Leading[22],
                    }}
                  >
                    {SAMPLE_PREVIEW.reflectionQuestion}
                  </Text>
                </View>
              </GlassSurface>

              {/* Reassurance note below card */}
              <AnimatedText
                entering={entering(FadeIn.duration(Narrative.reveal).delay(beat(2)))}
                style={{
                  fontFamily: FontFamily.bodyItalic,
                  fontSize: FontSize.footnote,
                  color: colors.textMuted,
                  textAlign: 'center',
                  marginTop: Spacing['4'],
                  lineHeight: Leading[20],
                }}
              >
                {'Yours will be written just for\u00A0you.'}
              </AnimatedText>
            </Animated.View>
          )}

        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const genStyles = StyleSheet.create({
  transparentFlex: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  errorSafeArea: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing['8'],
  },
  errorIcon: {
    width: 64,
    height: 64,
    borderRadius: Radius.full,
    backgroundColor: alpha(DarkColors.accent, 0.08),
    borderWidth: 1,
    borderColor: alpha(DarkColors.accent, 0.15),
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing['7'],
  },
  errorTitle: {
    fontFamily: FontFamily.display,
    fontSize: FontSize['2xl'],
    letterSpacing: Tracking.snug,
    textAlign: 'center',
    marginBottom: Spacing['3'],
  },
  errorMessage: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.base,
    textAlign: 'center',
    marginBottom: Spacing['10'],
    lineHeight: Leading[24],
    paddingHorizontal: Spacing['2'],
  },
  retryButton: {
    paddingVertical: Spacing[5],
    paddingHorizontal: Spacing['12'],
    borderRadius: Radius.full,
  },
  retryButtonText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.base,
  },
  startOverButton: {
    paddingVertical: Spacing['4'],
    marginTop: Spacing['2'],
  },
  startOverText: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.sm,
  },
  startAligned: {
    justifyContent: 'flex-start',
    alignSelf: 'flex-start',
  },
  waitingActions: {
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
    marginTop: Spacing['6'],
  },
  exitNote: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.sm,
    lineHeight: Leading[22],
    textAlign: 'center',
    marginTop: Spacing['4'],
  },
  waitLine: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.sm,
    lineHeight: Leading[22],
    textAlign: 'center',
    maxWidth: 420,
    marginBottom: Spacing['3'],
  },
  notificationPrompt: {
    width: '100%',
    alignItems: 'center',
    marginTop: Spacing['6'],
  },
  notificationHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing['2'],
  },
  notificationPromptText: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.sm,
    lineHeight: Leading[22],
    flexShrink: 1,
    textAlign: 'center',
  },
  notificationChoices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing['2'],
    marginTop: Spacing['2'],
  },
  notificationOptIn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing['5'],
    paddingVertical: Spacing['3'],
    borderWidth: 1,
    borderRadius: Radius.full,
  },
  secondaryAction: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: Spacing['4'],
    paddingVertical: Spacing['3'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.sm,
    lineHeight: Leading[20],
    textAlign: 'center',
  },
  continueButton: {
    width: '100%',
    minHeight: 52,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing['6'],
    paddingVertical: Spacing['4'],
  },
  continueButtonText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.base,
    textAlign: 'center',
  },
  rippleContainer: {
    width: 200,
    height: 200,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing['6'],
  },

});
