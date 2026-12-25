/**
 * Unfold Design System — Tip
 * A few words that point at one thing on the page, alone or as one step of a
 * short tour. The card and its pointer are a single outline.
 *
 * The caller measures what it points at and places the tip; `tipPointer` keeps
 * the pointer off the rounded corners.
 */

import React from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { Tracking } from '@/constants/fonts';
import { Corner, Radius } from '@/constants/radius';
import { elevated } from '@/constants/shadows';
import { Reach, Spacing, Stroke } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive, Leave } from '@/lib/arrive';
import { buildBubblePath } from '@/lib/bubble-path';
import { useTheme } from '@/lib/theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';

const POINTER = { width: 28, height: 12 } as const;

/** Where the pointer may stand along the edge, as near to `at` as the corners allow. */
export function tipPointer(at: number, width: number): number {
  const clear = Corner.card + POINTER.width / 2 + Stroke.ring;
  return Math.max(clear, Math.min(at, width - clear));
}

interface TipProps {
  title: string;
  message: string;
  left: number;
  top: number;
  width: number;
  /** As last measured with `onLayout`: the outline is drawn to it. */
  height: number;
  pointer: { edge: 'top' | 'bottom'; at: number };
  /** Its place in a tour, from 0. Leave it out for a tip on its own. */
  step?: { index: number; count: number };
  onNext: () => void;
  /** Leaves the tour. Shown until its last step. */
  onSkip?: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
  /** Wait before it appears (ms). */
  delay?: number;
  testID?: string;
}

export function Tip({ title, message, left, top, width, height, pointer, step, onNext, onSkip, onLayout, delay = 0, testID }: TipProps) {
  const { colors, isDark } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const last = !step || step.index === step.count - 1;
  const drawnHeight = height + POINTER.height + Stroke.line;
  const outline = buildBubblePath({
    width,
    height,
    radius: Corner.card,
    tail: { edge: pointer.edge, centerX: tipPointer(pointer.at, width), ...POINTER },
    strokeWidth: Stroke.line,
  });

  return (
    <Animated.View
      testID={testID}
      entering={reducedMotion ? undefined : Arrive.soft(delay)}
      exiting={reducedMotion ? undefined : Leave.quick()}
      onLayout={onLayout}
      pointerEvents="box-none"
      // The drawn outline is the dark edge; a border here would be square.
      style={[styles.card, !isDark && elevated('lg', false), { left, top, width }]}
    >
      <Svg
        pointerEvents="none"
        width={width}
        height={drawnHeight}
        viewBox={`0 0 ${width} ${drawnHeight}`}
        style={[styles.outline, { top: pointer.edge === 'top' ? -POINTER.height : 0 }]}
      >
        <Path d={outline} fill={colors.backgroundElevated} stroke={colors.border} strokeWidth={Stroke.line} strokeLinejoin="round" strokeLinecap="round" />
      </Svg>
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.message, { color: colors.textMuted }]}>{message}</Text>
      <View style={styles.foot}>
        <View style={styles.dots}>
          {step
            ? Array.from({ length: step.count }, (_, index) => (
              <View key={index} style={[styles.dot, index === step.index && styles.dotHere, { backgroundColor: index === step.index ? colors.accent : colors.buttonBackgroundPressed }]} />
            ))
            : null}
        </View>
        <View style={styles.actions}>
          {!last && onSkip ? (
            <Button variant="ghost" quiet size="sm" haptic={false} label="Skip" onPress={onSkip} hitSlop={{ top: Reach.close, bottom: Reach.close, left: Reach.close }} />
          ) : null}
          <Button size="sm" haptic={false} label={last ? 'Got it' : 'Next'} onPress={onNext} hitSlop={Reach.close} />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    overflow: 'visible',
    paddingHorizontal: Spacing[5],
    paddingTop: Spacing[4],
    paddingBottom: Spacing['3.5'],
  },
  outline: { position: 'absolute', left: 0, overflow: 'visible' },
  title: { ...Type.block.strong.subhead, letterSpacing: Tracking.snug, marginBottom: Spacing[1] },
  message: { ...Type.block.text.footnote, marginBottom: Spacing['3.5'] },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dots: { flexDirection: 'row', alignItems: 'center', gap: Spacing['1.5'] },
  dot: { width: 5, height: 5, borderRadius: Radius.full },
  dotHere: { width: 14 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: Spacing[1] },
});
