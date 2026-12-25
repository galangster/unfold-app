import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { useFlow } from '@/components/light/useFlow';
import { AppText as Text } from '@/components/ui/AppText';
import { alpha } from '@/components/ui/utils';
import { Radius } from '@/constants/radius';
import { Measure, Size, Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { TextCap, Type } from '@/constants/typography';
import { placeOf, plain } from '@/lib/method-shapes';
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

const REACH = 210;
const PAD = Spacing['5'];
/** The seal, on an envelope tall enough for it. */
const SEAL = Size.touch;
const ROOM_FOR_SEAL = SEAL + Type.block.title.lg.lineHeight + Type.block.text.sm.lineHeight + Spacing['3'] * 4;

interface Piece { text: string; /** Which step these words are, or -1. */ step: number }
/** A fold's words, cut where a step's words begin and end. */
export const foldPieces = (text: string, steps: readonly { words: string; index: number }[]): Piece[] => {
  const line = plain(text);
  const cut: Piece[] = [];
  let next = 0;
  for (const { words, index } of steps) {
    const at = placeOf(plain(words), line, next);
    if (at < 0) continue;
    if (at > next) cut.push({ text: line.slice(next, at), step: -1 });
    next = at + plain(words).length;
    cut.push({ text: line.slice(at, next), step: index });
  }
  if (next < line.length) cut.push({ text: line.slice(next), step: -1 });
  return cut;
};

/**
 * Epistle study. A sealed letter. The reader pulls it open, one fold after
 * another, and then goes on down it, from one turn of the thought to the next.
 */
export function EpistleScreen({ experience, reference, ...screen }: ShapedScreenProps<'epistle_study'>) {
  const { still } = screen;
  const { sender, to, folds, steps: turns, translation } = experience;
  const { colors } = useTheme();
  const room = useRoom({ art: 0.76 });
  const pen = usePen(useFlow(still));
  // Shut, open, and then each turn of the thought.
  const steps = useSteps({ count: turns.length + 2, way: 'down', reach: REACH, still });
  const { at, step } = steps;
  const letter = centered(room.art, Measure.dialog, Math.min(room.art.height, 520));
  const tall = letter.height / folds.length;
  const open = useDerivedValue(() => Math.min(1, Math.max(0, at.value)));
  const sizes = useFitted(useMemo(() => folds.map((fold) => [quote(fold.text)]), [folds]), { width: letter.width - PAD * 2, height: tall - Spacing['3'] });
  const face = presetFor('quote', sizes.quote, sizes.own);
  const cut = useMemo(() => folds.map((fold, index) => foldPieces(fold.text, turns.flatMap((turn, k) => (turn.fold === index + 1 ? [{ words: turn.words, index: k }] : [])))), [folds, turns]);
  const seal = Math.min(1, Math.max(0.5, 1 - (ROOM_FOR_SEAL - tall) / SEAL));
  const here = step - 2;
  const pages = useMemo(() => [[], [from(citedIn(reference, translation).verse(...folds.map((fold) => fold.verse)))], ...turns.map((turn) => [own(turn.note)])], [folds, reference, translation, turns]);

  const settle = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - open.value) * tall }] }), [tall]);
  const flap = useAnimatedStyle(() => {
    const turn = interpolate(open.value, [0, 0.36], [0, 92], 'clamp');
    return { opacity: turn > 90 ? 0 : 1, transform: [{ perspective: Measure.page * 2 }, { rotateX: `${turn}deg` }] };
  });
  const cue = steps.done ? 'That is his whole thought, start to finish.' : step === 0 ? 'Swipe down to open the letter.' : step === 1 ? 'Now follow his thought. Tap for each step.' : ' ';
  const spoken = step === 0 ? `To ${to}, from ${sender}` : here < 0 ? folds.map((fold) => fold.text).join(' ') : `${plain(turns[here].words)} ${turns[here].note}`;

  return (
    <MethodFrame screen={screen} cue={cue} says={spoken} done={steps.done} onAgain={steps.again} testID="epistle-screen">
      <Drawing width={room.width} height={room.height}><Glow x={letter.x + letter.width / 2} y={letter.y + letter.height / 2} r={letter.height * 0.86} pen={pen} strength={pen.isDark ? 0.34 : 0.7} /></Drawing>
      <Animated.View pointerEvents="none" style={[styles.at, { left: letter.x, top: letter.y, width: letter.width, height: letter.height }, settle]}>
        {cut.map((parts, index) => <Fold key={index} index={index} of={folds.length} tall={tall} open={open} parts={parts} here={here} face={face} />)}
        <Animated.View style={[styles.at, styles.flap, { width: letter.width, height: tall, backgroundColor: colors.backgroundElevated, borderColor: alpha(colors.accent, Tint.ring) }, flap]}>
          <Text maxFontSizeMultiplier={TextCap.label} style={[Type.block.title.lg, styles.words, { color: colors.text }]}>{`To ${to}`}</Text>
          <View style={[styles.seal, { width: SEAL * seal, height: SEAL * seal, marginVertical: Spacing['3'] * seal, borderColor: colors.accent, backgroundColor: alpha(colors.accent, Tint.ring) }]}><View style={[styles.ring, { width: SEAL * seal * 0.62, height: SEAL * seal * 0.62, borderColor: colors.accent }]} /></View>
          <Text maxFontSizeMultiplier={TextCap.label} style={[Type.block.text.sm, styles.words, { color: colors.textMuted }]}>{`From ${sender}`}</Text>
        </Animated.View>
      </Animated.View>
      <StackPages pages={pages} at={at} step={step} rect={room.words} axis="y" rest={room.aside ? 'center' : 'start'} />
      <StepSurface steps={steps} label={`A letter from ${sender}`} value={spoken} />
    </MethodFrame>
  );
}

/** One fold. The second and third open like a fan, away from the reader and back, so they are only shorter while they turn. */
function Fold({ index, of, tall, open, parts, here, face }: { index: number; of: number; tall: number; open: SharedValue<number>; parts: readonly Piece[]; here: number; face: Face }) {
  const { colors } = useTheme();
  const turn = useDerivedValue(() => (index === 0 ? 1 : Math.sin((Math.PI / 2) * interpolate(open.value, [0.24, 1], [0, 1], 'clamp'))), [index]);
  const place = useAnimatedStyle(() => ({ opacity: turn.value > 0.01 ? 1 : 0, transform: [{ translateY: index === 0 ? 0 : tall + (index - 1) * tall * turn.value }, { scaleY: Math.max(0.001, turn.value) }] }), [index, tall]);
  const shade = useAnimatedStyle(() => ({ opacity: (1 - turn.value) * (index % 2 === 1 ? 0.6 : 0.3) }), [index]);
  return (
    <Animated.View style={[styles.at, styles.fold, { height: tall, backgroundColor: colors.backgroundElevated, borderColor: colors.border, borderTopWidth: index === 0 ? Stroke.hair : 0 }, index === 0 ? styles.first : index === of - 1 ? styles.last : null, place]}>
      <Text maxFontSizeMultiplier={TextCap.display} style={[face, { color: colors.text }]}>
        {parts.map((part, key) => {
          const lit = part.step >= 0 && part.step <= here;
          return <Text key={key} maxFontSizeMultiplier={TextCap.display} style={[face, { color: lit ? colors.accent : colors.text, backgroundColor: part.step === here && lit ? alpha(colors.accent, Tint.edge) : undefined }]}>{part.text}</Text>;
        })}
      </Text>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }, shade]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  at: { position: 'absolute' },
  fold: { left: 0, right: 0, top: 0, paddingHorizontal: PAD, justifyContent: 'center', transformOrigin: 'top', borderWidth: Stroke.hair },
  first: { borderTopLeftRadius: Radius.xs, borderTopRightRadius: Radius.xs },
  last: { borderBottomLeftRadius: Radius.xs, borderBottomRightRadius: Radius.xs },
  flap: { left: 0, top: 0, alignItems: 'center', justifyContent: 'center', transformOrigin: 'top', borderRadius: Radius.xs, borderWidth: Stroke.line },
  words: { textAlign: 'center' },
  seal: { borderRadius: Radius.full, borderWidth: Stroke.strong, alignItems: 'center', justifyContent: 'center' },
  ring: { borderRadius: Radius.full, borderWidth: Stroke.line },
});
