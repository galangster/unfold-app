import React, { useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import MaskedView from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/lib/theme';
import { alpha } from '@/components/ui/utils/alpha';
import { HERO_GROUND } from '@/constants/today-surfaces';
import { Fixed } from '@/constants/colors';

const MASK_COLORS = ['transparent', Fixed.black, Fixed.black, 'transparent'] as const;
const GROUND_LOCATIONS = [0, HERO_GROUND.midStop, HERO_GROUND.endStop] as const;
const CENTERED_LOCATIONS = [0, HERO_GROUND.sideStop, 1 - HERO_GROUND.sideStop, 1] as const;

type Props = {
  children: React.ReactNode;
  active: boolean;
  style?: StyleProp<ViewStyle>;
  /** How far the ground reaches past its box. Pass 0 when the children already carry the page gutter. */
  bleedLeft?: number;
  /** For words in the middle of the page, the ground is firm in the middle and fades at both sides. */
  centered?: boolean;
};

const ACTIVE_STYLE: ViewStyle = { position: 'relative', alignSelf: 'stretch' };
const PASS_THROUGH_STYLE: ViewStyle = { display: 'contents' };

export function HeroGround({ children, active, style, bleedLeft = HERO_GROUND.bleedLeft, centered = false }: Props) {
  const { colors } = useTheme();
  const [boxHeight, setBoxHeight] = useState(0);
  const bg = colors.background;
  const groundColors = useMemo(() => {
    const firm = alpha(bg, HERO_GROUND.leftAlpha);
    const clear = alpha(bg, 0);
    return centered ? [clear, firm, firm, clear] as const : [firm, alpha(bg, HERO_GROUND.midAlpha), clear] as const;
  }, [bg, centered]);

  const totalHeight = boxHeight + HERO_GROUND.featherTop + HERO_GROUND.featherBottom;
  const topStop = totalHeight > 0 ? HERO_GROUND.featherTop / totalHeight : 0;
  const bottomStop = totalHeight > 0 ? 1 - HERO_GROUND.featherBottom / totalHeight : 1;

  const handleLayout = (event: LayoutChangeEvent) => {
    setBoxHeight(event.nativeEvent.layout.height);
  };

  // One View in both states. A Fragment here would remount the children when
  // the art turns on or off, and a reflection composer would lose newer text.
  return (
    <View style={active ? [ACTIVE_STYLE, style] : style ?? PASS_THROUGH_STYLE} onLayout={active ? handleLayout : undefined}>
      {active ? (
        <MaskedView
          pointerEvents="none"
          testID="hero-ground-layer"
          style={{
            position: 'absolute',
            top: -HERO_GROUND.featherTop,
            bottom: -HERO_GROUND.featherBottom,
            left: -bleedLeft,
            right: centered ? -bleedLeft : 0,
          }}
          maskElement={
            <LinearGradient
              pointerEvents="none"
              colors={MASK_COLORS}
              locations={[0, topStop, bottomStop, 1]}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          }
        >
          <LinearGradient
            pointerEvents="none"
            testID="hero-ground"
            colors={groundColors}
            locations={centered ? CENTERED_LOCATIONS : GROUND_LOCATIONS}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </MaskedView>
      ) : null}
      {children}
    </View>
  );
}
