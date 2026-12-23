/**
 * CompanionEmptyState — greeting and 4 starter cards.
 * The greeting has the open space. The cards sit just above the message field,
 * in reach of a thumb, where a reply's suggestions appear later.
 * The greeting and cards fade in together, one short step apart.
 */
import { useEffect, useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import * as Haptics from 'expo-haptics';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  FadeOut,
  useReducedMotion,
} from 'react-native-reanimated';
import {
  BookOpenTextIcon,
  ClockCounterClockwiseIcon,
  CrossIcon,
  HandsPrayingIcon,
  HeartIcon,
  LightbulbIcon,
  MagnifyingGlassIcon,
} from '@/components/icons';
import { useTheme } from '@/lib/theme';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Duration, Ease, Stagger } from '@/constants/animations';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { useUnfoldStore } from '@/lib/store';
import { companionGreeting } from '@/constants/daily-copy';
import { companionStarters, type StarterKind } from '@/lib/companion-starters';
import { copySeed } from '@/lib/copy-variation';
import { dayIndexFor } from '@/lib/variation-bag';
import { useCalendarNow } from '@/hooks/useCalendarNow';

const EASE_OUT = Ease.out;

interface Props {
  onSelectStarter: (text: string) => void;
  todayTheme?: string | null;
}

const STARTER_ICONS: Record<StarterKind, React.ComponentType<any>> = {
  reading: BookOpenTextIcon,
  week: ClockCounterClockwiseIcon,
  prayers: HandsPrayingIcon,
  hard: HeartIcon,
  pray: LightbulbIcon,
  passage: MagnifyingGlassIcon,
  question: CrossIcon,
};

/** Cards follow the greeting closely: a reader who came to ask can start. */
const FIRST_CARD_DELAY_MS = 60;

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

export function CompanionEmptyState({ onSelectStarter, todayTheme }: Props) {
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
  const starters = useMemo(
    () => companionStarters({
      readingTitle: todayTheme,
      devotionals: devotionals ?? [],
      journalEntries: journalEntries ?? [],
      now: calendarNow.getTime(),
    }),
    [todayTheme, devotionals, journalEntries, calendarNow],
  );

  return (
    <Animated.View
      exiting={reducedMotion ? undefined : FadeOut.duration(Duration.fast).easing(Ease.out)}
      style={{ flex: 1 }}
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: Spacing['6'],
          paddingTop: Spacing['4'],
          paddingBottom: Spacing['4'],
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* Greeting. With the keyboard up or large text the space closes, and
            the screen scrolls from the greeting down. */}
        <View style={{ flexGrow: 1, justifyContent: 'center' }}>
          <FadeSlideIn delay={0} translateY={8}>
            <Text
              accessibilityRole="header"
              style={{
                fontFamily: FontFamily.display,
                fontSize: FontSize.title,
                color: colors.text,
                textAlign: 'center',
                maxWidth: 280,
                alignSelf: 'center',
              }}
            >
              {greeting}
            </Text>
          </FadeSlideIn>
        </View>

        {/* Starter cards */}
        <View style={{ marginTop: Spacing['6'], gap: Spacing['2.5'] }}>
          {starters.map((starter, i) => {
            const Icon = STARTER_ICONS[starter.kind];
            return (
              <FadeSlideIn key={starter.kind} delay={FIRST_CARD_DELAY_MS + i * Stagger.fast}>
                <PressScale
                  activeOpacity={PressOpacity.soft}
                  onPress={() => {
                    Haptics.selectionAsync();
                    onSelectStarter(starter.text);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={starter.text}
                  accessibilityHint="Sends this to your companion"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    backgroundColor: colors.inputBackground,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: Radius.card,
                    paddingHorizontal: Spacing['4'],
                    paddingVertical: Spacing['3.5'],
                    minHeight: 44,
                  }}
                >
                  <Icon
                    size={IconSize.xl}
                    color={colors.accent}
                    weight="light"
                    style={{ marginRight: Spacing['3'] }}
                  />
                  <Text
                    style={{
                      fontFamily: FontFamily.body,
                      fontSize: FontSize.subhead,
                      lineHeight: Leading[22],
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
