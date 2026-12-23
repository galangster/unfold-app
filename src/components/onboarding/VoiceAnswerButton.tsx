import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { MicrophoneIcon } from '@/components/icons';
import { alpha } from '@/components/ui';
import { PressScale } from '@/components/ui/PressScale';
import type { ColorTheme } from '@/constants/colors';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Corner, Radius } from '@/constants/radius';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Ease, Narrative, beat } from '@/constants/animations';
import { PressOpacity, IconSize, Spacing, IconWeight, Size, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';

export function VoiceAnswerButton({ colors, onPress, label = 'Record your answer' }: { colors: ColorTheme; onPress: () => void; label?: string }) {
  const { reducedMotion } = useAccessibleAnimation();
  const shine = useSharedValue(0);
  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(shine);
      shine.value = 0;
      return;
    }
    // Two quiet sweeps draw attention to this optional input, then leave the reader alone.
    shine.value = withDelay(beat(3), withSequence(
      withTiming(1, { duration: Narrative.sweep, easing: Easing.linear }),
      withDelay(beat(21), withTiming(0, { duration: 0, easing: Ease.out })),
      withTiming(1, { duration: Narrative.sweep, easing: Easing.linear }),
    ));
    return () => cancelAnimation(shine);
  }, [reducedMotion, shine]);
  const shineStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -25 + shine.value * 100 }, { rotate: '-18deg' }],
  }));
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Record a short answer, then review the text before using it."
      activeOpacity={PressOpacity.default}
      onPress={() => { cancelAnimation(shine); shine.value = 1; onPress(); }}
      style={[styles.button, { borderColor: alpha(colors.accent, Tint.ring), backgroundColor: alpha(colors.accent, Tint.faint) }]}
    >
      <View style={[styles.microphone, { backgroundColor: alpha(colors.accent, Tint.wash) }]}>
        <MicrophoneIcon size={IconSize['2xl']} color={colors.accent} weight={IconWeight.firm} />
        {!reducedMotion && (
          <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.shine, shineStyle]}>
            <LinearGradient colors={['transparent', alpha(colors.accent, Tint.heavy), 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
        )}
      </View>
      <View style={styles.copy}>
        <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
        <Text style={[styles.hint, { color: colors.textMuted }]}>Up to 2 minutes. Your words, at your pace.</Text>
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', gap: Spacing[3], minHeight: 68, padding: Spacing[3], borderWidth: Stroke.line, borderRadius: Corner.button, borderCurve: 'continuous', marginTop: Spacing[3] },
  microphone: { width: Size.touch, height: Size.touch, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  shine: { position: 'absolute', width: 16, top: -8, bottom: -8, left: 0 },
  copy: { flex: 1, gap: Spacing[1] },
  label: { fontFamily: FontFamily.uiSemiBold, fontSize: FontSize.subhead },
  hint: { fontFamily: FontFamily.ui, fontSize: FontSize.xs, lineHeight: Leading[18] },
});
