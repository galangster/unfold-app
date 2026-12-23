import { AnimatedText } from '@/components/ui/AnimatedText';
import { AppText as Text } from '@/components/ui/AppText';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  FadeIn,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  cancelAnimation,
  useReducedMotion,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { FontFamily, Tracking, FontSize, Leading } from '@/constants/fonts';
import { Typography } from '@/constants/typography';
import { Spacing } from '@/constants/spacing';
import { Duration, Ease, beat } from '@/constants/animations';
import type { ColorTheme } from '@/constants/colors';

// Single character that animates in with gold → text color fade
function StatChar({ char, delay, fontSize, colors }: {
  char: string;
  delay: number;
  fontSize: number;
  colors: ColorTheme;
}) {
  const opacity = useSharedValue(0);

  useEffect(() => {
    opacity.value = withDelay(delay, withTiming(1, { duration: Duration.slow, easing: Ease.out }));
    return () => {
      cancelAnimation(opacity);
    };
  }, []);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    color: colors.accent,
  }));

  return (
    <Animated.Text style={[{
      fontFamily: FontFamily.display,
      fontSize,
      letterSpacing: Tracking.display,
      // PP Editorial New digits reach 0.82em above the baseline. iOS keeps the
      // descender and cuts from the top when lineHeight is below the font's own
      // (~1.4em), so 1.05 clipped the tops of "62%" / "31%". 1.25 matches the
      // display hero in unfolded.tsx.
      lineHeight: fontSize * 1.25,
    }, style]}>
      {char}
    </Animated.Text>
  );
}

// Typewriter-style number reveal
function TypewriterNumber({ text, startDelay, fontSize, colors }: {
  text: string;
  startDelay: number;
  fontSize: number;
  colors: ColorTheme;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
      {text.split('').map((char, i) => (
        <StatChar
          key={`${char}-${i}`}
          char={char}
          delay={startDelay + i * 180}
          fontSize={fontSize}
          colors={colors}
        />
      ))}
    </View>
  );
}

// Both figures come from one survey: Lifeway Research, State of Discipleship,
// 2,130 U.S. Protestant churchgoers, March 19-26, 2025. 62% agree that after
// several days without reading the Bible they desperately miss the time with
// God; 31% read it every day.
// https://research.lifeway.com/wp-content/uploads/2026/02/State-of-Discipleship-Protestant-Churchgoer-Engaging-the-Bible-Report.pdf
interface ShockStatProps {
  colors: ColorTheme;
  onReady?: () => void;
}

export function ShockStat({ colors, onReady }: ShockStatProps) {
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    // Haptic when stats land
    const timer1 = setTimeout(() => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }, 1000); // after 62% lands
    const timer2 = setTimeout(() => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      onReady?.();
    }, reducedMotion ? 600 : 3000); // after 31% and its sentence land
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, []);

  // Sequence:
  // t=0      The point fades in
  // t=400    62% types in, and its sentence follows
  // t=1700   31% types in, its sentence and the source follow
  // t=3000   haptic + onReady

  return (
    <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.slow).easing(Ease.out)} style={{ flexGrow: 1 }}>
      <View
        style={{
          flexGrow: 1,
          justifyContent: 'center',
          paddingHorizontal: Spacing['6'],
          paddingVertical: Spacing['8'],
          gap: Spacing['8'],
        }}
      >
        {/* The point first, then the two figures behind it, down one edge. */}
        <Text accessibilityRole="header" style={{ ...Typography.onboardingHeadline, color: colors.text }}>
          We miss it more than we read it.
        </Text>

        <Figure
          value="62%"
          words="of churchgoers miss their time with God after a few days without the Bible."
          startDelay={400}
          wordsDelay={beat(6)}
          colors={colors}
          reducedMotion={reducedMotion}
        />
        <Figure
          value="31%"
          words="read it every day."
          startDelay={1700}
          wordsDelay={beat(12)}
          colors={colors}
          reducedMotion={reducedMotion}
        />

        <AnimatedText
          entering={reducedMotion ? undefined : FadeIn.delay(beat(12)).duration(Duration.slow).easing(Ease.out)}
          style={{ fontFamily: FontFamily.body, fontSize: FontSize.sm, color: colors.textMuted, lineHeight: Leading[22] }}
        >
          U.S. Protestant churchgoers, Lifeway Research, 2025
        </AnimatedText>
      </View>
    </Animated.View>
  );
}

/** One figure and its sentence. The number types in one character at a time,
 * so VoiceOver gets the two together. */
function Figure({ value, words, startDelay, wordsDelay, colors, reducedMotion }: {
  value: string;
  words: string;
  startDelay: number;
  wordsDelay: number;
  colors: ColorTheme;
  reducedMotion: boolean;
}) {
  return (
    <View accessible accessibilityLabel={`${value} ${words}`}>
      <TypewriterNumber text={value} startDelay={reducedMotion ? 0 : startDelay} fontSize={FontSize['6xl']} colors={colors} />
      <AnimatedText
        entering={reducedMotion ? undefined : FadeIn.delay(wordsDelay).duration(Duration.slow).easing(Ease.out)}
        style={{ fontFamily: FontFamily.body, fontSize: FontSize.lg, color: colors.text, lineHeight: Leading[26] }}
      >
        {words}
      </AnimatedText>
    </View>
  );
}
