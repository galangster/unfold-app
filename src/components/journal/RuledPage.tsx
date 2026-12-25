import { useEffect, useId, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Breathing } from '@/components/light/Breathing';
import { LightPool } from '@/components/light/LightPool';
import { useLight } from '@/components/light/useLight';
import { Glowing, LightMove, LightStep } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Page, Stroke } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Tint } from '@/constants/tint';
import { useTheme } from '@/lib/theme';

/** One rule on the page, strongest where the writing starts. It is drawn like a line being ruled. */
function Rule({ order, top, width }: { order: number; top: number; width: number }) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const id = `rule-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const drawn = useSharedValue(reducedMotion ? 1 : 0);
  useEffect(() => {
    drawn.value = reducedMotion ? 1 : withDelay(order * LightStep.day, withTiming(1, LightMove.travel));
    return () => cancelAnimation(drawn);
  }, [drawn, order, reducedMotion]);
  const style = useAnimatedStyle(() => ({ opacity: drawn.value, transform: [{ scaleX: drawn.value }] }));
  return (
    <Animated.View style={[styles.rule, { top }, style]}>
      <Svg width={width} height={Stroke.line}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
            <Stop offset={0} stopColor={colors.accent} stopOpacity={Tint.bold} />
            <Stop offset={1} stopColor={colors.accent} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width={width} height={Stroke.line} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

/** The place the next word goes, breathing while it waits. */
function Caret({ height }: { height: number }) {
  const { colors } = useTheme();
  return (
    <Breathing from={0.15} grow={0} style={[styles.caret, { height: height * 0.72, bottom: height * 0.14, backgroundColor: colors.accent }]}>
      {null}
    </Breathing>
  );
}

/**
 * A page lying in lamplight. Rules are drawn across it, `line` apart, and light
 * rests where the writing goes. Its children sit on the rules. Without any, the
 * page is empty and a caret waits on its first line.
 */
export function RuledPage({ line, lines, contained = false, children }: {
  /** The gap between rules: the line height of the words on them. */
  line: number;
  /** How many rules an empty page shows. */
  lines: number;
  /**
   * Set when something stands still beside or above the page. The light then fades
   * out within its gutters and the lines over it, where it would be cut off otherwise.
   */
  contained?: boolean;
  children?: ReactNode;
}) {
  const { light, mode } = useLight();
  const [page, setPage] = useState({ width: 0, height: 0 });
  const count = children ? Math.round(page.height / line) : lines;
  const pool = contained ? page.width + Page.gutter * 2 : page.width * 1.7;
  const tall = contained
    ? (children ? page.height + line * 3 : line * 8)
    : children ? Math.max(page.height * 2.4, line * 8) : line * 10;
  return (
    <View
      pointerEvents="none"
      style={children ? null : { height: line * lines }}
      onLayout={({ nativeEvent: { layout } }) => setPage({ width: layout.width, height: layout.height })}
    >
      {page.width > 0 ? (
        <View style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Breathing from={0.7} style={[styles.pool, { left: (page.width - pool) / 2, top: (children ? page.height / 2 : line * 1.5) - tall / 2 }]}>
            <LightPool width={pool} height={tall} color={light} strength={Glowing.action[mode]} />
          </Breathing>
          {Array.from({ length: count }, (_, index) => (
            <Rule key={index} order={index} top={(index + 1) * line - Stroke.line} width={page.width} />
          ))}
          {children ? null : <View style={[styles.first, { height: line }]}><Caret height={line} /></View>}
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  pool: { position: 'absolute' },
  rule: { position: 'absolute', left: 0, transformOrigin: 'left' },
  first: { position: 'absolute', left: 0, right: 0, top: 0 },
  caret: { position: 'absolute', left: 0, width: Stroke.ring, borderRadius: Radius.full },
});
