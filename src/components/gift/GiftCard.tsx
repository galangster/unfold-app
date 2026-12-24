import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { LightPass } from '@/components/light/LightPass';
import { LightPool } from '@/components/light/LightPool';
import { SunMark } from '@/components/light/SunMark';
import { AppText as Text } from '@/components/ui/AppText';
import { alpha } from '@/components/ui/utils/alpha';
import { DarkColors } from '@/constants/colors';
import { FontFamily, FontSize, Leading, Tracking } from '@/constants/fonts';
import { Glowing, LightMove, Sheen } from '@/constants/light';
import { Corner } from '@/constants/radius';
import { IconSize, Size, Spacing, Stroke } from '@/constants/spacing';
import { Tint, Veil } from '@/constants/tint';

/** The card is one object in both themes, as a printed card would be. */
const INK = DarkColors;
const POOL = { width: 640, height: 300 };
/** A card that is waiting is already warm; a lit one is at full light. */
const WAITING = 0.45;

interface GiftCardProps {
  title?: string;
  /** Printed under the title: the code, or how long the gift runs. */
  line?: string;
  /** `line` is a code to be copied by hand, so it is spaced and can be selected. */
  code?: boolean;
  /** The gift is ready to give, or has been claimed. Its sun comes up. */
  lit: boolean;
}

/** The gift itself: a card with a year of Premium on it. */
export function GiftCard({ title = 'A year of Premium', line, code = false, lit }: GiftCardProps) {
  const reducedMotion = useReducedMotion();
  const strength = useSharedValue(lit ? 1 : WAITING);

  useEffect(() => {
    const to = lit ? 1 : WAITING;
    strength.value = reducedMotion ? to : withTiming(to, LightMove.rise);
  }, [lit, reducedMotion, strength]);

  const light = useAnimatedStyle(() => ({ opacity: strength.value }));

  return (
    <View testID="gift-card" style={styles.card}>
      <Animated.View pointerEvents="none" style={[styles.light, light]}>
        <LightPool width={POOL.width} height={POOL.height} color={INK.accent} strength={Glowing.sun.dark} />
      </Animated.View>
      <LightPass playKey={lit ? line ?? 'lit' : 'waiting'} color={INK.accent} radius={Corner.cardLead} strength={Sheen.pass.dark} />
      <View style={styles.top}>
        <Text maxFontSizeMultiplier={1.4} style={styles.mark}>Unfold</Text>
        <SunMark size={IconSize['4xl']} color={INK.accent} light={INK.accent} lit={lit} appear />
      </View>
      <View style={styles.words}>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        {line ? (
          <Text selectable={code} style={[styles.line, code && styles.code]}>{line}</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    // It keeps a card's shape until large text needs more room.
    minHeight: 208,
    justifyContent: 'space-between',
    gap: Spacing['6'],
    padding: Spacing['5'],
    borderRadius: Corner.cardLead,
    borderWidth: Stroke.line,
    borderColor: alpha(INK.accent, Tint.edge),
    backgroundColor: INK.backgroundElevated,
    overflow: 'hidden',
  },
  // The light comes over the lower edge, like a morning about to start.
  light: { position: 'absolute', bottom: -POOL.height / 2, left: '50%', marginLeft: -POOL.width / 2 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: Size.small },
  mark: { fontFamily: FontFamily.display, fontSize: FontSize.xl, lineHeight: Leading['28'], color: alpha(INK.text, Veil.strong) },
  words: { gap: Spacing['1'] },
  title: { fontFamily: FontFamily.display, fontSize: FontSize.headline, lineHeight: Leading['36'], color: INK.text },
  line: { fontFamily: FontFamily.ui, fontSize: FontSize.sm, lineHeight: Leading['22'], color: alpha(INK.text, Veil.strong) },
  code: { fontFamily: FontFamily.uiMedium, fontSize: FontSize.body, lineHeight: Leading['22'], letterSpacing: Tracking.label, color: INK.text },
});
