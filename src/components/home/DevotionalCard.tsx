import { Arrive } from '@/lib/arrive';
import { FeelingDoor } from '@/components/FeelingDoor';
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

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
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

import { Tracking } from '@/constants/fonts';
import { Corner } from '@/constants/radius';
import { Spacing, PressOpacity, Stroke, Page, Measure, Layer } from '@/constants/spacing';
import { Duration, Ease, Delay, beat, Move } from '@/constants/animations';
import { useTheme } from '@/lib/theme';
import { alpha } from '@/components/ui';
import { Button } from '@/components/ui/Button';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { RecommendedSeriesCard } from './RecommendedSeriesCard';
import { InlineReflectComposer } from './InlineReflectComposer';
import {
  PENDING_INITIAL_RESUME_BODY,
  PENDING_INITIAL_RESUME_CTA,
  PENDING_INITIAL_RESUME_TITLE,
} from '@/lib/support-clarity';
import { useCompletedDayReflection } from './use-completed-day-reflection';
import type { DevotionalCardState } from './compute-devotional-state';
import type { NextPick } from '@/lib/store';
import { DayLand } from '@/components/light/DayLand';
import { DaySky } from '@/components/light/DaySky';
import { landEffect } from '@/components/light/land-shaders';
import { landAfter, landFor } from '@/lib/day-lands';
import { Unveil } from '@/components/light/Unveil';
import { smartQuotes } from '@/lib/smart-quotes';
import { lineToCarry } from '@/lib/reading-ending';
import { titleWithPeriod } from '@/lib/display-title';
import { useTourSpot } from '@/hooks/useTourSpot';
import { StarTouch } from '@/components/light/StarTouch';
import type { Away } from '@/lib/welcome-back';
import { isPictureWhole, skyFigureFor, skyGeometry, touchSky } from '@/lib/sky-figures';
import type { StarDay } from '@/lib/star-days';
import { publishSkyFrame, skyHeight, watchSky } from '@/lib/today-sky-frame';
import { TextCap, Type } from '@/constants/typography';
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
  /** The calendar day, from the day after a series was finished: its picture then stands over another land each day. */
  landDay?: number;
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
  /** The days of this series that have been read, the last one read at the end, for its sky. */
  readDays?: readonly number[];
  /** How many days this series has. */
  totalDays?: number;
  /** What the stars know of their series, so a finger can ask one for its day. */
  stars?: SeriesStars;
  /** The reader is back today after days away. */
  back?: BackToday | null;
}

/** What Today offers on the day a reader comes back, beside the reading itself. */
export interface BackToday {
  away: Away;
  /** Opens a day they have read. */
  onLookBack: (dayNumber: number) => void;
  onBeginNew: () => void;
}

interface SeriesStars {
  /** When the series was made. */
  begun?: string;
  dayOf?: (day: number) => StarDay;
  onOpenDay?: (day: number) => void;
}
const Stars = createContext<SeriesStars>({});

// ─── Character reveal for "Unfold" title (empty state) ──────────

const REVEAL_EASE = Ease.out;

/** What the stars show, for VoiceOver. */
const keptLabel = (read: number, total: number) => `${read} of ${total} ${total === 1 ? 'day' : 'days'} complete.`;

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
        maxFontSizeMultiplier={TextCap.app}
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

function FirstTimeEmptyState({ onCreateNew }: { onCreateNew: () => void }) {
  const { colors } = useTheme();
  const { entering } = useAccessibleAnimation();
  const tourSpot = useTourSpot('reading');

  const titleChars = useMemo(() => 'Unfold'.split(''), []);
  const charOrder = useMemo(() => shuffleRevealOrder(titleChars.length), [titleChars.length]);
  const charDelays = useMemo(() => {
    const baseDelay = 500;
    const stagger = 200;
    return titleChars.map((_, i) => baseDelay + charOrder[i] * stagger);
  }, [titleChars, charOrder]);
  const titleEndTime = useMemo(() => Math.max(...charDelays) + 700, [charDelays]);

  return (
    <View {...tourSpot} style={styles.emptyContainer}>
      {/* Character-by-character "Unfold" reveal */}
      <View accessible accessibilityLabel="Unfold" accessibilityRole="header" style={styles.emptyTitleRow}>
        {titleChars.map((char, i) => (
          <RevealChar key={`c-${i}`} char={char} animDelay={charDelays[i]} />
        ))}
      </View>

      <AnimatedText
        entering={entering(Arrive.soft(titleEndTime))}
        style={[styles.emptySubtitle, { color: colors.accent }]}
      >
        Tell us what you’re walking{'\n'}through, and we’ll shape a study{'\n'}around it.
      </AnimatedText>

      <Animated.View entering={entering(Arrive.soft(titleEndTime + beat(2)))}>
        <Button
          size="hero"
          label="Start a new series"
          accessibilityLabel="Start a new devotional series"
          haptic={false}
          onPress={onCreateNew}
          style={[styles.emptyCta, { shadowColor: colors.accent }]}
        />
        <FeelingDoor style={styles.emptyDoor} />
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
  room,
}: {
  onCreateNew: () => void;
  isReturningUser?: boolean;
  gateCreation?: () => boolean;
  storedPick?: NextPick | null;
  room: SkyRoom;
}) {
  if (isReturningUser) {
    return (
      <ReturningEmptyState
        onCreateNew={onCreateNew}
        gateCreation={gateCreation}
        storedPick={storedPick}
        room={room}
      />
    );
  }
  return <FirstTimeEmptyState onCreateNew={onCreateNew} />;
}

// ─── Returning user empty state ─────────────────────────────────

/** What a scene needs from the card: the room it has and the sky of its series. */
interface SkyRoom {
  width: number;
  sceneHeight: number;
  seriesKey: string;
  readDays?: readonly number[];
  landDay?: number;
}

/** Every state without a reading to open: the same sky, one title, one quiet line and what can be done. */
function QuietScene({ room, total = 0, daysRead = 0, next = 0, dawn, whole = false, title, line, children }: {
  room: SkyRoom;
  /** Days in the series. Without a series the sky has no stars yet. */
  total?: number;
  daysRead?: number;
  next?: number;
  dawn: 'waits' | 'rests';
  /** Every day was read, so the stars have become their picture. */
  whole?: boolean;
  title: string;
  line: string;
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <>
      <HeroSky
        width={room.width}
        height={room.sceneHeight}
        seriesKey={room.seriesKey}
        total={total}
        readDays={total > 0 ? room.readDays : undefined}
        daysCompleted={daysRead}
        next={next}
        dawn={dawn}
        whole={whole}
        landDay={room.landDay}
        label={keptLabel(daysRead, total)}
        progress={total > 0 ? (daysRead / total) * 100 : 0}
      />
      <HeroWords>
        <Text accessibilityRole="header" style={[styles.quietTitle, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.quietLine, { color: colors.textMuted }]}>{line}</Text>
        {children ? <View style={styles.heroActions}>{children}</View> : null}
      </HeroWords>
    </>
  );
}

function ReturningEmptyStateFallback({ onCreateNew, room }: { onCreateNew: () => void; room: SkyRoom }) {
  return (
    <QuietScene room={room} dawn="waits" title="Begin the next quiet chapter." line="For the season you’re in now.">
      <Button size="lg" lit fullWidth haptic={false} label="Start a new series" onPress={onCreateNew} />
    </QuietScene>
  );
}

function ReturningEmptyState({
  onCreateNew,
  gateCreation,
  storedPick,
  room,
}: {
  onCreateNew: () => void;
  gateCreation?: () => boolean;
  storedPick?: NextPick | null;
  room: SkyRoom;
}) {
  return (
    <View>
      <ReturningEmptyStateFallback onCreateNew={onCreateNew} room={room} />
      <View style={styles.heroFollowCard}>
        <RecommendedSeriesCard
          variant="empty"
          onChooseOther={onCreateNew}
          gateCreation={gateCreation}
          storedPick={storedPick}
        />
      </View>
      <FeelingDoor style={styles.emptyDoor} />
    </View>
  );
}

// ─── First series failed ────────────────────────────────────────

/**
 * The first series failed after the reader chose "Go home — we'll keep
 * writing" (Jordan, 1.1.0). Same card shell as the returning empty state so
 * the failure reads as a state of the same surface, not an alert.
 */
function FirstSeriesFailedState({ state, room }: {
  state: Extract<DevotionalCardState, { type: 'first-series-failed' }>;
  room: SkyRoom;
}) {
  return (
    <View testID="home-first-series-failed">
      <QuietScene room={room} dawn="rests" title="Day 1 didn’t finish." line={state.message}>
        <Button variant="soft" size="lg" fullWidth haptic={false} label="Try again" onPress={state.onTryAgain} />
        <Button variant="ghost" quiet fullWidth haptic={false} label="Not now" onPress={state.onDismiss} />
      </QuietScene>
    </View>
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

function PendingInitialResumeState({ state, room }: {
  state: Extract<DevotionalCardState, { type: 'pending-initial-resume' }>;
  room: SkyRoom;
}) {
  return (
    <View testID="home-pending-initial-resume">
      <QuietScene room={room} dawn="rests" title={PENDING_INITIAL_RESUME_TITLE} line={PENDING_INITIAL_RESUME_BODY}>
        <Button variant="soft" size="lg" fullWidth haptic={false} label={PENDING_INITIAL_RESUME_CTA} onPress={state.onResume} />
      </QuietScene>
    </View>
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
  back,
}: {
  state: Extract<DevotionalCardState, { type: 'reveal-ready' }>;
  announceReady?: boolean;
  width: number;
  sceneHeight: number;
  seriesKey: string;
  readDays?: readonly number[];
  back?: BackToday | null;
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
        label={weekProgressLabel(state.weeks, daysRead, state.totalDays) ?? keptLabel(daysRead, state.totalDays)}
        progress={state.totalDays > 0 ? (daysRead / state.totalDays) * 100 : 0}
      />
      <HeroWords>
        <Unveil
          text={titleWithPeriod(smartQuotes(state.dayData.title))}
          style={[styles.heroDayTitle, isCompactHero && styles.heroDayTitleCompact, isVeryCompactHero && styles.heroDayTitleVeryCompact, { color: colors.text }]}
          numberOfLines={3}
          maxFontSizeMultiplier={TextCap.display}
        />
        <Text style={[styles.heroSmall, { color: colors.textMuted }]} maxFontSizeMultiplier={TextCap.label}>
          {dayUnderTitle(state.dayLabel, framing, back && daysRead > 0)}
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
          {back ? <WaysBackIn back={back} lastRead={readDays?.at(-1)} isCompact={width < 390} /> : null}
        </View>
      </HeroWords>
    </Animated.View>
  );
}

// ─── Preparing state ────────────────────────────────────────────

function PreparingState({
  state,
  room,
  total,
}: {
  state: Extract<DevotionalCardState, { type: 'preparing' }>;
  room: SkyRoom;
  total: number;
}) {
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
  const daysRead = room.readDays?.length ?? state.dayNumber - 1;
  // The words are one element here, so they carry what the stars show.
  const spoken = total > 0 && daysRead > 0 ? `${title} ${keptLabel(daysRead, total)}` : title;

  return (
    <View
      accessible={!action}
      accessibilityRole={action ? undefined : 'text'}
      accessibilityLabel={action ? undefined : spoken}
      accessibilityHint={action ? undefined : subtitle}
      accessibilityState={{ busy: isActivityActive }}
      testID="home-preparing-state"
    >
      {/* The light gathers while the day is being written, and the day opens on this same sky. */}
      <QuietScene
        room={room}
        total={total}
        daysRead={daysRead}
        next={state.dayNumber}
        dawn={isActivityActive ? 'waits' : 'rests'}
        title={title}
        line={subtitle}
      >
        {action ? (
          <Button
            variant="soft"
            size="lg"
            fullWidth
            haptic={false}
            label={action.label}
            loading={isChecking}
            loadingLabel={action.label}
            onPress={() => void action.onPress()}
            accessibilityHint={action.hint}
          />
        ) : null}
      </QuietScene>
    </View>
  );
}

// ─── Premium paused state ───────────────────────────────────────

function PremiumPausedState({ state, room }: {
  state: Extract<DevotionalCardState, { type: 'premium-paused' }>;
  room: SkyRoom;
}) {
  return (
    <QuietScene
      room={room}
      total={state.totalDays}
      daysRead={state.daysCompleted}
      next={state.nextDay}
      dawn="rests"
      title="Your series is waiting."
      line={`${state.seriesTitle} is paused while Premium is inactive.`}
    >
      <Button variant="soft" size="lg" fullWidth haptic={false} label="Open Bible" onPress={state.onOpenBible} accessibilityLabel="Open Bible tab" />
      <Button variant="ghost" size="lg" fullWidth haptic={false} label="Renew Premium" onPress={state.onRenewPremium} />
    </QuietScene>
  );
}

// ─── Journey complete state ─────────────────────────────────────

/** The one next step when no recommendation can show. */
function JourneyCompleteCreateAction({ onCreateNew }: { onCreateNew: () => void }) {
  return (
    <Button
      size="lg"
      lit
      fullWidth
      haptic={false}
      label="Create series"
      onPress={onCreateNew}
      accessibilityHint="Opens the new series setup"
    />
  );
}

function JourneyCompleteState({ seriesTitle, subtitle, firstDaysTitle, onCreateNew, gateCreation, storedPick, room, total }: {
  seriesTitle: string;
  subtitle: string;
  firstDaysTitle?: string;
  onCreateNew: () => void;
  gateCreation?: () => boolean;
  storedPick?: NextPick | null;
  room: SkyRoom;
  total: number;
}) {
  const pictured = isPictureWhole(total, room.readDays);
  const { begun } = useContext(Stars);
  const picture = pictured ? `Your ${total === 1 ? 'day' : 'days'} drew ${skyFigureFor(room.seriesKey, begun).name}.` : null;
  return (
    <View>
      <QuietScene
        room={room}
        total={total}
        daysRead={room.readDays?.length ?? total}
        dawn="rests"
        whole={pictured}
        title={firstDaysTitle ?? picture ?? seriesTitle}
        line={firstDaysTitle && picture ? picture : subtitle}
      />
      {/* The recommendation carries the next step, with one link to create a
          series instead. Create series stands alone only when no
          recommendation can show. */}
      <View style={styles.heroFollowCard}>
        <RecommendedSeriesCard
          variant="completion"
          onChooseOther={onCreateNew}
          renderFallback={() => <JourneyCompleteCreateAction onCreateNew={onCreateNew} />}
          gateCreation={gateCreation}
          storedPick={storedPick}
          goesOn={firstDaysTitle !== undefined}
        />
      </View>
      <FeelingDoor style={styles.emptyDoor} />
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
  back?: BackToday | null;
}

function MainCard({ state, announceReady = false, seriesKey, identityKey, screenFocused, onComposerFocusChange, width, sceneHeight, readDays, back }: MainCardProps) {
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
  // The three free days say what the morning brings, also before that day is on the phone.
  const ahead = ('nextMorning' in state && state.nextMorning) || (isTomorrowLocked ? { line: 'Tomorrow', title: dayData.title } : null);
  const aheadTitle = ahead?.title ? titleWithPeriod(smartQuotes(ahead.title)) : null;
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
        label={weekProgressLabel(state.weeks, daysCompleted, totalDays) ?? keptLabel(daysCompleted, totalDays)}
        progress={state.progress}
      />
      <HeroWords>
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
                maxFontSizeMultiplier={TextCap.display}
              />
            ) : null}
            {ahead ? (
              <View style={styles.heroTomorrow} accessible accessibilityLabel={[titleWithPeriod(ahead.line), ahead.title].filter(Boolean).join(' ')}>
                <Text style={[styles.heroSmall, { color: colors.textMuted }]} maxFontSizeMultiplier={TextCap.label}>{ahead.line}</Text>
                {aheadTitle ? (
                  <Text style={[styles.heroTomorrowTitle, { color: colors.text }]} numberOfLines={3} maxFontSizeMultiplier={TextCap.display}>
                    {aheadTitle}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </>
        ) : (
          <>
            <Unveil
              text={titleWithPeriod(smartQuotes(dayData.title))}
              style={[...sizes, { color: colors.text }]}
              numberOfLines={3}
              maxFontSizeMultiplier={TextCap.display}
            />
            <Text style={[styles.heroSmall, { color: colors.textMuted }]} maxFontSizeMultiplier={TextCap.label}>
              {dayUnderTitle(state.dayLabel, framing, back && daysCompleted > 0)}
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
              day={{ devotionalId: lockedState?.devotionalId ?? seriesKey, dayNumber: composer.dayNumber }}
              onOpenFull={() => composer.onOpenFull(composer.dayNumber)}
              onReadAgain={onPress}
              onFocus={() => onComposerFocusChange(true)}
              onBlur={() => onComposerFocusChange(false)}
              screenFocused={screenFocused}
            />
          </View>
        ) : (
          <View style={styles.heroActions}>
            {/* The reading still to do is the one filled button on Today. Once it is read, the ways back in are quiet and share a line where they fit. */}
            <View style={isAfter && styles.heroReturns}>
              <Button
                size={isAfter ? 'md' : 'lg'}
                variant={isAfter ? 'ghost' : 'primary'}
                quiet={isAfter}
                lit={!isAfter}
                fullWidth={!isAfter}
                haptic={false}
                label={ctaText}
                onPress={onPress}
                testID="home-devotional-cta"
                accessibilityLabel={accessibilityLabel}
              />
              {lockedState ? (
                <Button
                  variant="ghost"
                  quiet
                  haptic={false}
                  label="Reflect on today"
                  onPress={() => lockedState.onReflect(continueDayNumber)}
                  accessibilityLabel="Reflect on today's reading"
                  accessibilityHint="Opens the journal for the day you completed"
                />
              ) : null}
            </View>
            {isAfter ? <FeelingDoor /> : null}
            {back && !isAfter ? <WaysBackIn back={back} lastRead={readDays?.at(-1)} isCompact={width < 390} /> : null}
          </View>
        )}
      </HeroWords>
    </Animated.View>
  );
}

/** A day that has been open for a while is offered, never counted as missed. */
function dayUnderTitle(dayLabel: string, framing: { short: string; label: string }, isBack: boolean | null | undefined = false) {
  if (isBack) return `${framing.short}, right where you left it.`;
  return dayLabel === 'Overdue' ? `${framing.short} is still here.` : framing.label;
}

/** After weeks the last day may have faded, and after months a new series may fit better. After a few days neither is needed. */
function WaysBackIn({ back, lastRead, isCompact }: { back: BackToday; lastRead: number | undefined; isCompact: boolean }) {
  const looksBack = back.away !== 'days' && lastRead !== undefined;
  const beginsNew = back.away === 'months';
  if (!looksBack && !beginsNew) return null;
  return (
    <View style={styles.heroReturns}>
      {looksBack ? <Button variant="ghost" quiet haptic={false} label={`Look back at day ${lastRead}`} onPress={() => back.onLookBack(lastRead)} /> : null}
      {beginsNew ? <Button variant="ghost" quiet haptic={false} label={isCompact ? 'Something new' : 'Begin something new'} accessibilityLabel="Begin something new" onPress={back.onBeginNew} /> : null}
    </View>
  );
}

/** The day's title and its button, under the sky. The tour of Today points here first. */
function HeroWords({ children }: { children: React.ReactNode }) {
  return <View {...useTourSpot('reading')} style={styles.heroWords}>{children}</View>;
}

/** The sky over the words: the same series always draws the same picture. */
function HeroSky({ width, height, seriesKey, total, readDays, daysCompleted, next, dawn, whole = false, landDay, label, progress }: {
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
  whole?: boolean;
  landDay?: number;
  label: string;
  progress: number;
}) {
  const { reducedMotion } = useAccessibleAnimation();
  const place = useRef<View>(null);
  const shown = useSharedValue(1);
  const { begun, dayOf, onOpenDay } = useContext(Stars);
  const figure = skyFigureFor(seriesKey, begun);
  const kept = useMemo(() => Array.from({ length: total }, (_, i) => (readDays ? readDays.includes(i + 1) : i < daysCompleted)), [daysCompleted, readDays, total]);
  // The stars that are out, and the ring that waits for the next one.
  const touchable = useMemo(() => touchSky(figure, kept.map((read, day) => read || day === next - 1), Boolean(whole), skyGeometry(width, height).place),
    [figure, height, kept, next, whole, width]);
  const latest = readDays ? readDays.at(-1) ?? 0 : daysCompleted;
  const awake = landDay !== undefined;
  const lastLand = dawn === 'rests' && latest > 0 ? landFor(seriesKey, latest) : null;
  const land = lastLand && awake ? landAfter(seriesKey, landDay, lastLand) : lastLand;
  // The tour's light comes to rest on the star the next day will light.
  const tourSpot = useTourSpot('sky', total > 0 && !whole ? touchable.stars[next - 1] : undefined);
  const tellPlace = useCallback((done?: () => void) => {
    if (!place.current?.measureInWindow) {
      done?.();
      return;
    }
    place.current.measureInWindow((x, y, w, h) => {
      publishSkyFrame({ x, y, width: w, height: h });
      done?.();
    });
  }, []);
  useEffect(() => watchSky(tellPlace), [tellPlace]);
  return (
    <View {...tourSpot} style={styles.heroSky}>
    <View
      ref={place}
      collapsable={false}
      testID="today-sky"
      // With no series yet the sky is only a sky.
      {...(total > 0 ? {
        accessible: true,
        accessibilityRole: 'progressbar' as const,
        accessibilityLabel: label,
        accessibilityValue: { min: 0, max: 100, now: Math.round(progress) },
      } : null)}
      onLayout={() => tellPlace()}
    >
      <DaySky width={width} height={height} figure={figure} kept={kept} next={next - 1} dawn={dawn} whole={whole ? shown : undefined} open={land !== null && landEffect(land) !== null}>
        {/* The land the last sun came up over, with a little of its light. Once the series is finished its lines go on. */}
        {land ? <DayLand key={land} name={land} width={width} height={height} over still={!awake || reducedMotion} quiet={!awake} /> : null}
      </DaySky>
    </View>
      {dayOf && onOpenDay && total > 0 ? <StarTouch key={seriesKey} width={width} height={height} {...touchable} dayOf={dayOf} onOpen={onOpenDay} /> : null}
    </View>
  );
}

// ─── DevotionalCard (root) ──────────────────────────────────────

/** The header, tabs and system bars, where the page does not say. */
const CHROME = 200;
/** A title on two lines, its day and the button. */
const WORDS_MIN_HEIGHT = 200;

const NO_STARS: SeriesStars = {};

export function DevotionalCard({
  state,
  scrollY,
  inStack,
  isReturningUser,
  gateCreation,
  storedPick,
  landDay,
  nonblockingResume = null,
  relaxHeroMinHeight = false,
  availableWidth,
  seriesId,
  screenFocused = true,
  progressIdentity,
  readDays,
  totalDays = 0,
  pageHeight,
  stars = NO_STARS,
  back = null,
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
  const room: SkyRoom = { width, sceneHeight, seriesKey, readDays, landDay };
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

  // Subtle parallax when scrollY is provided. On a long page it stops before it reaches what is under it.
  const parallaxStyle = useAnimatedStyle(() => {
    if (!scrollY) return {};
    return { transform: [{ translateY: Math.min(scrollY.value * 0.05, Spacing['2']) }] };
  });

  return (
    <Stars.Provider value={stars}>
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
          room={room}
        />
      )}
      {cardState.type === 'preparing' && (
        <PreparingState state={cardState} room={room} total={totalDays} />
      )}
      {cardState.type === 'first-series-failed' && (
        <FirstSeriesFailedState state={cardState} room={room} />
      )}
      {cardState.type === 'pending-initial-resume' && (
        <PendingInitialResumeState state={cardState} room={room} />
      )}
      {cardState.type === 'premium-paused' && (
        <PremiumPausedState state={cardState} room={room} />
      )}
      {cardState.type === 'journey-complete' && (
        <JourneyCompleteState
          seriesTitle={cardState.seriesTitle}
          subtitle={cardState.subtitle}
          firstDaysTitle={cardState.firstDaysTitle}
          onCreateNew={cardState.onCreateNew}
          gateCreation={gateCreation}
          storedPick={storedPick}
          room={room}
          total={totalDays}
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
          back={back}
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
          back={back}
        />
      )}
    </Animated.View>
    </Stars.Provider>
  );
}

// ─── Styles ─────────────────────────────────────────────────────

const styles = StyleSheet.create({
  // The sky reaches both sides of its column, and what a star says may reach over the words below.
  heroSky: { marginHorizontal: -Page.gutter, alignSelf: 'stretch', zIndex: Layer.above },
  heroWords: { alignItems: 'center', width: '100%', maxWidth: Measure.card, alignSelf: 'center' },
  heroDayTitle: { ...Type.block.title['4xl'], letterSpacing: Tracking.snug, textAlign: 'center' },
  heroDayTitleCompact: { ...Type.block.title.hero },
  heroDayTitleVeryCompact: { ...Type.block.title.headline },
  heroCarried: { ...Type.block.title['2xl'], textAlign: 'center' },
  heroCarriedLane: { paddingHorizontal: Spacing['4'] },
  heroSmall: { ...Type.block.text.sm, textAlign: 'center', marginTop: Spacing['3'] },
  heroTomorrow: { marginTop: Spacing['5'], alignItems: 'center' },
  heroTomorrowTitle: { ...Type.block.title.lg, textAlign: 'center', marginTop: Spacing['1'] },
  quietTitle: { ...Type.block.title.headline, letterSpacing: Tracking.snug, textAlign: 'center' },
  quietLine: { ...Type.block.text.base, textAlign: 'center', maxWidth: Measure.note, marginTop: Spacing['3'] },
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

  emptyDoor: { marginTop: Spacing['3'] },
  heroReturns: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },

  heroFollowCard: {
    width: '100%',
    maxWidth: Measure.card,
    alignSelf: 'center',
    marginTop: Spacing['5'],
  },
});
