/**
 * ComposerSendButton — the one round button at the end of the message field.
 *
 * It never changes place or size. Quiet while there is nothing to send, it
 * fills with gold as words appear, and turns into stop while a reply arrives.
 */
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { ArrowUpIcon, StopIcon } from '@/components/icons';
import { PressScale } from '@/components/ui/PressScale';
import { Move } from '@/constants/animations';
import { accentFillInk } from '@/constants/contrast';
import { Radius } from '@/constants/radius';
import { IconSize, IconWeight, PressOpacity, Size } from '@/constants/spacing';
import { COMPOSER_FACE } from '@/lib/companion-composer';
import { useTheme } from '@/lib/theme';

interface Props {
  canSend: boolean;
  isStreaming: boolean;
  onSend: () => void;
  onStop: () => void;
}

/** One look of the button, fading over the one below it. */
function Face({ shown, color, children }: { shown: boolean; color: string; children: React.ReactNode }) {
  const { reducedMotion } = useAccessibleAnimation();
  const opacity = useSharedValue(shown ? 1 : 0);
  useEffect(() => {
    const target = shown ? 1 : 0;
    opacity.value = reducedMotion ? target : withTiming(target, Move.arrive);
  }, [shown, opacity, reducedMotion]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[styles.face, styles.over, { backgroundColor: color }, style]}>{children}</Animated.View>;
}

export function ComposerSendButton({ canSend, isStreaming, onSend, onStop }: Props) {
  const { colors } = useTheme();
  const does = isStreaming
    ? { testID: 'companion-stop', accessibilityLabel: 'Stop generating', onPress: onStop, disabled: false }
    : { testID: 'companion-send', accessibilityLabel: 'Send message', onPress: onSend, disabled: !canSend };
  return (
    <PressScale
      {...does}
      activeOpacity={PressOpacity.default}
      accessibilityState={{ disabled: does.disabled }}
      accessibilityRole="button"
      style={styles.frame}
    >
      <View style={[styles.face, { backgroundColor: colors.buttonBackground }]}>
        <ArrowUpIcon size={IconSize.lg} color={colors.textMuted} weight={IconWeight.small} />
        <Face shown={canSend} color={colors.accent}>
          <ArrowUpIcon size={IconSize.lg} color={accentFillInk(colors.accent, colors.contrastText ?? colors.background)} weight={IconWeight.small} />
        </Face>
        {/* Neutral: stopping is not an error. */}
        <Face shown={isStreaming} color={colors.text}>
          <StopIcon size={IconSize.sm} color={colors.background} weight={IconWeight.on} />
        </Face>
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  frame: { width: Size.touch, height: Size.touch, alignItems: 'center', justifyContent: 'center' },
  face: { width: COMPOSER_FACE, height: COMPOSER_FACE, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center' },
  over: { position: 'absolute', top: 0, left: 0 },
});
