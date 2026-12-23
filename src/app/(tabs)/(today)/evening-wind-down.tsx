import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { View, TouchableOpacity, ActivityIndicator } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  FadeIn,
  FadeInDown,
  useSharedValue,
  useAnimatedStyle,
  useAnimatedScrollHandler,
  withRepeat,
  withTiming,
  withDelay,
  interpolate,
  useReducedMotion,
} from 'react-native-reanimated';
import { useQuery } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { CaretLeftIcon, MoonIcon, ArrowClockwiseIcon } from '@/components/icons';
import { AmbientMusicEntry } from '@/components/ambient/AmbientMusicEntry';
import { AmbientQuietEnding } from '@/components/ambient/AmbientQuietEnding';
import { endAmbientReflection } from '@/lib/ambient-audio-coordination';
import { isAmbientAudioEnabled } from '@/lib/ambient-audio-feature';
import { useAmbientPlayerScrollPadding } from '@/lib/ambient-sound-chrome';
import { Duration, Ease, Loop, Delay, beat } from '@/constants/animations';
import { FontFamily, FontSize, Leading, Tracking } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { adaptiveFrameStyle, adaptivePanesFrameStyle, PRIMARY_SAFE_AREA_EDGES, resolveAdaptivePanes } from '@/lib/adaptive-layout';
import { useTheme } from '@/lib/theme';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { useUnfoldStore } from '@/lib/store';
import { resolveRitualCompletion } from '@/lib/ritual-session';
import { getDeviceTimezone } from '@/lib/device-timezone';
import { generateExamen } from '@/lib/examen-service';
import { fetchVerse } from '@/lib/bible-api';
import { getEveningCelebrationMessage } from '@/constants/check-in-messages';
import { copyVariationFor } from '@/lib/copy-variation';
import { EveningCelebration } from '@/components/EveningCelebration';
import { useCreationGate } from '@/hooks/useCreationGate';
import { ExclusiveOfferSheet } from '@/components/ExclusiveOfferSheet';
import {
  decideEveningWindDownEntry,
  findTodayMiddayCheckIn,
  resolveEveningLoadingCaption,
  resolveEveningWindDownDayNumber,
  resolveEveningWindDownReadiness,
} from '@/lib/evening-wind-down-state';
import { localDayKey } from '@/lib/home-devotional-state';
import { SideRailAmbient } from '@/components/SideRail';
import { PressScale } from '@/components/ui/PressScale';

// Single unified flow: prayer + scripture together (no pill toggle)

function parsePositiveInteger(value?: string | string[]): number | null {
  if (!value) return null;
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

// Concentric ripple rings behind the moon icon
function MoonRipples({ color }: { color: string }) {
  return (
    <>
      {[0, 600, 1200].map((delay) => (
        <RippleRingEvening key={delay} delay={delay} color={color} />
      ))}
    </>
  );
}

function RippleRingEvening({ delay, color }: { delay: number; color: string }) {
  const progress = useSharedValue(0);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion) {
      progress.value = 0;
      return;
    }
    progress.value = withDelay(
      delay,
      withRepeat(
        withTiming(1, { duration: Loop.float, easing: Ease.out }),
        -1,
        false
      )
    );
  }, [delay, progress, reducedMotion]);

  const style = useAnimatedStyle(() => {
    const scale = interpolate(progress.value, [0, 1], [0.5, 1.5]);
    const opacity = interpolate(progress.value, [0, 0.3, 1], [0.15, 0.08, 0]);
    return {
      position: 'absolute' as const,
      width: 120,
      height: 120,
      borderRadius: Radius.full,
      borderWidth: 1.5,
      borderColor: color,
      opacity,
      transform: [{ scale }],
    };
  });

  return <Animated.View style={style} />;
}

// Staggered movement card with left accent line
function MovementCard({
  movement,
  index,
  accentColor,
  textColor,
  mutedColor,
}: {
  movement: { title: string; prayer: string };
  index: number;
  accentColor: string;
  textColor: string;
  mutedColor: string;
}) {
  const reducedMotion = useReducedMotion();
  return (
    <Animated.View
      entering={reducedMotion ? undefined : FadeInDown.duration(Duration.normal).delay(200 + index * 150).easing(Ease.out)}
      style={{
        marginBottom: Spacing['8'],
      }}
    >
      <Text
        style={{
          ...Typography.cardMeta,
          color: mutedColor,
          marginBottom: Spacing['2'],
        }}
      >
        {index + 1}. {movement.title}
      </Text>
      <Text
        style={{
          fontFamily: FontFamily.bodyItalic,
          fontSize: FontSize.body,
          color: textColor,
          lineHeight: Leading[28],
          opacity: 0.9,
        }}
      >
        {movement.prayer}
      </Text>
    </Animated.View>
  );
}

export default function EveningWindDownScreen() {
  const params = useLocalSearchParams<{ devotionalId?: string; dayNumber?: string }>();
  // Forward navigation only. The exit is useGuardedBack's; see exitWindDown.
  const router = useRouter();
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const adaptiveLayout = useAdaptiveLayout();
  const clusterFrameStyle = adaptiveFrameStyle(adaptiveLayout.clusterMaxWidth);
  const readableFrameStyle = adaptiveFrameStyle(adaptiveLayout.readableMaxWidth);
  // Two pages around the window midline. A row puts the moon and title on the
  // left and the prayer, Scripture and Done on the right. A column scrolls
  // all of it in the upper pane and pins Done at the foot of the lower one.
  // Both pages keep their tree position, so opening or closing the device
  // never replays or resets them.
  const panes = resolveAdaptivePanes(adaptiveLayout, { stacked: true });
  const spread = panes?.axis === 'row' ? panes : null;
  const stackedPanes = panes?.axis === 'column' ? panes : null;
  const spreadStyle = spread
    ? { flexDirection: 'row' as const, alignItems: 'flex-start' as const, paddingLeft: spread.lead, gap: spread.gutter }
    : undefined;
  const heroPageStyle = spread ? { width: spread.first } : undefined;
  const prayerPageStyle = spread ? { width: spread.second } : undefined;
  // The moon and title stay in view while the prayer page scrolls beside them.
  const [heroHeight, setHeroHeight] = useState(0);
  const pagesScrollY = useSharedValue(0);
  const handlePagesScroll = useAnimatedScrollHandler({
    onScroll: (event) => { pagesScrollY.value = event.contentOffset.y; },
  });
  const canKeepHeroVisible = spread !== null && heroHeight > 0 &&
    heroHeight <= adaptiveLayout.availableHeight - 100;
  const heroStickyStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: canKeepHeroVisible ? Math.max(0, pagesScrollY.value) : 0 }],
  }));
  const ambientDockHeight = useAmbientPlayerScrollPadding(0);
  const ambientPlayerPadding = 100 + ambientDockHeight;
  const user = useUnfoldStore((s) => s.user);
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const currentDevotionalId = useUnfoldStore((s) => s.currentDevotionalId);
  const checkIns = useUnfoldStore((s) => s.checkIns);
  const addCheckIn = useUnfoldStore((s) => s.addCheckIn);
  const markEveningWindDownCompleted = useUnfoldStore((s) => s.markEveningWindDownCompleted);
  const beginRitualSession = useUnfoldStore((s) => s.beginRitualSession);

  const { gate, policy, showExclusiveOffer, dismissOffer, handleOfferVerifiedExit } = useCreationGate();

  // The Today card gates this screen before pushing it; a notification tap
  // pushes it directly, so the same check runs here before anything loads.
  const entryDecision = decideEveningWindDownEntry(policy);
  const entryAllowed = entryDecision === 'allow';
  const entryGateRanRef = useRef(false);
  useEffect(() => {
    if (entryDecision !== 'gate' || entryGateRanRef.current) return;
    entryGateRanRef.current = true;
    gate();
  }, [entryDecision, gate]);

  const [showCelebration, setShowCelebration] = useState(false);
  const [celebrationMessage, setCelebrationMessage] = useState('');
  // The prayer belongs to the day this screen opened on. Holding that date
  // keeps the day, its readiness, the midday check-in, and the query on one
  // prayer when midnight passes while someone reads.
  const [openedAt] = useState(() => new Date());

  const requestedDayNumber = parsePositiveInteger(params.dayNumber);
  const effectiveDevotionalId = params.devotionalId ?? currentDevotionalId;
  const currentDevotional = devotionals.find((d) => d.id === effectiveDevotionalId);
  const eveningDayNumber = resolveEveningWindDownDayNumber(currentDevotional, requestedDayNumber, openedAt);
  const currentDay = currentDevotional?.days.find(
    (d) => d.dayNumber === eveningDayNumber
  );
  // Today gates its evening slot on hasReadToday (context-slot-priority.ts).
  // The evening push notification deep-links straight here and gates nothing,
  // so this screen has to enforce the same rule. See
  // resolveEveningWindDownReadiness for the report behind it.
  const readiness = resolveEveningWindDownReadiness(currentDevotional, eveningDayNumber, openedAt);
  const [reflectAnyway, setReflectAnyway] = useState(false);
  // A missing progressive day still belongs to this series. Its reader can
  // recover the content. Only readers with no series need the creation state.
  const askToReadFirst =
    !!currentDevotional && (readiness === 'preparing' || (readiness === 'unread' && !reflectAnyway));
  const readingActionLabel = readiness === 'preparing' ? "Open today's reading" : 'Read it now';

  const middayCheckIn = useMemo(() => {
    if (!currentDevotional || !currentDay) return undefined;
    // By date: midday check-ins target the readable day, the evening targets
    // the day completed today, so a day-number lookup drops the afternoon
    // check-in after a morning read.
    return findTodayMiddayCheckIn(checkIns, currentDevotional.id, currentDay.dayNumber, openedAt);
  }, [currentDevotional, currentDay, checkIns, openedAt]);

  const middayCheckInInput = useMemo(() => {
    if (!middayCheckIn) return undefined;
    return {
      mood: middayCheckIn.mood,
      moodLabel: middayCheckIn.moodLabel,
      chipAnswer: middayCheckIn.chipAnswer,
      freeText: middayCheckIn.freeText,
    };
  }, [middayCheckIn]);

  // Rule 2 fix: useQuery replaces manual useEffect + setState data fetching
  const {
    data: examen,
    isLoading: loading,
    isError: error,
    refetch: refetchExamen,
  } = useQuery({
    queryKey: [
      'examen',
      currentDevotional?.id,
      currentDay?.dayNumber,
      currentDay?.title,
      user?.currentSituation,
      localDayKey(openedAt),
      middayCheckInInput,
      middayCheckInInput?.mood,
      middayCheckInInput?.moodLabel,
      middayCheckInInput?.chipAnswer,
      middayCheckInInput?.freeText,
    ],
    queryFn: async () => {
      const result = await generateExamen(
        {
          todayTheme: currentDay!.title,
          todayScripture: currentDay!.scriptureReference,
          middayCheckIn: middayCheckInInput,
          currentSituation: user!.currentSituation,
        },
        {
          devotionalId: currentDevotional!.id,
          dayNumber: currentDay!.dayNumber,
        },
        openedAt
      );
      if (!result) throw new Error('Failed to generate examen');
      return result;
    },
    enabled: entryAllowed && !askToReadFirst && !!currentDay && !!user && !!currentDevotional,
    staleTime: Infinity,
    retry: 1,
  });

  const {
    data: scripture,
    isLoading: scriptureLoading,
  } = useQuery({
    queryKey: ['evening-scripture', currentDay?.eveningScriptureRef],
    queryFn: async () => {
      const result = await fetchVerse(currentDay!.eveningScriptureRef!);
      if (!result) throw new Error('Failed to fetch verse');
      return result;
    },
    enabled: entryAllowed && !askToReadFirst && !!currentDay?.eveningScriptureRef,
    staleTime: Infinity,
    retry: 1,
  });

  const scriptureText = scripture?.text;

  useEffect(() => {
    if (!currentDevotional || !currentDay) return;
    beginRitualSession({
      kind: 'evening',
      devotionalId: currentDevotional.id,
      dayNumber: currentDay.dayNumber,
    });
  }, [beginRitualSession, currentDay, currentDevotional]);

  const handleShowCelebration = useCallback(() => {
    if (!gate()) return;
    endAmbientReflection();
    if (currentDevotional && currentDay) {
      const store = useUnfoldStore.getState();
      const clock = resolveRitualCompletion({
        session: store.ritualSessions.evening,
        identity: {
          kind: 'evening',
          devotionalId: currentDevotional.id,
          dayNumber: currentDay.dayNumber,
        },
        completedTimeZone: getDeviceTimezone(),
      });
      addCheckIn({
        devotionalId: currentDevotional.id,
        dayNumber: clock.dayNumber,
        timeOfDay: 'evening',
        mood: 3 as const,
        moodLabel: 'completed',
        createdAt: clock.iso,
      });
      // Record the completion date. The single-owner useCheckInNotifications
      // hook keeps the DAILY trigger recurring on its schedule — the trigger
      // naturally fires again tomorrow. This replaces the old
      // cancelAndRescheduleEveningForTomorrow() helper which silently
      // downgraded the DAILY trigger to a one-shot DATE trigger.
      // See ~/vault/gotchas/expo-reschedule-helpers-silent-one-shot-downgrade.md
      markEveningWindDownCompleted(clock.localYmd);
      store.clearRitualSession('evening');
    }
    setCelebrationMessage(getEveningCelebrationMessage(copyVariationFor(new Date())));
    setShowCelebration(true);
  }, [currentDevotional, currentDay, addCheckIn, gate, markEveningWindDownCompleted]);

  // Every exit from this screen goes through here: the evening push
  // deep-links straight to this route, so a cold start has no history and a
  // bare router.back() does nothing at all. See src/lib/navigation.ts.
  // "Reflect anyway" is otherwise a one-way door. At 20:30 with no signal the
  // examen fails, and the reader would be stranded on a retry screen with the
  // one control that still works — opening the reading — no longer rendered.
  // Send them back to the prompt instead.
  useEffect(() => {
    if (error) setReflectAnyway(false);
  }, [error]);

  const exitWindDown = useGuardedBack();

  const handleDismissCelebration = useCallback(() => {
    setShowCelebration(false);
    exitWindDown();
  }, [exitWindDown]);

  // Goodnight closes the prayer page, or sits at the foot of the lower pane
  // in a stacked window.
  const goodnight = !askToReadFirst && (examen || scriptureText) ? (
    <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).delay(600 + (examen?.movements.length ?? 5) * 150).easing(Ease.out)} style={{ marginTop: Spacing['4'], marginBottom: Spacing['2'] }}>
      <TouchableOpacity activeOpacity={PressOpacity.default}
        accessibilityRole="button"
        onPress={handleShowCelebration}
      >
        <View
          style={{
            backgroundColor: colors.accent,
            borderRadius: Radius.card,
            paddingVertical: Spacing['4'],
            alignItems: 'center',
          }}
        >
          <Text
            style={{
              fontFamily: FontFamily.uiMedium,
              fontSize: FontSize.subhead,
              color: colors.background,
            }}
          >
            Goodnight
          </Text>
        </View>
      </TouchableOpacity>
    </Animated.View>
  ) : null;
  // A tall window stacks only when there is an action to pin below the fold.
  const stack = goodnight ? stackedPanes : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <SafeAreaView style={{ flex: 1 }} edges={PRIMARY_SAFE_AREA_EDGES}>
        {/* Header — minimal */}
        <View style={spread ? adaptivePanesFrameStyle(spread) : clusterFrameStyle}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: Spacing['4'],
            paddingVertical: Spacing['3'],
          }}
        >
          <PressScale activeOpacity={PressOpacity.default}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              exitWindDown();
            }}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={{ padding: Spacing['2'] }}
            accessibilityLabel="Go back"
            accessibilityRole="button"
          >
            <CaretLeftIcon size={IconSize['2xl']} color={colors.text} weight="light" />
          </PressScale>
          <View style={{ flex: 1 }} />
          {isAmbientAudioEnabled() ? <AmbientMusicEntry /> : null}
        </View>
        </View>

        <Animated.ScrollView
          testID="evening-wind-down-scroll"
          onScroll={handlePagesScroll}
          scrollEventThrottle={16}
          contentContainerStyle={{ paddingBottom: stack ? Spacing['8'] : ambientPlayerPadding }}
          showsVerticalScrollIndicator={false}
        >
          <View testID="evening-wind-down-pages" style={spreadStyle}>
          <Animated.View
            testID="evening-wind-down-hero-page"
            style={[heroPageStyle, heroStickyStyle]}
            onLayout={(event) => setHeroHeight(event.nativeEvent.layout.height)}
          >
          {/* Hero — Moon + title */}
          <Animated.View
            entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
            style={[
              clusterFrameStyle,
              {
                alignItems: 'center',
                paddingTop: Spacing['6'],
                paddingBottom: Spacing['8'],
              },
            ]}
          >
            <View style={{ width: 120, height: 120, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing['6'] }}>
              <MoonRipples color={colors.accent} />
              <MoonIcon size={IconSize['5xl']} color={colors.accent} weight="light" />
            </View>

            <Text
              accessibilityRole="header"
              style={{
                fontFamily: FontFamily.display,
                fontSize: FontSize.headline,
                color: colors.text,
                letterSpacing: Tracking.snug,
                textAlign: 'center',
                marginBottom: Spacing['2'],
              }}
            >
              Evening wind-down
            </Text>
            <Text
              style={{
                fontFamily: FontFamily.bodyItalic,
                fontSize: FontSize.subhead,
                color: colors.textMuted,
                textAlign: 'center',
              }}
            >
              {askToReadFirst
                ? 'A moment of peace before rest'
                : currentDay?.title
                  ? `Reflecting on "${currentDay.title}"`
                  : 'A moment of peace before rest'}
            </Text>
          </Animated.View>
          </Animated.View>

          {/* Unified content: Prayer → Scripture → Done */}
          <View testID="evening-wind-down-prayer-page" style={prayerPageStyle}>
          <View style={[readableFrameStyle, { paddingHorizontal: Spacing['7'] }]}>
            {/* === EVENING PRAYER SECTION === */}
            {askToReadFirst ? (
              <Animated.View
                entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
                style={{ alignItems: 'center', paddingTop: Spacing[10] }}
              >
                <Text
                  style={{
                    fontFamily: FontFamily.body,
                    fontSize: FontSize.subhead,
                    color: colors.textMuted,
                    textAlign: 'center',
                    lineHeight: Leading[24],
                    marginBottom: Spacing['5'],
                  }}
                >
                  {readiness === 'preparing'
                    ? "Let's open today's reading first. Your evening reflection will be here when you're ready."
                    : "Tonight's reflection looks back on the day's reading.\nYou haven't finished"
                      + (currentDay?.title ? ' ' + currentDay.title : ' Day ' + eveningDayNumber) + ' yet.'}
                </Text>
                <TouchableOpacity
                  activeOpacity={PressOpacity.default}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    if (!currentDevotional) return;
                    router.replace({
                      pathname: '/(tabs)/(today)/reading',
                      params: {
                        devotionalId: currentDevotional.id,
                        dayNumber: String(eveningDayNumber),
                      },
                    });
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={readingActionLabel}
                >
                  <View
                    style={{
                      backgroundColor: colors.accent,
                      borderRadius: Radius.card,
                      paddingVertical: Spacing['4'],
                      paddingHorizontal: Spacing['7'],
                      alignItems: 'center',
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: FontFamily.uiMedium,
                        fontSize: FontSize.subhead,
                        color: colors.background,
                      }}
                    >
                      {readingActionLabel}
                    </Text>
                  </View>
                </TouchableOpacity>
                {readiness === 'unread' && (
                  <TouchableOpacity
                    activeOpacity={PressOpacity.default}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setReflectAnyway(true);
                    }}
                    style={{ marginTop: Spacing['2'], paddingVertical: Spacing['3'], paddingHorizontal: Spacing['5'] }}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    accessibilityRole="button"
                    accessibilityLabel="Reflect anyway"
                    accessibilityHint="Continues without opening the reading"
                  >
                    <Text
                      style={{
                        fontFamily: FontFamily.ui,
                        fontSize: FontSize.sm,
                        color: colors.textMuted,
                      }}
                    >
                      Reflect anyway
                    </Text>
                  </TouchableOpacity>
                )}
              </Animated.View>
            ) : loading || entryDecision === 'wait' ? (
              <Animated.View
                entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
                style={{ alignItems: 'center', paddingTop: Spacing[10] }}
              >
                <ActivityIndicator size="small" color={colors.accent} />
                <Text
                  style={{
                    fontFamily: FontFamily.bodyItalic,
                    fontSize: FontSize.sm,
                    color: colors.textMuted,
                    marginTop: Spacing['4'],
                  }}
                >
                  {resolveEveningLoadingCaption(entryDecision)}
                </Text>
              </Animated.View>
            ) : error ? (
              <Animated.View
                entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
                style={{ alignItems: 'center', paddingTop: Spacing[10] }}
              >
                <Text
                  style={{
                    fontFamily: FontFamily.body,
                    fontSize: FontSize.subhead,
                    color: colors.textMuted,
                    textAlign: 'center',
                    lineHeight: Leading[24],
                    marginBottom: Spacing['5'],
                  }}
                >
                  Couldn't prepare your prayer right now.{'\n'}Check your connection and try again.
                </Text>
                <TouchableOpacity activeOpacity={PressOpacity.default}
                  accessibilityRole="button"
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    refetchExamen();
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: Spacing['2'],
                    paddingVertical: Spacing['3'],
                    paddingHorizontal: Spacing['6'],
                    borderRadius: Radius.md,
                    borderWidth: 1,
                    borderColor: colors.accent,
                  }}
                >
                  <View style={{ width: 16, height: 16, alignItems: 'center', justifyContent: 'center' }}>
                    <ArrowClockwiseIcon size={IconSize.md} color={colors.accent} weight="light" />
                  </View>
                  <Text
                    style={{
                      fontFamily: FontFamily.uiMedium,
                      fontSize: FontSize.sm,
                      color: colors.accent,
                      lineHeight: Leading[16],
                    }}
                  >
                    Try again
                  </Text>
                </TouchableOpacity>
              </Animated.View>
            ) : examen ? (
              <>
                {/* Thin divider */}
                <Animated.View
                  entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).delay(Delay.sm).easing(Ease.out)}
                  style={{
                    width: 24,
                    height: 1,
                    backgroundColor: colors.accent,
                    marginBottom: Spacing['8'],
                    opacity: 0.4,
                    borderRadius: Radius.full,
                  }}
                />
                {examen.movements.map((movement, index) => (
                  <MovementCard
                    // The model writes the titles now, so two can match.
                    // The order of the five movements is fixed.
                    key={index}
                    movement={movement}
                    index={index}
                    accentColor={colors.accent}
                    textColor={colors.text}
                    mutedColor={colors.textMuted}
                  />
                ))}
                {/* Closing ornament: the night's line from the bag, or none. */}
                {examen.closingLine ? (
                  <Animated.View
                    entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).delay(420 + examen.movements.length * 150).easing(Ease.out)}
                    style={{
                      alignItems: 'center',
                      paddingTop: Spacing['2'],
                      paddingBottom: Spacing['4'],
                    }}
                  >
                    <Text
                      testID="evening-wind-down-closing-line"
                      style={{
                        fontFamily: FontFamily.bodyItalic,
                        fontSize: FontSize.footnote,
                        color: colors.textMuted,
                      }}
                    >
                      {examen.closingLine}
                    </Text>
                  </Animated.View>
                ) : null}
              </>
            ) : (
              <View style={{ alignItems: 'center', paddingTop: Spacing[10], paddingBottom: Spacing[5] }}>
                <Text
                  style={{
                    fontFamily: FontFamily.bodyItalic,
                    fontSize: FontSize.subhead,
                    color: colors.textMuted,
                    textAlign: 'center',
                    lineHeight: Leading[24],
                  }}
                >
                  {entryDecision === 'gate'
                    ? 'Evening prayers are part of Unfold Premium.'
                    : `Start a devotional to unlock\npersonalized evening prayers.`}
                </Text>
              </View>
            )}

            {/* === EVENING SCRIPTURE SECTION === */}
            {entryAllowed && !askToReadFirst && currentDay?.eveningScriptureRef && (
              <Animated.View entering={reducedMotion ? undefined : FadeInDown.duration(Duration.normal).delay(examen ? beat(4) : beat(1)).easing(Ease.out)}>
                {/* Section divider */}
                <View
                  style={{
                    height: 1,
                    backgroundColor: colors.border,
                    marginVertical: Spacing['7'],
                    opacity: 0.5,
                  }}
                />

                <Text
                  style={{
                    ...Typography.cardMeta,
                    color: colors.textMuted,
                    marginBottom: Spacing['5'],
                  }}
                >
                  {currentDay.eveningScriptureRef}
                </Text>

                {scriptureLoading ? (
                  <View style={{ alignItems: 'center', paddingTop: Spacing[3], paddingBottom: Spacing[5] }}>
                    <ActivityIndicator size="small" color={colors.accent} />
                    <Text
                      style={{
                        fontFamily: FontFamily.bodyItalic,
                        fontSize: FontSize.sm,
                        color: colors.textMuted,
                        marginTop: Spacing['3'],
                      }}
                    >
                      Loading passage...
                    </Text>
                  </View>
                ) : scriptureText ? (
                  <Text
                    style={{
                      fontFamily: FontFamily.bodyItalic,
                      fontSize: FontSize.xl,
                      color: colors.text,
                      lineHeight: Leading[32],
                      marginBottom: Spacing['6'],
                      opacity: 0.9,
                    }}
                  >
                    {scriptureText}
                  </Text>
                ) : null}
              </Animated.View>
            )}

            {stack ? null : goodnight}
          </View>
          </View>
          </View>
        </Animated.ScrollView>
        {stack ? (
          <View
            testID="evening-wind-down-lower-pane"
            style={{
              height: stack.gutter + stack.second + adaptiveLayout.insetBottom,
              paddingTop: stack.gutter,
              paddingBottom: adaptiveLayout.insetBottom + ambientDockHeight + Spacing['6'],
              justifyContent: 'flex-end',
            }}
          >
            <View style={[readableFrameStyle, { paddingHorizontal: Spacing['7'] }]}>{goodnight}</View>
          </View>
        ) : null}
      </SafeAreaView>
      {isAmbientAudioEnabled() ? (
        <AmbientQuietEnding visible={showCelebration} onClose={handleDismissCelebration} />
      ) : (
        <EveningCelebration
          visible={showCelebration}
          onDismiss={handleDismissCelebration}
          message={celebrationMessage}
        />
      )}
      <ExclusiveOfferSheet
        visible={showExclusiveOffer}
        onDismiss={dismissOffer}
        onPurchaseSuccess={handleOfferVerifiedExit}
        surface="churned_sheet"
        context="churned"
      />
      <SideRailAmbient />
    </View>
  );
}
