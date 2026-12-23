import { AnimatedText } from '@/components/ui/AnimatedText';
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
    }, 800); // after 62% lands
    const timer2 = setTimeout(() => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      onReady?.();
    }, 4800); // after 31% + description lands (slower animations)
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, []);

  // Sequence:
  // t=0      Screen fades in (340ms)
  // t=200    62% typewriter starts (3 chars + % = ~400ms)
  // t=900    "of churchgoers..." fades in
  // t=3000   31% typewriter starts (+1s extra pause after first stat)
  // t=3600   "read it every day." and the source fades in
  // t=4800   haptic + onReady

  return (
    <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.slow).easing(Ease.out)} style={{ flexGrow: 1 }}>
      <View
        style={{
          flexGrow: 1,
          justifyContent: 'space-between',
          paddingHorizontal: Spacing['6'],
          paddingTop: Spacing['8'],
          paddingBottom: Spacing['4'],
          gap: Spacing['8'],
        }}
      >
        {/* 62% — top-left, desire. The number types in one character at a
            time, so each stat carries its whole sentence for VoiceOver. */}
        <View accessible accessibilityLabel="62% of churchgoers miss their time with God after a few days without the Bible.">
          <TypewriterNumber
            text="62%"
            startDelay={200}
            fontSize={FontSize['6xl']}
            colors={colors}
          />
          <AnimatedText
            entering={reducedMotion ? undefined : FadeIn.delay(beat(5)).duration(Duration.slow).easing(Ease.out)}
            style={{
              fontFamily: FontFamily.body,
              fontSize: FontSize.base,
              color: colors.textMuted,
              lineHeight: Leading[24],
              marginTop: Spacing['2'],
              maxWidth: 260,
            }}
          >
            of churchgoers miss their time with God after a few days without the Bible.
          </AnimatedText>
        </View>

        {/* 31% — bottom-right, reality (extra 1s pause after first stat) */}
        <View accessible accessibilityLabel="31% read it every day. U.S. Protestant churchgoers, Lifeway Research, 2025." style={{ alignItems: 'flex-end' }}>
          <TypewriterNumber
            text="31%"
            startDelay={3000}
            fontSize={FontSize['6xl']}
            colors={colors}
          />
          <AnimatedText
            entering={reducedMotion ? undefined : FadeIn.delay(beat(18)).duration(Duration.slow).easing(Ease.out)}
            style={{
              fontFamily: FontFamily.body,
              fontSize: FontSize.base,
              color: colors.textMuted,
              lineHeight: Leading[24],
              marginTop: Spacing['2'],
              textAlign: 'right',
              maxWidth: 260,
            }}
          >
            read it every day.
          </AnimatedText>
          <AnimatedText
            entering={reducedMotion ? undefined : FadeIn.delay(beat(18)).duration(Duration.slow).easing(Ease.out)}
            style={{
              fontFamily: FontFamily.body,
              fontSize: FontSize.sm,
              color: colors.textMuted,
              lineHeight: Leading[22],
              marginTop: Spacing['4'],
              textAlign: 'right',
              maxWidth: 260,
            }}
          >
            U.S. Protestant churchgoers, Lifeway Research, 2025
          </AnimatedText>
        </View>
      </View>
    </Animated.View>
  );
}
