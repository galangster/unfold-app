import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Group, Skia, vec } from '@shopify/react-native-skia';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useFlow } from '@/components/light/useFlow';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { alpha } from '@/components/ui/utils';
import { LightMove } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Gap, Measure, PressOpacity, Size, Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { TextCap, Type } from '@/constants/typography';
import { Touch } from '@/lib/haptics';
import { isWord, pieces } from '@/lib/method-shapes';
import { useTheme } from '@/lib/theme';
import { citedIn } from '../kit/cited';
import { Cut, Drawing, Strand, inPlace, usePen, type Pen } from '../kit/Drawing';
import { from, own, presetFor, quote } from '../kit/fit';
import { MethodFrame } from '../kit/MethodFrame';
import { Stack, useFitted } from '../kit/Stack';
import { useRoom } from '../kit/useRoom';
import { SPACE } from '../kit/Words';
import type { ShapedScreenProps } from '../ShapedScreen';

const PARTS = ['See', 'Ask', 'Do'] as const;
/** The margin the vine grows in. */
const VINE = Spacing['10'];
const TABS = Size.touch;
const CLEAR = Spacing['4'];

/**
 * Inductive study. One word keeps coming back in the passage. The reader finds
 * each of them, and a vine beside the lines puts out a leaf every time. Then
 * the three old questions: what is there, why is it there, what to do.
 */
export function InductiveScreen({ experience, reference, ...screen }: ShapedScreenProps<'inductive_oia'>) {
  const { still } = screen;
  const { word, lines, see, ask, act, translation } = experience;
  const { colors } = useTheme();
  const room = useRoom({ art: 0.66, tight: 0.75 });
  const pen = usePen(useFlow(still));
  const [found, setFound] = useState<readonly string[]>([]);
  const [part, setPart] = useState(-1);
  const grown = useSharedValue(0);

  const split = useMemo(() => lines.map((line, row) => pieces(line.text).map((text, index) => ({ text, id: `${row}-${index}`, back: isWord(text, word) }))), [lines, word]);
  const hidden = useMemo(() => split.flat().filter((piece) => piece.back).map((piece) => piece.id), [split]);
  const all = found.length === hidden.length;

  const page = { x: room.art.x + Math.max(0, (room.art.width - Measure.page) / 2), width: Math.min(room.art.width, Measure.page) };
  const text = { x: page.x + VINE, y: room.art.y, width: page.width - VINE, height: room.art.height - Spacing['3'] };
  const gap = room.short ? Gap.inside : Gap.inside * 2;
  const box = { width: text.width, height: text.height - gap * (lines.length - 1) };
  const sizes = useFitted(useMemo(() => [lines.map((line) => quote(line.text))], [lines]), box);
  const face = presetFor('quote', sizes.quote, sizes.own);

  const grow = (to: number) => { grown.value = still ? to : withTiming(to, LightMove.travel); };
  const find = (id?: string) => {
    const next = id && !found.includes(id) ? id : hidden.find((held) => !found.includes(held));
    if (!next) return;
    const now = [...found, next];
    setFound(now);
    grow(now.length);
    if (now.length === hidden.length) {
      Touch.lit();
      setPart(0);
    } else Touch.notch(now.length / hidden.length);
  };
  const open = (index: number) => {
    Touch.select();
    setPart(index);
  };
  const onPage = () => {
    if (!all) find();
    else if (part < PARTS.length - 1) open(part + 1);
  };
  const again = () => {
    setFound([]);
    setPart(-1);
    grow(0);
  };
  const cited = citedIn(reference, translation).verse(...lines.map((line) => line.verse));
  const says = [see, ask, act];
  const done = part === PARTS.length - 1;
  const cue = done ? 'See it, ask why, then do one thing.' : all ? 'You found every one. Tap to go on.' : found.length > 0 ? `${found.length} of ${hidden.length}. Keep going.` : 'One word keeps coming back. Tap it.';
  // Beside the text the questions stand halfway down, not up in the corner.
  const tabs = room.words.y + (room.aside ? room.words.height * 0.34 : 0);
  const answer = { ...room.words, y: tabs + TABS + CLEAR, height: room.words.y + room.words.height - tabs - TABS - CLEAR };

  return (
    <MethodFrame screen={screen} cue={cue} says={part >= 0 ? `${says[part]} ${cue}` : cue} done={done} onAgain={again} testID="inductive-screen">
      <Drawing width={room.width} height={room.height}>
        <Vine x={page.x + VINE * 0.36} top={text.y} height={text.height} leaves={hidden.length} grown={grown} pen={pen} />
      </Drawing>
      <PressFade activeOpacity={PressOpacity.none} accessible={!done} accessibilityRole="button" accessibilityLabel={all ? 'Go on' : `Find the next “${word}”`} onPress={onPage} style={StyleSheet.absoluteFill} testID="inductive-next" />
      <View pointerEvents="box-none" style={[styles.lines, { left: text.x, top: text.y, width: text.width, height: text.height, gap }]}>
        {split.map((line, row) => (
          <View key={row} pointerEvents="box-none" accessible accessibilityLabel={lines[row].text} style={styles.line}>
            {line.map((piece) => (
              piece.back
                ? <Back key={piece.id} text={piece.text} face={face} on={found.includes(piece.id)} still={still} onPress={() => (all ? onPage() : find(piece.id))} id={piece.id} />
                : <Text key={piece.id} pointerEvents="none" maxFontSizeMultiplier={TextCap.display} style={[face, { color: all ? colors.textMuted : colors.text, marginRight: face.fontSize * SPACE }]}>{piece.text}</Text>
            ))}
          </View>
        ))}
      </View>
      <View pointerEvents="box-none" style={[styles.parts, { left: room.words.x, width: room.words.width, top: tabs, height: TABS }]}>
        {PARTS.map((name, index) => (
          <PressFade
            key={name}
            accessibilityRole="button"
            accessibilityState={{ selected: part === index, disabled: !all }}
            disabled={!all}
            onPress={() => open(index)}
            style={[styles.part, { backgroundColor: part === index ? alpha(colors.accent, Tint.wash) : 'transparent', borderColor: part === index ? colors.accent : colors.border }]}
            testID={`inductive-${name}`}
          >
            <Text maxFontSizeMultiplier={TextCap.label} style={[Type.line.medium.base, { color: all ? colors.text : colors.textMuted }]}>{name}</Text>
          </PressFade>
        ))}
      </View>
      <Stack lines={part < 0 ? [from(cited)] : [own(says[part])]} all={says.map((line) => [own(line)])} name={part} rect={answer} rest="start" still={still} />
    </MethodFrame>
  );
}

/** The word that keeps coming back. It looks like the rest until it is found. */
function Back({ text, face, on, still, onPress, id }: { text: string; face: { fontSize: number }; on: boolean; still: boolean; onPress: () => void; id: string }) {
  const { colors } = useTheme();
  const lit = useSharedValue(on ? 1 : 0);
  useEffect(() => { lit.value = still ? Number(on) : withTiming(on ? 1 : 0, LightMove.kindle); }, [lit, on, still]);
  const wash = useAnimatedStyle(() => ({ opacity: lit.value }));
  return (
    <PressFade accessible={false} hitSlop={Spacing['2']} onPress={onPress} style={{ marginRight: face.fontSize * SPACE }} testID={`inductive-word-${id}`}>
      <Animated.View style={[styles.wash, { backgroundColor: alpha(colors.accent, Tint.edge) }, wash]} />
      <Text maxFontSizeMultiplier={TextCap.display} style={[face, { color: on ? colors.accent : colors.text }]}>{text}</Text>
    </PressFade>
  );
}

/** A vine up the margin, one leaf for every time the word was found. */
function Vine({ x, top, height, leaves, grown, pen }: { x: number; top: number; height: number; leaves: number; grown: SharedValue<number>; pen: Pen }) {
  const turns = Math.max(3, Math.round(height / 90));
  const stem = useMemo(() => {
    const path = Skia.PathBuilder.Make().moveTo(x, top + height);
    const each = height / turns;
    for (let i = 0; i < turns; i += 1) {
      const y = top + height - each * i;
      const side = i % 2 === 0 ? 7 : -7;
      path.cubicTo(x + side, y - each * 0.35, x + side, y - each * 0.65, x, y - each);
    }
    return path.build();
  }, [height, top, turns, x]);
  const drawn = useDerivedValue(() => 0.12 + 0.88 * (grown.value / leaves), [leaves]);
  return (
    <>
      <Strand path={stem} pen={pen} quiet={0.75} weight={Stroke.strong} drawn={drawn} />
      {Array.from({ length: leaves }, (_, index) => <Leaf key={index} index={index} x={x} y={top + height * (1 - 0.12 - 0.88 * ((index + 0.8) / leaves))} grown={grown} pen={pen} />)}
    </>
  );
}

function Leaf({ index, x, y, grown, pen }: { index: number; x: number; y: number; grown: SharedValue<number>; pen: Pen }) {
  const right = index % 2 === 0;
  const place = { scale: right ? 1 : 0.92, x, y, at: (px: number, py: number) => ({ x: px, y: py }) };
  const flip = right ? 1 : -1;
  const [blade, vein] = [`M0 0C${5 * flip} -12 ${15 * flip} -15 ${21 * flip} -11C${19 * flip} -2 ${9 * flip} 4 0 0Z`, `M0 0Q${10 * flip} -5 ${17 * flip} -9`].map((d) => inPlace(d, place));
  const open = useDerivedValue(() => [{ scale: Math.min(1, Math.max(0, grown.value - index)) }], [index]);
  return (
    <Group origin={vec(x, y)} transform={open}>
      <Cut path={blade} pen={pen} tint={0.3} />
      <Strand path={blade} pen={pen} quiet={0.9} runs={false} />
      <Strand path={vein} pen={pen} quiet={0.5} runs={false} />
    </Group>
  );
}

const styles = StyleSheet.create({
  lines: { position: 'absolute', justifyContent: 'center' },
  line: { flexDirection: 'row', flexWrap: 'wrap' },
  wash: { position: 'absolute', left: -Spacing['1'], right: -Spacing['1'], top: Spacing['0.5'], bottom: Spacing['0.5'], borderRadius: Radius.bar },
  parts: { position: 'absolute', flexDirection: 'row', justifyContent: 'center', gap: Spacing['2'] },
  part: { minWidth: Size.touch * 1.8, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.full, borderWidth: Stroke.line },
});
