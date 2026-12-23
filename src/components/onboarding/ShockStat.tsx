import { AnimatedText } from '@/components/ui/AnimatedText';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  FadeIn,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  Easing,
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
    opacity.value = withDelay(delay, withTiming(1, { duration: Duration.slow, easing: Easing.out(Easing.cubic) }));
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
      // (~1.4em), so 1.05 clipped the tops of "93%" / "11%". 1.25 matches the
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
    }, 800); // after 93% lands
    const timer2 = setTimeout(() => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      onReady?.();
    }, 4800); // after 11% + description lands (slower animations)
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, []);

  // Sequence:
  // t=0      Screen fades in (340ms)
  // t=200    93% typewriter starts (3 chars + % = ~400ms)
  // t=900    "of Christians..." fades in
  // t=3000   11% typewriter starts (+1s extra pause after first stat)
  // t=3600   "read the Bible daily." fades in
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
        {/* 93% — top-left, desire. The number types in one character at a
            time, so each stat carries its whole sentence for VoiceOver. */}
        <View accessible accessibilityLabel="93% of Christians want a deeper relationship with God.">
          <TypewriterNumber
            text="93%"
            startDelay={200}
            fontSize={72}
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
            of Christians want a deeper{'\n'}relationship with God.
          </AnimatedText>
        </View>

        {/* 11% — bottom-right, reality (extra 1s pause after first stat) */}
        <View accessible accessibilityLabel="11% read the Bible daily." style={{ alignItems: 'flex-end' }}>
          <TypewriterNumber
            text="11%"
            startDelay={3000}
            fontSize={72}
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
            read the Bible daily.
          </AnimatedText>
        </View>
      </View>
    </Animated.View>
  );
}
