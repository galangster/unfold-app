import { AnimatedText } from '@/components/ui/AnimatedText';
import { useSuccessRevealCue } from '@/hooks/useSuccessRevealCue';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, View, StyleSheet, ScrollView } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  type SharedValue,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  Easing,
  FadeIn,
  FadeOut,
  cancelAnimation,
  useReducedMotion,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { FontFamily, FontSize, Leading, Tracking } from '@/constants/fonts';
import { Spacing } from '@/constants/spacing';
import { Loop, beat, Duration, Ease } from '@/constants/animations';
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
import { RevealGradientSurface } from '@/components/reveal/RevealBackdrop';
import { useRevealActivity } from '@/hooks/useRevealActivity';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useTheme } from '@/lib/theme';
import { Button } from '@/components/ui/Button';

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

const OPENING_LINE =
  'While you were sharing your story, we were already writing something for you.';

const STATUS_LINES = [
  'Reading your story...',
  'Choosing scripture for where you are...',
  'Shaping the voice to match yours...',
  'Weaving in what you\u2019re reaching for...',
];

/** Duration each status line is visible (ms). */
const STATUS_HOLD_MS = 1500;
/** Fade in/out duration for each status line (ms). */
const STATUS_FADE_MS = 300;
/** Total cycle per status line: fade-in + hold + fade-out */
const STATUS_CYCLE_MS = STATUS_FADE_MS + STATUS_HOLD_MS + STATUS_FADE_MS;

/** Delay before first status line appears (after typewriter). */
const STATUS_START_DELAY_MS = 2800;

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

/** Minimum theatrical duration before allowing the ready reveal. */
const MIN_THEATRICAL_MS =
  STATUS_START_DELAY_MS + STATUS_LINES.length * STATUS_CYCLE_MS;

/** Duration of the typewriter effect (ms). */
const TYPEWRITER_DURATION_MS = 2200;

/** Orbital animation: number of dots. */
const ORBIT_DOT_COUNT = 4;
/** Orbital radius (px). */
const ORBIT_RADIUS = 28;
/** Dot size (px). */
const DOT_SIZE = 5;
/** Full orbital rotation period (ms). */
const ORBIT_PERIOD_MS = Loop.orbit;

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

/* ── Orbital Dot ───────────────────────────────────────────────────── */

function OrbitalDot({
  index,
  rotation,
  accent,
}: {
  index: number;
  rotation: SharedValue<number>;
  accent: string;
}) {
  const baseAngle = (index / ORBIT_DOT_COUNT) * 2 * Math.PI;
  // Stagger opacity so dots feel organic
  const opacityBase = 0.5 + (index / ORBIT_DOT_COUNT) * 0.5;

  const style = useAnimatedStyle(() => {
    const angle = rotation.value + baseAngle;
    const x = Math.cos(angle) * ORBIT_RADIUS;
    const y = Math.sin(angle) * ORBIT_RADIUS;
    return {
      transform: [{ translateX: x }, { translateY: y }],
      opacity: opacityBase,
    };
  });

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          width: DOT_SIZE,
          height: DOT_SIZE,
          borderRadius: DOT_SIZE / 2,
          backgroundColor: accent,
        },
        style,
      ]}
    />
  );
}

/* ── Orbital Loader ────────────────────────────────────────────────── */

function OrbitalLoader({
  accent,
  isSettled,
}: {
  accent: string;
  isSettled: boolean;
}) {
  const rotation = useSharedValue(0);

  useEffect(() => {
    if (isSettled) {
      // Let current rotation finish gracefully, then stop
      cancelAnimation(rotation);
      return;
    }
    rotation.value = 0;
    rotation.value = withRepeat(
      withTiming(2 * Math.PI, {
        duration: ORBIT_PERIOD_MS,
        easing: Easing.linear,
      }),
      -1,
      false,
    );
    return () => cancelAnimation(rotation);
  }, [isSettled, rotation]);

  const containerOpacity = useSharedValue(1);
  useEffect(() => {
    if (isSettled) {
      containerOpacity.value = withTiming(0, { duration: Duration.slow, easing: Ease.out });
    }
  }, [isSettled, containerOpacity]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.value,
  }));

  return (
    <Animated.View
      style={[
        {
          width: ORBIT_RADIUS * 2 + DOT_SIZE,
          height: ORBIT_RADIUS * 2 + DOT_SIZE,
          alignItems: 'center',
          justifyContent: 'center',
          alignSelf: 'center',
          marginBottom: Spacing['8'],
        },
        containerStyle,
      ]}
    >
      {Array.from({ length: ORBIT_DOT_COUNT }).map((_, i) => (
        <OrbitalDot key={i} index={i} rotation={rotation} accent={accent} />
      ))}
    </Animated.View>
  );
}

/* ── Typewriter Text ───────────────────────────────────────────────── */

function TypewriterText({
  text,
  colors,
  onComplete,
}: {
  text: string;
  colors: ColorTheme;
  onComplete?: () => void;
}) {
  const [visibleCount, setVisibleCount] = useState(0);
  const chars = text.split('');
  const intervalMs = TYPEWRITER_DURATION_MS / chars.length;

  useEffect(() => {
    let i = 0;
    const timer = setInterval(() => {
      i += 1;
      setVisibleCount(i);
      if (i >= chars.length) {
        clearInterval(timer);
        onComplete?.();
      }
    }, intervalMs);
    return () => clearInterval(timer);
    // Only run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Text
      style={{
        fontFamily: FontFamily.display,
        fontSize: FontSize.headline,
        color: colors.text,
        lineHeight: Leading[36],
        letterSpacing: Tracking.snug,
      }}
    >
      {chars.slice(0, visibleCount).join('')}
      {visibleCount < chars.length && (
        <Text style={{ opacity: 0 }}>
          {chars.slice(visibleCount).join('')}
        </Text>
      )}
    </Text>
  );
}

/* ── Cycling Status Line ───────────────────────────────────────────── */

function CyclingStatusLines({
  colors,
  startDelay,
  onAllComplete,
}: {
  colors: ColorTheme;
  startDelay: number;
  onAllComplete: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [visible, setVisible] = useState(false);
  const completedRef = useRef(false);

  useEffect(() => {
    // Delay before the first line appears
    const initialTimer = setTimeout(() => {
      setCurrentIndex(0);
      setVisible(true);
    }, startDelay);

    return () => clearTimeout(initialTimer);
  }, [startDelay]);

  useEffect(() => {
    if (currentIndex < 0) return;
    if (currentIndex >= STATUS_LINES.length) {
      if (!completedRef.current) {
        completedRef.current = true;
        onAllComplete();
      }
      return;
    }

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
  }, [currentIndex, onAllComplete]);

  if (currentIndex >= STATUS_LINES.length) return <WaitLines colors={colors} />;
  if (currentIndex < 0) {
    return <View style={{ minHeight: WAIT_MIN_HEIGHT, marginTop: Spacing['4'] }} />;
  }

  return (
    <View style={{ minHeight: WAIT_MIN_HEIGHT, marginTop: Spacing['4'] }}>
      {visible && (
        <AnimatedText
          key={`status-${currentIndex}`}
          entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
          exiting={reducedMotion ? undefined : FadeOut.duration(Duration.fast).easing(Ease.out)}
          style={{
            fontFamily: FontFamily.body,
            fontSize: FontSize.subhead,
            color: colors.textMuted,
            lineHeight: Leading[22],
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

  const entering = reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out);
  const lineStyle = {
    fontFamily: FontFamily.body,
    fontSize: FontSize.subhead,
    color: colors.textMuted,
    lineHeight: Leading[22],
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
}: Props) {
  const insets = useSafeAreaInsets();
  const { reducedMotion } = useAccessibleAnimation();
  const active = useRevealActivity();
  const { isDark } = useTheme();

  /* ── State ── */
  const [isReady, setIsReady] = useState(false);
  const [theatricalDone, setTheatricalDone] = useState(false);
  const [showReadyReveal, setShowReadyReveal] = useState(false);
  const [activeJobId, setActiveJobId] = useState<string | null>(jobId);
  const [activeDevotionalId, setActiveDevotionalId] = useState<string | null>(devotionalId ?? null);
  const [generationIssue, setGenerationIssue] = useState<GenerationIssue | null>(null);
  useSuccessRevealCue('first-devotional-revealed', activeDevotionalId, 1, showReadyReveal && !generationIssue);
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
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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

  /* ── Theatrical completion ── */
  const handleTheatricalComplete = useCallback(() => {
    setTheatricalDone(true);
  }, []);

  /* ── Show ready reveal when both conditions met ── */
  useEffect(() => {
    if (isReady && theatricalDone && !showReadyReveal) {
      setShowReadyReveal(true);
    }
  }, [isReady, theatricalDone, showReadyReveal]);

  /* ── Phase 1 opening line fade-out / Phase 2 fade-in ── */
  const phase1Opacity = useSharedValue(1);
  useEffect(() => {
    if (showReadyReveal) {
      phase1Opacity.value = withTiming(0, {
        duration: Duration.slow,
        easing: Ease.out,
      });
    } else {
      phase1Opacity.value = withTiming(1, {
        duration: Duration.normal,
        easing: Ease.out,
      });
    }
  }, [showReadyReveal, phase1Opacity]);

  const phase1Style = useAnimatedStyle(() => ({
    opacity: phase1Opacity.value,
  }));

  return (
    <View style={styles.flex1}>
    {showReadyReveal && !generationIssue && <RevealGradientSurface variant="sky"
      accent={colors.accent} background={colors.background} isDark={isDark}
      active={active} reducedMotion={reducedMotion} soften={15} />}
    <ScrollView
      style={styles.flex1}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
    >
      {/* Top spacer — smaller so content sits in upper-middle */}
      <View style={{ flex: 0.6 }} />

      {/* Phase 1: Theatrical reveal — heading above orbital */}
      {generationIssue && (
        <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}>
          <Text
            style={{
              fontFamily: FontFamily.display,
              fontSize: FontSize.headline,
              color: colors.text,
              lineHeight: Leading[36],
              letterSpacing: Tracking.snug,
            }}
          >
            {generationIssue.title}
          </Text>

          <Text
            style={{
              fontFamily: FontFamily.body,
              fontSize: FontSize.base,
              color: colors.textMuted,
              lineHeight: Leading[24],
              marginTop: Spacing['4'],
            }}
          >
            {generationIssue.message}
          </Text>

          {/* True for every kind of failure: the draft keeps the answers, and
              setup can finish without this reading. */}
          <Text
            style={{
              fontFamily: FontFamily.body,
              fontSize: FontSize.base,
              color: colors.textMuted,
              lineHeight: Leading[24],
              marginTop: Spacing['3'],
            }}
          >
            {ANSWERS_ARE_SAFE_LINE}
          </Text>
        </Animated.View>
      )}

      {!generationIssue && !showReadyReveal && (
        <Animated.View style={phase1Style}>
          <TypewriterText text={OPENING_LINE} colors={colors} />

          <View style={{ marginTop: Spacing['6'] }}>
            <OrbitalLoader accent={colors.accent} isSettled={false} />
          </View>

          <CyclingStatusLines
            colors={colors}
            startDelay={STATUS_START_DELAY_MS}
            onAllComplete={handleTheatricalComplete}
          />
        </Animated.View>
      )}

      {/* Phase 2: Ready reveal — larger heading, upper-middle */}
      {showReadyReveal && !generationIssue && (
        <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).delay(beat(1)).easing(Ease.out)}>
          <Text
            style={{
              fontFamily: FontFamily.display,
              fontSize: FontSize.headline,
              color: colors.text,
              lineHeight: Leading[36],
              letterSpacing: Tracking.snug,
            }}
          >
            Your first devotional is ready.
          </Text>

          <Text
            style={{
              fontFamily: FontFamily.body,
              fontSize: FontSize.base,
              color: colors.textMuted,
              lineHeight: Leading[24],
              marginTop: Spacing['4'],
            }}
          >
            Written for you, from everything you just shared.
          </Text>
        </Animated.View>
      )}

      {/* Bottom spacer — larger to push content upward */}
      <View style={styles.flex1} />

      {/* Recovery Button — only if preparation failed or timed out */}
      {generationIssue && (
        <Animated.View
          entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).delay(beat(1)).easing(Ease.out)}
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

      {/* CTA Button — only in Phase 2 */}
      {showReadyReveal && !generationIssue && (
        <Animated.View
          entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).delay(beat(3)).easing(Ease.out)}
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
    paddingHorizontal: Spacing['6'],
    paddingVertical: Spacing['4'],
  },
  flex1: {
    flex: 1,
  },
});
