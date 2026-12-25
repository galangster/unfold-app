import { Arrive } from '@/lib/arrive';
import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { Spinner } from '@/components/ui/Spinner';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useAnimatedScrollHandler,
  useReducedMotion,
  type SharedValue,
} from 'react-native-reanimated';
import { MoonGlow } from '@/components/light/MoonGlow';
import { PageLight } from '@/components/light/PageLight';
import { ReadingStar } from '@/components/light/ReadingStar';
import { useQuery } from '@tanstack/react-query';
import { MoonIcon, ArrowClockwiseIcon } from '@/components/icons';
import { AmbientMusicEntry } from '@/components/ambient/AmbientMusicEntry';
import { AmbientQuietEnding } from '@/components/ambient/AmbientQuietEnding';
import { endAmbientReflection } from '@/lib/ambient-audio-coordination';
import { isAmbientAudioEnabled } from '@/lib/ambient-audio-feature';
import { useAmbientPlayerScrollPadding } from '@/lib/ambient-sound-chrome';
import { Delay, beat, stagger } from '@/constants/animations';
import { Tracking } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, IconSize, IconWeight, Stroke, Reach } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useFloatingPlace } from '@/hooks/useFloatingPlace';
import { adaptiveFrameStyle, adaptivePanesFrameStyle, PRIMARY_SAFE_AREA_EDGES, resolveAdaptivePanes } from '@/lib/adaptive-layout';
import { useTheme } from '@/lib/theme';
import { useReadingFont } from '@/lib/useReadingFont';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { useUnfoldStore } from '@/lib/store';
import { resolveRitualCompletion } from '@/lib/ritual-session';
import { getDeviceTimezone } from '@/lib/device-timezone';
import { generateExamen } from '@/lib/examen-service';
import { fetchVerse } from '@/lib/bible-api';
import { labelReference } from '@/lib/bible-translations';
import { getEveningCelebrationMessage } from '@/constants/check-in-messages';
import { Tint, Veil } from '@/constants/tint';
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
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Touch } from '@/lib/haptics';

/** The last of the day's light, low behind the page. */
const DUSK = { x: 0.5, y: 1.02 };

// Single unified flow: prayer + scripture together (no pill toggle)

function parsePositiveInteger(value?: string | string[]): number | null {
  if (!value) return null;
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

// One movement of the prayer. Its light comes on as the reader gets to it.
function MovementCard({
  movement,
  index,
  count,
  scroll,
  textColor,
  mutedColor,
}: {
  movement: { title: string; prayer: string };
  index: number;
  count: number;
  /** The page's scroll. */
  scroll: SharedValue<number>;
  textColor: string;
  mutedColor: string;
}) {
  const reducedMotion = useReducedMotion();
  return (
    <Animated.View
      entering={reducedMotion ? undefined : Arrive.rise(beat(1) + stagger(index, Delay.sm))}
      style={{
        marginBottom: Spacing['8'],
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing['3'], marginBottom: Spacing['2'] }}>
        <ReadingStar scroll={scroll} />
        <Text
          accessibilityRole="header"
          accessibilityLabel={`${index + 1} of ${count}. ${movement.title}`}
          style={{ ...Typography.cardMeta, color: mutedColor, flex: 1 }}
        >
          {movement.title}
        </Text>
      </View>
      <Text
        style={{
          ...Type.read.text.body,
          color: textColor,
          opacity: Veil.dense,
        }}
      >
        {movement.prayer}
      </Text>
    </Animated.View>
  );
}

/** A page this tall inside the safe area has room above its two halves, and leaves this share of it there. */
const SPREAD_LOWER_FROM = 680;
const SPREAD_LOWER_BY = 0.14;

export default function EveningWindDownScreen() {
  const params = useLocalSearchParams<{ devotionalId?: string; dayNumber?: string }>();
  // Forward navigation only. The exit is useGuardedBack's; see exitWindDown.
  const router = useRouter();
  const { colors } = useTheme();
  const readingFont = useReadingFont();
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
  // Two pages hold little each, so they start nearer the middle of an iPad. An open folding phone has no height to spare.
  // A share of the page, not centered: the prayer arrives later and must not move them.
  const spreadTop = spread && adaptiveLayout.availableHeight >= SPREAD_LOWER_FROM ? Math.round(adaptiveLayout.availableHeight * SPREAD_LOWER_BY) : 0;
  const spreadStyle = spread
    ? { paddingTop: spreadTop, flexDirection: 'row' as const, alignItems: 'flex-start' as const, paddingLeft: spread.lead, gap: spread.gutter }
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
    heroHeight + spreadTop <= adaptiveLayout.availableHeight - 100;
  const heroStickyStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: canKeepHeroVisible ? Math.max(0, pagesScrollY.value) : 0 }],
  }));
  const ambientPlayerPadding = useAmbientPlayerScrollPadding(100);
  const footOfPage = useFloatingPlace().bottom;
  const user = useUnfoldStore((s) => s.user);
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const currentDevotionalId = useUnfoldStore((s) => s.currentDevotionalId);
  const streak = useUnfoldStore((s) => s.streakCurrent);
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
  const readingActionLabel = readiness === 'preparing' ? "Read" : 'Read';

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
    <Animated.View entering={reducedMotion ? undefined : Arrive.soft(beat(3) + stagger(examen?.movements.length ?? 5, Delay.sm))} style={{ marginTop: Spacing['4'], marginBottom: Spacing['2'] }}>
      <Button size="lg" fullWidth haptic={false} label="Goodnight" onPress={handleShowCelebration} />
    </Animated.View>
  ) : null;
  // A tall window stacks only when there is an action to pin below the fold.
  const stack = goodnight ? stackedPanes : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <PageLight at={DUSK} rises />
      <SafeAreaView style={{ flex: 1 }} edges={PRIMARY_SAFE_AREA_EDGES}>
        {/* Header — minimal */}
        <View style={spread ? adaptivePanesFrameStyle(spread) : clusterFrameStyle}>
        <ScreenHeader
          spansPages={spread !== null}
          onBack={() => {
            Touch.tap();
            exitWindDown();
          }}
          right={isAmbientAudioEnabled() ? <AmbientMusicEntry /> : null}
        />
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
            entering={reducedMotion ? undefined : Arrive.soft()}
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
              <MoonGlow size={IconSize['5xl'] * 1.6} still={showCelebration}>
                <MoonIcon size={IconSize['5xl']} color={colors.accent} weight={IconWeight.base} />
              </MoonGlow>
            </View>

            <Text
              accessibilityRole="header"
              style={{
                ...Type.line.title.headline,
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
                ...Type.block.text.subhead,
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
                entering={reducedMotion ? undefined : Arrive.soft()}
                style={{ alignItems: 'center', paddingTop: Spacing[10] }}
              >
                {readiness === 'unread' ? (
                  <Text style={{ ...Typography.displayMd, color: colors.text, textAlign: 'center', marginBottom: Spacing['3'] }}>
                    {currentDay?.title || 'Day ' + eveningDayNumber}
                  </Text>
                ) : null}
                <Text
                  style={{
                    ...Type.read.text.subhead,
                    color: colors.textMuted,
                    textAlign: 'center',
                    marginBottom: Spacing['5'],
                  }}
                >
                  Today’s reading first?
                </Text>
                <Button
                  size="lg"
                  haptic="medium"
                  label={readingActionLabel}
                  onPress={() => {
                    if (!currentDevotional) return;
                    router.replace({
                      pathname: '/(tabs)/(today)/reading',
                      params: {
                        devotionalId: currentDevotional.id,
                        dayNumber: String(eveningDayNumber),
                      },
                    });
                  }}
                />
                {readiness === 'unread' && (
                  <PressFade
                    onPress={() => {
                      Touch.tap();
                      setReflectAnyway(true);
                    }}
                    style={{ marginTop: Spacing['2'], paddingVertical: Spacing['3'], paddingHorizontal: Spacing['5'] }}
                    hitSlop={Reach.far}
                    accessibilityRole="button"
                    accessibilityLabel="Just the evening"
                    accessibilityHint="Continues without opening the reading"
                  >
                    <Text
                      style={{
                        ...Type.line.text.sm,
                        color: colors.textMuted,
                      }}
                    >
                      Just the evening
                    </Text>
                  </PressFade>
                )}
              </Animated.View>
            ) : loading || entryDecision === 'wait' ? (
              <Animated.View
                entering={reducedMotion ? undefined : Arrive.soft()}
                style={{ alignItems: 'center', paddingTop: Spacing[10] }}
              >
                <Spinner />
                <Text
                  style={{
                    ...Type.block.text.sm,
                    color: colors.textMuted,
                    marginTop: Spacing['4'],
                  }}
                >
                  {resolveEveningLoadingCaption(entryDecision)}
                </Text>
              </Animated.View>
            ) : error ? (
              <Animated.View
                entering={reducedMotion ? undefined : Arrive.soft()}
                style={{ alignItems: 'center', paddingTop: Spacing[10] }}
              >
                <Text
                  style={{
                    ...Type.read.text.subhead,
                    color: colors.textMuted,
                    textAlign: 'center',
                    marginBottom: Spacing['5'],
                  }}
                >
                  The prayer didn’t load.{'\n'}Check your connection and try again.
                </Text>
                <Button
                  variant="secondary"
                  label="Try again"
                  icon={<ArrowClockwiseIcon weight={IconWeight.base} />}
                  onPress={() => refetchExamen()}
                />
              </Animated.View>
            ) : examen ? (
              <>
                {/* Thin divider */}
                <Animated.View
                  entering={reducedMotion ? undefined : Arrive.soft(Delay.sm)}
                  style={{
                    width: 24,
                    height: Stroke.line,
                    backgroundColor: colors.accent,
                    marginBottom: Spacing['8'],
                    opacity: Tint.bold,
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
                    count={examen.movements.length}
                    scroll={pagesScrollY}
                    textColor={colors.text}
                    mutedColor={colors.textMuted}
                  />
                ))}
                {/* Closing ornament: the night's line from the bag, or none. */}
                {examen.closingLine ? (
                  <Animated.View
                    entering={reducedMotion ? undefined : Arrive.soft(beat(2) + stagger(examen.movements.length, Delay.sm))}
                    style={{
                      alignItems: 'center',
                      paddingTop: Spacing['2'],
                      paddingBottom: Spacing['4'],
                    }}
                  >
                    <Text
                      testID="evening-wind-down-closing-line"
                      style={{
                        ...Type.line.text.footnote,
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
                    ...Type.read.text.subhead,
                    color: colors.textMuted,
                    textAlign: 'center',
                  }}
                >
                  {entryDecision === 'gate'
                    ? 'Evening prayers come with Premium.'
                    : `Start a series first.`}
                </Text>
                {entryDecision !== 'gate' && (
                  <Button size="lg" label="Go to Today" onPress={() => router.navigate('/(tabs)/(today)')} style={{ marginTop: Spacing['5'] }} />
                )}
              </View>
            )}

            {/* === EVENING SCRIPTURE SECTION === */}
            {entryAllowed && !askToReadFirst && currentDay?.eveningScriptureRef && (
              <Animated.View entering={reducedMotion ? undefined : Arrive.rise(examen ? beat(4) : beat(1))}>
                {/* Section divider */}
                <View
                  style={{
                    height: Stroke.line,
                    backgroundColor: colors.border,
                    marginVertical: Spacing['7'],
                    opacity: Veil.half,
                  }}
                />

                <Text
                  style={{
                    ...Typography.cardMeta,
                    color: colors.textMuted,
                    marginBottom: Spacing['5'],
                  }}
                >
                  {labelReference(currentDay.eveningScriptureRef, scripture?.translation)}
                </Text>

                {scriptureLoading ? (
                  <View style={{ alignItems: 'center', paddingTop: Spacing[3], paddingBottom: Spacing[5] }}>
                    <Spinner />
                  </View>
                ) : scriptureText ? (
                  <Text
                    style={{
                      ...Type.read.text.xl, fontFamily: readingFont.body,
                      color: colors.text,
                      marginBottom: Spacing['6'],
                      opacity: Veil.dense,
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
              paddingBottom: footOfPage + Spacing['4'],
              justifyContent: 'flex-end',
            }}
          >
            <View style={[readableFrameStyle, { paddingHorizontal: Spacing['7'] }]}>{goodnight}</View>
          </View>
        ) : null}
      </SafeAreaView>
      {isAmbientAudioEnabled() ? (
        <AmbientQuietEnding visible={showCelebration} kept={streak} onClose={handleDismissCelebration} />
      ) : (
        <EveningCelebration
          visible={showCelebration}
          onDismiss={handleDismissCelebration}
          message={celebrationMessage}
          kept={streak}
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
