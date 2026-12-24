import { Arrive } from '@/lib/arrive';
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
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  interpolateColor,
  cancelAnimation,
  type SharedValue,
} from 'react-native-reanimated';
import { ArrowRightIcon } from '@/components/icons';

import { Tracking } from '@/constants/fonts';
import { Corner } from '@/constants/radius';
import { Spacing, PressOpacity, Stroke, Page, Layer, Measure } from '@/constants/spacing';
import { Duration, Ease, Delay, beat, Move } from '@/constants/animations';
import { useTheme } from '@/lib/theme';
import { alpha } from '@/components/ui';
import { Button } from '@/components/ui/Button';
import { HERO_GROUND } from '@/constants/today-surfaces';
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
import { DaySky } from '@/components/light/DaySky';
import { Unveil } from '@/components/light/Unveil';
import { smartQuotes } from '@/lib/smart-quotes';
import { lineToCarry } from '@/lib/reading-ending';
import { titleWithPeriod } from '@/lib/display-title';
import { skyFigureFor } from '@/lib/sky-figures';
import { publishSkyFrame, skyHeight } from '@/lib/today-sky-frame';
import { Type, Typography } from '@/constants/typography';
import { GenerationPulse } from '@/components/generating/GenerationPulse';
import { PressScale } from '@/components/ui/PressScale';
import { shouldAnnounceReadingReady } from '@/lib/meaningful-motion';
import { useAppForegrounded } from '@/hooks/useAppForegrounded';
import { dayFraming, weekProgressLabel } from '@/lib/series-weeks';
import { Glow } from '@/constants/shadows';
import { Tint } from '@/constants/tint';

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
  /** What the page shows without scrolling, under its header. A reading still to do fills it. */
  pageHeight?: number;
  /** The days of this series that have been read, for its sky. */
  readDays?: readonly number[];
}

// ─── Character reveal for "Unfold" title (empty state) ──────────

const REVEAL_EASE = Ease.out;
const DISPLAY_TEXT_MAX_SCALE = 1.18;
const LABEL_TEXT_MAX_SCALE = 1.14;

const HERO_TEXT_CAP = { maxWidth: `${HERO_GROUND.textMaxWidthPct}%` } as const;

function heroCopyCap(active: boolean) {
  return active ? HERO_TEXT_CAP : undefined;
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
      withTiming(1, Move.settle),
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
        style={[{ ...Type.line.title['5xl'], letterSpacing: Tracking.display }, textColorStyle]}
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
          entering={entering(Arrive.soft(titleEndTime))}
          style={[styles.emptySubtitle, { color: colors.accent }, textCap]}
        >
          Tell us what you’re walking{'\n'}through, and we’ll shape a study{'\n'}around it.
        </AnimatedText>
      </HeroGround>

      <Animated.View entering={entering(Arrive.soft(titleEndTime + beat(2)))}>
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
      entering={entering(Arrive.soft(Delay.sm))}
      style={styles.heroStateBlock}
    >
      <HeroGround active={ambienceVisible}>
        <Text accessibilityRole="header" style={[styles.returningTitle, { color: colors.text, textAlign: 'left' }, textCap]}>Begin the next quiet chapter.</Text>
        <Text style={[styles.returningSubtitle, { color: colors.textMuted, textAlign: 'left' }, textCap]}>Start a new series for the season you’re in now.</Text>
      </HeroGround>

      <View style={styles.heroCtaStack}>
        <Button
          variant="primary"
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
      entering={entering(Arrive.soft(Delay.sm))}
      testID="home-first-series-failed"
      style={styles.heroStateBlock}
    >
      <HeroGround active={ambienceVisible}>
        <Text accessibilityRole="header" style={[styles.returningTitle, { color: colors.text, textAlign: 'left' }, textCap]}>Day 1 didn’t finish.</Text>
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

        <Button
          variant="ghost"
          quiet
          haptic={false}
          label="Not now"
          onPress={state.onDismiss}
          style={styles.failedDismiss}
        />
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
      style={[styles.nonblockingResume, { borderColor: alpha(colors.accent, Tint.ring) }]}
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
      entering={entering(Arrive.soft(Delay.sm))}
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
  announceReady = false,
  width,
  sceneHeight,
  seriesKey,
  readDays,
}: {
  state: Extract<DevotionalCardState, { type: 'reveal-ready' }>;
  announceReady?: boolean;
  width: number;
  sceneHeight: number;
  seriesKey: string;
  readDays?: readonly number[];
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const { entering } = useAccessibleAnimation();
  const isCompactHero = width < 400 || fontScale >= 1.18;
  const isVeryCompactHero = width < 370 || fontScale >= 1.32;
  const framing = dayFraming(state.weeks, state.dayNumber, state.totalDays);
  const daysRead = readDays?.length ?? state.dayNumber - 1;

  return (
    <Animated.View entering={announceReady ? entering(Arrive.soft()) : undefined}>
      <HeroSky
        width={width}
        height={sceneHeight}
        seriesKey={seriesKey}
        total={state.totalDays}
        readDays={readDays}
        daysCompleted={daysRead}
        next={state.dayNumber}
        dawn="waits"
        label={weekProgressLabel(state.weeks, daysRead, state.totalDays) ?? `${daysRead} of ${state.totalDays} days complete.`}
        progress={state.totalDays > 0 ? (daysRead / state.totalDays) * 100 : 0}
      />
      <View style={styles.heroWords}>
        <Unveil
          text={titleWithPeriod(smartQuotes(state.dayData.title))}
          style={[styles.heroDayTitle, isCompactHero && styles.heroDayTitleCompact, isVeryCompactHero && styles.heroDayTitleVeryCompact, { color: colors.text }]}
          numberOfLines={3}
          maxFontSizeMultiplier={DISPLAY_TEXT_MAX_SCALE}
        />
        <Text style={[styles.heroSmall, { color: colors.textMuted }]} maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}>
          {dayUnderTitle(state.dayLabel, framing)}
        </Text>
        <View style={styles.heroActions}>
          <Button
            size="lg"
            lit
            fullWidth
            haptic={false}
            label={`Reveal ${framing.short.toLowerCase()}`}
            onPress={state.onReveal}
            accessibilityLabel={`Reveal ${framing.short.toLowerCase()}. ${state.seriesTitle}, ${framing.spoken}`}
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
}: {
  state: Extract<DevotionalCardState, { type: 'preparing' }>;
  ambienceVisible: boolean;
  motionActive: boolean;
}) {
  const { colors } = useTheme();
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
        ? `Day ${state.dayNumber} didn’t finish.`
        : `Day ${state.dayNumber} didn’t open.`
      : recovery?.status === 'slow'
        ? `Still writing Day ${state.dayNumber}.`
        : recovery?.status === 'checking'
          ? `Checking for Day ${state.dayNumber}.`
          : recovery?.status === 'running'
            ? `Writing Day ${state.dayNumber}.`
            : isActivityActive
              ? `Writing Day ${state.dayNumber}.`
              : `Day ${state.dayNumber} isn’t written yet.`;
  const subtitle = notice
    ? isReadOnly ? `Check for a saved Day ${state.dayNumber}, or open your current series.` : notice.body
    : isFailed
      ? 'Your series is safe.'
      : recovery?.status === 'slow'
        ? 'You can leave. It keeps going.'
        : isActivityActive
          ? 'It appears here when it’s ready.'
          : 'Check back soon.';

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
        <HeroGround active={ambienceVisible} style={[styles.openHeroContent, styles.preparingHero]}>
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
      entering={entering(Arrive.soft(Delay.sm))}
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
  announceReady?: boolean;
  seriesKey: string;
  identityKey: string;
  screenFocused: boolean;
  /** How tall the sky over the words is. */
  sceneHeight: number;
  readDays?: readonly number[];
  onComposerFocusChange: (focused: boolean) => void;
  width: number;
}

function MainCard({ state, announceReady = false, seriesKey, identityKey, screenFocused, onComposerFocusChange, width, sceneHeight, readDays }: MainCardProps) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const readyOpacity = useSharedValue(announceReady && !reducedMotion ? 0 : 1);
  const { fontScale } = useWindowDimensions();
  const isLargeTextHero = fontScale >= 1.18;
  const isCompactHero = width < 400 || isLargeTextHero;
  const isVeryCompactHero = width < 370 || fontScale >= 1.32;
  useEffect(() => {
    if (announceReady && !reducedMotion) {
      readyOpacity.value = 0;
      readyOpacity.value = withTiming(1, Move.arrive);
      return;
    }
    readyOpacity.value = 1;
  }, [announceReady, readyOpacity, reducedMotion]);

  const readyFadeStyle = useAnimatedStyle(() => ({
    opacity: readyOpacity.value,
  }));

  const hasCompletedToday = state.type === 'complete-today';
  const isTomorrowLocked = state.type === 'tomorrow-locked';
  const isAfter = hasCompletedToday || isTomorrowLocked;
  const dayData = state.dayData;
  const { totalDays, seriesTitle, daysCompleted } = state;

  const lockedState = state.type === 'tomorrow-locked' ? state : null;
  const lockedCompletedDay = lockedState?.completedDayData ?? null;
  const continueDayNumber = isTomorrowLocked
    ? (lockedCompletedDay?.dayNumber ?? Math.max(1, daysCompleted))
    : dayData.dayNumber;
  const onPress = 'onContinue' in state ? () => state.onContinue(continueDayNumber) : undefined;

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
  // The button names the day it opens, and says "again" once that day is read.
  const ctaText = `Read ${continueFraming.short.toLowerCase()}${isAfter ? ' again' : ''}`;
  const accessibilityLabel = `${ctaText}. ${seriesTitle}, ${continueFraming.spoken}.${lockedNote}`;

  // One line stays from the day that was read. Without one, its title does.
  const readDay = completedState ? dayData : lockedCompletedDay;
  const carried = lineToCarry(readDay) || (readDay ? titleWithPeriod(readDay.title) : '');
  const sizes = [styles.heroDayTitle, isCompactHero && styles.heroDayTitleCompact, isVeryCompactHero && styles.heroDayTitleVeryCompact];

  return (
    <Animated.View style={readyFadeStyle}>
      <HeroSky
        width={width}
        height={sceneHeight}
        seriesKey={seriesKey}
        total={totalDays}
        readDays={readDays}
        daysCompleted={daysCompleted}
        next={hasCompletedToday ? dayData.dayNumber + 1 : dayData.dayNumber}
        dawn={isAfter ? 'rests' : 'waits'}
        label={weekProgressLabel(state.weeks, daysCompleted, totalDays) ?? `${daysCompleted} of ${totalDays} days complete.`}
        progress={state.progress}
      />
      <View style={styles.heroWords}>
        {isAfter ? (
          <>
            {carried ? (
              // Already lit when the finish closes over it, so it stands still here.
              <Unveil
                lit
                text={smartQuotes(carried)}
                style={[styles.heroCarried, { color: colors.text }]}
                containerStyle={styles.heroCarriedLane}
                numberOfLines={5}
                maxFontSizeMultiplier={DISPLAY_TEXT_MAX_SCALE}
              />
            ) : null}
            {isTomorrowLocked ? (
              <View style={styles.heroTomorrow} accessible accessibilityLabel={`Tomorrow. ${dayData.title}`}>
                <Text style={[styles.heroSmall, { color: colors.textMuted }]} maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}>Tomorrow</Text>
                <Text style={[styles.heroTomorrowTitle, { color: colors.text }]} numberOfLines={3} maxFontSizeMultiplier={DISPLAY_TEXT_MAX_SCALE}>
                  {titleWithPeriod(smartQuotes(dayData.title))}
                </Text>
              </View>
            ) : null}
          </>
        ) : (
          <>
            <Unveil
              text={titleWithPeriod(smartQuotes(dayData.title))}
              style={[...sizes, { color: colors.text }]}
              numberOfLines={3}
              maxFontSizeMultiplier={DISPLAY_TEXT_MAX_SCALE}
            />
            <Text style={[styles.heroSmall, { color: colors.textMuted }]} maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}>
              {dayUnderTitle(state.dayLabel, framing)}
            </Text>
          </>
        )}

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
        ) : (
          <View style={styles.heroActions}>
            {/* The reading still to do is the one filled button on Today. Once it is read, the way back in is quiet. */}
            <Button
              size="lg"
              variant={isAfter ? 'ghost' : 'primary'}
              quiet={isAfter}
              lit={!isAfter}
              fullWidth
              haptic={false}
              label={ctaText}
              onPress={onPress}
              testID="home-devotional-cta"
              accessibilityLabel={accessibilityLabel}
            />
            {lockedState ? (
              <Button
                variant="ghost"
                fullWidth
                haptic={false}
                label="Reflect on today"
                onPress={() => lockedState.onReflect(continueDayNumber)}
                accessibilityLabel="Reflect on today's reading"
                accessibilityHint="Opens the journal for the day you completed"
              />
            ) : null}
          </View>
        )}
      </View>
    </Animated.View>
  );
}

/** A day that has been open for a while is offered, never counted as missed. */
function dayUnderTitle(dayLabel: string, framing: { short: string; label: string }) {
  return dayLabel === 'Overdue' ? `${framing.short} is still here.` : framing.label;
}

/** The sky over the words: the same series always draws the same picture. */
function HeroSky({ width, height, seriesKey, total, readDays, daysCompleted, next, dawn, label, progress }: {
  width: number;
  height: number;
  seriesKey: string;
  total: number;
  /** The days that have been read. Without them, the first ones have. */
  readDays?: readonly number[];
  daysCompleted: number;
  /** The day whose place is waiting. */
  next: number;
  dawn: 'waits' | 'rests';
  label: string;
  progress: number;
}) {
  const place = useRef<View>(null);
  const kept = Array.from({ length: total }, (_, i) => (readDays ? readDays.includes(i + 1) : i < daysCompleted));
  return (
    <View
      ref={place}
      collapsable={false}
      testID="today-sky"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(progress) }}
      onLayout={() => place.current?.measureInWindow?.((x, y, w, h) => publishSkyFrame({ x, y, width: w, height: h }))}
      style={styles.heroSky}
    >
      <DaySky width={width} height={height} figure={skyFigureFor(seriesKey)} kept={kept} next={next - 1} dawn={dawn} />
    </View>
  );
}

// ─── DevotionalCard (root) ──────────────────────────────────────

/** The header, tabs and system bars, where the page does not say. */
const CHROME = 200;
/** A title on two lines, its day and the button. */
const WORDS_MIN_HEIGHT = 200;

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
  readDays,
  pageHeight,
}: Props) {
  const { entering } = useAccessibleAnimation();
  const appForegrounded = useAppForegrounded();
  const motionActive = screenFocused && appForegrounded;
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const page = pageHeight ?? windowHeight - CHROME;
  const sceneHeight = skyHeight(page);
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
  // The reserve keeps the page still when a reading becomes ready.
  const heroMinHeight = Math.max(page, sceneHeight + WORDS_MIN_HEIGHT);

  // Subtle parallax when scrollY is provided
  const parallaxStyle = useAnimatedStyle(() => {
    if (!scrollY) return {};
    return { transform: [{ translateY: scrollY.value * 0.05 }] };
  });

  return (
    <Animated.View
      entering={entering(Arrive.soft(Delay.sm))}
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
        <PreparingState state={cardState} ambienceVisible={ambienceVisible} motionActive={motionActive} />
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
          announceReady={announceReady}
          width={width}
          sceneHeight={sceneHeight}
          seriesKey={seriesKey}
          readDays={readDays}
        />
      )}
      {(cardState.type === 'unread' ||
        cardState.type === 'complete-today' ||
        cardState.type === 'tomorrow-locked') && (
        <MainCard
          state={cardState}
          announceReady={announceReady}
          seriesKey={seriesKey}
          identityKey={identityKey}
          screenFocused={screenFocused}
          onComposerFocusChange={handleComposerFocusChange}
          width={width}
          sceneHeight={sceneHeight}
          readDays={readDays}
        />
      )}
    </Animated.View>
  );
}

// ─── Styles ─────────────────────────────────────────────────────

const styles = StyleSheet.create({
  // The sky reaches both sides of its column.
  heroSky: { marginHorizontal: -Page.gutter, alignSelf: 'stretch' },
  heroWords: { alignItems: 'center', width: '100%', maxWidth: Measure.card, alignSelf: 'center' },
  heroDayTitle: { ...Type.block.title['4xl'], letterSpacing: Tracking.snug, textAlign: 'center' },
  heroDayTitleCompact: { ...Type.block.title.hero },
  heroDayTitleVeryCompact: { ...Type.block.title.headline },
  heroCarried: { ...Type.block.title['2xl'], textAlign: 'center' },
  heroCarriedLane: { paddingHorizontal: Spacing['4'] },
  heroSmall: { ...Type.block.text.sm, textAlign: 'center', marginTop: Spacing['3'] },
  heroTomorrow: { marginTop: Spacing['5'], alignItems: 'center' },
  heroTomorrowTitle: { ...Type.block.title.lg, textAlign: 'center', marginTop: Spacing['1'] },
  heroActions: { alignSelf: 'stretch', marginTop: Spacing['8'], gap: Spacing['1'] },
  root: {
    paddingHorizontal: Page.gutter,
    marginTop: Spacing['5'],
  },
  nonblockingResume: {
    borderWidth: Stroke.hair,
    borderRadius: Corner.button,
    paddingHorizontal: Spacing['4'],
    paddingVertical: Spacing['3'],
    marginBottom: Spacing['4'],
    gap: Spacing['1'],
  },
  nonblockingResumeTitle: {
    ...Type.block.text.sm,
  },
  nonblockingResumeCta: {
    ...Type.block.medium.sm,
  },
  rootInStack: {
    // No padding/margin — the stack handles layout
    flex: 1,
  },

  openHeroContent: {
    width: '100%',
    // Wide enough that the main button ends where the card below it does on any phone.
    maxWidth: Measure.card,
    zIndex: Layer.over,
    position: 'relative',
  },
  heroSeriesMeta: {
    ...Typography.cardMeta,
    marginBottom: Spacing['2'],
  },
  heroComposerBlock: {
    alignSelf: 'stretch',
    marginTop: Spacing['1'],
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
    ...Type.read.text.lg,
    textAlign: 'center',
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
    ...Type.block.title.headline,
    letterSpacing: Tracking.snug,
    textAlign: 'left',
    marginBottom: Spacing['3'],
  },
  returningSubtitle: {
    ...Type.read.text.subhead,
    textAlign: 'left',
    marginBottom: Spacing['7'],
  },
  failedDismiss: {
    alignSelf: 'flex-start',
    marginTop: Spacing['2'],
    // The words line up with the text above, not the button's edge.
    marginLeft: -Spacing['4'],
  },
  premiumPausedProgress: {
    ...Typography.cardMeta,
    marginTop: 0,
    marginBottom: Spacing['4'],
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
    zIndex: Layer.over,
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
    ...Type.block.title.headline,
    textAlign: 'center',
    marginBottom: Spacing['2'],
  },
  preparingSubtitle: {
    ...Type.read.text.subhead,
    textAlign: 'center',
    marginBottom: Spacing['4'],
    maxWidth: Measure.note,
  },

  // Journey complete
  journeyCompleteTitle: {
    ...Type.line.title['2xl'],
    letterSpacing: Tracking.snug,
    textAlign: 'left',
    marginBottom: Spacing['2'],
  },
  journeyCompleteSubtitle: {
    ...Type.read.text.subhead,
    textAlign: 'left',
    marginBottom: Spacing['7'],
    paddingHorizontal: 0,
  },

});
