import React, { useMemo, useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  Alert,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  withRepeat,
  Easing,
  runOnJS,
  cancelAnimation,
  interpolate,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import {
  XIcon,
  BookOpenIcon,
  HeartIcon,
  PencilLineIcon,
  ShareNetworkIcon,
} from '@/components/icons';
import { CARD_ACCENTS, CARD_BACKGROUNDS } from '@/constants/palettes';
import { Button } from '@/components/ui/Button';
import { AlwaysDarkTheme, useTheme } from '@/lib/theme';
import { LinearGradient } from 'expo-linear-gradient';

import { format } from 'date-fns';
import { Tracking } from '@/constants/fonts';
import { Type, Typography, TextCap } from '@/constants/typography';
import { Corner, Radius } from '@/constants/radius';
import { Spacing, IconSize, PressOpacity, IconWeight, Stroke, Page, Layer, Measure, Reach } from '@/constants/spacing';
import { Loop, Narrative, Ease, Delay, beat, Move } from '@/constants/animations';
import { StoryProgressBar } from '@/components/unfolded/StoryProgressBar';
import { useUnfoldStore } from '@/lib/store';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { logger } from '@/lib/logger';
import { computeRecapData, recapPages, RECAP_PAGE, type RecapData } from '@/lib/recap-stats';
import { useScreenReaderEnabled } from '@/hooks/useScreenReaderEnabled';
import { recapClosingMessage, recapLongRhythmDays } from '@/lib/series-length-copy';
import { Breathing } from '@/components/light/Breathing';
import { DaysOfLight, FarDays } from '@/components/light/DaysOfLight';
import { LightPool } from '@/components/light/LightPool';
import { StreakSky } from '@/components/light/StreakSky';
import { useLightSeen } from '@/components/light/useLightSeen';
import { DarkColors } from '@/constants/colors';
import { alpha } from '@/components/ui/utils/alpha';
import { PressScale } from '@/components/ui/PressScale';
import { Touch } from '@/lib/haptics';
import { Glowing, LightMove } from '@/constants/light';
import { Tint } from '@/constants/tint';

const CLOSE_HIT_SLOP = Reach.far;
/** The drawing at the top of a page: smaller on a short phone, so the page still turns by itself. */
const PICTURE = { most: 240, share: 0.29 };
function usePictureSize() {
  return Math.min(PICTURE.most, useWindowDimensions().height * PICTURE.share);
}
/** The drawing in the picture that is shared. */
const SHARED_PICTURE = 260;
/** A month in the mood chart is a narrow column of light, however few there are. */
const MOOD_COLUMN = 10;
const GLOW = { width: 420, height: 300 };
/** The pages whose own drawing is the reader's days. */
const DRAWN_PAGES: ReadonlySet<number> = new Set([RECAP_PAGE.days, RECAP_PAGE.streak, RECAP_PAGE.closing]);

// ─── Animated Counter ─────────────────────────────────────────
interface CountUpProps {
  to: number;
  duration?: number;
  delay?: number;
  style?: any;
  suffix?: string;
  prefix?: string;
  decimals?: number;
  onComplete?: () => void;
}

function CountUp({
  to,
  duration = 1200,
  delay: startDelay = 300,
  style,
  suffix = '',
  prefix = '',
  decimals = 0,
  onComplete,
}: CountUpProps) {
  const { reducedMotion } = useAccessibleAnimation();
  const [display, setDisplay] = useState(reducedMotion ? to : 0);
  const hasCompleted = useRef(false);

  useEffect(() => {
    if (reducedMotion) {
      setDisplay(to);
      return;
    }
    let startTime: number | null = null;
    let rafId: number;
    let timeoutId: ReturnType<typeof setTimeout>;
    hasCompleted.current = false;

    const animate = (timestamp: number) => {
      if (startTime === null) startTime = timestamp;
      const elapsed = timestamp - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = Math.round(eased * to * Math.pow(10, decimals)) / Math.pow(10, decimals);
      setDisplay(value);

      if (progress < 1) {
        rafId = requestAnimationFrame(animate);
      } else if (!hasCompleted.current) {
        hasCompleted.current = true;
        Touch.press();
        onComplete?.();
      }
    };

    timeoutId = setTimeout(() => {
      rafId = requestAnimationFrame(animate);
    }, startDelay);

    return () => {
      clearTimeout(timeoutId);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [to, duration, startDelay, decimals, onComplete, reducedMotion]);

  const text = (value: number) =>
    `${prefix}${decimals > 0 ? value.toFixed(decimals) : value.toLocaleString()}${suffix}`;
  return (
    <Text style={style} accessibilityLabel={text(to)}>
      {text(display)}
    </Text>
  );
}

// Per-card duration in ms — how long each card stays before auto-advancing
// Hook + Archetype get extra time for dramatic reveals; Closing never auto-advances
const CARD_DURATIONS = [
  10000, // 0 Hook: cinematic reveal needs time
  9000,  // 1 Days
  10000, // 2 Archetype: the crown jewel moment
  9000,  // 3 Scripture
  8000,  // 4 Heart
  8000,  // 5 Journal
  8000,  // 6 Streak
  0,     // 7 Closing: stays until user dismisses (has share button)
];

// ─── The reader's days, behind every page ─────────────────────
/** One slow turn of the sky (ms). */
const SKY_TURN = Loop.orbit * 60;
/** It opens around the words, not behind them, and stays quieter than they are. */
const AROUND_WORDS = 0.28;

function SkyBehind({ days, shown }: { days: number; shown: boolean }) {
  const { height } = useWindowDimensions();
  const seen = useLightSeen();
  const { reducedMotion } = useAccessibleAnimation();
  const turn = useSharedValue(0);
  const there = useSharedValue(shown ? AROUND_WORDS : 0);
  const moves = seen && shown && !reducedMotion;

  useEffect(() => {
    there.value = withTiming(shown ? AROUND_WORDS : 0, Move.settle);
  }, [shown, there]);

  useEffect(() => {
    if (!moves) return;
    // Goes on from where it rested.
    turn.value = withRepeat(withTiming(turn.value + 1, { duration: SKY_TURN, easing: Easing.linear }), -1);
    return () => cancelAnimation(turn);
  }, [moves, turn]);

  const style = useAnimatedStyle(() => ({ opacity: there.value, transform: [{ rotate: `${(turn.value % 1) * 360}deg` }] }));
  return (
    <View style={[StyleSheet.absoluteFill, s.skyBehind]} pointerEvents="none">
      <Animated.View style={style}>
        <FarDays days={days} size={height * 1.15} room={height * 0.38} />
      </Animated.View>
    </View>
  );
}

/** A bar that grows to its length when its page opens. */
function Grown({ up = false, style }: { up?: boolean; style: StyleProp<ViewStyle> }) {
  const { reducedMotion } = useAccessibleAnimation();
  const at = useSharedValue(reducedMotion ? 1 : 0);
  useEffect(() => {
    at.value = reducedMotion ? 1 : withDelay(beat(5), withTiming(1, LightMove.travel));
    return () => cancelAnimation(at);
  }, [at, reducedMotion]);
  const grown = useAnimatedStyle(() => ({ transform: up ? [{ scaleY: at.value }] : [{ scaleX: at.value }] }));
  return <Animated.View style={[style, up ? s.fromBelow : s.fromLeft, grown]} />;
}

// ─── Animated Reveal (fade + slide up) ───────────────────────
function Reveal({
  delay,
  children,
  from = 20,
  wide = false,
}: {
  delay: number;
  children: React.ReactNode;
  from?: number;
  /** Takes the page's width, for a chart that is measured by it. */
  wide?: boolean;
}) {
  const { reducedMotion } = useAccessibleAnimation();
  const opacity = useSharedValue(reducedMotion ? 1 : 0);
  const translateY = useSharedValue(reducedMotion ? 0 : from);

  useEffect(() => {
    if (reducedMotion) return;
    opacity.value = withDelay(delay, withTiming(1, { duration: Narrative.reveal, easing: Ease.out }));
    translateY.value = withDelay(delay, withTiming(0, { duration: Narrative.reveal, easing: Ease.out }));
  }, []);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return <Animated.View style={[wide && s.wide, animStyle]}>{children}</Animated.View>;
}

// ScaleReveal is just Reveal with a smaller offset — use Reveal directly
const ScaleReveal = Reveal;

// ─── Card Content Wrapper ──────────────────────────────────
function CardContent({ children, visible }: { children: React.ReactNode; visible: boolean }) {
  const { reducedMotion } = useAccessibleAnimation();
  const opacity = useSharedValue(0);
  const scale = useSharedValue(reducedMotion ? 1 : 0.94);

  useEffect(() => {
    if (visible) {
      opacity.value = withTiming(1, { duration: Narrative.settle, easing: Ease.out });
      scale.value = withTiming(1, { duration: Narrative.settle, easing: Ease.out });
    } else {
      opacity.value = 0;
      scale.value = 0.94;
    }
  }, [visible]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={[s.cardContent, animStyle]}>
      {children}
    </Animated.View>
  );
}

// ─── Format helpers ───────────────────────────────────────────
function formatDate(isoDate: string): string {
  return format(new Date(isoDate), 'MMMM d, yyyy');
}

// ═══════════════════════════════════════════════════════════════
//  CARD 1: THE HOOK — Cinematic Reveal
// ═══════════════════════════════════════════════════════════════
function HookCard({ data, userName }: { data: RecapData; userName: string }) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const start = reducedMotion ? 1 : 0;
  const titleScale = useSharedValue(reducedMotion ? 1 : 0.85);
  const titleOpacity = useSharedValue(start);
  const lineWidth = useSharedValue(start * 60);
  const nameOpacity = useSharedValue(start);
  const dateOpacity = useSharedValue(start);
  const teaserOpacity = useSharedValue(start);

  useEffect(() => {
    if (reducedMotion) return;
    // Dramatic scale-in for title
    titleOpacity.value = withDelay(beat(2), withTiming(1, { duration: Narrative.sweep, easing: Ease.out }));
    titleScale.value = withDelay(beat(2), withTiming(1, { duration: Narrative.sweep, easing: Ease.out }));
    // Gold line expands
    lineWidth.value = withDelay(beat(6), withTiming(60, { duration: Narrative.linger, easing: Ease.out }));
    // Name appears
    nameOpacity.value = withDelay(beat(8), withTiming(1, { duration: Narrative.linger, easing: Ease.out }));
    // Date
    dateOpacity.value = withDelay(beat(11), withTiming(1, { duration: Narrative.linger, easing: Ease.out }));
    // Teaser
    teaserOpacity.value = withDelay(beat(14), withTiming(1, { duration: Narrative.sweep, easing: Ease.out }));
  }, []);

  const titleStyle = useAnimatedStyle(() => ({
    opacity: titleOpacity.value,
    transform: [{ scale: titleScale.value }],
  }));
  const lineStyle = useAnimatedStyle(() => ({
    width: lineWidth.value,
    opacity: interpolate(lineWidth.value, [0, 60], [0, 0.6]),
  }));
  const nameStyle = useAnimatedStyle(() => ({ opacity: nameOpacity.value }));
  const dateStyle = useAnimatedStyle(() => ({ opacity: dateOpacity.value }));
  const teaserStyle = useAnimatedStyle(() => ({ opacity: teaserOpacity.value }));

  return (
    <View style={s.hookContainer}>
      {/* Subtle label */}
      <Animated.View style={[nameStyle, { marginBottom: Spacing['5'] }]}>
        <Text style={s.hookLabel}>Your story so far</Text>
      </Animated.View>

      {/* The BIG title */}
      <Animated.View style={titleStyle}>
        <Text maxFontSizeMultiplier={TextCap.fixed} style={s.hookTitle}>Your story</Text>
      </Animated.View>

      {/* Expanding gold line */}
      <Animated.View style={[s.hookLine, { backgroundColor: colors.accent }, lineStyle]} />

      {/* User name */}
      <Animated.View style={nameStyle}>
        <Text style={[s.hookName, { color: colors.accent }]}>{userName}</Text>
      </Animated.View>

      {/* Start date */}
      <Animated.View style={dateStyle}>
        {data.firstDevotionalDate && (
          <Text style={s.hookDate}>
            Since {formatDate(data.firstDevotionalDate)}
          </Text>
        )}
      </Animated.View>

      {/* Teaser */}
      <Animated.View style={teaserStyle}>
        <Text style={s.hookTeaser}>
          {data.totalDaysRead === 0
            ? 'Your story starts today.'
            : `${data.totalDaysRead} ${data.totalDaysRead === 1 ? 'day' : 'days'}. Here is what unfolded.`}
        </Text>
      </Animated.View>
    </View>
  );
}

// ═══════════════════════════════════════════════════════════════
//  CARD 2: DAYS WITH GOD — The Big Number
// ═══════════════════════════════════════════════════════════════
function DaysCard({ data }: { data: RecapData }) {
  const picture = usePictureSize();
  const accent = useTheme().colors.accent;

  return (
    <View style={s.fullCard}>
      <DaysOfLight days={data.totalDaysRead} size={picture} />

      <ScaleReveal delay={beat(1)}>
        <CountUp
          to={data.totalDaysRead}
          style={s.heroNumber}
          duration={Narrative.hold}
          delay={0}
        />
      </ScaleReveal>

      <Reveal delay={beat(3)}>
        <Text style={s.heroUnit}>
          {data.totalDaysRead === 1 ? 'day' : 'days'} you chose to show up
        </Text>
      </Reveal>

      {/* Sub-stats */}
      <Reveal delay={beat(4)}>
        <View style={s.statsRow}>
          <View style={s.statBlock}>
            <Text style={[s.statNumber, { color: accent }]}>
              {data.totalSeries}
            </Text>
            <Text style={s.statLabel}>
              series
            </Text>
          </View>
          <View style={s.statDivider} />
          <View style={s.statBlock}>
            <Text style={[s.statNumber, { color: accent }]}>
              {data.completedSeries}
            </Text>
            <Text style={s.statLabel}>completed</Text>
          </View>
        </View>
      </Reveal>

      {data.mostActiveWeekday && (
        <Reveal delay={beat(5)}>
          <Text style={s.insight}>
            Mostly on {data.mostActiveWeekday}s.
          </Text>
        </Reveal>
      )}
    </View>
  );
}

// ═══════════════════════════════════════════════════════════════
//  CARD 3: THE ARCHETYPE — Identity Reveal (Crown Jewel)
// ═══════════════════════════════════════════════════════════════
function ArchetypeCard({ data }: { data: RecapData }) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const revealScale = useSharedValue(reducedMotion ? 1 : 0.3);
  const revealOpacity = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) return;
    revealOpacity.value = withDelay(beat(2), withTiming(1, { duration: Narrative.linger, easing: Ease.out }));
    revealScale.value = withDelay(
      beat(2),
      withTiming(1, { duration: Narrative.linger, easing: Ease.out }),
    );
  }, []);

  const nameRevealStyle = useAnimatedStyle(() => ({
    opacity: revealOpacity.value,
    transform: [{ scale: revealScale.value }],
  }));

  return (
    <View style={s.fullCard}>
      <Reveal delay={0}>
        <Text style={[s.label, { color: DarkColors.textMuted, zIndex: Layer.above }]}>You are</Text>
      </Reveal>

      {/* The big archetype name — this is THE moment */}
      <Animated.View style={nameRevealStyle}>
        {/* The light is brightest behind the name, and has fallen off under the small words. */}
        <View style={s.glowBehind} pointerEvents="none">
          <Breathing>
            <LightPool width={GLOW.width} height={GLOW.height} color={colors.accent} strength={Glowing.passage.dark} />
          </Breathing>
        </View>
        <Text style={[s.archetypeName, { color: colors.accent }]}>{data.archetypeName}</Text>
      </Animated.View>

      <Reveal delay={beat(4)}>
        <View style={[s.archetypeDivider, { backgroundColor: colors.accent }, { zIndex: Layer.above }]} />
      </Reveal>

      <Reveal delay={beat(5)}>
        <Text style={[s.archetypeDesc, { zIndex: Layer.above }]}>
          {data.archetypeDescription}
        </Text>
      </Reveal>

      {data.transformationNarrative && (
        <Reveal delay={beat(7)}>
          <View style={[s.narrativePill, { backgroundColor: alpha(colors.accent, Tint.soft), borderColor: alpha(colors.accent, Tint.wash), zIndex: Layer.above }]}>
            <Text style={s.narrativeText}>
              {data.transformationNarrative}
            </Text>
          </View>
        </Reveal>
      )}
    </View>
  );
}

// ═══════════════════════════════════════════════════════════════
//  CARD 4: SCRIPTURE MAP — Discovery
// ═══════════════════════════════════════════════════════════════
function ScriptureCard({ data }: { data: RecapData }) {
  const accent = CARD_ACCENTS.scripture;
  const topBooks = data.bookBreakdown.slice(0, 5);

  return (
    <View style={s.fullCard}>
      <Reveal delay={0}>
        <BookOpenIcon size={IconSize['2xl']} color={accent} weight={IconWeight.base} />
      </Reveal>
      <Reveal delay={Delay.md}>
        <Text style={[s.label, { color: accent }]}>Books</Text>
      </Reveal>

      <ScaleReveal delay={beat(1)}>
        <CountUp
          to={data.uniqueScriptures}
          style={s.heroNumber}
          duration={Narrative.hold}
          delay={0}
        />
      </ScaleReveal>

      <Reveal delay={beat(3)}>
        <Text style={s.heroUnit}>{data.uniqueScriptures === 1 ? 'passage' : 'passages'} you sat with</Text>
      </Reveal>

      {data.topBook && (
        <Reveal delay={beat(4)}>
          <View style={s.featureBlock}>
            <Text style={s.featureLabel}>Most of all</Text>
            <Text style={[s.featureName, { color: accent }]}>{data.topBook}</Text>
            <Text style={s.featureCount}>
              {data.topBookCount} {data.topBookCount === 1 ? 'time' : 'times'}
            </Text>
          </View>
        </Reveal>
      )}

      {topBooks.length > 1 && (
        <Reveal wide delay={beat(5)}>
          <View style={s.barChart}>
            {topBooks.map((b, i) => {
              const maxCount = topBooks[0].count;
              const pct = maxCount > 0 ? (b.count / maxCount) * 100 : 0;
              return (
                <View key={b.book} style={s.barRow}>
                  <Text style={s.barLabel} numberOfLines={1}>{b.book}</Text>
                  <View style={s.barTrack}>
                    <Grown
                      style={[
                        s.barFill,
                        {
                          width: `${Math.max(pct, 8)}%`,
                          backgroundColor: accent,
                          opacity: 1 - i * 0.18,
                        },
                      ]}
                    />
                  </View>
                  <Text style={s.barCount}>{b.count}</Text>
                </View>
              );
            })}
          </View>
        </Reveal>
      )}
    </View>
  );
}

// ═══════════════════════════════════════════════════════════════
//  CARD 5: HEART CHECK — The Mood Journey
// ═══════════════════════════════════════════════════════════════
function HeartCard({ data }: { data: RecapData }) {
  const accent = CARD_ACCENTS.heart;
  const getArcNarrative = (): string | null => {
    if (data.moodByMonth.length < 2) return null;
    const first = data.moodByMonth[0];
    const last = data.moodByMonth[data.moodByMonth.length - 1];
    // A harder season is not a result to report back.
    if (last.avg <= first.avg) return null;
    const moodWord = (avg: number) => {
      if (avg >= 4.5) return 'Grateful';
      if (avg >= 3.5) return 'Good';
      if (avg >= 2.5) return 'Okay';
      return 'Struggling';
    };
    const firstWord = moodWord(first.avg);
    const lastWord = moodWord(last.avg);
    if (firstWord === lastWord) return null;
    return `From "${firstWord}" to "${lastWord}."`;
  };

  const arcNarrative = getArcNarrative();

  return (
    <View style={s.fullCard}>
      <Reveal delay={0}>
        <HeartIcon size={IconSize['2xl']} color={accent} weight={IconWeight.base} />
      </Reveal>
      <Reveal delay={Delay.md}>
        <Text style={[s.label, { color: accent }]}>How you were</Text>
      </Reveal>

      <ScaleReveal delay={beat(1)}>
        <CountUp to={data.totalCheckIns} style={s.heroNumber} duration={Narrative.sweep} delay={0} />
      </ScaleReveal>

      <Reveal delay={beat(3)}>
        <Text style={s.heroUnit}>
          {data.totalCheckIns === 1 ? 'time' : 'times'} you paused to say how you were
        </Text>
      </Reveal>

      {data.moodByMonth.length > 1 && (
        <Reveal wide delay={beat(4)}>
          <View style={s.moodBars}>
            {data.moodByMonth.slice(-6).map((m, i) => (
              <View key={`${m.month}-${i}`} style={s.moodCol}>
                <View style={s.moodTrack}>
                  <Grown
                    up
                    style={[
                      s.moodFill,
                      {
                        height: `${(m.avg / 5) * 100}%`,
                        backgroundColor: accent,
                      },
                    ]}
                  />
                </View>
                <Text style={s.moodLabel}>{m.month.slice(0, 3)}</Text>
              </View>
            ))}
          </View>
        </Reveal>
      )}

      {arcNarrative && (
        <Reveal delay={beat(5)}>
          <Text style={s.insight}>{arcNarrative}</Text>
        </Reveal>
      )}
    </View>
  );
}

// ═══════════════════════════════════════════════════════════════
//  CARD 6: JOURNAL DEPTH
// ═══════════════════════════════════════════════════════════════
function JournalCard({ data }: { data: RecapData }) {
  const accent = CARD_ACCENTS.journal;
  const pages = Math.round(data.totalWordsWritten / 500);

  return (
    <View style={s.fullCard}>
      <Reveal delay={0}>
        <PencilLineIcon size={IconSize['2xl']} color={accent} weight={IconWeight.base} />
      </Reveal>
      <Reveal delay={Delay.md}>
        <Text style={[s.label, { color: accent }]}>Words</Text>
      </Reveal>

      <ScaleReveal delay={beat(1)}>
        <CountUp
          to={data.totalJournalEntries}
          style={s.heroNumber}
          duration={Narrative.hold}
          delay={0}
        />
      </ScaleReveal>

      <Reveal delay={beat(3)}>
        <Text style={s.heroUnit}>
          {data.totalJournalEntries === 1 ? 'reflection' : 'reflections'} written
        </Text>
      </Reveal>

      {data.totalWordsWritten > 0 && (
        <Reveal delay={beat(4)}>
          <View style={s.wordBlock}>
            <CountUp
              to={data.totalWordsWritten}
              style={[s.statNumber, { color: accent, ...Type.line.title['4xl'] }]}
              duration={Narrative.hold}
              delay={0}
            />
            <Text style={s.wordLabel}>
              {pages > 0
                ? `words, about ${pages} ${pages === 1 ? 'page' : 'pages'} of a letter to God`
                : `${data.totalWordsWritten === 1 ? 'word' : 'words'} of a letter to God`}
            </Text>
          </View>
        </Reveal>
      )}

      {data.mostReflectiveMonth && (
        <Reveal delay={beat(5)}>
          <Text style={s.insight}>
            Most in {data.mostReflectiveMonth}.
          </Text>
        </Reveal>
      )}

      <Reveal delay={beat(6)}>
        <Text style={s.quote}>
          {data.totalJournalEntries >= 10
            ? 'Writing can hold what the mind cannot hold alone.'
            : 'Every word is a conversation with the One who already knows.'}
        </Text>
      </Reveal>
    </View>
  );
}

// ═══════════════════════════════════════════════════════════════
//  CARD 7: STREAK — The Ring
// ═══════════════════════════════════════════════════════════════
function StreakCard({ data }: { data: RecapData }) {
  const accent = useTheme().colors.accent;

  return (
    <View style={s.fullCard}>
      <StreakSky days={data.longestStreak} />

      <ScaleReveal delay={beat(1)}>
        <CountUp
          to={data.longestStreak}
          style={s.heroNumber}
          duration={Narrative.hold}
          delay={0}
        />
      </ScaleReveal>

      <Reveal delay={beat(3)}>
        <Text style={s.heroUnit}>
          days in a row, your longest
        </Text>
      </Reveal>

      {data.currentStreak > 0 && (
        <Reveal delay={beat(4)}>
          <Text style={[s.streakNow, { color: accent }]}>
            {data.currentStreak} {data.currentStreak === 1 ? 'day' : 'days'} now
          </Text>
        </Reveal>
      )}

      <Reveal delay={beat(5)}>
        <Text style={s.quote}>
          Consistency is not perfection.{'\n'}It is returning.
        </Text>
      </Reveal>
    </View>
  );
}

// ═══════════════════════════════════════════════════════════════
//  CARD 8: THE CLOSING — Keep Unfolding
// ═══════════════════════════════════════════════════════════════
function ClosingCard({ data, userName, longRhythmDays }: { data: RecapData; userName: string; longRhythmDays: number }) {
  const picture = usePictureSize();
  const { colors } = useTheme();
  const [isSharing, setIsSharing] = useState(false);
  const shareCardRef = useRef<View>(null);

  useEffect(() => {
    Touch.success();
  }, []);

  const handleShare = useCallback(async () => {
    if (isSharing) return;
    setIsSharing(true);
    Touch.press();

    try {
      if (!shareCardRef.current) {
        setIsSharing(false);
        return;
      }

      await new Promise(resolve => setTimeout(resolve, 300));

      const uri = await captureRef(shareCardRef, {
        format: 'png',
        quality: 1,
        result: 'tmpfile',
      });

      const isAvailable = await Sharing.isAvailableAsync();
      if (!isAvailable) {
        setIsSharing(false);
        return;
      }

      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        dialogTitle: 'Share',
        UTI: 'public.png',
      });
    } catch (err) {
      logger.error('[UNFOLDED] share error:', err);
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('cancel') && !msg.includes('dismiss')) {
        Alert.alert('Error', 'That didn’t share. Try again.');
      }
    } finally {
      setIsSharing(false);
    }
  }, [isSharing]);

  const closingMessage = recapClosingMessage(data.totalDaysRead, longRhythmDays);

  return (
    <View style={s.closingContainer}>
      <DaysOfLight days={data.totalDaysRead} size={picture} />

      <Reveal delay={beat(2)} from={30}>
        <Text style={s.closingTitle}>Keep{'\n'}Unfolding</Text>
      </Reveal>

      <Reveal delay={beat(3)}>
        <Text style={[s.closingName, { color: colors.accent }]}>{userName}</Text>
      </Reveal>

      <Reveal delay={beat(4)}>
        <View style={[s.closingLine, { backgroundColor: colors.accent }]} />
      </Reveal>

      <Reveal delay={beat(5)}>
        <Text style={s.closingMessage}>{closingMessage}</Text>
      </Reveal>

      {data.totalDaysRead > 0 && (
        <Button
          size="lg"
          shape="pill"
          haptic={false}
          label="Share"
          loading={isSharing}
          loadingLabel="Preparing…"
          icon={<ShareNetworkIcon weight={IconWeight.small} />}
          onPress={handleShare}
        />
      )}

      {/* Off-screen share card — captured as image when sharing */}
      <View style={s.shareCardOffscreen} pointerEvents="none">
        <View ref={shareCardRef} style={s.shareCard} collapsable={false}>
          <LinearGradient
            colors={CARD_BACKGROUNDS[7].colors}
            locations={[0, 0.35, 0.7, 1]}
            style={StyleSheet.absoluteFill}
          />
          <DaysOfLight days={data.totalDaysRead} size={SHARED_PICTURE} still />
          <Text maxFontSizeMultiplier={TextCap.fixed} style={s.shareCardTitle} numberOfLines={2}>{userName}</Text>
          {data.archetypeName ? <Text maxFontSizeMultiplier={TextCap.fixed} style={[s.shareCardArchetype, { color: colors.accent }]}>{data.archetypeName}</Text> : null}

          <View style={s.shareCardStats}>
            <View style={s.shareCardStat}>
              <Text maxFontSizeMultiplier={TextCap.fixed} style={s.shareCardStatNum}>{data.totalDaysRead}</Text>
              <Text maxFontSizeMultiplier={TextCap.fixed} style={s.shareCardStatLabel}>
                {data.totalDaysRead === 1 ? 'day' : 'days'}
              </Text>
            </View>
            {data.longestStreak > 0 && (
              <View style={s.shareCardStat}>
                <Text maxFontSizeMultiplier={TextCap.fixed} style={s.shareCardStatNum}>{data.longestStreak}</Text>
                <Text maxFontSizeMultiplier={TextCap.fixed} style={s.shareCardStatLabel}>streak</Text>
              </View>
            )}
            {data.uniqueScriptures > 0 && (
              <View style={s.shareCardStat}>
                <Text maxFontSizeMultiplier={TextCap.fixed} style={s.shareCardStatNum}>{data.uniqueScriptures}</Text>
                <Text maxFontSizeMultiplier={TextCap.fixed} style={s.shareCardStatLabel}>passages</Text>
              </View>
            )}
          </View>

          <View style={s.shareCardFooter}>
            <Text maxFontSizeMultiplier={TextCap.fixed} style={s.shareCardFooterText}>unfold</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

// ═══════════════════════════════════════════════════════════════
//  MAIN SCREEN
// ═══════════════════════════════════════════════════════════════
/** Dark by design, whatever the reader's theme, so the shared buttons on it are too. */
export default function UnfoldedScreen() {
  return (
    <AlwaysDarkTheme>
      <Recap />
    </AlwaysDarkTheme>
  );
}

function Recap() {
  const router = useRouter();
  const guardedBack = useGuardedBack();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const [currentCard, setCurrentCard] = useState(0);
  const [paused, setPaused] = useState(false);
  const [cardViewportHeight, setCardViewportHeight] = useState(0);
  const [cardContentHeight, setCardContentHeight] = useState(0);

  // Store data
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const longRhythmDays = useMemo(() => recapLongRhythmDays(devotionals), [devotionals]);
  const journalEntries = useUnfoldStore((s) => s.journalEntries);
  const checkIns = useUnfoldStore((s) => s.checkIns);
  const streakCurrent = useUnfoldStore((s) => s.streakCurrent);
  const streakLongest = useUnfoldStore((s) => s.streakLongest);
  const userName = useUnfoldStore((s) => s.user?.name ?? 'Friend');

  const data = useMemo(
    () =>
      computeRecapData({
        devotionals,
        journalEntries,
        checkIns,
        streakCurrent,
        streakLongest,
      }),
    [devotionals, journalEntries, checkIns, streakCurrent, streakLongest],
  );
  const pages = useMemo(() => recapPages(data), [data]);
  const page = pages[currentCard] ?? RECAP_PAGE.closing;
  const isLastPage = currentCard >= pages.length - 1;

  // Pages turn on their own only for a reader who can see them turn: a screen
  // reader would lose its place, and Reduce Motion asks for stillness.
  const screenReaderOn = useScreenReaderEnabled();
  const { reducedMotion } = useAccessibleAnimation();
  const turnsItself = !screenReaderOn && !reducedMotion;

  // Navigation
  const translateX = useSharedValue(0);
  const isAnimating = useRef(false);
  const animTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (animTimerRef.current) clearTimeout(animTimerRef.current);
    };
  }, []);

  const goTo = useCallback(
    (index: number) => {
      if (isAnimating.current) return;
      if (index < 0 || index >= pages.length) return;
      isAnimating.current = true;
      Touch.tap();
      setCurrentCard(index);
      setCardContentHeight(0);
      if (animTimerRef.current) clearTimeout(animTimerRef.current);
      animTimerRef.current = setTimeout(() => {
        isAnimating.current = false;
      }, 350);
    },
    [pages.length],
  );

  const goNext = useCallback(() => goTo(currentCard + 1), [currentCard, goTo]);
  const goPrev = useCallback(() => goTo(currentCard - 1), [currentCard, goTo]);

  // Auto-advance when progress bar completes
  const handleSegmentComplete = useCallback(() => {
    if (!isLastPage) goTo(currentCard + 1);
  }, [currentCard, goTo, isLastPage]);

  // Swipe left/right to navigate
  const swipeGesture = Gesture.Pan()
    .activeOffsetX([-20, 20])
    .failOffsetY([-15, 15])
    .onUpdate((e) => {
      translateX.value = e.translationX;
    })
    .onEnd((e) => {
      translateX.value = withTiming(0, Move.settle);
      if (e.translationX < -50 && e.velocityX < 0) {
        runOnJS(goNext)();
      } else if (e.translationX > 50 && e.velocityX > 0) {
        runOnJS(goPrev)();
      }
    });

  // Long-press to pause (like Instagram Stories)
  const longPressGesture = Gesture.LongPress()
    .minDuration(200)
    .onStart(() => {
      runOnJS(setPaused)(true);
    })
    .onEnd(() => {
      runOnJS(setPaused)(false);
    });

  // Tap: left 30% = back, right 70% = forward (Instagram Stories pattern)
  const tapGesture = Gesture.Tap()
    .onEnd((e) => {
      const tapX = e.x;
      if (tapX < windowWidth * 0.3) {
        runOnJS(goPrev)();
      } else {
        if (!isLastPage) {
          runOnJS(goNext)();
        }
      }
    });

  // Compose gestures: tap + long press are exclusive, swipe is simultaneous
  // Last card: no tap gesture — Share button needs to receive touches.
  // Swipe still works for going back.
  const composedGesture = isLastPage
    ? swipeGesture
    : Gesture.Race(longPressGesture, Gesture.Simultaneous(swipeGesture, tapGesture));

  const [isClosing, setIsClosing] = useState(false);
  const handleClose = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);
    Touch.press();
    // Unmount heavy particle animations before exit transition to prevent freeze
    setTimeout(() => {
      try {
        router.dismiss();
      } catch (err) {
        logger.error('[UNFOLDED] dismiss failed:', err);
        guardedBack();
      }
    }, 80);
  }, [router, guardedBack, isClosing]);

  const renderCard = () => {
    switch (page) {
      case 0:
        return <CardContent visible key="hook"><HookCard data={data} userName={userName} /></CardContent>;
      case 1:
        return <CardContent visible key="days"><DaysCard data={data} /></CardContent>;
      case 2:
        return <CardContent visible key="archetype"><ArchetypeCard data={data} /></CardContent>;
      case 3:
        return <CardContent visible key="scripture"><ScriptureCard data={data} /></CardContent>;
      case 4:
        return <CardContent visible key="heart"><HeartCard data={data} /></CardContent>;
      case 5:
        return <CardContent visible key="journal"><JournalCard data={data} /></CardContent>;
      case 6:
        return <CardContent visible key="streak"><StreakCard data={data} /></CardContent>;
      case 7:
        return <CardContent visible key="closing"><ClosingCard data={data} userName={userName} longRhythmDays={longRhythmDays} /></CardContent>;
      default:
        return null;
    }
  };

  const swipeAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value * 0.3 }],
  }));

  const bg = CARD_BACKGROUNDS[page] ?? CARD_BACKGROUNDS[0];
  const cardDuration = turnsItself ? CARD_DURATIONS[page] ?? CARD_DURATIONS[0] : 0;
  const cardSurface = (
  <Animated.View
    style={[s.cardArea, swipeAnimStyle]}
  >
    <ScrollView
      key={currentCard}
      style={{ flex: 1 }}
      contentContainerStyle={{ flexGrow: 1, paddingVertical: Spacing['6'] }}
      onLayout={(event) => setCardViewportHeight(event.nativeEvent.layout.height)}
      onContentSizeChange={(_, height) => setCardContentHeight(height)}
    >
      {renderCard()}
    </ScrollView>
  </Animated.View>
  );

  return (
    <View style={s.screen}>
      {/* Full-screen gradient — changes per card */}
      <LinearGradient
        colors={bg.colors}
        locations={bg.locations}
        style={StyleSheet.absoluteFill}
      />

      {/* The pages that draw the days themselves don't need them behind the words too. */}
      {isClosing ? null : <SkyBehind days={data.totalDaysRead} shown={!DRAWN_PAGES.has(page)} />}

      <View style={[s.safeArea, { paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
        {/* Top: Stories-style progress + close */}
        <View style={s.topBar}>
          <View style={s.progressAndClose}>
            <StoryProgressBar
              current={currentCard}
              total={pages.length}
              paused={paused || cardContentHeight > cardViewportHeight + 1}
              duration={cardDuration}
              onSegmentComplete={handleSegmentComplete}
            />
            <PressScale
              onPress={handleClose}
              hitSlop={CLOSE_HIT_SLOP}
              style={s.closeButton}
              activeOpacity={PressOpacity.default}
              accessibilityLabel="Close stories"
              accessibilityRole="button"
            >
              <XIcon size={IconSize.lg} color={DarkColors.textMuted} weight={IconWeight.small} />
            </PressScale>
          </View>
        </View>

        {/* Card area — tap left/right to navigate, long-press to pause, swipe.
            None of those exist for a screen reader, so it gets buttons below. */}
        {isLastPage ? (
          cardSurface
        ) : (
          <GestureDetector gesture={composedGesture}>
            {cardSurface}
          </GestureDetector>
        )}
        {screenReaderOn && (
          <View style={s.pageButtons}>
            <Button
              variant="secondary"
              haptic={false}
              label="Previous"
              disabled={currentCard === 0}
              onPress={goPrev}
              accessibilityLabel="Previous page"
            />
            <Text style={s.pageCount}>{`Page ${currentCard + 1} of ${pages.length}`}</Text>
            <Button
              variant="secondary"
              haptic={false}
              label="Next"
              disabled={isLastPage}
              onPress={goNext}
              accessibilityLabel="Next page"
            />
          </View>
        )}
      </View>
    </View>
  );
}

// ═══════════════════════════════════════════════════════════════
//  STYLES
// ═══════════════════════════════════════════════════════════════

const s = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: DarkColors.background,
  },
  safeArea: {
    flex: 1,
  },

  // ─── Top bar ───
  topBar: {
    paddingHorizontal: Spacing['3'],
    paddingTop: Spacing['2'],
    paddingBottom: Spacing['2'],
  },
  progressAndClose: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2.5'],
  },
  closeButton: {
    width: 30,
    height: 30,
    borderRadius: Radius.full,
    backgroundColor: DarkColors.buttonBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },

  pageButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing['3'],
  },
  pageCount: {
    ...Type.line.text.footnote,
    color: DarkColors.textMuted,
  },

  skyBehind: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  wide: { width: '100%', maxWidth: Measure.card, alignSelf: 'center' },
  fromLeft: { transformOrigin: 'left' },
  fromBelow: { transformOrigin: 'bottom' },

  // ─── Card area ───
  cardArea: {
    flex: 1,
    paddingHorizontal: Page.gutter,
  },
  cardContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // ─── Hook Card (1) ───
  hookContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: Spacing[16],
  },
  hookLabel: {
    ...Type.line.text.footnote,
    color: DarkColors.textMuted,
  },
  hookTitle: {
    ...Type.line.title['7xl'],
    color: DarkColors.text,
    letterSpacing: Tracking.display,
    textAlign: 'center',
  },
  hookLine: {
    height: Stroke.line,
    marginVertical: Spacing['6'],
    alignSelf: 'center',
  },
  hookName: {
    ...Type.line.title['2xl'],
    letterSpacing: Tracking.snug,
    textAlign: 'center',
    marginBottom: Spacing['2'],
  },
  hookDate: {
    ...Type.line.text.sm,
    color: DarkColors.textMuted,
    textAlign: 'center',
    marginBottom: Spacing['4'],
  },
  hookTeaser: {
    ...Typography.bodyMd,
    color: DarkColors.textMuted,
    textAlign: 'center',
    marginTop: Spacing['2'],
  },

  // ─── Full-screen card layout ───
  fullCard: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    gap: Spacing['1.5'],
  },
  label: {
    ...Type.line.text.footnote,
    marginTop: Spacing['3.5'],
    marginBottom: Spacing['1'],
    textAlign: 'center',
  },
  heroNumber: {
    ...Type.block.title['8xl'],
    color: DarkColors.text,
    letterSpacing: Tracking.display,
    textAlign: 'center',
  },
  heroUnit: {
    ...Type.line.text.lg,
    color: DarkColors.textMuted,
    textAlign: 'center',
    marginBottom: Spacing['6'],
    marginTop: -Spacing[1],
  },

  // Stats row
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['4'],
    paddingVertical: Spacing['4'],
    paddingHorizontal: Spacing['5'],
    marginTop: Spacing['1'],
  },
  statBlock: {
    alignItems: 'center',
    flex: 1,
  },
  statNumber: {
    ...Type.line.title['2xl'],
    letterSpacing: Tracking.snug,
  },
  statLabel: {
    ...Type.line.text.xs,
    color: DarkColors.textMuted,
    marginTop: Spacing['0.5'],
  },
  statDivider: {
    width: Stroke.line,
    height: 28,
    backgroundColor: DarkColors.fillSubtle,
  },

  // Insight + quote
  insight: {
    ...Type.read.text.sm,
    color: DarkColors.textMuted,
    textAlign: 'center',
    marginTop: Spacing['4'],
    paddingHorizontal: Spacing['4'],
  },
  quote: {
    ...Type.read.text.sm,
    color: DarkColors.textMuted,
    textAlign: 'center',
    marginTop: Spacing['5'],
    paddingHorizontal: Spacing['4'],
    maxWidth: Measure.note,
  },

  // ─── Archetype Card (3) ───
  glowBehind: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  archetypeName: {
    ...Type.line.title['6xl'],
    letterSpacing: Tracking.display,
    textAlign: 'center',
    marginTop: Spacing['2'],
    marginBottom: Spacing['3'],
  },
  archetypeDivider: {
    width: 40,
    height: Stroke.line,
    opacity: Tint.bold,
    marginVertical: Spacing['4'],
  },
  archetypeDesc: {
    ...Type.read.text.body,
    color: DarkColors.textMuted,
    textAlign: 'center',
    paddingHorizontal: Spacing['4'],
    maxWidth: Measure.note,
  },
  narrativePill: {
    marginTop: Spacing['7'],
    paddingHorizontal: Spacing['5'],
    paddingVertical: Spacing['3'],
    borderRadius: Corner.chip,
    borderWidth: Stroke.line,
  },
  narrativeText: {
    ...Type.read.text.footnote,
    color: DarkColors.textMuted,
    textAlign: 'center',
  },

  // ─── Scripture Card (4) ───
  featureBlock: {
    alignItems: 'center',
    marginVertical: Spacing['4'],
  },
  featureLabel: {
    ...Type.line.text.xs,
    color: DarkColors.textMuted,
    marginBottom: Spacing['1'],
  },
  featureName: {
    ...Type.line.title['4xl'],
    letterSpacing: Tracking.display,
  },
  featureCount: {
    ...Type.line.text.xs,
    color: DarkColors.textMuted,
    marginTop: Spacing['0.5'],
  },
  barChart: {
    width: '100%',
    gap: Spacing['2'],
    paddingHorizontal: Spacing['1'],
    marginTop: Spacing['1'],
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2'],
  },
  barLabel: {
    ...Type.line.text.xs,
    color: DarkColors.textMuted,
    width: 72,
    textAlign: 'right',
  },
  barTrack: {
    flex: 1,
    height: 6,
    backgroundColor: DarkColors.fillSubtle,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: Corner.trackThick,
  },
  barCount: {
    ...Type.line.text.micro,
    color: DarkColors.textMuted,
    width: 24,
  },

  // ─── Heart Card (5) ───
  moodBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing['2.5'],
    height: 90,
    marginVertical: Spacing['2'],
    paddingHorizontal: Spacing['3'],
  },
  moodCol: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end',
  },
  moodTrack: {
    width: MOOD_COLUMN,
    height: '80%',
    backgroundColor: DarkColors.fillSubtle,
    borderRadius: Corner.trackThick,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  moodFill: {
    width: '100%',
    borderRadius: Radius.full,
    minHeight: 3,
  },
  moodLabel: {
    ...Type.line.text.xs,
    color: DarkColors.textMuted,
    marginTop: Spacing['1.5'],
  },

  // ─── Journal Card (6) ───
  wordBlock: {
    alignItems: 'center',
    paddingVertical: Spacing['4'],
    paddingHorizontal: Page.gutter,
    marginVertical: Spacing['3'],
  },
  wordLabel: {
    ...Type.read.text.xs,
    color: DarkColors.textMuted,
    marginTop: Spacing['1'],
    textAlign: 'center',
    paddingHorizontal: Spacing['2'],
  },

  // ─── Streak Card (7) ───
  streakNow: { ...Type.line.medium.subhead, textAlign: 'center' },

  // ─── Closing Card (8) ───
  closingContainer: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Page.gutter,
  },
  closingTitle: {
    ...Type.block.title['5xl'],
    color: DarkColors.text,
    letterSpacing: Tracking.display,
    marginTop: Spacing['5'],
    marginBottom: Spacing['1'],
    textAlign: 'center',
  },
  closingName: {
    ...Type.line.title.xl,
    marginBottom: Spacing['1'],
    textAlign: 'center',
  },
  closingLine: {
    width: 40,
    height: Stroke.line,
    marginVertical: Spacing['5'],
    opacity: Tint.bold,
  },
  closingMessage: {
    ...Type.read.text.body,
    color: DarkColors.textMuted,
    textAlign: 'center',
    marginBottom: Spacing[9],
    maxWidth: Measure.note,
  },

  // ─── Off-screen share card (captured as image) ───
  shareCardOffscreen: {
    position: 'absolute',
    top: 0,
    left: 0,
    opacity: 0,
  },
  shareCard: {
    width: 360,
    height: 640,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    paddingHorizontal: Spacing['8'],
  },
  shareCardTitle: {
    ...Type.block.title['4xl'],
    color: DarkColors.text,
    textAlign: 'center',
    marginTop: Spacing['6'],
  },
  shareCardStats: {
    flexDirection: 'row',
    gap: Spacing[7],
    marginTop: Spacing['6'],
  },
  shareCardStat: {
    alignItems: 'center',
  },
  shareCardStatNum: {
    ...Type.line.title.hero,
    color: DarkColors.text,
    letterSpacing: Tracking.snug,
  },
  shareCardStatLabel: {
    ...Type.line.text.xs,
    color: DarkColors.textMuted,
    marginTop: Spacing['0.5'],
  },
  shareCardArchetype: {
    ...Type.line.text.base,
    color: DarkColors.textMuted,
    textAlign: 'center',
    marginTop: Spacing['1'],
  },
  shareCardFooter: {
    position: 'absolute',
    bottom: 24,
  },
  shareCardFooterText: {
    ...Type.line.title.sm,
    color: DarkColors.textMuted,
    letterSpacing: Tracking.ornament,
  },
});
