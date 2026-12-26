/**
 * CompanionShaper — the reader makes the companion theirs. It slides from one
 * shape into the next under the finger, and a row of shapes and a row of colors
 * do the same with a tap. Used in the first run, in Settings and in the chat.
 *
 * Nothing is saved until the reader touches something.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { ReduceMotion, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { alpha, PressScale } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { CompanionAvatar, type CompanionAvatarProps } from '@/components/companion/CompanionAvatar';
import { Move } from '@/constants/animations';
import { COMPANION_TONES } from '@/constants/palettes';
import { Radius } from '@/constants/radius';
import { Page, Size, Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useLowPowerMode } from '@/hooks/useLowPowerMode';
import type { CompanionForm } from '@/lib/companion-forms';
import { COMPANION_SHAPES, COMPANION_SHAPE_LABELS, COMPANION_TONE_LABELS, COMPANION_TONE_NAMES, useCompanionLook } from '@/lib/companion-look';
import { signalCompanion } from '@/lib/companion-signal';
import { Touch } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';
import { heldAt, restsAt } from './shape-slide';

const HERO = 128;
const FACE = 34;
const DOT = 26;
/** The row of shapes reaches this far past the sides of the page's content. */
const SPILL = Spacing['2'];
/** One row of shapes where each still has room for a finger, otherwise two. */
const ONE_ROW = COMPANION_SHAPES.length * Size.touch;

export function CompanionShaper({ size = HERO, inset = 0, active = true, expression }: {
  size?: number;
  /** How far it stands inside the page's gutter, so its rows are right before they are measured. */
  inset?: number;
  active?: boolean;
  expression?: CompanionAvatarProps['expression'];
}) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  // Then it takes each shape at once, with a fade, instead of flowing into it.
  const isStill = useLowPowerMode() === true || reducedMotion;
  const { shape, tone, setShape, setTone } = useCompanionLook();
  const { width: windowWidth } = useWindowDimensions();
  const [width, setWidth] = useState(windowWidth - (Page.gutter + inset) * 2);
  const chosen = COMPANION_SHAPES.indexOf(shape);
  // The shape it is nearest to while it is held, which is not saved yet.
  const [passing, setPassing] = useState<number | null>(null);
  const [letGo, setLetGo] = useState(0);
  const shown = passing ?? chosen;

  const between = useSharedValue<{ from: CompanionForm; to: CompanionForm; k: number } | null>(null);
  const nearest = useSharedValue(chosen);
  const seen = useSharedValue(1);

  // After the companion has heard its new shape, so it goes on from where the finger left it.
  useEffect(() => {
    if (letGo > 0) between.value = null;
  }, [between, letGo]);

  const fadeIn = useCallback(() => {
    if (!isStill) return;
    seen.value = 0;
    seen.value = withTiming(1, { ...Move.settle, reduceMotion: ReduceMotion.Never });
  }, [isStill, seen]);
  const pass = useCallback((index: number) => {
    Touch.select();
    fadeIn();
    setPassing(index);
  }, [fadeIn]);
  const rest = useCallback((index: number, isMeant: boolean) => {
    if (isMeant) setShape(COMPANION_SHAPES[index]);
    setPassing(null);
    setLetGo((count) => count + 1);
  }, [setShape]);

  const slide = useMemo(() => Gesture.Pan()
    .maxPointers(1)
    // Sideways only: up and down still scrolls the page.
    .activeOffsetX([-10, 10])
    .failOffsetY([-12, 12])
    .onStart(() => { nearest.value = chosen; })
    .onUpdate(({ translationX }) => {
      const at = heldAt(chosen, translationX, COMPANION_SHAPES.length);
      const from = Math.min(Math.floor(at), COMPANION_SHAPES.length - 2);
      between.value = { from: COMPANION_SHAPES[from], to: COMPANION_SHAPES[from + 1], k: at - from };
      const next = Math.round(at);
      if (next !== nearest.value) {
        nearest.value = next;
        runOnJS(pass)(next);
      }
    })
    .onFinalize(({ translationX, velocityX }, isDone) => {
      if (between.value === null) return;
      runOnJS(rest)(isDone ? restsAt(chosen, translationX, velocityX, COMPANION_SHAPES.length) : chosen, isDone);
    }), [between, chosen, nearest, pass, rest]);

  const choose = (change: () => void) => {
    Touch.select();
    fadeIn();
    change();
  };
  const fade = useAnimatedStyle(() => ({ opacity: seen.value }));

  const cell = { width: `${100 / (width + SPILL * 2 >= ONE_ROW ? COMPANION_SHAPES.length : COMPANION_SHAPES.length / 2)}%` } as const;
  const ring = (isChosen: boolean) => ({
    borderColor: isChosen ? colors.accent : 'transparent',
    backgroundColor: isChosen ? alpha(colors.accent, Tint.soft) : 'transparent',
  });

  return (
    <View style={styles.all} onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}>
      <GestureDetector gesture={slide}>
        {/* The buttons below say all of this to a screen reader. */}
        <View collapsable={false} style={styles.stage} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="companion-stage">
          <Animated.View style={fade}>
            <CompanionAvatar size={size} form={isStill ? COMPANION_SHAPES[shown] : shape} between={between} expression={expression} responds greets active={active} />
          </Animated.View>
          <Text style={[styles.name, { color: colors.text }]}>{COMPANION_SHAPE_LABELS[COMPANION_SHAPES[shown]]}</Text>
        </View>
      </GestureDetector>
      <View style={styles.shapes} accessibilityRole="radiogroup" accessibilityLabel="Companion shape">
        {COMPANION_SHAPES.map((name, index) => (
          <View key={name} style={[styles.cell, cell]}>
            <PressScale
              onPress={() => choose(() => setShape(name))}
              accessibilityRole="radio"
              accessibilityState={{ checked: index === shown }}
              accessibilityLabel={COMPANION_SHAPE_LABELS[name]}
              style={[styles.choice, ring(index === shown)]}
            >
              <CompanionAvatar size={FACE} form={name} animated={false} />
            </PressScale>
          </View>
        ))}
      </View>
      <View style={styles.tones} accessibilityRole="radiogroup" accessibilityLabel="Companion color">
        {COMPANION_TONE_NAMES.map((name) => (
          <PressScale
            key={name}
            onPress={() => choose(() => {
              setTone(name);
              signalCompanion({ reaction: 'spin' });
            })}
            accessibilityRole="radio"
            accessibilityState={{ checked: name === tone }}
            accessibilityLabel={COMPANION_TONE_LABELS[name]}
            style={[styles.choice, ring(name === tone)]}
          >
            <View style={[styles.dot, { backgroundColor: COMPANION_TONES[name].mid }]} />
          </PressScale>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { alignSelf: 'stretch', gap: Spacing['3'] },
  stage: { alignItems: 'center', gap: Spacing['2'], paddingTop: Spacing['4'] },
  name: { ...Typography.sheetTitle, textAlign: 'center' },
  shapes: { flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing['1'], marginHorizontal: -SPILL },
  cell: { alignItems: 'center' },
  choice: { width: '100%', maxWidth: Size.touch, height: Size.touch, borderRadius: Radius.full, borderWidth: Stroke.line, alignItems: 'center', justifyContent: 'center' },
  tones: { flexDirection: 'row', justifyContent: 'center', gap: Spacing['1'] },
  dot: { width: DOT, height: DOT, borderRadius: Radius.full },
});
