import { MissingContent } from '@/components/MissingContent';
import { AnimatedText } from '@/components/ui/AnimatedText';
import { PressScale } from '@/components/ui/PressScale';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { useEffect, useRef, useState } from 'react';
import { View, ScrollView, TouchableOpacity } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  FadeIn,
  FadeInDown,
  useReducedMotion,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSequence,
} from 'react-native-reanimated';
import { Duration, Ease, stagger } from '@/constants/animations';
import { CheckIcon, LockSimpleIcon, XIcon } from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Corner, Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize, IconWeight, Size, Stroke } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { adaptiveFrameStyle } from '@/lib/adaptive-layout';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore } from '@/lib/store';
import {
  canOpenDevotionalDay,
  getDayMenuPresentation,
  isPausedSeries,
  resolveInitialReadingDayNumber,
  type DayMenuPresentation,
} from '@/lib/devotional-day-access';
import { dismissOr, tabRootFromSegments } from '@/lib/navigation';
import { resolveStackRoute, type TabGroup } from '@/lib/tab-stack-routes';
import { Touch } from '@/lib/haptics';

// Generic fallback shown under any locked day that doesn't carry its own
// unlock date (e.g. content still being written).
const GENERIC_UNLOCK_LABEL = 'Unlocks as you continue your reading';

// How long the tap-triggered emphasis on the unlock caption stays before it
// settles back to its resting opacity.
const TAP_EMPHASIS_MS = 900;

// Counts the day menu's choices, so the reader can tell a new one apart.
// The time in front keeps a request from repeating one a restored route
// still carries after the app starts again.
let lastDayRequest = 0;

export function DayMenuScreen({ hostTab = '(today)' }: { hostTab?: TabGroup } = {}) {
  const router = useRouter();
  const calendarNow = useCalendarNow();
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const adaptiveLayout = useAdaptiveLayout();
  const sheetFrameStyle = adaptiveFrameStyle(adaptiveLayout.sheetMaxWidth);
  const params = useLocalSearchParams<{
    devotionalId: string;
    currentDay: string;
    from?: string;
    readOnly?: string;
  }>();

  const devotionals = useUnfoldStore((s) => s.devotionals);
  const currentDevotionalId = useUnfoldStore((s) => s.currentDevotionalId);
  const devotional = devotionals.find((d) => d.id === params.devotionalId);
  const currentViewingDay = parseInt(params.currentDay ?? '1', 10);
  const [pressedDay, setPressedDay] = useState<number | null>(null);

  // Tapping a locked day fires a visible response (opacity pulse + emphasized
  // caption) in addition to the haptic, so the tap always reads as
  // "acknowledged" even when haptics are disabled. `tapToken` changes on
  // every tap so re-tapping the same locked day re-triggers the animation.
  // (Declared before the `!devotional` early return below so hook order
  // stays stable across renders.)
  const [tappedLockedDay, setTappedLockedDay] = useState<number | null>(null);
  const [tapToken, setTapToken] = useState(0);
  const tappedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (tappedTimeoutRef.current) clearTimeout(tappedTimeoutRef.current);
    };
  }, []);

  if (!devotional) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom', 'left', 'right']}>
        <MissingContent
          testID="day-menu-missing"
          title="This series isn’t here"
          message="It may have been removed from this device."
          actionLabel="Close"
          onAction={() => dismissOr(router, tabRootFromSegments([hostTab]))}
        />
      </SafeAreaView>
    );
  }

  const activeViewingDay = resolveInitialReadingDayNumber(devotional, currentViewingDay);
  const seriesPaused = isPausedSeries(devotional, currentDevotionalId);

  const handleSelectDay = (dayNumber: number) => {
    if (!canOpenDevotionalDay(devotional, dayNumber, calendarNow)) {
      Touch.warning();
      setTappedLockedDay(dayNumber);
      setTapToken((n) => n + 1);
      if (tappedTimeoutRef.current) clearTimeout(tappedTimeoutRef.current);
      tappedTimeoutRef.current = setTimeout(() => setTappedLockedDay(null), TAP_EMPHASIS_MS + 400);
      return;
    }
    Touch.tap();
    // Reuse the reader below the sheet instead of stacking a second reader.
    // The reader applies a route's day once, and a swipe does not change the
    // route, so each choice carries a new request: picking the day the route
    // already names still opens it.
    router.dismissTo({
      pathname: resolveStackRoute(hostTab, 'reading'),
      params: {
        devotionalId: devotional.id,
        dayNumber: dayNumber.toString(),
        dayRequest: `${Date.now().toString(36)}-${++lastDayRequest}`,
        ...(params.from ? { from: params.from } : {}),
        ...(params.readOnly ? { readOnly: params.readOnly } : {}),
      },
    });
  };

  const dayCount = Math.max(devotional.totalDays ?? 0, (devotional.days ?? []).length);
  const nextLockedDay = Array.from({ length: dayCount }, (_, i) => i + 1)
    .find((dayNumber) => !canOpenDevotionalDay(devotional, dayNumber, calendarNow));
  // The unwritten days at the end all say the same thing, so they share one row.
  let listedDays = dayCount;
  while (
    listedDays > 0
    && getDayMenuPresentation(devotional, listedDays, calendarNow, seriesPaused).kind === 'coming-soon'
  ) listedDays -= 1;
  if (dayCount - listedDays < 2) listedDays = dayCount;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom', 'left', 'right']}>
      <View style={[sheetFrameStyle, { flex: 1 }]}>
      {/* Header */}
      <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: Spacing['3'], paddingLeft: Spacing['8'], paddingRight: Spacing['5'], paddingTop: Spacing['5'], paddingBottom: Spacing['5'] }}>
        <View style={{ flex: 1 }}>
        <Text
          style={{
            ...Typography.cardMeta,
            color: colors.textMuted,
            textAlign: 'left',
          }}
        >
          {devotional.title}
        </Text>
        <Text
          accessibilityRole="header"
          style={{
            fontFamily: FontFamily.display,
            fontSize: FontSize.xl,
            color: colors.text,
            textAlign: 'left',
            marginTop: Spacing['3'],
          }}
        >
          Select a day
        </Text>
        </View>
        <PressScale
          activeOpacity={PressOpacity.default}
          onPress={() => dismissOr(router, tabRootFromSegments([hostTab]))}
          style={{ width: Size.touch, height: Size.touch, alignItems: 'center', justifyContent: 'center' }}
          accessibilityRole="button"
          accessibilityLabel="Close day list"
        >
          <XIcon size={IconSize['2xl']} color={colors.textMuted} weight={IconWeight.base} />
        </PressScale>
      </Animated.View>

      {/* Day List */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: Spacing['5'], paddingBottom: Spacing['5'] }}
        showsVerticalScrollIndicator={false}
      >
        {Array.from({ length: listedDays }, (_, i) => {
          const dayNumber = i + 1;
          const day = (devotional.days ?? []).find((d) => d.dayNumber === dayNumber);
          const isActive = dayNumber === activeViewingDay;
          const isDayRead = day?.isRead ?? false;
          const isLocked = !canOpenDevotionalDay(devotional, dayNumber, calendarNow);
          const presentation = getDayMenuPresentation(devotional, dayNumber, calendarNow, seriesPaused);

          return (
            <Animated.View
              key={dayNumber}
              entering={reducedMotion ? undefined : FadeInDown.duration(Duration.slow).delay(stagger(i)).easing(Ease.out)}
            >
              <DayRow
                dayNumber={dayNumber}
                isActive={isActive}
                isDayRead={isDayRead}
                isLocked={isLocked}
                isNextLocked={dayNumber === nextLockedDay}
                presentation={presentation}
                isPressed={pressedDay === dayNumber}
                isPulsing={isLocked && tappedLockedDay === dayNumber}
                tapToken={tapToken}
                onPress={() => handleSelectDay(dayNumber)}
                onPressIn={() => { if (!isLocked) setPressedDay(dayNumber); }}
                onPressOut={() => setPressedDay(null)}
                colors={colors}
                reducedMotion={reducedMotion}
              />
            </Animated.View>
          );
        })}
        {listedDays < dayCount ? (
          <View
            accessible
            accessibilityLabel={`Days ${listedDays + 1} to ${dayCount}. ${GENERIC_UNLOCK_LABEL}`}
            style={{ flexDirection: 'row', alignItems: 'center', padding: Spacing['4'] }}
          >
            <View style={{ minWidth: 28, minHeight: 28, borderRadius: Corner.card, backgroundColor: colors.inputBackground, justifyContent: 'center', alignItems: 'center', marginRight: Spacing['3.5'] }}>
              <LockSimpleIcon size={IconSize.sm} color={colors.textMuted} weight={IconWeight.base} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.base, color: colors.textMuted }}>
                Days {listedDays + 1} to {dayCount}
              </Text>
              <Text style={{ ...Typography.cardMeta, color: colors.textMuted, marginTop: Spacing['0.5'] }}>
                {GENERIC_UNLOCK_LABEL}
              </Text>
            </View>
          </View>
        ) : null}
      </ScrollView>
      </View>
    </SafeAreaView>
  );
}

export default function TodayDayMenuScreen() {
  return <DayMenuScreen hostTab="(today)" />;
}

/** A single selectable/locked day row. Owns its own tap-emphasis animation
 * so a locked-day tap always produces a visible response (pulse + a briefly
 * emphasized unlock caption), independent of whether haptics are enabled. */
function DayRow({
  dayNumber,
  isActive,
  isDayRead,
  isLocked,
  isNextLocked,
  presentation,
  isPressed,
  isPulsing,
  tapToken,
  onPress,
  onPressIn,
  onPressOut,
  colors,
  reducedMotion,
}: {
  dayNumber: number;
  isActive: boolean;
  isDayRead: boolean;
  isLocked: boolean;
  isNextLocked: boolean;
  presentation: DayMenuPresentation;
  isPressed: boolean;
  isPulsing: boolean;
  tapToken: number;
  onPress: () => void;
  onPressIn: () => void;
  onPressOut: () => void;
  colors: ReturnType<typeof useTheme>['colors'];
  reducedMotion: boolean;
}) {
  const dayTitle = presentation.title;
  // A day that will not be prepared never unlocks, so it gets no unlock caption.
  const unlockCaption = isLocked && presentation.kind !== 'not-prepared'
    ? presentation.unlockLabel ?? GENERIC_UNLOCK_LABEL
    : undefined;
  // The general caption is the same for every day, so only the next locked day
  // shows it, and a tapped one while it answers the tap. The others keep its
  // space, so a tap never moves the list, and VoiceOver still reads it.
  const captionShown = !!presentation.unlockLabel || isNextLocked || isPulsing;

  const pulse = useSharedValue(1);
  const captionEmphasis = useSharedValue(1);

  useEffect(() => {
    if (!isPulsing) return;
    if (reducedMotion) {
      // Still acknowledge the tap without motion: hold the caption at full
      // emphasis briefly instead of animating opacity.
      return;
    }
    pulse.value = withSequence(withTiming(0.45, { duration: Duration.instant, easing: Ease.out }), withTiming(1, { duration: Duration.normal, easing: Ease.out }));
    captionEmphasis.value = withSequence(withTiming(0.45, { duration: Duration.instant, easing: Ease.out }), withTiming(1, { duration: Duration.slow, easing: Ease.out }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- retrigger on every tap via tapToken
  }, [tapToken]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
  }));
  const captionStyle = useAnimatedStyle(() => ({
    opacity: captionShown ? captionEmphasis.value : 0,
  }));

  return (
    <Animated.View
      style={[
        {
          backgroundColor: isActive
            ? colors.buttonBackgroundPressed
            : isPressed
            ? colors.glassBackground
            : 'transparent',
          borderRadius: Corner.card,
          flexDirection: 'row',
          alignItems: 'center',
          marginBottom: Spacing['1.5'],
          borderWidth: Stroke.line,
          borderColor: isActive ? colors.border : 'transparent',
        },
        pulseStyle,
      ]}
    >
      <TouchableOpacity activeOpacity={isLocked ? PressOpacity.none : PressOpacity.default}
        accessibilityRole="button"
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        // The padding belongs to the touch area, so the whole row answers, edges included.
        style={{ flexDirection: 'row', alignItems: 'center', flex: 1, padding: Spacing['4'] }}
      >
        {/* Completion / lock indicator */}
        <View
          style={{
            minWidth: 28,
            minHeight: 28,
            borderRadius: Corner.card,
            backgroundColor: isDayRead ? colors.text : colors.inputBackground,
            justifyContent: 'center',
            alignItems: 'center',
            marginRight: Spacing['3.5'],
          }}
        >
          {isLocked ? (
            <LockSimpleIcon size={IconSize.sm} color={colors.textMuted} weight={IconWeight.base} />
          ) : isDayRead ? (
            <CheckIcon size={IconSize.md} color={colors.background} weight={IconWeight.small} />
          ) : (
            <Text
              style={{
                fontFamily: FontFamily.uiMedium,
                fontSize: FontSize.xs,
                color: colors.textMuted,
              }}
            >
              {dayNumber}
            </Text>
          )}
        </View>

        <View style={{ flex: 1 }}>
          <Text
            style={{
              ...Typography.cardMeta,
              color: colors.textMuted,
              marginBottom: Spacing['0.5'],
            }}
          >
            Day {dayNumber}
          </Text>
          <Text
            style={{
              fontFamily: FontFamily.uiMedium,
              fontSize: FontSize.base,
              color: isLocked ? colors.textMuted : colors.text,
            }}
          >
            {dayTitle}
          </Text>
          {unlockCaption ? (
            <AnimatedText
              style={[
                {
                  fontFamily: FontFamily.body,
                  fontSize: FontSize.xs, lineHeight: Leading[16],
                  color: colors.textMuted,
                  marginTop: Spacing['0.5'],
                },
                captionStyle,
              ]}
            >
              {unlockCaption}
            </AnimatedText>
          ) : null}
        </View>

        {isActive && !isLocked && (
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: Radius.full,
              backgroundColor: colors.accent,
            }}
          />
        )}
      </TouchableOpacity>
    </Animated.View>
  );
}
