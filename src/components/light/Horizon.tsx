import { useId, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { FALLOFF, Glowing } from '@/constants/light';
import { Page, Stroke } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive } from '@/lib/arrive';
import { useTheme } from '@/lib/theme';
import { Breathing } from './Breathing';
import { useLight } from './useLight';

const HEIGHT = 124;
/** Where the line meets the edges, and how far it rises in the middle. */
const EDGE = 104;
const RISE = 30;
/** The light runs on to the edge of the page. */
const BLEED = Page.gutter;
const SUN = 9;
const MARK = 2.6;
/** A longer series shows its sun without a mark for every day. */
const MOST_MARKS = 14;

/**
 * The line a new day is about to come over. Every day of the series has a mark
 * along it: the ones that were read are lit, and light stands up from behind
 * today's. The words beside it say the same thing, so VoiceOver skips it.
 */
export function Horizon({ day, total }: {
  /** The day about to be read, from 1. */
  day: number;
  total: number;
}) {
  const { colors } = useTheme();
  const { light, mode } = useLight();
  const { entering } = useAccessibleAnimation();
  const [width, setWidth] = useState(0);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const place = (which: number) => {
    const along = which / (total + 1);
    return { x: width * along, y: EDGE - 4 * RISE * along * (1 - along) };
  };
  const sun = place(Math.min(Math.max(day, 1), total));
  const line = `M0 ${EDGE} Q${width / 2} ${EDGE - RISE * 2} ${width} ${EDGE}`;
  const reach = width * 0.56;

  return (
    <View
      testID="horizon"
      style={styles.sky}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {width > 0 ? (
        <Animated.View entering={entering(Arrive.soft())} style={StyleSheet.absoluteFill}>
          <Breathing style={styles.light} from={0.72} grow={0}>
            <Svg width={width + BLEED * 2} height={HEIGHT} viewBox={`${-BLEED} 0 ${width + BLEED * 2} ${HEIGHT}`}>
              <Defs>
                <ClipPath id={`sky-${id}`}>
                  <Path d={`M${-BLEED} ${EDGE} L${line.slice(1)} H${width + BLEED} V0 H${-BLEED} Z`} />
                </ClipPath>
                <RadialGradient id={`glow-${id}`} cx="50%" cy="50%" rx="50%" ry="50%">
                  {FALLOFF.map(([offset, share]) => (
                    <Stop key={offset} offset={offset} stopColor={light} stopOpacity={share * Glowing.sun[mode]} />
                  ))}
                </RadialGradient>
              </Defs>
              <G clipPath={`url(#sky-${id})`}>
                <Ellipse cx={sun.x} cy={sun.y} rx={reach} ry={EDGE - RISE} fill={`url(#glow-${id})`} />
                <Circle cx={sun.x} cy={sun.y + SUN * 0.3} r={SUN * 2.4} fill={`url(#glow-${id})`} />
              </G>
            </Svg>
          </Breathing>
          <Svg width={width} height={HEIGHT} style={StyleSheet.absoluteFill}>
            <Defs>
              <ClipPath id={`over-${id}`}>
                <Path d={`${line} V0 H0 Z`} />
              </ClipPath>
              <LinearGradient id={`line-${id}`} gradientUnits="userSpaceOnUse" x1={sun.x - reach} y1={0} x2={sun.x + reach} y2={0}>
                <Stop offset={0} stopColor={colors.accent} stopOpacity={0.12} />
                <Stop offset={0.5} stopColor={colors.accent} stopOpacity={1} />
                <Stop offset={1} stopColor={colors.accent} stopOpacity={0.12} />
              </LinearGradient>
            </Defs>
            <G clipPath={`url(#over-${id})`}>
              <Circle cx={sun.x} cy={sun.y + SUN * 0.3} r={SUN} fill={colors.accent} />
            </G>
            <Path d={line} stroke={`url(#line-${id})`} strokeWidth={Stroke.line} fill="none" />
            {total <= MOST_MARKS ? Array.from({ length: total }, (_, index) => index + 1).filter((which) => which !== day).map((which) => {
              const at = place(which);
              const read = which < day;
              return (
                <Circle
                  key={which}
                  cx={at.x}
                  cy={at.y}
                  r={MARK}
                  fill={read ? colors.accent : colors.background}
                  stroke={read ? colors.accent : colors.textSubtle}
                  strokeWidth={Stroke.line}
                />
              );
            }) : null}
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  light: { position: 'absolute', top: 0, left: -BLEED },
  sky: { alignSelf: 'stretch', height: HEIGHT },
});
