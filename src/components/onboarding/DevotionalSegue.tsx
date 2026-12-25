import { Arrive, Leave } from '@/lib/arrive';
import { AnimatedText } from '@/components/ui/AnimatedText';
import { LightWords } from '@/components/light/LightWords';
import type { WordsArea } from '@/components/light/VerseLights';
import { useSuccessRevealCue } from '@/hooks/useSuccessRevealCue';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, View, StyleSheet, ScrollView, useWindowDimensions } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { Leading, Tracking } from '@/constants/fonts';
import { Type, Typography } from '@/constants/typography';
import { Spacing, Page } from '@/constants/spacing';
import { beat } from '@/constants/animations';
import { ApiError, findCompletedJob, pollJobStatus, retryJob } from '@/lib/generation-api';
import {
  captureSyncSession,
  isGenerationSessionInvalidatedError,
  isSyncSessionCurrent,
} from '@/lib/generation-session';
import { getDeviceId } from '@/lib/mmkv-storage';
import {
  buildOnboardingSampleDevotionalId,
  normalizeOnboardingGenerationJobResult,
  normalizeOnboardingSubmitResult,
  type OnboardingGenerationResult,
  type OnboardingSubmitResult,
} from '@/lib/onboarding-generation-result';
import {
  decideOnboardingSeguePoll,
  runOnboardingSampleFallback,
} from '@/lib/onboarding-segue-poll';
import {
  getOnboardingSampleJob,
  saveOnboardingSampleJob,
} from '@/lib/onboarding-sample-job-store';
import type { ColorTheme } from '@/constants/colors';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Button } from '@/components/ui/Button';
import { Touch } from '@/lib/haptics';
import { smartQuotes } from '@/lib/smart-quotes';

/* ── Types ─────────────────────────────────────────────────────────── */

interface Props {
  name: string;
  colors: ColorTheme;
  jobId: string | null;
  /** Backend-owned devotional id returned when the onboarding job was submitted. */
  devotionalId?: string | null;
  /** If no jobId was provided, call this to submit the generation job and get one. */
  submitFallback?: () => Promise<OnboardingSubmitResult>;
  onDevotionalReady: (result: OnboardingGenerationResult) => void;
  onContinue: () => void;
  /** Goes on with setup when the reading can't be had. Offered only once something has gone wrong. */
  onContinueWithout: () => void;
  /** The reading's own page opens, or is left. The light behind it follows. */
  onOpen?: (open: boolean) => void;
  /** Where the words stand in the window, so the lights go quiet behind them. */
  onWords?: (area: WordsArea) => void;
}

const ANSWERS_ARE_SAFE_LINE = 'Your answers are saved, and you can finish setting up without this reading.';

type GenerationIssueKind = 'submit' | 'poll' | 'failed' | 'timeout' | 'invalid';

type GenerationIssue = {
  kind: GenerationIssueKind;
  title: string;
  message: string;
  actionLabel: string;
  canRetry: boolean;
};

/* ── Constants ─────────────────────────────────────────────────────── */

const openingLine = (name: string) => (name ? `Writing your first reading, ${name}.` : 'Writing your first reading.');
const READY_LINE = 'Your first devotional is ready.';

const STATUS_LINES = [
  'Reading your story…',
  'Choosing scripture for where you are…',
  'Shaping the voice to match yours…',
  'Weaving in what you’re reaching for…',
];

/** Duration each status line is visible (ms). */
const STATUS_HOLD_MS = 1500;
/** Fade in/out duration for each status line (ms). */
const STATUS_FADE_MS = 300;
/** Total cycle per status line: fade-in + hold + fade-out */
const STATUS_CYCLE_MS = STATUS_FADE_MS + STATUS_HOLD_MS + STATUS_FADE_MS;

/** Where the words begin, as a share of the window: under the light. */
const UNDER_THE_LIGHT = 0.36;

/** Delay before the first status line appears, so the reading taking shape is seen first. */
const STATUS_START_DELAY_MS = beat(6);

/**
 * Once the lines above have played, the wait keeps words on screen until the
 * reading arrives. The second line follows if it is still not here: the job
 * runs on the server and is picked up again after a relaunch.
 */
const WAIT_LINE = 'Still writing. This can take a few minutes.';
const WAIT_LEAVE_LINE =
  'You can leave Unfold if you like. Your reading will be here when you come back.';
const WAIT_LEAVE_DELAY_MS = 20_000;
/** Room for both wait lines from the start, so the heading above never moves. */
const WAIT_MIN_HEIGHT = Leading[22] * 3 + Spacing['2'];

/** A reading that is already here waits this long, so the page can be read before it turns. */
const MIN_SHOWN_MS = beat(12);

const POLL_INTERVAL_MS = 3000;
// The onboarding sample can take a few minutes when the backend retries an LLM
// call. 90s was too tight — a job completing at 3m10s was declared a timeout one
// tick after it finished. Give generation real headroom.
const POLL_TIMEOUT_MS = 240_000;
const MAX_CONSECUTIVE_POLL_ERRORS = 4;

function isExistingOnboardingSampleError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 409 &&
    error.code === 'DEVOTIONAL_ALREADY_EXISTS'
  );
}

/* ── Cycling Status Line ───────────────────────────────────────────── */

function CyclingStatusLines({ colors }: { colors: ColorTheme }) {
  const reducedMotion = useReducedMotion();
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Delay before the first line appears
    const initialTimer = setTimeout(() => {
      setCurrentIndex(0);
      setVisible(true);
    }, STATUS_START_DELAY_MS);

    return () => clearTimeout(initialTimer);
  }, []);

  useEffect(() => {
    if (currentIndex < 0 || currentIndex >= STATUS_LINES.length) return;

    // Fade in is handled by Reanimated entering
    // After hold period, fade out
    const holdTimer = setTimeout(() => {
      setVisible(false);
    }, STATUS_FADE_MS + STATUS_HOLD_MS);

    // After full cycle, advance
    const advanceTimer = setTimeout(() => {
      setCurrentIndex((prev) => prev + 1);
      setVisible(true);
    }, STATUS_CYCLE_MS);

    return () => {
      clearTimeout(holdTimer);
      clearTimeout(advanceTimer);
    };
  }, [currentIndex]);

  if (currentIndex >= STATUS_LINES.length) return <WaitLines colors={colors} />;
  if (currentIndex < 0) {
    return <View style={{ minHeight: WAIT_MIN_HEIGHT, marginTop: Spacing['4'] }} />;
  }

  return (
    <View style={{ minHeight: WAIT_MIN_HEIGHT, marginTop: Spacing['4'] }}>
      {visible && (
        <AnimatedText
          key={`status-${currentIndex}`}
          entering={reducedMotion ? undefined : Arrive.soft()}
          exiting={reducedMotion ? undefined : Leave.quick()}
          style={{
            ...Type.block.text.subhead,
            color: colors.textMuted,
            textAlign: 'center',
          }}
        >
          {STATUS_LINES[currentIndex]}
        </AnimatedText>
      )}
    </View>
  );
}

/** What the reader sees while the reading is still being written. */
function WaitLines({ colors }: { colors: ColorTheme }) {
  const reducedMotion = useReducedMotion();
  const [canLeave, setCanLeave] = useState(false);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(WAIT_LINE);
    const timer = setTimeout(() => {
      setCanLeave(true);
      AccessibilityInfo.announceForAccessibility(WAIT_LEAVE_LINE);
    }, WAIT_LEAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  const entering = reducedMotion ? undefined : Arrive.soft();
  const lineStyle = {
    ...Type.block.text.subhead,
    color: colors.textMuted,
    textAlign: 'center' as const,
  };

  return (
    <View style={{ minHeight: WAIT_MIN_HEIGHT, marginTop: Spacing['4'], gap: Spacing['2'] }}>
      <AnimatedText entering={entering} style={lineStyle}>{WAIT_LINE}</AnimatedText>
      {canLeave && <AnimatedText entering={entering} style={lineStyle}>{WAIT_LEAVE_LINE}</AnimatedText>}
    </View>
  );
}

/* ── Main Component ────────────────────────────────────────────────── */

export function DevotionalSegue({
  name,
  colors,
  jobId,
  devotionalId,
  submitFallback,
  onDevotionalReady,
  onContinue,
  onContinueWithout,
  onOpen,
  onWords,
}: Props) {
  const insets = useSafeAreaInsets();
  const { reducedMotion } = useAccessibleAnimation();
  const { height } = useWindowDimensions();

  /* ── State ── */
  const [isReady, setIsReady] = useState(false);
  const [seenLongEnough, setSeenLongEnough] = useState(false);
  const [reading, setReading] = useState<OnboardingGenerationResult['devotionalDay'] | null>(null);
  const [showReadyReveal, setShowReadyReveal] = useState(false);
  const [activeJobId, setActiveJobId] = useState<string | null>(jobId);
  const [activeDevotionalId, setActiveDevotionalId] = useState<string | null>(devotionalId ?? null);
  const [generationIssue, setGenerationIssue] = useState<GenerationIssue | null>(null);
  useSuccessRevealCue('first-devotional-revealed', activeDevotionalId, 1, showReadyReveal && !generationIssue, false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [pollCycle, setPollCycle] = useState(0);

  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const readyCalledRef = useRef(false);
  const fallbackAttemptedRef = useRef(false);
  const pollStartedAtRef = useRef<number | null>(null);
  const consecutivePollErrorsRef = useRef(0);
  const pollInFlightRef = useRef(false);
  const lastSeenPropJobIdRef = useRef<string | null>(jobId);
  const lastSeenPropDevotionalIdRef = useRef<string | null>(devotionalId ?? null);
  const generationSessionRef = useRef(captureSyncSession());

  const clearPolling = useCallback(() => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
    pollInFlightRef.current = false;
  }, []);

  useEffect(() => {
    const propJobChanged = jobId !== lastSeenPropJobIdRef.current;
    const nextPropDevotionalId = devotionalId ?? null;
    const propDevotionalChanged = nextPropDevotionalId !== lastSeenPropDevotionalIdRef.current;

    lastSeenPropJobIdRef.current = jobId;
    lastSeenPropDevotionalIdRef.current = nextPropDevotionalId;

    if (jobId && propJobChanged) {
      setActiveJobId(jobId);
      setActiveDevotionalId(nextPropDevotionalId);
      setGenerationIssue(null);
      setIsReady(false);
      setShowReadyReveal(false);
      readyCalledRef.current = false;
      consecutivePollErrorsRef.current = 0;
      setPollCycle((value) => value + 1);
      return;
    }

    if (jobId && propDevotionalChanged) {
      setActiveDevotionalId(nextPropDevotionalId);
    }
  }, [devotionalId, jobId]);

  const recoverCompletedOnboardingSample = useCallback(async (session = generationSessionRef.current): Promise<boolean> => {
    const recoveryDevotionalId =
      activeDevotionalId ?? buildOnboardingSampleDevotionalId(getDeviceId());
    const completedJob = await findCompletedJob(recoveryDevotionalId, 1, session);
    if (!isSyncSessionCurrent(session)) return false;
    const normalizedResult = completedJob
      ? normalizeOnboardingGenerationJobResult(completedJob, recoveryDevotionalId)
      : null;

    if (!completedJob || !normalizedResult) {
      return false;
    }

    clearPolling();
    setActiveJobId(completedJob.jobId);
    setActiveDevotionalId(normalizedResult.devotionalId);
    setGenerationIssue(null);

    if (!readyCalledRef.current) {
      readyCalledRef.current = true;
      setReading(normalizedResult.devotionalDay);
      onDevotionalReady(normalizedResult);
      setIsReady(true);
    }

    return true;
  }, [activeDevotionalId, clearPolling, onDevotionalReady]);

  const startFallbackSubmission = useCallback(async (session = generationSessionRef.current) => {
    if (!isSyncSessionCurrent(session)) return;
    if (!submitFallback) {
      setGenerationIssue({
        kind: 'submit',
        title: 'We couldn’t start your devotional yet.',
        message: 'We can’t write it right now.',
        actionLabel: 'Try again',
        canRetry: false,
      });
      return;
    }

    const originatingDeviceId = getDeviceId();
    try {
      const result = normalizeOnboardingSubmitResult(await submitFallback());
      if (!isSyncSessionCurrent(session)) return;
      // Persist so a force-quit before completion can resume THIS job instead
      // of submitting a duplicate on relaunch.
      saveOnboardingSampleJob({
        jobId: result.jobId,
        devotionalId: result.devotionalId,
        deviceId: originatingDeviceId,
      });
      setActiveJobId(result.jobId);
      setActiveDevotionalId(result.devotionalId);
      setGenerationIssue(null);
      consecutivePollErrorsRef.current = 0;
      setPollCycle((value) => value + 1);
    } catch (error) {
      if (!isSyncSessionCurrent(session) || isGenerationSessionInvalidatedError(error)) return;
      if (
        isExistingOnboardingSampleError(error) &&
        (await recoverCompletedOnboardingSample(session))
      ) {
        return;
      }

      throw error;
    }
  }, [recoverCompletedOnboardingSample, submitFallback]);

  /* ── Fallback startup: resume persisted job → recover completed → submit ── */
  const runFallbackStartup = useCallback(async () => {
    const session = captureSyncSession();
    generationSessionRef.current = session;
    const persisted = getOnboardingSampleJob({ deviceId: getDeviceId() });
    await runOnboardingSampleFallback({
      persistedJobId: persisted?.jobId ?? null,
      usePersistedJob: (jobId) => {
        if (!isSyncSessionCurrent(session)) return;
        setActiveJobId(jobId);
        if (persisted?.devotionalId) {
          setActiveDevotionalId(persisted.devotionalId);
        }
        setGenerationIssue(null);
        consecutivePollErrorsRef.current = 0;
        setPollCycle((value) => value + 1);
      },
      recoverCompleted: () => recoverCompletedOnboardingSample(session),
      submitFallback: () => startFallbackSubmission(session),
      isCurrent: () => isSyncSessionCurrent(session),
    });
  }, [recoverCompletedOnboardingSample, startFallbackSubmission]);

  /* ── Fallback: submit job if none provided ── */
  useEffect(() => {
    if (activeJobId || fallbackAttemptedRef.current || !submitFallback) return;
    fallbackAttemptedRef.current = true;
    runFallbackStartup().catch((err) => {
      if (isGenerationSessionInvalidatedError(err)) return;
      setGenerationIssue({
        kind: 'submit',
        title: 'We couldn’t start your devotional yet.',
        message: 'Check your connection and try again.',
        actionLabel: 'Try again',
        canRetry: true,
      });
    });
  }, [activeJobId, runFallbackStartup, submitFallback]);

  /* ── Polling ── */
  useEffect(() => {
    if (!activeJobId) {
      if (!submitFallback && !fallbackAttemptedRef.current) {
        setGenerationIssue({
          kind: 'submit',
          title: 'We couldn’t start your devotional yet.',
          message: 'We can’t write it right now.',
          actionLabel: 'Try again',
          canRetry: false,
        });
      }
      return;
    }

    if (readyCalledRef.current) {
      return;
    }

    let cancelled = false;
    const session = captureSyncSession();
    generationSessionRef.current = session;
    pollStartedAtRef.current = Date.now();
    consecutivePollErrorsRef.current = 0;
    pollInFlightRef.current = false;
    setGenerationIssue(null);

    const stopWithIssue = (issue: GenerationIssue) => {
      if (cancelled || !isSyncSessionCurrent(session)) return;
      setGenerationIssue(issue);
      clearPolling();
    };

    const poll = async () => {
      if (pollInFlightRef.current || readyCalledRef.current) return;

      // Fetch FIRST, then decide. The deadline is consulted only when the job
      // is still non-terminal (see decideOnboardingSeguePoll) — so a job that
      // completes at or after the deadline still lands as ready instead of
      // being declared a timeout one tick too late.
      pollInFlightRef.current = true;
      try {
        const response = await pollJobStatus(activeJobId, session);
        if (cancelled || !isSyncSessionCurrent(session)) return;
        consecutivePollErrorsRef.current = 0;

        const normalizedResult =
          response.status === 'complete'
            ? normalizeOnboardingGenerationJobResult(response, activeDevotionalId)
            : null;

        const startedAt = pollStartedAtRef.current ?? Date.now();
        const decision = decideOnboardingSeguePoll({
          status: response.status,
          hasNormalizedResult: Boolean(normalizedResult),
          elapsedMs: Date.now() - startedAt,
          timeoutMs: POLL_TIMEOUT_MS,
          canRetry: response.canRetry,
          hasFallback: Boolean(submitFallback),
        });

        switch (decision.kind) {
          case 'ready':
            if (normalizedResult && !readyCalledRef.current) {
              readyCalledRef.current = true;
              setReading(normalizedResult.devotionalDay);
              onDevotionalReady(normalizedResult);
              setIsReady(true);
            }
            clearPolling();
            return;
          case 'invalid':
            stopWithIssue({
              kind: 'invalid',
              title: 'Your devotional finished, but we couldn’t open it.',
              message: 'Try again so we can reconnect the finished reading before you continue.',
              actionLabel: 'Try again',
              canRetry: true,
            });
            return;
          case 'failed':
            stopWithIssue({
              kind: 'failed',
              title: 'We couldn’t finish that reading.',
              message: decision.canRetry
                ? 'Something interrupted it. Try again and we’ll start it over.'
                : 'Something interrupted it, and trying again won’t help.',
              actionLabel: 'Try again',
              canRetry: decision.canRetry,
            });
            return;
          case 'timeout':
            stopWithIssue({
              kind: 'timeout',
              title: 'This is taking longer than expected.',
              message: 'Your devotional may still be finishing. Keep checking, or come back later and it will be waiting.',
              actionLabel: 'Keep checking',
              canRetry: true,
            });
            return;
          case 'waiting':
          default:
            return;
        }
      } catch (err) {
        if (cancelled || isGenerationSessionInvalidatedError(err) || !isSyncSessionCurrent(session)) return;
        consecutivePollErrorsRef.current += 1;
        if (consecutivePollErrorsRef.current >= MAX_CONSECUTIVE_POLL_ERRORS) {
          stopWithIssue({
            kind: 'poll',
            title: 'We lost the connection for a moment.',
            message: 'Try again and we’ll keep checking your devotional.',
            actionLabel: 'Try again',
            canRetry: true,
          });
        }
      } finally {
        pollInFlightRef.current = false;
      }
    };

    // Poll immediately, then on interval
    poll();
    pollingRef.current = setInterval(poll, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearPolling();
    };
  }, [activeDevotionalId, activeJobId, clearPolling, onDevotionalReady, pollCycle, submitFallback]);

  const handleRetry = useCallback(async () => {
    if (isRetrying) return;

    const session = captureSyncSession();
    generationSessionRef.current = session;
    Touch.tap();
    setIsRetrying(true);
    setGenerationIssue(null);
    setIsReady(false);
    setShowReadyReveal(false);
    readyCalledRef.current = false;
    consecutivePollErrorsRef.current = 0;

    try {
      if (generationIssue?.kind === 'failed' && activeJobId) {
        try {
          const retryResponse = await retryJob(activeJobId, session);
          if (!isSyncSessionCurrent(session)) return;
          setActiveJobId(retryResponse.jobId ?? activeJobId);
          setPollCycle((value) => value + 1);
          return;
        } catch (err) {
          if (isGenerationSessionInvalidatedError(err) || !isSyncSessionCurrent(session)) return;
          if (!submitFallback) throw new Error('Failed to retry onboarding generation job');
        }
      }

      if (generationIssue?.kind === 'timeout' && activeJobId) {
        setPollCycle((value) => value + 1);
        return;
      }

      if (submitFallback) {
        fallbackAttemptedRef.current = true;
        await startFallbackSubmission(session);
        return;
      }

      setPollCycle((value) => value + 1);
    } catch (err) {
      if (isGenerationSessionInvalidatedError(err) || !isSyncSessionCurrent(session)) return;
      setGenerationIssue({
        kind: 'submit',
        title: 'We couldn’t restart your devotional yet.',
        message: 'Check your connection and try again in a moment.',
        actionLabel: 'Try again',
        canRetry: true,
      });
    } finally {
      if (isSyncSessionCurrent(session)) {
        setIsRetrying(false);
      }
    }
  }, [activeJobId, generationIssue, isRetrying, startFallbackSubmission, submitFallback]);

  useEffect(() => {
    const timer = setTimeout(() => setSeenLongEnough(true), MIN_SHOWN_MS);
    return () => clearTimeout(timer);
  }, []);

  /* ── Show ready reveal when both conditions met ── */
  useEffect(() => {
    if (isReady && seenLongEnough && !showReadyReveal) {
      AccessibilityInfo.announceForAccessibility(READY_LINE);
      setShowReadyReveal(true);
    }
  }, [isReady, seenLongEnough, showReadyReveal]);

  const words = useRef<View>(null);
  const placeWords = useCallback(() => {
    words.current?.measureInWindow((x, y, width, tall) => {
      if (Number.isFinite(y) && width > 0) onWords?.({ x, y, width, height: tall });
    });
  }, [onWords]);

  const isOpen = showReadyReveal && !generationIssue;
  useEffect(() => {
    if (!isOpen) return;
    onOpen?.(true);
    return () => onOpen?.(false);
  }, [isOpen, onOpen]);

  return (
    <View style={styles.flex1}>
    <ScrollView
      style={styles.flex1}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
    >
      {/* The words stand under the light, and stay there when the reading comes. */}
      {generationIssue ? <View style={styles.above} /> : <View style={{ height: height * UNDER_THE_LIGHT }} />}

      {generationIssue && (
        <Animated.View entering={reducedMotion ? undefined : Arrive.soft()}>
          <Text
            style={{
              ...Type.block.title.headline,
              color: colors.text,
              letterSpacing: Tracking.snug,
            }}
          >
            {generationIssue.title}
          </Text>

          <Text
            style={{
              ...Typography.bodyMd,
              color: colors.textMuted,
              marginTop: Spacing['4'],
            }}
          >
            {generationIssue.message}
          </Text>

          {/* True for every kind of failure: the draft keeps the answers, and
              setup can finish without this reading. */}
          <Text
            style={{
              ...Typography.bodyMd,
              color: colors.textMuted,
              marginTop: Spacing['3'],
            }}
          >
            {ANSWERS_ARE_SAFE_LINE}
          </Text>
        </Animated.View>
      )}

      {!generationIssue && !showReadyReveal && (
        <Animated.View ref={words} onLayout={placeWords} collapsable={false} exiting={reducedMotion ? undefined : Leave.quick()} style={styles.words}>
          <LightWords header text={openingLine(name.trim())} delay={beat(3)} style={styles.title} />
          <CyclingStatusLines colors={colors} />
        </Animated.View>
      )}

      {/* The reading is here, by its own name */}
      {isOpen && (
        <View ref={words} onLayout={placeWords} collapsable={false} style={styles.words}>
          <Animated.View entering={reducedMotion ? undefined : Arrive.tell(beat(5))}>
            <Text style={[styles.reference, { color: colors.accent }]}>{reading?.scriptureReference || READY_LINE}</Text>
          </Animated.View>
          <LightWords header text={smartQuotes(reading?.title || READY_LINE)} delay={beat(7)} style={styles.title} />
          <Animated.View entering={reducedMotion ? undefined : Arrive.tell(beat(12))}>
            <Text style={[styles.quiet, { color: colors.text }]}>{'Written for you, from everything you just\u00A0shared.'}</Text>
          </Animated.View>
        </View>
      )}

      {/* Bottom spacer — larger to push content upward */}
      <View style={styles.flex1} />

      {/* Recovery Button — only if preparation failed or timed out */}
      {generationIssue && (
        <Animated.View
          entering={reducedMotion ? undefined : Arrive.soft(beat(1))}
          style={{ gap: Spacing['2'], paddingBottom: Math.max(insets.bottom, Spacing['4']) }}
        >
          {generationIssue.canRetry ? (
            <Button
              size="lg"
              haptic={false}
              label={generationIssue.actionLabel}
              loading={isRetrying}
              loadingLabel="Trying again…"
              onPress={handleRetry}
            />
          ) : null}
          {/* A reading that can't be had must not keep the reader out of the app. */}
          <Button
            size="lg"
            variant={generationIssue.canRetry ? 'ghost' : 'primary'}
            quiet={generationIssue.canRetry}
            label="Continue without it"
            onPress={onContinueWithout}
          />
        </Animated.View>
      )}

      {/* The way into it */}
      {showReadyReveal && !generationIssue && (
        <Animated.View
          entering={reducedMotion ? undefined : Arrive.tell(beat(14))}
          style={{ paddingBottom: Math.max(insets.bottom, Spacing['4']) }}
        >
          <Button size="lg" haptic="medium" label="Open your devotional" onPress={onContinue} />
        </Animated.View>
      )}
    </ScrollView>
    </View>
  );
}

/* ── Styles ─────────────────────────────────────────────────────────── */

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    paddingHorizontal: Page.gutter,
    paddingVertical: Spacing['4'],
  },
  flex1: {
    flex: 1,
  },
  above: { flex: 0.6 },
  words: { alignItems: 'center' },
  title: { ...Typography.displayLg, textAlign: 'center' },
  quiet: { ...Typography.bodyMd, textAlign: 'center', marginTop: Spacing['4'] },
  reference: { ...Type.line.text.footnote, textAlign: 'center', marginBottom: Spacing['3'] },
});
