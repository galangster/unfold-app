import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { useFlow } from '@/components/light/useFlow';
import { AppText as Text } from '@/components/ui/AppText';
import { Radius } from '@/constants/radius';
import { Measure, Spacing, Stroke } from '@/constants/spacing';
import { TextCap } from '@/constants/typography';
import { useTheme } from '@/lib/theme';
import { citedIn } from '../kit/cited';
import { Drawing, Glow, usePen } from '../kit/Drawing';
import { from, own, presetFor, quote } from '../kit/fit';
import { MethodFrame, StepSurface } from '../kit/MethodFrame';
import { StackPages, useFitted } from '../kit/Stack';
import { centered, useRoom } from '../kit/useRoom';
import { useSteps } from '../kit/useSteps';
import type { Face } from '../kit/Words';
import type { ShapedScreenProps } from '../ShapedScreen';

/** How much of the page the folded sheet has, with its meaning under it. */
const FOLDED = 0.72;
const PERSPECTIVE = 1800;
const MARK = Spacing['2.5'];

/**
 * Rhetorical analysis. The passage lies on one sheet, and the reader folds it
 * up in the middle. The last line comes to rest on the first, the one before it
 * on the second, and every line has found its partner.
 */
export function RhetoricalScreen({ experience, reference, ...screen }: ShapedScreenProps<'rhetorical_analysis'>) {
  const { still } = screen;
  const { pairs, point, translation } = experience;
  const { colors } = useTheme();
  const room = useRoom({ stacked: true });
  const pen = usePen(useFlow(still));
  const sheet = centered(room.all, Measure.dialog, Math.min(room.all.height, 620));
  const half = sheet.height / 2;
  const row = half / pairs.length;
  const grown = (sheet.height * FOLDED) / pairs.length;
  /** Tall enough for a line, and small enough that two of them stand in one folded row. */
  const line = Math.min(row, grown / 2) - Spacing['1'];
  const steps = useSteps({ count: 2, way: 'up', reach: half, still });
  const { at, step } = steps;
  const fold = useDerivedValue(() => Math.min(1, Math.max(0, at.value)));
  const spread = useDerivedValue(() => interpolate(fold.value, [0.72, 1], [0, 1], 'clamp'));
  const sizes = useFitted(useMemo(() => pairs.flatMap((pair) => [[quote(pair.first.text)], [quote(pair.last.text)]]), [pairs]), { width: sheet.width - Spacing['5'] * 2 - MARK - Spacing['3'], height: line });
  const face = presetFor('quote', sizes.quote, sizes.own);
  const cited = citedIn(reference, translation).verse(...pairs.flatMap((pair) => [pair.first.verse, pair.last.verse]).sort((a, b) => a - b));
  const pages = useMemo(() => [[], [own(point), from(cited)]], [cited, point]);

  const tall = useAnimatedStyle(() => ({ height: half + (sheet.height * FOLDED - half) * spread.value }), [half, sheet.height]);
  // The lower half comes up toward the reader. Past upright, the other side of it is what is seen.
  const front = useAnimatedStyle(() => ({ opacity: fold.value < 0.5 ? 1 : 0, transform: [{ perspective: PERSPECTIVE }, { rotateX: `${fold.value * 180}deg` }] }));
  const back = useAnimatedStyle(() => ({ opacity: fold.value < 0.5 ? 0 : 1, transform: [{ perspective: PERSPECTIVE }, { rotateX: `${fold.value * 180 - 180}deg` }] }));
  const thin = useAnimatedStyle(() => ({ opacity: interpolate(fold.value, [0.84, 1], [1, 0], 'clamp') }));
  const shade = useAnimatedStyle(() => ({ opacity: 0.4 * Math.sin(fold.value * Math.PI) }));
  const paper = { backgroundColor: colors.backgroundElevated, borderColor: colors.border };
  const place = (index: number) => ({ from: index * row + (row - line) / 2, height: line });

  return (
    <MethodFrame screen={screen} cue={steps.done ? 'Every line has a partner.' : 'Fold the page. Swipe up.'} says={step === 1 ? `${pairs.map((pair) => `${pair.first.text} ${pair.last.text}`).join(' ')} ${point}` : undefined} done={steps.done} onAgain={steps.again} testID="rhetorical-screen">
      <Drawing width={room.width} height={room.height}><Glow x={room.width / 2} y={sheet.y + half} r={sheet.height * 0.75} pen={pen} strength={pen.isDark ? 0.34 : 0.7} /></Drawing>
      <View pointerEvents="none" style={[styles.at, { left: sheet.x, top: sheet.y, width: sheet.width, height: sheet.height }]}>
        <Animated.View style={[styles.sheet, styles.upper, paper, tall]}>
          {pairs.map((pair, index) => <Line key={index} kind={index} text={pair.first.text} face={face} {...place(index)} to={index * grown + grown / 2 - line} spread={spread} />)}
        </Animated.View>
        <Animated.View style={[styles.sheet, styles.lower, paper, { top: half, height: half }, front]}>
          {[...pairs].reverse().map((pair, index) => <Line key={index} kind={pairs.length - 1 - index} text={pair.last.text} face={face} {...place(index)} to={place(index).from} spread={spread} />)}
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }, shade]} />
        </Animated.View>
        <Animated.View style={[styles.sheet, styles.over, { height: half }, back]}>
          <Animated.View style={[StyleSheet.absoluteFill, styles.back, paper, thin]} />
          {pairs.map((pair, index) => <Line key={index} kind={index} text={pair.last.text} face={face} {...place(index)} to={index * grown + grown / 2} spread={spread} />)}
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }, shade]} />
        </Animated.View>
      </View>
      <StackPages pages={pages} at={at} step={step} rect={{ x: sheet.x, y: sheet.y + sheet.height * FOLDED + Spacing['4'], width: sheet.width, height: sheet.height * (1 - FOLDED) - Spacing['4'] }} axis="y" rest="start" />
      <StepSurface steps={steps} label="The page" value={step === 1 ? point : pairs.map((pair) => pair.first.text).join(' ')} />
    </MethodFrame>
  );
}

/** A line and the small mark it shares with its partner. The marks differ in shape, so nobody needs to tell colors apart. */
function Line({ kind, text, face, from: start, to, height, spread }: { kind: number; text: string; face: Face; from: number; to: number; height: number; spread: SharedValue<number> }) {
  const { colors } = useTheme();
  const placed = useAnimatedStyle(() => ({ transform: [{ translateY: start + (to - start) * spread.value }] }), [start, to]);
  return (
    <Animated.View style={[styles.line, { height }, placed]}>
      <View style={[styles.mark, { borderColor: colors.accent, backgroundColor: kind === 1 ? 'transparent' : colors.accent }, kind === 2 ? styles.turned : null]} />
      <Text maxFontSizeMultiplier={TextCap.display} style={[face, styles.words, { color: colors.text }]}>{text}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  at: { position: 'absolute' },
  sheet: { position: 'absolute', left: 0, right: 0 },
  upper: { top: 0, borderWidth: Stroke.hair, borderBottomWidth: 0, borderTopLeftRadius: Radius.xs, borderTopRightRadius: Radius.xs },
  lower: { transformOrigin: 'top', borderWidth: Stroke.hair, borderBottomLeftRadius: Radius.xs, borderBottomRightRadius: Radius.xs },
  over: { top: 0, transformOrigin: 'bottom' },
  back: { borderWidth: Stroke.hair },
  line: { position: 'absolute', left: Spacing['5'], right: Spacing['5'], top: 0, flexDirection: 'row', alignItems: 'center', gap: Spacing['3'] },
  mark: { width: MARK, height: MARK, borderRadius: Radius.full, borderWidth: Stroke.strong },
  turned: { borderRadius: Radius.none, transform: [{ rotate: '45deg' }, { scale: 0.86 }] },
  words: { flex: 1 },
});
