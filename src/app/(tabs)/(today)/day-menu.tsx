import { Arrive } from '@/lib/arrive';
import { MissingContent } from '@/components/MissingContent';
import { AnimatedText } from '@/components/ui/AnimatedText';
import { PressFade } from '@/components/ui/PressFade';
import { PressScale } from '@/components/ui/PressScale';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { AppText as Text } from '@/components/ui/AppText';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  useReducedMotion,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSequence,
} from 'react-native-reanimated';
import { stagger, Move } from '@/constants/animations';
import { Road } from '@/constants/light';
import { XIcon } from '@/components/icons';
import type { RoadDay } from '@/components/light/DayRoad';
import { DayRoadPage } from '@/components/reading/DayRoadPage';
import { alpha } from '@/components/ui/utils/alpha';
import { Spacing, PressOpacity, IconSize, IconWeight, Size } from '@/constants/spacing';
import { TextCap, Type, Typography } from '@/constants/typography';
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
import { ROAD_SHEET, dayY, planDayRoad, wordsX } from '@/lib/day-road';
import { dismissOr, tabRootFromSegments } from '@/lib/navigation';
import { resolveStackRoute, type TabGroup } from '@/lib/tab-stack-routes';
import { Touch } from '@/lib/haptics';

// Generic fallback shown under any locked day that doesn't carry its own
// unlock date (e.g. content still being written).
const GENERIC_UNLOCK_LABEL = 'Unlocks as you continue your reading';

// How long the tap-triggered emphasis on the unlock caption stays before it
// settles back to its resting opacity.
const TAP_EMPHASIS_MS = 900;

// Kept for the sheet's own title until the road under it is measured.
const TITLE_ROOM = 120;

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
  const { height: windowHeight, width: windowWidth, fontScale } = useWindowDimensions();
  const [page, setPage] = useState(() => ({
    room: Math.round(windowHeight * ROAD_SHEET - TITLE_ROOM),
    width: Math.min(windowWidth, adaptiveLayout.sheetMaxWidth),
  }));
  const day = useSharedValue(1);
  const held = useSharedValue(0);
  const touch = useMemo(() => ({ day, held }), [day, held]);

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

  const activeViewingDay = resolveInitialReadingDayNumber(devotional, currentViewingDay);
  const seriesPaused = isPausedSeries(devotional, currentDevotionalId);
  const dayCount = Math.max(devotional?.totalDays ?? 0, (devotional?.days ?? []).length);
  const rows = useMemo(() => {
    const all = Array.from({ length: dayCount }, (_, i) => {
      const dayNumber = i + 1;
      const read = devotional?.days?.find((d) => d.dayNumber === dayNumber)?.isRead ?? false;
      const locked = !canOpenDevotionalDay(devotional, dayNumber, calendarNow);
      return {
        dayNumber,
        read,
        locked,
        state: (locked ? 'closed' : read ? 'read' : 'open') as RoadDay,
        presentation: getDayMenuPresentation(devotional, dayNumber, calendarNow, seriesPaused),
      };
    });
    // The unwritten days at the end all say the same thing, so they share one stretch.
    let listed = all.length;
    while (listed > 0 && all[listed - 1].presentation.kind === 'coming-soon') listed -= 1;
    return all.length - listed < 2 ? all : all.slice(0, listed);
  }, [calendarNow, dayCount, devotional, seriesPaused]);
  const states = useMemo(() => rows.map((row) => row.state), [rows]);
  const nextLockedDay = rows.find((row) => row.locked)?.dayNumber;
  const plan = useMemo(() => planDayRoad({
    days: rows.length,
    unwritten: dayCount - rows.length,
    room: page.room,
    scale: Math.min(fontScale, TextCap.app),
  }), [dayCount, fontScale, page.room, rows.length]);
  // A link can name a day the series doesn't have.
  const here = Math.min(Math.max(activeViewingDay, 1), Math.max(rows.length, 1));

  const press = (dayNumber: number) => {
    day.value = dayNumber;
    held.value = withTiming(1, Road.press);
  };
  const letGo = () => { held.value = withTiming(0, Road.release); };

  if (!devotional) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom', 'left', 'right']}>
        <MissingContent
          testID="day-menu-missing"
          title="This series isn’t here"
          actionLabel="Close"
          onAction={() => dismissOr(router, tabRootFromSegments([hostTab]))}
        />
      </SafeAreaView>
    );
  }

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

  return (
    // The road runs to the foot of the screen. The room under day 1 is taller than any home indicator.
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'left', 'right']}>
      <View style={[sheetFrameStyle, { flex: 1 }]}>
      {/* Header */}
      <Animated.View entering={reducedMotion ? undefined : Arrive.soft()} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: Spacing['3'], paddingLeft: Spacing['8'], paddingRight: Spacing['5'], paddingTop: Spacing['5'], paddingBottom: Spacing['5'] }}>
        <View style={{ flex: 1 }}>
          <Text
            accessibilityRole="header"
            numberOfLines={2}
            style={{ ...Type.block.title['2xl'], color: colors.text }}
          >
            {devotional.title}
          </Text>
          <Text style={{ ...Typography.cardMeta, color: colors.textMuted, marginTop: Spacing['1'] }}>
            Day {here} of {dayCount}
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

      <View
        style={{ flex: 1 }}
        onLayout={({ nativeEvent: { layout } }) => {
          const room = Math.round(layout.height);
          const width = Math.round(layout.width);
          setPage((now) => (now.room === room && now.width === width ? now : { room, width }));
        }}
      >
        <DayRoadPage plan={plan} width={page.width} room={page.room} days={states} here={here} touch={touch} framed={page.width < windowWidth}>
          {rows.length < dayCount ? (
            <Animated.View
              entering={reducedMotion ? undefined : Arrive.soft(stagger(rows.length + 1 - here))}
              accessible
              accessibilityLabel={`Days ${rows.length + 1} to ${dayCount}. ${GENERIC_UNLOCK_LABEL}`}
              style={{ height: plan.rest, justifyContent: 'center', paddingLeft: wordsX(plan, plan.end + plan.rest / 2), paddingRight: Spacing['5'] }}
            >
              <Text numberOfLines={1} style={{ ...Type.block.title.xl, color: colors.textMuted }}>
                Days {rows.length + 1} to {dayCount}
              </Text>
              <Text numberOfLines={3} style={{ ...Type.block.text.footnote, color: colors.textMuted, marginTop: Spacing['0.5'] }}>
                {GENERIC_UNLOCK_LABEL}
              </Text>
            </Animated.View>
          ) : null}
          {/* The road climbs, so the last day comes first. */}
          {[...rows].reverse().map(({ dayNumber, read, locked, presentation }) => (
            <Animated.View
              key={dayNumber}
              entering={reducedMotion ? undefined : Arrive.soft(stagger(Math.abs(dayNumber - here)))}
            >
              <DayRow
                dayNumber={dayNumber}
                height={plan.row}
                inset={wordsX(plan, dayY(plan, dayNumber))}
                isActive={dayNumber === here}
                isDayRead={read}
                isLocked={locked}
                isNextLocked={dayNumber === nextLockedDay}
                presentation={presentation}
                isPulsing={locked && tappedLockedDay === dayNumber}
                tapToken={tapToken}
                onPress={() => handleSelectDay(dayNumber)}
                onPressIn={() => { if (!locked) press(dayNumber); }}
                onPressOut={letGo}
                colors={colors}
                reducedMotion={reducedMotion}
              />
            </Animated.View>
          ))}
        </DayRoadPage>
        {/* The road goes under the title softly, not at an edge. */}
        <LinearGradient
          pointerEvents="none"
          colors={[colors.background, alpha(colors.background, 0)]}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: Spacing['10'] }}
        />
      </View>
      </View>
    </SafeAreaView>
  );
}

export default function TodayDayMenuScreen() {
  return <DayMenuScreen hostTab="(today)" />;
}

/** The words of one day, beside its light on the road. Owns its own tap-emphasis animation
 * so a locked-day tap always produces a visible response (pulse + a briefly
 * emphasized unlock caption), independent of whether haptics are enabled. */
function DayRow({
  dayNumber,
  height,
  inset,
  isActive,
  isDayRead,
  isLocked,
  isNextLocked,
  presentation,
  isPulsing,
  tapToken,
  onPress,
  onPressIn,
  onPressOut,
  colors,
  reducedMotion,
}: {
  dayNumber: number;
  height: number;
  inset: number;
  isActive: boolean;
  isDayRead: boolean;
  isLocked: boolean;
  isNextLocked: boolean;
  presentation: DayMenuPresentation;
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
    pulse.value = withSequence(withTiming(0.45, Move.answer), withTiming(1, Move.arrive));
    captionEmphasis.value = withSequence(withTiming(0.45, Move.answer), withTiming(1, Move.settle));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- retrigger on every tap via tapToken
  }, [tapToken]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
  }));
  const captionStyle = useAnimatedStyle(() => ({
    opacity: captionShown ? captionEmphasis.value : 0,
  }));

  const status = [isDayRead && 'read', isActive && 'you are here'].filter(Boolean).join(', ');

  return (
    <Animated.View style={pulseStyle}>
      <PressFade
        activeOpacity={isLocked ? PressOpacity.none : PressOpacity.default}
        accessibilityRole="button"
        accessibilityState={{ selected: isActive }}
        accessibilityLabel={[`Day ${dayNumber}`, dayTitle, status, unlockCaption].filter(Boolean).join(', ')}
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        // The whole row answers, its light on the road included.
        style={{ height, justifyContent: 'center', paddingLeft: inset, paddingRight: Spacing['5'] }}
      >
        <Text
          numberOfLines={unlockCaption ? 1 : 2}
          style={{ ...(isActive ? Type.block.title['2xl'] : Type.block.title.xl), color: isLocked ? colors.textMuted : colors.text }}
        >
          {dayTitle}
        </Text>
        <Text
          numberOfLines={1}
          style={{ ...Type.line.text.footnote, color: colors.textMuted, marginTop: Spacing['0.5'] }}
        >
          Day {dayNumber}{isDayRead ? ', read' : ''}
        </Text>
        {unlockCaption ? (
          <AnimatedText
            numberOfLines={3}
            style={[{ ...Type.block.text.footnote, color: colors.textMuted }, captionStyle]}
          >
            {unlockCaption}
          </AnimatedText>
        ) : null}
      </PressFade>
    </Animated.View>
  );
}
