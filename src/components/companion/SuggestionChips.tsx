/**
 * SuggestionChips — horizontal scrollable follow-up prompts.
 * 2-3 chips that auto-send when tapped.
 *
 * ANIMATION STORYBOARD — Chip Interactions
 *
 *   0ms   staggered entrance: fade + slide up (250ms, 60ms stagger)
 *   tap   pressed chip: scale 0.97 (spring, critically-damped)
 *   release: scale 1.0 (spring)
 *   unmount: all chips fade out (150ms)
 */
import { useEffect } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Animated, {
  FadeOut,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  useReducedMotion,
} from 'react-native-reanimated';
import MaskedView from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/lib/theme';
import { alpha } from '@/components/ui';
import { Radius } from '@/constants/radius';
import { FontFamily, FontSize } from '@/constants/fonts';
import { Spacing, PressOpacity } from '@/constants/spacing';
import { Duration, Ease, PRESS_SCALE } from '@/constants/animations';
import { smartQuotes } from '@/lib/smart-quotes';
import { SUGGESTION_CHIP_TEXT_LINE_HEIGHT } from '@/lib/companion-status-slot';
import { COMPANION_TEXT_INDENT } from './CompanionMessageContent';
import { Fixed } from '@/constants/colors';

const CHIP_HIT_SLOP = { top: Spacing['1'], bottom: Spacing['1'] };

const EASE_OUT = Ease.out;

// Edge-fade bands as a fraction of the row width. Leading kept tight so the
// companion-text alignment stays crisp; trailing carries the bezel softening.
const CHIP_LEADING_FADE = 0.02;
const CHIP_TRAILING_FADE = 0.09;

interface Props {
  suggestions: string[];
  onSelect: (text: string) => void;
  visible: boolean;
}

function AnimatedChip({
  text,
  onPress,
  delay,
  accentColor,
  colors,
}: {
  text: string;
  onPress: () => void;
  delay: number;
  accentColor: string;
  colors: any;
}) {
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(reducedMotion ? 1 : 0);
  const translateY = useSharedValue(reducedMotion ? 0 : 16);
  const scale = useSharedValue(1);

  useEffect(() => {
    if (reducedMotion) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    opacity.value = withDelay(delay, withTiming(1, { duration: Duration.normal, easing: EASE_OUT }));
    translateY.value = withDelay(delay, withTiming(0, { duration: Duration.normal, easing: EASE_OUT }));
  }, [delay, opacity, translateY, reducedMotion]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
  }));

  return (
    <Animated.View style={style} exiting={reducedMotion ? undefined : FadeOut.duration(Duration.fast)}>
      <TouchableOpacity
        activeOpacity={PressOpacity.default}
        accessibilityRole="button"
        accessibilityLabel={smartQuotes(text)}
        accessibilityHint="Sends this to your companion"
        // The chip stays its own height so the reserved row does not move, but
        // the tap area reaches the 44-point minimum.
        hitSlop={CHIP_HIT_SLOP}
        onPressIn={() => {
          scale.value = reducedMotion ? 1 : withTiming(PRESS_SCALE, { duration: Duration.instant, easing: Ease.out });
        }}
        onPressOut={() => {
          scale.value = withTiming(1, { duration: Duration.fast, easing: Ease.out });
        }}
        onPress={() => {
          Haptics.selectionAsync();
          onPress();
        }}
        style={{
          backgroundColor: colors.inputBackground,
          borderWidth: 1,
          borderColor: alpha(accentColor, 0.20),
          borderRadius: Radius.xl,
          paddingHorizontal: Spacing['3.5'],
          paddingVertical: Spacing['2'],
        }}
      >
        <Text
          style={{
            fontFamily: FontFamily.body,
            fontSize: FontSize.sm,
            // Explicit so chip height stays in lockstep with the reserved
            // status slot (WR-17) — see companion-status-slot.ts.
            lineHeight: SUGGESTION_CHIP_TEXT_LINE_HEIGHT,
            color: colors.text,
          }}
          numberOfLines={1}
        >
          {smartQuotes(text)}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

export function SuggestionChips({ suggestions, onSelect, visible }: Props) {
  const { colors } = useTheme();

  if (!visible || suggestions.length === 0) return null;

  return (
    <View style={{ paddingVertical: Spacing['2'] }}>
      {/* Horizontal edge fade — chips soften at the screen bezel instead of
          hard-clipping mid-pill. The mask only touches alpha, so it reads
          identically on dark and light. The leading band is kept narrow so the
          companion-text alignment is preserved; the trailing band carries
          the bezel fade. */}
      <MaskedView
        style={{ flexGrow: 0 }}
        maskElement={
          <LinearGradient
            style={{ flex: 1 }}
            colors={['transparent', Fixed.black, Fixed.black, 'transparent']}
            locations={[0, CHIP_LEADING_FADE, 1 - CHIP_TRAILING_FADE, 1]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
          />
        }
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            paddingLeft: COMPANION_TEXT_INDENT, // aligned with companion text
            paddingRight: Spacing['6'],
            gap: Spacing['2'],
          }}
          style={{ flexGrow: 0 }}
        >
          {suggestions.map((text, i) => (
            <AnimatedChip
              key={text}
              text={text}
              onPress={() => onSelect(text)}
              delay={i * 60}
              accentColor={colors.accent}
              colors={colors}
            />
          ))}
        </ScrollView>
      </MaskedView>
    </View>
  );
}
