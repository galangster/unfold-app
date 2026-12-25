/**
 * EveningCelebration — "Night Sky"
 *
 * A peaceful, distinct alternative to CompletionCelebration for the
 * evening wind-down flow. Instead of energetic expanding circles and
 * upward-drifting motes, the day's light goes down, the stars come out and one
 * gentle line is left.
 *
 * ANIMATION STORYBOARD
 *
 *   0ms        dark overlay expands from center (Narrative.linger)
 *   0ms        the day's light sinks below the page (4200ms)
 *   200ms      stars come out from the top down, then twinkle; one gold star
 *              for each day kept (components/light/NightSky)
 *   2400ms     message text fades in (800ms)
 *   5200ms     one star falls, once
 */

import { useEffect } from 'react';
import {
  View,
  StyleSheet,
  useWindowDimensions,
  Modal,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Tracking } from '@/constants/fonts';
import { Type } from '@/constants/typography';
import { Spacing, PressOpacity } from '@/constants/spacing';
import { Ease, Narrative, beat, Move } from '@/constants/animations';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { NightSky } from '@/components/light/NightSky';
import { DarkColors } from '@/constants/colors';
import { Touch } from '@/lib/haptics';

// ─── Expanding dark circle ───────────────────────────────────────────────────
function DarkExpansion({ bgColor, width, height }: { bgColor: string; width: number; height: number }) {
  const scale = useSharedValue(0);
  const diagonal = Math.sqrt(width ** 2 + height ** 2);

  useEffect(() => {
    scale.value = withTiming(1, {
      duration: Narrative.linger,
      easing: Ease.drift,
    });
  }, [scale]);

  const style = useAnimatedStyle(() => ({
    position: 'absolute' as const,
    width: diagonal,
    height: diagonal,
    borderRadius: diagonal / 2,
    left: width / 2 - diagonal / 2,
    top: height / 2 - diagonal / 2,
    backgroundColor: bgColor,
    transform: [{ scale: scale.value }],
  }));

  return <Animated.View style={style} />;
}

// ─── Main component ──────────────────────────────────────────────────────────
interface EveningCelebrationProps {
  visible: boolean;
  onDismiss: () => void;
  /** Tonight's line, drawn by the caller (getEveningCelebrationMessage). */
  message: string;
  /** Days read in a row: each is one gold star. */
  kept?: number;
}

export function EveningCelebration({
  visible,
  onDismiss,
  message,
  kept,
}: EveningCelebrationProps) {
  const { reducedMotion } = useAccessibleAnimation();
  // Live window size: an open or closed folding display resizes the sky.
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  // Evening celebration is ALWAYS rendered with the dark night-sky aesthetic
  // regardless of the user's theme preference. A white "evening" screen with
  // grey stars looked wrong — night is night. These values are hardcoded so
  // the celebration stays thematically consistent for light-mode users too.
  const overlayBg = DarkColors.background;
  const starColor = DarkColors.text;
  const messageColor = DarkColors.text;

  // The sky fills the window. The words stay out of a side strip.
  const { left, right } = useSafeAreaInsets();
  const sideInsets = { left, right };

  // Text animation values
  const overlayOpacity = useSharedValue(0);
  const textOpacity = useSharedValue(0);
  const textTranslateY = useSharedValue(10);

  useEffect(() => {
    if (visible) {
      Touch.soft();

      if (reducedMotion) {
        overlayOpacity.value = 1;
        textOpacity.value = 1;
        textTranslateY.value = 0;
        return;
      }

      // Overlay appears
      overlayOpacity.value = withTiming(1, {
        duration: Narrative.settle,
        easing: Ease.drift,
      });

      // Message text fades in after stars have populated
      textOpacity.value = withDelay(
        beat(12),
        withTiming(1, { duration: Narrative.linger, easing: Ease.drift })
      );
      textTranslateY.value = withDelay(
        beat(12),
        withTiming(0, { duration: Narrative.linger, easing: Ease.drift })
      );

    } else {
      overlayOpacity.value = withTiming(0, Move.settle);
      textOpacity.value = 0;
      textTranslateY.value = 10;
    }
  }, [visible, overlayOpacity, textOpacity, textTranslateY, reducedMotion]);

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  const textStyle = useAnimatedStyle(() => ({
    opacity: textOpacity.value,
    transform: [{ translateY: textTranslateY.value }],
  }));

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent>
      <PressFade surface accessibilityRole="button" activeOpacity={PressOpacity.none} style={StyleSheet.absoluteFill} onPress={onDismiss}>
        <Animated.View style={[StyleSheet.absoluteFill, overlayStyle]}>

          {/* Expanding dark circle fills the screen */}
          {!reducedMotion && <DarkExpansion bgColor={overlayBg} width={windowWidth} height={windowHeight} />}
          {reducedMotion && (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: overlayBg }]} />
          )}

          <NightSky kept={kept} color={starColor} light={DarkColors.accent} />

          {/* Single message line — centered */}
          <View style={[styles.textContainer, sideInsets]}>
            <Animated.View style={textStyle}>
              <Text style={[styles.messageText, { color: messageColor }]}>
                {message}
              </Text>
            </Animated.View>
          </View>

        </Animated.View>
      </PressFade>
    </Modal>
  );
}

const styles = StyleSheet.create({
  textContainer: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing['12'],
  },
  messageText: {
    ...Type.block.medium['2xl'],
    textAlign: 'center',
    letterSpacing: Tracking.tight,
  },
});
