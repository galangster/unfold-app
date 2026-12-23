import { AnimatedText } from '@/components/ui/AnimatedText';
import { getDailyGenerationNotice } from '@/lib/daily-generation-messages';
/**
 * DevotionalCard — 9-state hero card for the home screen.
 *
 * Renders based on a DevotionalCardState discriminated union:
 *   empty | preparing | first-series-failed | pending-initial-resume | premium-paused | reveal-ready | unread | complete-today | tomorrow-locked | journey-complete
 *
 * Extracted from (tabs)/(today)/index.tsx for single-responsibility and testability.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, TouchableOpacity, StyleSheet, useWindowDimensions, Platform } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { BlurView } from 'expo-blur';
import Animated, {
  FadeIn,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  interpolateColor,
  cancelAnimation,
  type SharedValue,
} from 'react-native-reanimated';
import { ArrowRightIcon, CheckIcon, PlusIcon } from '@/components/icons';

import { FontFamily, FontSize, Tracking, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { Duration, PRESS_SCALE, Ease, Delay, beat } from '@/constants/animations';
import { BIBLE_STUDY_METHODS } from '@/constants/bible-study-methods';
import { useTheme } from '@/lib/theme';
import { alpha } from '@/components/ui';
import { Button } from '@/components/ui/Button';
import { GLASS, HERO_GROUND } from '@/constants/today-surfaces';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { RecommendedSeriesCard } from './RecommendedSeriesCard';
import { InlineReflectComposer } from './InlineReflectComposer';
import {
  PENDING_INITIAL_RESUME_BODY,
  PENDING_INITIAL_RESUME_CTA,
  PENDING_INITIAL_RESUME_TITLE,
} from '@/lib/support-clarity';
import { HeroGround } from './HeroGround';
import { useCompletedDayReflection } from './use-completed-day-reflection';
import type { DevotionalCardState } from './compute-devotional-state';
import type { NextPick } from '@/lib/store';
import { smartQuotes } from '@/lib/smart-quotes';
import { titleWithPeriod } from '@/lib/display-title';
import { stripOuterQuotes } from '@/lib/cn';
import { Typography } from '@/constants/typography';
import { GenerationPulse } from '@/components/generating/GenerationPulse';
import { PressScale } from '@/components/ui/PressScale';
import { progressFillMotion, shouldAnnounceReadingReady } from '@/lib/meaningful-motion';
import { useAppForegrounded } from '@/hooks/useAppForegrounded';
import { useSideRail } from '@/hooks/useSideRail';
import { getTodayProgressHistory, type ProgressHistoryRef } from '@/lib/today-progress-session';
import { dayFraming, weekProgressLabel, type DayFraming } from '@/lib/series-weeks';
import { Glow } from '@/constants/shadows';

// ─── Props ──────────────────────────────────────────────────────

interface Props {
  state: DevotionalCardState;
  scrollY?: SharedValue<number>;
  /** When true, omits root padding/margin (used inside DevotionalCardStack) */
  inStack?: boolean;
  /** When true, shows returning-user warm empty state instead of first-time brand intro */
  isReturningUser?: boolean;
  gateCreation?: () => boolean;
  storedPick?: NextPick | null;
  ambienceVisible?: boolean;
  /** Resume a first-series request without replacing a readable current series. */
  nonblockingResume?: { onResume: () => void } | null;
  /** Drop the tall hero min-height in the Today split so the column can size to copy. */
  relaxHeroMinHeight?: boolean;
  /** Width of the card's column. The hero sizes from it, not the window. */
  availableWidth?: number;
  seriesId?: string;
  screenFocused?: boolean;
  progressIdentity?: string;
}

// ─── Character reveal for "Unfold" title (empty state) ──────────

const REVEAL_EASE = Ease.out;
const DISPLAY_TEXT_MAX_SCALE = 1.18;
const BODY_TEXT_MAX_SCALE = 1.28;
const LABEL_TEXT_MAX_SCALE = 1.14;

const HERO_TEXT_CAP = { maxWidth: `${HERO_GROUND.textMaxWidthPct}%` } as const;

function heroCopyCap(active: boolean) {
  return active ? HERO_TEXT_CAP : undefined;
}

function formatHeroSeriesTitle(title: string): string {
  const trimmed = title.trim();
  if (!trimmed || /[a-z]/.test(trimmed) || trimmed !== trimmed.toUpperCase()) return title;

  return trimmed.replace(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu, (word) => (
    word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
  ));
}

/** The week name once its week is planned, else the series title (Ruled 2 and 6). */
function heroCaption(framing: DayFraming, seriesTitle: string): string {
  return framing.caption ?? formatHeroSeriesTitle(seriesTitle);
}

const RevealChar = React.memo(function RevealChar({ char, animDelay }: { char: string; animDelay: number }) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const opacity = useSharedValue(0);
  const colorProgress = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) {
      opacity.value = 1;
      colorProgress.value = 1;
      return () => {
        cancelAnimation(opacity);
        cancelAnimation(colorProgress);
      };
    }

    opacity.value = withDelay(animDelay, withTiming(1, { duration: Duration.slow, easing: REVEAL_EASE }));
    colorProgress.value = withDelay(
      animDelay,
      withTiming(1, { duration: Duration.slow, easing: Ease.out }),
    );
    return () => {
      cancelAnimation(opacity);
      cancelAnimation(colorProgress);
    };
  }, [animDelay, opacity, colorProgress, reducedMotion]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  const textColorStyle = useAnimatedStyle(() => ({
    color: interpolateColor(colorProgress.value, [0, 1], [colors.text, colors.accent]),
  }));

  return (
    <Animated.View style={containerStyle}>
      <Animated.Text
        style={[{ fontFamily: FontFamily.display, fontSize: FontSize['5xl'], letterSpacing: Tracking.display }, textColorStyle]}
      >
        {char}
      </Animated.Text>
    </Animated.View>
  );
});

/**
 * Deterministic shuffle for staggered character reveal.
 * Uses a seeded sine-hash so the order is stable across renders.
 */
function shuffleRevealOrder(length: number): number[] {
  const indices = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i--) {
    const j = Math.floor((Math.sin(i * 7919 + 104729) * 0.5 + 0.5) * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return indices;
}

// ─── AnimatedProgressBar ────────────────────────────────────────

export function AnimatedProgressBar({
  progress,
  seriesKey,
  colors,
  active = true,
  historyRef,
  accessibilityLabel,
}: {
  progress: number;
  seriesKey: string;
  colors: { accent: string; border: string };
  active?: boolean;
  historyRef?: ProgressHistoryRef;
  accessibilityLabel?: string;
}) {
  const { reducedMotion } = useAccessibleAnimation();
  const localHistoryRef = useRef<{ seriesKey: string; progress: number } | null>(null);
  const previousRef = historyRef ?? localHistoryRef;
  const [initialProgress] = useState(() => progressFillMotion(previousRef.current, { seriesKey, progress }).from);
  const fill = useSharedValue(initialProgress / 100);

  useEffect(() => {
    const next = { seriesKey, progress };
    const motion = progressFillMotion(previousRef.current, next);
    cancelAnimation(fill);
    if (!active && motion.mode === 'advance') return;
    previousRef.current = next;

    if (motion.mode === 'advance' && !reducedMotion) {
      fill.value = motion.from / 100;
      fill.value = withTiming(motion.to / 100, {
        duration: Duration.normal,
        easing: Ease.out,
      });
      return;
    }

    fill.value = motion.to / 100;
  }, [active, fill, previousRef, progress, reducedMotion, seriesKey]);

  useEffect(() => () => cancelAnimation(fill), [fill]);

  const barStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: fill.value }],
  }));

  return (
    <View
      testID="devotional-progress-bar"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(progress) }}
      style={[styles.progressTrack, { backgroundColor: colors.border }]}
    >
      <Animated.View
        style={[
          styles.progressFill,
          {
            backgroundColor: colors.accent,
            width: '100%',
            transformOrigin: 'left center',
          },
          barStyle,
        ]}
      />
    </View>
  );
}

// ─── Empty state ────────────────────────────────────────────────

function FirstTimeEmptyState({ onCreateNew, ambienceVisible }: { onCreateNew: () => void; ambienceVisible: boolean }) {
  const { colors } = useTheme();
  const { entering } = useAccessibleAnimation();
  const textCap = heroCopyCap(ambienceVisible);

  const titleChars = useMemo(() => 'Unfold'.split(''), []);
  const charOrder = useMemo(() => shuffleRevealOrder(titleChars.length), [titleChars.length]);
  const charDelays = useMemo(() => {
    const baseDelay = 500;
    const stagger = 200;
    return titleChars.map((_, i) => baseDelay + charOrder[i] * stagger);
  }, [titleChars, charOrder]);
  const titleEndTime = useMemo(() => Math.max(...charDelays) + 700, [charDelays]);

  return (
    <View style={styles.emptyContainer}>
      <HeroGround active={ambienceVisible}>
        {/* Character-by-character "Unfold" reveal */}
        <View accessible accessibilityLabel="Unfold" accessibilityRole="header" style={styles.emptyTitleRow}>
          {titleChars.map((char, i) => (
            <RevealChar key={`c-${i}`} char={char} animDelay={charDelays[i]} />
          ))}
        </View>

        <AnimatedText
          entering={entering(FadeIn.duration(Duration.normal).delay(titleEndTime).easing(Ease.out))}
          style={[styles.emptySubtitle, { color: colors.accent }, textCap]}
        >
          Tell us what you’re walking{'\n'}through, and we’ll shape a study{'\n'}around it.
        </AnimatedText>
      </HeroGround>

      <Animated.View entering={entering(FadeIn.duration(Duration.normal).delay(titleEndTime + beat(2)).easing(Ease.out))}>
        <Button
          size="hero"
          label="Start a new series"
          accessibilityLabel="Start a new devotional series"
          haptic={false}
          onPress={onCreateNew}
          style={[styles.emptyCta, { shadowColor: colors.accent }]}
        />
      </Animated.View>
    </View>
  );
}

// ─── EmptyState router — branches on isReturningUser ────────────

function EmptyState({
  onCreateNew,
  isReturningUser,
  gateCreation,
  storedPick,
  ambienceVisible,
}: {
  onCreateNew: () => void;
  isReturningUser?: boolean;
  gateCreation?: () => boolean;
  storedPick?: NextPick | null;
  ambienceVisible: boolean;
}) {
  if (isReturningUser) {
    return (
      <ReturningEmptyState
        onCreateNew={onCreateNew}
        gateCreation={gateCreation}
        storedPick={storedPick}
        ambienceVisible={ambienceVisible}
      />
    );
  }
  return <FirstTimeEmptyState onCreateNew={onCreateNew} ambienceVisible={ambienceVisible} />;
}

// ─── Returning user empty state ─────────────────────────────────

function ReturningEmptyStateFallback({ onCreateNew, ambienceVisible }: { onCreateNew: () => void; ambienceVisible: boolean }) {
  const { colors } = useTheme();
  const { entering } = useAccessibleAnimation();
  const textCap = heroCopyCap(ambienceVisible);

  return (
    <Animated.View
      entering={entering(FadeIn.duration(Duration.normal).delay(Delay.sm).easing(Ease.out))}
      style={styles.heroStateBlock}
    >
      <HeroGround active={ambienceVisible}>
        <Text accessibilityRole="header" style={[styles.returningTitle, { color: colors.text, textAlign: 'left' }, textCap]}>Begin the next quiet chapter.</Text>
        <Text style={[styles.returningSubtitle, { color: colors.textMuted, textAlign: 'left' }, textCap]}>Start a new series for the season you’re in now.</Text>
      </HeroGround>

      <View style={styles.heroCtaStack}>
        <Button
          variant="primary"
          shape="pill"
          size="lg"
          fullWidth
          haptic={false}
          label="Start a new series"
          icon={<ArrowRightIcon />}
          iconPosition="right"
          onPress={onCreateNew}
          accessibilityLabel="Start a new series"
        />
      </View>
    </Animated.View>
  );
}

function ReturningEmptyState({
  onCreateNew,
  gateCreation,
  storedPick,
  ambienceVisible,
}: {
  onCreateNew: () => void;
  gateCreation?: () => boolean;
  storedPick?: NextPick | null;
  ambienceVisible: boolean;
}) {
  return (
    <View>
      <ReturningEmptyStateFallback onCreateNew={onCreateNew} ambienceVisible={ambienceVisible} />
      <View style={styles.heroFollowCard}>
        <RecommendedSeriesCard
          variant="empty"
          onChooseOther={onCreateNew}
          gateCreation={gateCreation}
          storedPick={storedPick}
        />
      </View>
    </View>
  );
}

// ─── First series failed ────────────────────────────────────────

/**
 * The first series failed after the reader chose "Go home — we'll keep
 * writing" (Jordan, 1.1.0). Same card shell as the returning empty state so
 * the failure reads as a state of the same surface, not an alert.
 */
function FirstSeriesFailedState({
  state,
  ambienceVisible,
}: {
  state: Extract<DevotionalCardState, { type: 'first-series-failed' }>;
  ambienceVisible: boolean;
}) {
  const { colors } = useTheme();
  const { entering } = useAccessibleAnimation();
  const textCap = heroCopyCap(ambienceVisible);

  return (
    <Animated.View
      entering={entering(FadeIn.duration(Duration.normal).delay(Delay.sm).easing(Ease.out))}
      testID="home-first-series-failed"
      style={styles.heroStateBlock}
    >
      <HeroGround active={ambienceVisible}>
        <Text accessibilityRole="header" style={[styles.returningTitle, { color: colors.text, textAlign: 'left' }, textCap]}>We couldn’t finish your devotional.</Text>
        <Text style={[styles.returningSubtitle, { color: colors.textMuted, textAlign: 'left' }, textCap]}>{state.message}</Text>
      </HeroGround>

      <View style={styles.heroCtaStack}>
        <Button
          variant="soft"
          size="lg"
          fullWidth
          haptic={false}
          label="Try again"
          icon={<ArrowRightIcon />}
          iconPosition="right"
          onPress={state.onTryAgain}
          accessibilityLabel="Try again"
        />

        <TouchableOpacity
          activeOpacity={PressOpacity.default}
          onPress={state.onDismiss}
          accessibilityRole="button"
          accessibilityLabel="Not now"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={styles.failedDismiss}
        >
          <Text style={[styles.failedDismissText, { color: colors.textMuted }]}>Not now</Text>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

function NonblockingInitialResume({
  onResume,
}: {
  onResume: () => void;
}) {
  const { colors } = useTheme();

  return (
    <PressScale
      activeOpacity={PressOpacity.default}
      onPress={onResume}
      accessibilityRole="button"
      accessibilityLabel={PENDING_INITIAL_RESUME_CTA}
      testID="home-pending-initial-resume-inline"
      style={[styles.nonblockingResume, { borderColor: alpha(colors.accent, 0.28) }]}
    >
      <Text style={[styles.nonblockingResumeTitle, { color: colors.text }]}>
        {PENDING_INITIAL_RESUME_TITLE}
      </Text>
      <Text style={[styles.nonblockingResumeCta, { color: colors.accent }]}>
        {PENDING_INITIAL_RESUME_CTA} →
      </Text>
    </PressScale>
  );
}

function PendingInitialResumeState({
  state,
  ambienceVisible,
}: {
  state: Extract<DevotionalCardState, { type: 'pending-initial-resume' }>;
  ambienceVisible: boolean;
}) {
  const { colors } = useTheme();
  const { entering } = useAccessibleAnimation();
  const textCap = heroCopyCap(ambienceVisible);

  return (
    <Animated.View
      entering={entering(FadeIn.duration(Duration.normal).delay(Delay.sm).easing(Ease.out))}
      testID="home-pending-initial-resume"
      style={styles.heroStateBlock}
    >
      <HeroGround active={ambienceVisible}>
        <Text accessibilityRole="header" style={[styles.returningTitle, { color: colors.text, textAlign: 'left' }, textCap]}>
          {PENDING_INITIAL_RESUME_TITLE}
        </Text>
        <Text style={[styles.returningSubtitle, { color: colors.textMuted, textAlign: 'left' }, textCap]}>
          {PENDING_INITIAL_RESUME_BODY}
        </Text>
      </HeroGround>

      <View style={styles.heroCtaStack}>
        <Button
          variant="soft"
          size="lg"
          fullWidth
          haptic={false}
          label={PENDING_INITIAL_RESUME_CTA}
          icon={<ArrowRightIcon />}
          iconPosition="right"
          onPress={state.onResume}
          accessibilityLabel={PENDING_INITIAL_RESUME_CTA}
        />
      </View>
    </Animated.View>
  );
}

// ─── Reveal-ready teaser card ──────────────────────────────────

function RevealReadyState({
  state,
  ambienceVisible,
  relaxHeroMinHeight,
  announceReady = false,
  width,
}: {
  state: Extract<DevotionalCardState, { type: 'reveal-ready' }>;
  ambienceVisible: boolean;
  relaxHeroMinHeight?: boolean;
  announceReady?: boolean;
  width: number;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const { entering } = useAccessibleAnimation();
  const textCap = heroCopyCap(ambienceVisible);
  const isLargeTextHero = fontScale >= 1.18;
  const isCompactHero = width < 400 || isLargeTextHero;
  const isVeryCompactHero = width < 370 || fontScale >= 1.32;
  const statusLabel = 'Ready to reveal';
  const framing = dayFraming(state.weeks, state.dayNumber, state.totalDays);
  const displaySeriesTitle = heroCaption(framing, state.seriesTitle);

  return (
    <Animated.View entering={announceReady ? entering(FadeIn.duration(Duration.normal).easing(Ease.out)) : undefined}>
      <View style={[styles.revealOpenHero, isCompactHero && styles.revealOpenHeroCompact, isVeryCompactHero && styles.revealOpenHeroVeryCompact, relaxHeroMinHeight && styles.heroMinHeightRelaxed]}>
        <View style={[styles.openHeroContent, isCompactHero && styles.openHeroContentCompact, isVeryCompactHero && styles.openHeroContentVeryCompact]}>
          <HeroGround active={ambienceVisible}>
            <Text
              accessibilityRole="header"
              style={[styles.heroDayTitle, isCompactHero && styles.heroDayTitleCompact, isVeryCompactHero && styles.heroDayTitleVeryCompact, { color: colors.text, textAlign: 'left' }, textCap]}
              numberOfLines={3}
              maxFontSizeMultiplier={DISPLAY_TEXT_MAX_SCALE}
            >
              {titleWithPeriod(smartQuotes(state.dayData.title))}
            </Text>

            <Text
              style={[styles.heroSeriesMeta, { color: colors.textMuted, textAlign: 'left' }]}
              maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}
            >
              {displaySeriesTitle}
            </Text>

            <Text style={[styles.heroDayMeta, { color: colors.textMuted, textAlign: 'left' }]} maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}>
              {statusLabel} · {framing.label}
            </Text>
          </HeroGround>
          <Button
            size="lg"
            shape="pill"
            fullWidth
            haptic={false}
            label="Reveal your devotional"
            icon={<ArrowRightIcon />}
            iconPosition="right"
            onPress={state.onReveal}
            accessibilityLabel={`Reveal ${state.seriesTitle}, ${framing.inWeek ? framing.spoken : `day ${state.dayNumber}`}`}
            accessibilityHint="Opens the reveal screen for this devotional reading"
          />
        </View>
      </View>
    </Animated.View>
  );
}

// ─── Preparing state ────────────────────────────────────────────

function PreparingState({
  state,
  ambienceVisible,
  motionActive,
  width,
}: {
  state: Extract<DevotionalCardState, { type: 'preparing' }>;
  ambienceVisible: boolean;
  motionActive: boolean;
  width: number;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const isCompactHero = width < 400 || fontScale >= 1.18;
  const isVeryCompactHero = width < 370 || fontScale >= 1.32;
  const textCap = heroCopyCap(ambienceVisible);
  const isActivityActive = state.activity === 'active';

  const recovery = state.recovery;
  const isReadOnly = recovery?.status === 'blocked' && recovery.reason === 'series-read-only';
  const notice = getDailyGenerationNotice(recovery, state.dayNumber);
  const isChecking = recovery?.status === 'checking';
  const isFailed = recovery?.status === 'failed';
  const canRetry = isFailed && recovery.canRetry && recovery.failureKind === 'job';
  const action = isReadOnly
    ? recovery.onOpenReadingOptions && {
        label: 'Open reading options',
        onPress: recovery.onOpenReadingOptions,
        hint: `Looks for a saved copy of Day ${state.dayNumber} before offering your active reading`,
      }
    : recovery && (
      recovery.status === 'checking'
      || recovery.status === 'slow'
      || recovery.status === 'offline'
      || recovery.status === 'blocked'
      || recovery.status === 'service-error'
      || recovery.status === 'failed'
    ) ? {
        label: isChecking ? 'Checking...' : canRetry ? 'Try again' : 'Check again',
        onPress: canRetry ? recovery.onRetry : recovery.onCheckAgain,
        hint: canRetry ? 'Retries this failed reading job' : 'Checks the server for this reading',
      } : null;
  const title = notice
    ? `${notice.title}.`
    : isFailed
      ? recovery.failureKind === 'job'
        ? `We couldn’t prepare Day ${state.dayNumber}.`
        : `We couldn’t match Day ${state.dayNumber}.`
      : recovery?.status === 'slow'
        ? `Day ${state.dayNumber} is still being prepared.`
        : recovery?.status === 'checking'
          ? `Looking for Day ${state.dayNumber}.`
          : recovery?.status === 'running'
            ? `Preparing Day ${state.dayNumber}.`
            : isActivityActive
              ? state.dayNumber === 1
                ? 'Writing your first devotional.'
                : `Writing Day ${state.dayNumber}.`
              : state.dayNumber === 1
                ? 'Your first devotional isn’t available yet.'
                : `Day ${state.dayNumber} isn’t available yet.`;
  const subtitle = notice
    ? isReadOnly ? `Look for a saved copy of Day ${state.dayNumber} or find your active reading.` : notice.body
    : isFailed
      ? recovery.failureKind === 'job'
        ? canRetry
          ? 'Your series is safe. Try this reading again when you’re ready.'
          : 'Your series is safe. Check again for the latest reading status.'
        : 'Check again so we can find the right reading for your series.'
      : recovery?.status === 'slow'
        ? `This is taking longer than usual. You can leave ${state.seriesTitle} here and come back later.`
        : isActivityActive
          ? 'It’ll appear here when it’s ready.\nYou can explore Unfold while we write.'
          : 'Check back in a moment.';

  return (
    <View
      accessible={!action}
      accessibilityRole={action ? undefined : 'text'}
      accessibilityLabel={action ? undefined : title}
      accessibilityHint={action ? undefined : subtitle}
      accessibilityState={{ busy: isActivityActive }}
      testID="home-preparing-state"
      style={[styles.preparingContainer, styles.heroStateBlock]}
    >
      <View style={styles.preparingContent}>
        <HeroGround active={ambienceVisible} style={[styles.openHeroContent, isCompactHero && styles.openHeroContentCompact, isVeryCompactHero && styles.openHeroContentVeryCompact, styles.preparingHero]}>
          <View style={styles.preparingPulse}>
            <GenerationPulse color={isActivityActive ? colors.accent : colors.textMuted} size={128} active={motionActive && isActivityActive} />
          </View>
          <Text accessibilityRole="header" style={[styles.preparingTitle, { color: colors.text }, textCap]}>
            {title}
          </Text>
          <Text style={[styles.preparingSubtitle, { color: colors.textMuted }, textCap]}>
            {subtitle}
          </Text>
        </HeroGround>

        {action ? (
          <View style={styles.heroCtaStack}>
            <Button
              variant="soft"
              size="lg"
              fullWidth
              haptic={false}
              label={action.label}
              loading={isChecking}
              loadingLabel={action.label}
              onPress={() => void action.onPress()}
              accessibilityLabel={action.label}
              accessibilityHint={action.hint}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

// ─── Premium paused state ───────────────────────────────────────

function PremiumPausedState({
  state,
  ambienceVisible,
}: {
  state: Extract<DevotionalCardState, { type: 'premium-paused' }>;
  ambienceVisible: boolean;
}) {
  const { colors } = useTheme();
  const { entering } = useAccessibleAnimation();
  const textCap = heroCopyCap(ambienceVisible);
  const progressLabel = state.totalDays > 0
    ? `${state.daysCompleted} of ${state.totalDays} days complete`
    : 'Your series is saved';

  return (
    <Animated.View
      entering={entering(FadeIn.duration(Duration.normal).delay(Delay.sm).easing(Ease.out))}
      style={styles.heroStateBlock}
    >
      <HeroGround active={ambienceVisible}>
        <Text accessibilityRole="header" style={[styles.returningTitle, { color: colors.text, textAlign: 'left' }, textCap]}>Your series is waiting.</Text>
        <Text
          style={[styles.heroSeriesMeta, { color: colors.textMuted, textAlign: 'left' }]}
          maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}
        >
          {state.seriesTitle} · Paused
        </Text>
        <Text style={[styles.returningSubtitle, { color: colors.textMuted, textAlign: 'left' }, textCap]}>New personal readings pause while Premium is inactive. You can still read scripture today, or renew Premium when you’re ready.</Text>
        <Text style={[styles.premiumPausedProgress, { color: colors.textMuted, textAlign: 'left' }]}>{progressLabel}</Text>
      </HeroGround>

      <View style={styles.heroCtaStack}>
        <Button
          variant="soft"
          size="lg"
          fullWidth
          haptic={false}
          label="Open Bible"
          icon={<ArrowRightIcon />}
          iconPosition="right"
          onPress={state.onOpenBible}
          accessibilityLabel="Open the Bible tab"
        />

        <Button
          variant="ghost"
          size="lg"
          fullWidth
          haptic={false}
          label="Renew Premium"
          onPress={state.onRenewPremium}
          accessibilityLabel="Renew Premium"
        />
      </View>
    </Animated.View>
  );
}

// ─── Journey complete state ─────────────────────────────────────

function JourneyCompleteStateFallback({
  seriesTitle,
  subtitle,
  ambienceVisible,
}: {
  seriesTitle: string;
  subtitle: string;
  ambienceVisible: boolean;
}) {
  const { colors } = useTheme();
  const textCap = heroCopyCap(ambienceVisible);

  return (
    <View style={styles.heroStateBlock}>
      <HeroGround active={ambienceVisible}>
        <Text accessibilityRole="header" style={[styles.journeyCompleteTitle, { color: colors.text }, textCap]}>Carry the thread forward.</Text>
        <Text
          style={[styles.heroSeriesMeta, { color: colors.textMuted, textAlign: 'left' }]}
          maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}
        >
          {seriesTitle}
        </Text>

        <Text style={[styles.journeyCompleteSubtitle, { color: colors.textMuted }, textCap]}>
          {subtitle}
        </Text>
      </HeroGround>
    </View>
  );
}

/** The one next step when no recommendation can show. */
function JourneyCompleteCreateAction({ onCreateNew }: { onCreateNew: () => void }) {

  return (
    <View style={styles.heroCtaStack}>
      <Button
        variant="soft"
        size="lg"
        fullWidth
        haptic={false}
        label="Create series"
        icon={<ArrowRightIcon />}
        iconPosition="right"
        onPress={onCreateNew}
        accessibilityLabel="Create a new devotional series"
        accessibilityHint="Opens the new series setup"
      />
    </View>
  );
}

function JourneyCompleteState({
  seriesTitle,
  subtitle,
  onCreateNew,
  gateCreation,
  storedPick,
  ambienceVisible,
}: {
  seriesTitle: string;
  subtitle: string;
  onCreateNew: () => void;
  gateCreation?: () => boolean;
  storedPick?: NextPick | null;
  ambienceVisible: boolean;
}) {
  return (
    <View>
      <JourneyCompleteStateFallback
        seriesTitle={seriesTitle}
        subtitle={subtitle}
        ambienceVisible={ambienceVisible}
      />
      {/* The recommendation carries the next step: Begin the Next Study, with
          one link to create a series instead. Create Series stands alone only
          when no recommendation can show. */}
      <View style={styles.heroFollowCard}>
        <RecommendedSeriesCard
          variant="completion"
          onChooseOther={onCreateNew}
          renderFallback={() => <JourneyCompleteCreateAction onCreateNew={onCreateNew} />}
          gateCreation={gateCreation}
          storedPick={storedPick}
        />
      </View>
    </View>
  );
}

// ─── Main card (shared by unread / complete-today / tomorrow-locked) ──

interface MainCardProps {
  state: Extract<DevotionalCardState, { type: 'unread' | 'complete-today' | 'tomorrow-locked' }>;
  ambienceVisible: boolean;
  relaxHeroMinHeight?: boolean;
  announceReady?: boolean;
  motionActive: boolean;
  seriesKey: string;
  identityKey: string;
  screenFocused: boolean;
  progressIdentity?: string;
  onComposerFocusChange: (focused: boolean) => void;
  width: number;
}

function MainCard({ state, ambienceVisible, relaxHeroMinHeight, announceReady = false, motionActive, seriesKey, identityKey, screenFocused, progressIdentity, onComposerFocusChange, width }: MainCardProps) {
  const { colors, isDark } = useTheme();
  const localProgressHistoryRef = useRef<ProgressHistoryRef['current']>(null);
  const progressHistoryRef = progressIdentity
    ? getTodayProgressHistory(progressIdentity, seriesKey)
    : localProgressHistoryRef;
  const { reducedMotion } = useAccessibleAnimation();
  const readyOpacity = useSharedValue(announceReady && !reducedMotion ? 0 : 1);
  const textCap = heroCopyCap(ambienceVisible);
  const glassMode = isDark ? 'dark' : 'light';
  const { fontScale } = useWindowDimensions();
  const isLargeTextHero = fontScale >= 1.18;
  const isCompactHero = width < 400 || isLargeTextHero;
  const isVeryCompactHero = width < 370 || fontScale >= 1.32;
  const scale = useSharedValue(1);

  const scaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  useEffect(() => {
    if (announceReady && !reducedMotion) {
      readyOpacity.value = 0;
      readyOpacity.value = withTiming(1, { duration: Duration.normal, easing: Ease.out });
      return;
    }
    readyOpacity.value = 1;
  }, [announceReady, readyOpacity, reducedMotion]);

  const readyFadeStyle = useAnimatedStyle(() => ({
    opacity: readyOpacity.value,
  }));

  const hasCompletedToday = state.type === 'complete-today';
  const isTomorrowLocked = state.type === 'tomorrow-locked';
  const usesEmberState = hasCompletedToday || isTomorrowLocked;
  const dayData = state.dayData;
  const dayLabel = state.dayLabel;
  const isEarlierReading = dayLabel === 'Overdue';

  const progress = state.progress;
  const daysCompleted = state.daysCompleted;
  const showProgress = daysCompleted > 0;
  const totalDays = state.totalDays;
  const seriesTitle = state.seriesTitle;
  const statusLabel = hasCompletedToday ? 'Completed' : isTomorrowLocked ? 'Tomorrow' : isEarlierReading ? 'Ready to read' : dayLabel;
  const studyMethodName = dayData.studyMethod && BIBLE_STUDY_METHODS[dayData.studyMethod]
    ? BIBLE_STUDY_METHODS[dayData.studyMethod].name
    : null;

  const scripturePreview = dayData.scriptureText
    ? dayData.scriptureText.replace(/\s+/g, ' ').trim().slice(0, 104)
    : '';
  const quotable = stripOuterQuotes(dayData.quotableLine || '');
  const devotionalLine = usesEmberState
    ? (quotable || 'Today’s reading is tucked into your rhythm.')
    : (quotable || (scripturePreview ? `${scripturePreview}…` : 'A personalized reading is ready for this part of your story.'));

  const ctaText = hasCompletedToday
    ? 'Read Again'
    : isTomorrowLocked
      ? 'Return to Today’s Reading'
      : isEarlierReading
        ? 'Continue Reading'
        : state.type === 'unread'
          ? state.ctaText
          : 'Continue Reading';
  const lockedState = state.type === 'tomorrow-locked' ? state : null;
  const lockedCompletedDay = lockedState?.completedDayData ?? null;
  const continueDayNumber = isTomorrowLocked
    ? (lockedCompletedDay?.dayNumber ?? Math.max(1, daysCompleted))
    : dayData.dayNumber;
  const onPress = 'onContinue' in state ? () => state.onContinue(continueDayNumber) : undefined;
  const { onCreateNew } = state;

  // Post-read, reflection not yet complete: the inline composer IS the primary
  // action — writing beats re-reading (see Dino feedback 2026-08-02). "Read
  // Again" demotes to a quiet link inside the composer block.
  //
  // complete-today carries the reflect payload for its own day. tomorrow-locked
  // previews tomorrow, so its composer targets the day completed today and
  // reads that day's journal state itself (Jordan, 2026-09-04: "I completed
  // the first day, but there's nothing that prompts me").
  const completedState = state.type === 'complete-today' ? state : null;
  const lockedCompletedReflection = useCompletedDayReflection(lockedState?.devotionalId ?? '', lockedCompletedDay);
  // `state` is held still while the reader writes. The saved words are not.
  const { storedText, readStoredText } = useCompletedDayReflection(
    lockedState?.devotionalId ?? seriesKey,
    completedState ? dayData : lockedCompletedDay,
  );
  const composer = completedState
    ? {
        dayNumber: dayData.dayNumber,
        draft: completedState.freeWriteDraft,
        status: completedState.reflectionStatus,
        onSave: completedState.onSaveFreeWrite,
        onOpenFull: completedState.onReflect,
      }
    : lockedState && lockedCompletedDay
      ? {
          dayNumber: lockedCompletedDay.dayNumber,
          draft: lockedCompletedReflection.freeWriteDraft,
          status: lockedCompletedReflection.reflectionStatus,
          onSave: lockedState.onSaveFreeWrite,
          onOpenFull: lockedState.onReflect,
        }
      : null;
  const showInlineComposer = composer !== null && composer.status !== 'complete';

  // The visible label leads the spoken one (WCAG 2.5.3), so the words on the
  // button, drawn or fixed, are also the words that activate it by voice.
  const lockedNote = isTomorrowLocked ? ' Tomorrow’s reading is locked.' : '';
  const framing = dayFraming(state.weeks, dayData.dayNumber, totalDays);
  const continueFraming = continueDayNumber === dayData.dayNumber
    ? framing
    : dayFraming(state.weeks, continueDayNumber, totalDays);
  const accessibilityLabel = `${ctaText}. ${seriesTitle}, ${continueFraming.spoken}.${lockedNote}`;
  // "Day 3 of 7" and "2 of 7 completed" say the same thing, so a reader who is
  // in step gets one line, on the bar. A series with weeks, or a reader who
  // skipped days, still needs both numbers.
  const saysDayOnce = !usesEmberState && !framing.inWeek && daysCompleted === dayData.dayNumber - 1;
  const dayLine = statusLabel === 'Today' ? framing.label : `${statusLabel} · ${framing.label}`;

  return (
    <Animated.View style={[scaleStyle, readyFadeStyle]}>
      <View style={styles.heroTouchable}>
        <View style={[styles.openHero, isCompactHero && styles.openHeroCompact, isVeryCompactHero && styles.openHeroVeryCompact, relaxHeroMinHeight && styles.heroMinHeightRelaxed]}>
          <View style={[styles.openHeroContent, isCompactHero && styles.openHeroContentCompact, isVeryCompactHero && styles.openHeroContentVeryCompact, { alignItems: 'flex-start' }]}>
            <HeroGround active={ambienceVisible}>
            <Text
              accessibilityRole="header"
              style={[styles.heroDayTitle, isCompactHero && styles.heroDayTitleCompact, isVeryCompactHero && styles.heroDayTitleVeryCompact, { color: colors.text, textAlign: 'left' }, textCap]}
              numberOfLines={3}
              maxFontSizeMultiplier={DISPLAY_TEXT_MAX_SCALE}
            >
              {titleWithPeriod(smartQuotes(dayData.title))}
            </Text>

            <Text
              style={[styles.heroSeriesMeta, { color: colors.textMuted, textAlign: 'left' }]}
              maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}
            >
              {heroCaption(framing, seriesTitle)}
            </Text>

            {hasCompletedToday ? (
              <View
                style={styles.heroDayMetaRow}
                accessible
                accessibilityLabel={`Completed. ${framing.inWeek ? framing.spoken : framing.label}`}
              >
                <View
                  style={[
                    styles.completedStatusPill,
                    {
                      backgroundColor: Platform.OS === 'ios'
                        ? alpha(colors.backgroundElevated, GLASS.tintAlpha[glassMode])
                        : alpha(colors.backgroundElevated, GLASS.androidTintAlpha),
                      borderColor: alpha(colors.accent, 0.25),
                    },
                  ]}
                >
                  {Platform.OS === 'ios' && (
                    <BlurView
                      intensity={GLASS.blurIntensity[glassMode]}
                      tint={glassMode}
                      style={StyleSheet.absoluteFill}
                    />
                  )}
                  <CheckIcon size={IconSize.xs} color={colors.accent} weight="bold" />
                  <Text style={[styles.completedStatusText, { color: colors.accent }]} maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}>
                    Completed
                  </Text>
                </View>
                <Text style={[styles.heroDayMetaDayText, { color: colors.textMuted }]} maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}>
                  {framing.label}
                </Text>
              </View>
            ) : saysDayOnce ? null : (
              <Text style={[styles.heroDayMeta, { color: colors.textMuted }]} maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}>
                {statusLabel} · {framing.label}
              </Text>
            )}

            <View style={[styles.heroQuoteBlock, saysDayOnce && styles.heroQuoteBlockApart]}>
              <Text style={[styles.heroQuoteMark, { color: colors.accent }]}>“</Text>
              <Text
                style={[styles.heroQuoteText, isCompactHero && styles.heroQuoteTextCompact, isVeryCompactHero && styles.heroQuoteTextVeryCompact, { color: colors.text, textAlign: 'left' }, textCap]}
                numberOfLines={4}
                maxFontSizeMultiplier={DISPLAY_TEXT_MAX_SCALE}
              >
                {smartQuotes(devotionalLine)}
              </Text>
              {state.type === 'tomorrow-locked' && state.tomorrowTeaser ? (
                <Text style={[styles.heroTomorrowTeaser, { color: colors.textMuted, textAlign: 'left' }, textCap]} numberOfLines={3} maxFontSizeMultiplier={BODY_TEXT_MAX_SCALE}>
                  Tomorrow’s thread: {smartQuotes(state.tomorrowTeaser)}
                </Text>
              ) : null}
            </View>

            {studyMethodName ? (
              <View style={styles.heroMethodRow}>
                <Text style={[styles.heroMethodText, { color: colors.textMuted }]} maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}>
                  {studyMethodName}
                </Text>
              </View>
            ) : null}

              <View style={[styles.heroProgressSection, !showProgress && !saysDayOnce && styles.progressHidden]}>
                <Text style={[styles.heroProgressText, { color: colors.textMuted }]} maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}>
                  {saysDayOnce ? dayLine : `${daysCompleted} of ${totalDays} completed`}
                </Text>
                <View style={!showProgress && styles.progressHidden}>
                  <AnimatedProgressBar
                    progress={progress}
                    seriesKey={seriesKey}
                    colors={colors}
                    active={motionActive}
                    historyRef={progressHistoryRef}
                    accessibilityLabel={saysDayOnce
                      ? `${daysCompleted} of ${totalDays} days complete.`
                      : weekProgressLabel(state.weeks, daysCompleted, totalDays)}
                  />
                </View>
              </View>

            {showInlineComposer && composer ? (
              <View style={styles.heroComposerBlock}>
                <InlineReflectComposer
                  key={`reflect-${identityKey}:${seriesKey}:${composer.dayNumber}`}
                  initialDraft={composer.draft}
                  storedText={storedText}
                  readStoredText={readStoredText}
                  reflectionStatus={composer.status}
                  onSaveDraft={(text) => composer.onSave(composer.dayNumber, text)}
                  onOpenFull={() => composer.onOpenFull(composer.dayNumber)}
                  onReadAgain={onPress}
                  onFocus={() => onComposerFocusChange(true)}
                  onBlur={() => onComposerFocusChange(false)}
                  screenFocused={screenFocused}
                />
              </View>
            ) : !hasCompletedToday && !isTomorrowLocked ? (
              // The reading still to do is the one filled button on Today. Once it is read, the way back in is quiet.
              <Button
                size="lg"
                shape="pill"
                fullWidth
                haptic={false}
                label={ctaText}
                icon={<ArrowRightIcon />}
                iconPosition="right"
                onPress={onPress}
                testID="home-devotional-cta"
                accessibilityLabel={accessibilityLabel}
              />
            ) : (
            <PressScale
              activeOpacity={PressOpacity.default}
              onPress={onPress}
              onPressIn={() => {
                scale.value = withTiming(PRESS_SCALE, { duration: Duration.instant, easing: Ease.out });
              }}
              onPressOut={() => {
                scale.value = withTiming(1, { duration: Duration.fast, easing: Ease.out });
              }}
              testID="home-devotional-cta"
              accessibilityRole="button"
              accessibilityLabel={accessibilityLabel}
              accessibilityHint={hasCompletedToday ? "Opens the completed reading again" : isTomorrowLocked ? "Opens today's completed reading instead of the locked tomorrow reading" : undefined}
              style={[
                styles.heroActions,
                hasCompletedToday && styles.heroActionsSecondary,
                {
                  borderColor: alpha(colors.accent, hasCompletedToday ? 0.25 : 0.24),
                  backgroundColor: Platform.OS === 'ios'
                    ? alpha(colors.backgroundElevated, GLASS.tintAlpha[glassMode])
                    : alpha(colors.backgroundElevated, GLASS.androidTintAlpha),
                },
              ]}
            >
              {Platform.OS === 'ios' && (
                <BlurView
                  intensity={GLASS.blurIntensity[glassMode]}
                  tint={glassMode}
                  style={StyleSheet.absoluteFill}
                />
              )}
              <View style={styles.heroActionContent}>
                <Text style={[styles.heroActionText, { color: colors.text }]} maxFontSizeMultiplier={BODY_TEXT_MAX_SCALE}>
                  {ctaText}
                </Text>
                <Text style={[styles.heroActionArrow, { color: colors.accent }]}>→</Text>
              </View>
            </PressScale>
            )}

            {lockedState && !showInlineComposer && (
              <TouchableOpacity
                activeOpacity={PressOpacity.default}
                onPress={() => lockedState.onReflect(continueDayNumber)}
                accessibilityRole="button"
                accessibilityLabel="Reflect on today's reading"
                accessibilityHint="Opens the journal for the day you completed"
                style={styles.heroReflectLink}
              >
                <Text style={[styles.heroReflectLinkText, { color: colors.accent }]} maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}>
                  Reflect on today →
                </Text>
              </TouchableOpacity>
            )}

            {onCreateNew && (
              <TouchableOpacity
                activeOpacity={PressOpacity.default}
                onPress={onCreateNew}
                accessibilityRole="button"
                accessibilityLabel="Start a new devotional series"
                accessibilityHint="Your current series stays available until the new one is ready"
                style={styles.heroNewSeriesButton}
              >
                <View style={styles.heroNewSeriesInner}>
                  <PlusIcon size={IconSize.md} color={colors.accent} weight="regular" />
                  <Text style={[styles.newSeriesText, { color: colors.text }]} maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}>Start a new series</Text>
                </View>
              </TouchableOpacity>
            )}
            </HeroGround>
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

// ─── DevotionalCard (root) ──────────────────────────────────────

/** A reading still being written fills this much beside the rail. */
const RAIL_HERO_MIN_HEIGHT = 300;

export function DevotionalCard({
  state,
  scrollY,
  inStack,
  isReturningUser,
  gateCreation,
  storedPick,
  ambienceVisible = false,
  nonblockingResume = null,
  relaxHeroMinHeight = false,
  availableWidth,
  seriesId,
  screenFocused = true,
  progressIdentity,
}: Props) {
  const { entering } = useAccessibleAnimation();
  const appForegrounded = useAppForegrounded();
  const motionActive = screenFocused && appForegrounded;
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const width = availableWidth ?? windowWidth;
  const seriesKey = seriesId ?? ('dayData' in state ? state.dayData.devotionalId : undefined)
    ?? ('seriesTitle' in state ? state.seriesTitle : 'empty');
  const identityKey = progressIdentity ?? '';
  // Keep the context captured by the field's focus event until editing ends.
  const [focusedCard, setFocusedCard] = useState<{
    identityKey: string;
    seriesKey: string;
    state: Extract<DevotionalCardState, { type: 'complete-today' | 'tomorrow-locked' }>;
  } | null>(null);
  const holdsContext = screenFocused
    && focusedCard?.identityKey === identityKey
    && focusedCard?.seriesKey === seriesKey;
  if (focusedCard && !holdsContext) {
    setFocusedCard(null);
  }
  const cardState = focusedCard && holdsContext ? focusedCard.state : state;
  const handleComposerFocusChange = useCallback((focused: boolean) => {
    if (!focused) {
      setFocusedCard(null);
    } else if (cardState.type === 'complete-today' || cardState.type === 'tomorrow-locked') {
      setFocusedCard({ identityKey, seriesKey, state: cardState });
    }
  }, [cardState, identityKey, seriesKey]);
  const dayNumber = 'dayData' in cardState ? cardState.dayData.dayNumber : 'dayNumber' in cardState ? cardState.dayNumber : 0;
  const readingKey = `${seriesKey}:${dayNumber}`;
  const [readiness, setReadiness] = useState({ type: cardState.type, readingKey, announce: false });
  if (readiness.type !== cardState.type || readiness.readingKey !== readingKey) {
    setReadiness({
      type: cardState.type,
      readingKey,
      announce: readiness.readingKey === readingKey && motionActive
        && shouldAnnounceReadingReady(readiness.type, cardState.type),
    });
  }
  const announceReady = readiness.announce;
  const reservesReadySpace = cardState.type === 'preparing' || cardState.type === 'unread' || cardState.type === 'reveal-ready';
  // The reserve keeps the page still when a reading becomes ready. The iPhone Duo's
  // front screen is short, so beside the side rail it holds only what that needs.
  const besideRail = useSideRail() !== null;
  const heroMinHeight = besideRail ? RAIL_HERO_MIN_HEIGHT
    : width < 370 || fontScale >= 1.32 ? 360 : width < 400 || fontScale >= 1.18 ? 380 : 416;

  // Subtle parallax when scrollY is provided
  const parallaxStyle = useAnimatedStyle(() => {
    if (!scrollY) return {};
    return { transform: [{ translateY: scrollY.value * 0.05 }] };
  });

  return (
    <Animated.View
      entering={entering(FadeIn.delay(Delay.sm).duration(Duration.normal).easing(Ease.out))}
      style={[inStack ? styles.rootInStack : styles.root, parallaxStyle,
        reservesReadySpace && !relaxHeroMinHeight && { minHeight: heroMinHeight }]}
    >
      {nonblockingResume && cardState.type !== 'pending-initial-resume' ? (
        <NonblockingInitialResume onResume={nonblockingResume.onResume} />
      ) : null}
      {cardState.type === 'empty' && (
        <EmptyState
          onCreateNew={cardState.onCreateNew}
          isReturningUser={isReturningUser}
          gateCreation={gateCreation}
          storedPick={storedPick}
          ambienceVisible={ambienceVisible}
        />
      )}
      {cardState.type === 'preparing' && (
        <PreparingState state={cardState} ambienceVisible={ambienceVisible} motionActive={motionActive} width={width} />
      )}
      {cardState.type === 'first-series-failed' && (
        <FirstSeriesFailedState state={cardState} ambienceVisible={ambienceVisible} />
      )}
      {cardState.type === 'pending-initial-resume' && (
        <PendingInitialResumeState state={cardState} ambienceVisible={ambienceVisible} />
      )}
      {cardState.type === 'premium-paused' && (
        <PremiumPausedState state={cardState} ambienceVisible={ambienceVisible} />
      )}
      {cardState.type === 'journey-complete' && (
        <JourneyCompleteState
          seriesTitle={cardState.seriesTitle}
          subtitle={cardState.subtitle}
          onCreateNew={cardState.onCreateNew}
          gateCreation={gateCreation}
          storedPick={storedPick}
          ambienceVisible={ambienceVisible}
        />
      )}
      {cardState.type === 'reveal-ready' && (
        <RevealReadyState
          state={cardState}
          ambienceVisible={ambienceVisible}
          relaxHeroMinHeight={relaxHeroMinHeight || besideRail}
          announceReady={announceReady}
          width={width}
        />
      )}
      {(cardState.type === 'unread' ||
        cardState.type === 'complete-today' ||
        cardState.type === 'tomorrow-locked') && (
        <MainCard
          state={cardState}
          ambienceVisible={ambienceVisible}
          relaxHeroMinHeight={relaxHeroMinHeight || besideRail}
          announceReady={announceReady}
          motionActive={motionActive}
          seriesKey={seriesKey}
          identityKey={identityKey}
          screenFocused={screenFocused}
          progressIdentity={progressIdentity}
          onComposerFocusChange={handleComposerFocusChange}
          width={width}
        />
      )}
    </Animated.View>
  );
}

// ─── Styles ─────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {
    paddingHorizontal: Spacing['6'],
    marginTop: Spacing['5'],
  },
  nonblockingResume: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing['4'],
    paddingVertical: Spacing['3'],
    marginBottom: Spacing['4'],
    gap: Spacing['1'],
  },
  nonblockingResumeTitle: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.sm,
    lineHeight: Leading[20],
  },
  nonblockingResumeCta: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.sm,
    lineHeight: Leading[20],
  },
  rootInStack: {
    // No padding/margin — the stack handles layout
    flex: 1,
  },

  // Open editorial hero
  heroTouchable: {
    borderRadius: Radius.xl,
  },
  heroMinHeightRelaxed: {
    minHeight: 0,
  },
  openHero: {
    minHeight: 416,
    paddingTop: Spacing['3'],
    paddingBottom: Spacing['7'],
    overflow: 'visible',
    position: 'relative',
  },
  openHeroCompact: {
    minHeight: 380,
    paddingBottom: Spacing['6'],
  },
  openHeroVeryCompact: {
    minHeight: 360,
    paddingBottom: Spacing['5'],
  },
  openHeroContent: {
    width: '100%',
    maxWidth: 356,
    zIndex: 2,
    position: 'relative',
  },
  openHeroContentCompact: {
    width: '100%',
    maxWidth: 340,
  },
  openHeroContentVeryCompact: {
    width: '100%',
    maxWidth: 320,
  },
  heroSeriesMeta: {
    ...Typography.cardMeta,
    marginBottom: Spacing['2'],
  },
  heroDayMeta: {
    ...Typography.cardMeta,
    marginBottom: Spacing['5'],
  },
  heroDayMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    flexWrap: 'wrap',
    gap: Spacing['2'],
    marginBottom: Spacing['5'],
  },
  completedStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['1.5'],
    paddingHorizontal: Spacing['2.5'],
    paddingVertical: Spacing['1'],
    borderRadius: Radius.full,
    borderWidth: 1,
    overflow: 'hidden',
  },
  completedStatusText: {
    ...Typography.cardMeta,
    fontFamily: FontFamily.uiMedium,
  },
  heroDayMetaDayText: {
    ...Typography.cardMeta,
  },
  heroDayTitle: {
    fontFamily: FontFamily.display,
    fontSize: FontSize['4xl'],
    lineHeight: Leading[40],
    letterSpacing: Tracking.tight,
    marginBottom: Spacing['3'],
  },
  heroDayTitleCompact: {
    fontSize: FontSize.hero,
    lineHeight: Leading[38],
    letterSpacing: Tracking.snug,
    marginBottom: Spacing['4'],
  },
  heroDayTitleVeryCompact: {
    fontSize: FontSize.headline,
    lineHeight: Leading[36],
    letterSpacing: Tracking.snug,
  },
  heroQuoteBlock: {
    position: 'relative',
    paddingLeft: Spacing[6],
    marginBottom: Spacing['6'],
  },
  heroQuoteMark: {
    position: 'absolute',
    left: 0,
    top: -2,
    fontFamily: FontFamily.display,
    fontSize: FontSize['2xl'],
    lineHeight: Leading[30],
    letterSpacing: Tracking.snug,
  },
  heroQuoteText: {
    fontFamily: FontFamily.displayItalic,
    fontSize: FontSize.lg,
    lineHeight: Leading[28],
  },
  heroQuoteTextCompact: {
    fontSize: FontSize.base,
    lineHeight: Leading[24],
  },
  heroQuoteTextVeryCompact: {
    fontSize: FontSize.subhead,
    lineHeight: Leading[24],
  },
  heroTomorrowTeaser: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.footnote,
    lineHeight: Leading[20],
    marginTop: Spacing['3'],
  },
  heroMethodRow: {
    alignSelf: 'flex-start',
    marginBottom: Spacing['5'],
  },
  heroMethodText: {
    ...Typography.cardMeta,
  },
  // The day line above the quote carried this space; without it the quote sat on the series name.
  heroQuoteBlockApart: {
    marginTop: Spacing['4'],
  },
  heroProgressSection: {
    marginBottom: Spacing['6'],
    // Keep the progress cluster in the left "calm" zone: every Today ambient
    // scene concentrates its art on the right ~40-55%, so capping the width
    // keeps the track off the animation and pulls the % off the busy edge.
    alignSelf: 'flex-start',
    width: '54%',
  },
  heroProgressText: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
    marginBottom: Spacing['2'],
  },
  heroActions: {
    alignSelf: 'stretch',
    width: '100%',
    minHeight: 48,
    paddingVertical: Spacing['3'],
    paddingHorizontal: Spacing['5'],
    borderRadius: Radius.full,
    borderWidth: 1,
    marginTop: Spacing['1'],
    overflow: 'hidden',
  },
  heroActionsSecondary: {
    minHeight: 44,
    paddingVertical: Spacing['2.5'],
    paddingHorizontal: Spacing['4'],
  },
  heroActionContent: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing['2'],
  },
  heroActionArrow: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.body,
    lineHeight: Leading[22],
    marginTop: -Spacing.px,
  },
  heroActionText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.subhead,
    lineHeight: Leading[22],
    letterSpacing: Tracking.wide,
  },
  heroComposerBlock: {
    alignSelf: 'stretch',
    marginTop: Spacing['1'],
  },
  heroReflectLink: {
    alignSelf: 'flex-start',
    marginTop: Spacing['3'],
    minHeight: 44,
    justifyContent: 'center',
  },
  heroReflectLinkText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.sm,
  },
  heroNewSeriesButton: {
    alignSelf: 'flex-start',
    marginTop: Spacing['3'],
    minHeight: 44,
    justifyContent: 'center',
  },
  heroNewSeriesInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['1.5'],
    paddingVertical: Spacing[2],
  },
  // Progress bar
  progressTrack: {
    height: 3,
    borderRadius: Radius.full,
  },
  progressFill: {
    height: '100%',
    borderRadius: Radius.bar,
  },
  progressHidden: {
    display: 'none',
  },

  // Empty state
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing['8'],
  },
  emptyTitleRow: {
    flexDirection: 'row',
    marginBottom: Spacing['5'],
  },
  emptySubtitle: {
    fontFamily: FontFamily.bodyItalic,
    fontSize: FontSize.lg,
    textAlign: 'center',
    lineHeight: Leading[30],
    marginBottom: Spacing[8],
  },
  emptyCta: {
    paddingHorizontal: Spacing['12'],
    ...Glow.strong,
  },

  // Returning user empty state
  heroStateBlock: {
    width: '100%',
    alignItems: 'flex-start',
  },
  heroCtaStack: {
    width: '100%',
    alignItems: 'flex-start',
    gap: Spacing['3'],
  },
  heroFollowCard: {
    width: '100%',
    marginTop: Spacing['5'],
  },
  returningTitle: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.headline,
    lineHeight: Leading[36],
    letterSpacing: Tracking.snug,
    textAlign: 'left',
    marginBottom: Spacing['3'],
  },
  returningSubtitle: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.subhead,
    lineHeight: Leading[24],
    textAlign: 'left',
    marginBottom: Spacing['7'],
  },
  failedDismiss: {
    alignSelf: 'flex-start',
    marginTop: Spacing['4'],
    paddingVertical: Spacing['1'],
  },
  failedDismissText: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
    lineHeight: Leading[20],
  },
  premiumPausedProgress: {
    ...Typography.cardMeta,
    marginTop: 0,
    marginBottom: Spacing['4'],
  },

  // Reveal-ready open hero
  revealOpenHero: {
    minHeight: 352,
    paddingTop: Spacing['3'],
    paddingBottom: Spacing['6'],
    overflow: 'visible',
    position: 'relative',
  },
  revealOpenHeroCompact: {
    minHeight: 326,
    paddingBottom: Spacing['5'],
  },
  revealOpenHeroVeryCompact: {
    minHeight: 304,
    paddingBottom: Spacing['4'],
  },

  // Preparing state
  preparingContainer: {
    overflow: 'visible',
    position: 'relative',
  },
  preparingContent: {
    width: '100%',
    paddingTop: Spacing['3'],
    paddingBottom: Spacing['7'],
    paddingHorizontal: 0,
    alignItems: 'flex-start',
    zIndex: 2,
  },
  preparingHero: {
    alignItems: 'center',
    alignSelf: 'center',
    width: '100%',
  },
  preparingPulse: {
    marginBottom: Spacing['6'],
  },
  preparingTitle: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.headline,
    lineHeight: Leading[36],
    textAlign: 'center',
    marginBottom: Spacing['2'],
  },
  preparingSubtitle: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.subhead,
    lineHeight: Leading[24],
    textAlign: 'center',
    marginBottom: Spacing['4'],
    maxWidth: 310,
  },

  // Journey complete
  journeyCompleteTitle: {
    fontFamily: FontFamily.display,
    fontSize: FontSize['2xl'],
    letterSpacing: Tracking.snug,
    textAlign: 'left',
    marginBottom: Spacing['2'],
  },
  journeyCompleteSubtitle: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.subhead,
    textAlign: 'left',
    lineHeight: Leading[24],
    marginBottom: Spacing['7'],
    paddingHorizontal: 0,
  },

  // Main card

  // Completed state (complete-today / tomorrow-locked)

  // CTA


  // New series secondary CTA
  newSeriesText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.footnote,
  },
});
