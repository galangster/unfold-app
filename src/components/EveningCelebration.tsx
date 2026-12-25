/**
 * The end of the evening wind-down. The page goes dark, the day's light goes
 * down, the stars come out and begin to turn (components/light/NightSky), and
 * one gentle line is left. It is night whatever the theme.
 */

import { useEffect, useState } from 'react';
import {
  View,
  StyleSheet,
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

/** Where its one line is expected, as shares of the height. */
const LINE = { from: 0.4, to: 0.6 };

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
  // The sky fills the window. The words stay out of a side strip.
  const { left, right } = useSafeAreaInsets();
  const sideInsets = { left, right };

  const [stand, setStand] = useState<{ top: number; bottom: number } | null>(null);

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

      // The words come while the stars do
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
        <Animated.View style={[StyleSheet.absoluteFill, styles.night, overlayStyle]}>

          <NightSky kept={kept} always words={LINE} stand={stand} />

          {/* Single message line — centered */}
          <View style={[styles.textContainer, sideInsets]}>
            <Animated.View style={textStyle} onLayout={({ nativeEvent: { layout } }) => setStand({ top: layout.y, bottom: layout.y + layout.height })}>
              <Text style={[styles.messageText, { color: DarkColors.text }]}>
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
  night: { backgroundColor: DarkColors.background },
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
