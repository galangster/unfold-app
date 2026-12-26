/**
 * CompanionEmptyState — greeting and 4 starter cards.
 * The greeting has the open space, under the companion's face where there is
 * room for it. The cards sit just above the message field, in reach of a
 * thumb, where a reply's suggestions appear later.
 * The greeting and cards fade in together, one short step apart.
 */
import { Leave } from '@/lib/arrive';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, View, type LayoutChangeEvent } from 'react-native';
import { WayBackRow } from '@/components/WayBackRow';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  useReducedMotion,
} from 'react-native-reanimated';
import {
  BookOpenTextIcon,
  ClockCounterClockwiseIcon,
  CrossIcon,
  HandsPrayingIcon,
  HeartIcon,
  PencilLineIcon,
  MagnifyingGlassIcon,
  SparkleIcon,
} from '@/components/icons';
import { useTheme } from '@/lib/theme';
import { CHAT_GUTTER } from '@/lib/companion-layout';
import { Tracking } from '@/constants/fonts';
import { Type } from '@/constants/typography';
import { Corner } from '@/constants/radius';
import { Duration, Ease, Delay } from '@/constants/animations';
import { Spacing, PressOpacity, IconSize, IconWeight, Size, Stroke, Gap, Measure } from '@/constants/spacing';
import { useUnfoldStore } from '@/lib/store';
import { companionGreeting } from '@/constants/daily-copy';
import { companionStarters, type StarterKind } from '@/lib/companion-starters';
import { isJournalLocked, useJournalLock } from '@/lib/journal-lock';
import { copySeed } from '@/lib/copy-variation';
import { dayIndexFor } from '@/lib/variation-bag';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { useWayBack } from '@/hooks/useWayBack';
import { Touch } from '@/lib/haptics';

const EASE_OUT = Ease.out;

interface Props {
  onSelectStarter: (text: string) => void;
  todayTheme?: string | null;
  /** How tall the companion's face is, when it may stand above the greeting. */
  faceSize?: number;
  /** Where the middle of that face belongs, from the top of this view. Null when there is no room. */
  onFacePlace?: (middle: number | null) => void;
}

const PADDING = Spacing['4'];
/** The halo rises above the face, and this keeps it off the toolbar. */
const ABOVE_FACE = Spacing['6'];
/** Never leave the last word on a line of its own. */
const keepLastWords = (line: string) => line.replace(/ (\S{1,8})$/, '\u00A0$1');

const STARTER_ICONS: Record<StarterKind, React.ComponentType<any>> = {
  do: SparkleIcon,
  reading: BookOpenTextIcon,
  week: ClockCounterClockwiseIcon,
  prayers: HandsPrayingIcon,
  hard: HeartIcon,
  pray: PencilLineIcon,
  passage: MagnifyingGlassIcon,
  question: CrossIcon,
};

/** Cards follow the greeting closely: a reader who came to ask can start. */
const FIRST_CARD_DELAY_MS = Delay.sm;

function FadeSlideIn({
  delay,
  translateY = 12,
  children,
}: {
  delay: number;
  translateY?: number;
  children: React.ReactNode;
}) {
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(reducedMotion ? 1 : 0);
  const y = useSharedValue(reducedMotion ? 0 : translateY);

  useEffect(() => {
    if (reducedMotion) {
      opacity.value = 1;
      y.value = 0;
      return;
    }
    opacity.value = withDelay(delay, withTiming(1, { duration: Duration.normal, easing: EASE_OUT }));
    y.value = withDelay(delay, withTiming(0, { duration: Duration.normal, easing: EASE_OUT }));
  }, [delay, opacity, y, translateY, reducedMotion]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: y.value }],
  }));

  return <Animated.View style={style}>{children}</Animated.View>;
}

export function CompanionEmptyState({ onSelectStarter, todayTheme, faceSize = 0, onFacePlace }: Props) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const userName = useUnfoldStore((s) => s.user?.name ?? null);

  // One greeting per local day from the bag, so it does not come back
  // tomorrow. The day moves at midnight and on resume, so a tab left mounted
  // overnight greets with the next day's line.
  const calendarNow = useCalendarNow();
  const greetingDay = dayIndexFor(calendarNow);
  const greeting = useMemo(
    () => companionGreeting(userName, { seed: copySeed(), dayIndex: greetingDay }),
    [userName, greetingDay],
  );

  const devotionals = useUnfoldStore((s) => s.devotionals);
  const journalEntries = useUnfoldStore((s) => s.journalEntries);
  const journalLocked = useJournalLock(isJournalLocked);
  // A reading that waits comes first, and takes the place of one thing to ask,
  // so the page is as tall as on any other day.
  const isReadingWaiting = useWayBack() !== null;
  const allStarters = useMemo(
    () => companionStarters({
      readingTitle: todayTheme,
      devotionals: devotionals ?? [],
      // A prayer behind the lock is one that the companion can't look back at.
      journalEntries: journalLocked ? [] : journalEntries ?? [],
      now: calendarNow.getTime(),
    }),
    [todayTheme, devotionals, journalEntries, journalLocked, calendarNow],
  );

  const starters = useMemo(() => {
    const spare = isReadingWaiting ? allStarters.find(({ kind }) => kind !== 'hard' && kind !== 'do') : undefined;
    return allStarters.filter((starter) => starter !== spare);
  }, [allStarters, isReadingWaiting]);

  // The face is drawn by the screen, which carries it to the toolbar and back.
  // Here it only gets its place: over the greeting, when both fit above the
  // cards. Large text, a small phone or the keyboard leave it in the toolbar.
  const [heights, setHeights] = useState({ page: 0, greeting: 0, cards: 0 });
  const measure = (part: keyof typeof heights) => ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
    setHeights((now) => (now[part] === layout.height ? now : { ...now, [part]: layout.height }));
  const measured = heights.page > 0 && heights.greeting > 0 && heights.cards > 0;
  const open = heights.page - PADDING * 2 - heights.cards - Gap.between;
  const group = faceSize + Gap.inside + heights.greeting;
  const hasFace = faceSize > 0 && measured && open >= group + ABOVE_FACE;
  const faceMiddle = hasFace ? PADDING + (open - group) / 2 + faceSize / 2 : null;
  useEffect(() => {
    if (measured) onFacePlace?.(faceMiddle);
  }, [measured, faceMiddle, onFacePlace]);

  return (
    <Animated.View
      exiting={reducedMotion ? undefined : Leave.quick()}
      style={{ flex: 1 }}
    >
      <ScrollView
        style={{ flex: 1 }}
        onLayout={measure('page')}
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: CHAT_GUTTER,
          paddingVertical: PADDING,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* Greeting. With the keyboard up or large text the space closes, and
            the screen scrolls from the greeting down. */}
        <View style={{ flexGrow: 1, justifyContent: 'center', paddingTop: hasFace ? faceSize + Gap.inside : 0 }}>
          <FadeSlideIn delay={0} translateY={8}>
            <Text
              accessibilityRole="header"
              onLayout={measure('greeting')}
              style={{
                ...Type.block.title.headline,
                letterSpacing: Tracking.tight,
                color: colors.text,
                textAlign: 'center',
                maxWidth: Measure.note,
                alignSelf: 'center',
              }}
            >
              {keepLastWords(greeting)}
            </Text>
          </FadeSlideIn>
        </View>

        {/* Starter cards */}
        <View onLayout={measure('cards')} style={{ marginTop: Gap.between, gap: Spacing['2.5'] }}>
          {isReadingWaiting && <FadeSlideIn delay={FIRST_CARD_DELAY_MS}><WayBackRow /></FadeSlideIn>}
          {starters.map((starter, i) => {
            const Icon = STARTER_ICONS[starter.kind];
            return (
              <FadeSlideIn key={starter.kind} delay={FIRST_CARD_DELAY_MS + i * Delay.xs}>
                <PressScale
                  activeOpacity={PressOpacity.soft}
                  onPress={() => {
                    Touch.select();
                    onSelectStarter(starter.text);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={starter.text}
                  accessibilityHint="Sends this to your companion"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    backgroundColor: colors.inputBackground,
                    borderWidth: Stroke.line,
                    borderColor: colors.border,
                    borderRadius: Corner.card,
                    paddingHorizontal: Spacing['4'],
                    paddingVertical: Spacing['3.5'],
                    minHeight: Size.touch,
                  }}
                >
                  {/* As wide as the light on the row that leads back to today's reading, so all their words line up. */}
                  <View style={{ width: IconSize['2xl'], marginRight: Spacing['3'], alignItems: 'center' }}>
                    <Icon size={IconSize.xl} color={colors.accent} weight={IconWeight.base} />
                  </View>
                  <Text
                    style={{
                      ...Type.block.text.subhead,
                      color: colors.text,
                      flex: 1,
                    }}
                  >
                    {starter.text}
                  </Text>
                </PressScale>
              </FadeSlideIn>
            );
          })}
        </View>
      </ScrollView>
    </Animated.View>
  );
}
