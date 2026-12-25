import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Group, Skia } from '@shopify/react-native-skia';
import { useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useFlow } from '@/components/light/useFlow';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { LightMove } from '@/constants/light';
import { PressOpacity, Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { TextCap, Type } from '@/constants/typography';
import { Touch } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';
import { citedIn } from '../kit/cited';
import { Cut, Drawing, Glow, Strand, inPlace, usePen, type Pen } from '../kit/Drawing';
import { from, own, quote } from '../kit/fit';
import { folds, head, robe } from '../kit/figures';
import { MethodFrame } from '../kit/MethodFrame';
import { Stack } from '../kit/Stack';
import { centered, useRoom } from '../kit/useRoom';
import { ended } from '../method-words';
import type { ShapedScreenProps } from '../ShapedScreen';

const NAMES = Spacing['14'];
/** Nobody is lit, everybody is. */
const NOBODY = -1;
const EVERYBODY = -2;

/**
 * Parable study. The people of the story stand in a row at evening. Tapping
 * one brings the light to them and says what they did. When all have been met,
 * the line that turns the story comes, and the reader says who they felt for.
 */
export function ParableScreen({ experience, reference, ...screen }: ShapedScreenProps<'parable_study'>) {
  const { still } = screen;
  const { figures, twist, question, translation } = experience;
  const { colors } = useTheme();
  const room = useRoom({ art: 0.52 });
  const pen = usePen(useFlow(still));
  const [met, setMet] = useState<readonly number[]>([]);
  const [who, setWho] = useState(NOBODY);
  const [turned, setTurned] = useState(false);
  const [felt, setFelt] = useState<number | null>(null);
  const all = met.length === figures.length;

  const row = centered(room.art, 560);
  const wide = row.width / figures.length;
  const ground = row.y + row.height - NAMES;
  const tall = Math.min(wide * 1.9, (row.height - NAMES) * 0.72, 210);
  const xOf = (index: number) => row.x + wide * (index + 0.5);
  const lamp = useSharedValue(xOf(0));

  const pages = useMemo(() => {
    const cited = citedIn(reference, translation);
    return {
      start: [own('Everyone in this story wants something. Meet them one at a time.')],
      people: figures.map((figure) => [quote(figure.line.text), from(cited.verse(figure.line.verse)), own(ended(figure.did))]),
      twist: [quote(twist.text), from(cited.verse(twist.verse)), own(question)],
    };
  }, [figures, question, reference, translation, twist]);
  const everyPage = useMemo(() => [pages.start, ...pages.people, pages.twist], [pages]);

  const go = (index: number) => {
    if (turned) {
      setFelt(index);
      Touch.press();
    } else {
      setWho(index);
      if (!met.includes(index)) setMet([...met, index]);
      Touch.select();
    }
    lamp.value = still ? xOf(index) : withTiming(xOf(index), LightMove.travel);
  };
  const turn = () => {
    setTurned(true);
    setWho(EVERYBODY);
    Touch.opens();
  };
  const again = () => {
    setMet([]);
    setWho(NOBODY);
    setTurned(false);
    setFelt(null);
  };
  const next = () => {
    if (all) turn();
    else go(figures.findIndex((_, index) => !met.includes(index)));
  };
  const lines = turned ? pages.twist : who < 0 ? pages.start : pages.people[who];
  const cue = felt !== null ? 'Tell God why.' : turned ? 'Tap the one you felt for.' : all ? 'You have met them all. Tap to hear the turn.' : met.length > 0 ? 'Now the next one.' : 'Tap someone.';
  const lit = felt ?? who;

  return (
    <MethodFrame screen={screen} cue={cue} says={`${lines.map((line) => line.text).join(' ')} ${cue}`} done={turned} onAgain={again} testID="parable-screen">
      <Drawing width={room.width} height={room.height}>
        <Ground y={ground} width={room.width} pen={pen} />
        {figures.map((figure, index) => (
          <Person key={index} x={xOf(index)} y={ground} tall={tall * (index % 2 === 0 ? 1 : 0.94)} pen={pen} still={still} on={lit === EVERYBODY || lit === index} met={met.includes(index)} shift={index * 0.23} />
        ))}
        <Lamp x={lamp} y={ground - tall - Spacing['9']} pen={pen} still={still} on={lit >= 0} />
      </Drawing>
      {turned ? null : <PressFade activeOpacity={PressOpacity.none} accessible={false} onPress={next} style={StyleSheet.absoluteFill} testID="parable-anywhere" />}
      <Stack lines={lines} all={everyPage} name={turned ? 'twist' : who} rect={room.words} still={still} />
      {figures.map((figure, index) => (
        <PressFade
          key={index}
          accessibilityRole="button"
          accessibilityLabel={figure.name}
          accessibilityHint={turned ? 'Says you felt for them' : 'Says what they did'}
          accessibilityState={{ selected: lit === index }}
          onPress={() => (all && !turned && who === index ? turn() : go(index))}
          style={[styles.person, { left: xOf(index) - wide / 2, width: wide, top: ground - tall - Spacing['4'], height: tall + Spacing['4'] + NAMES }]}
          testID={`parable-${index}`}
        >
          <View style={styles.name}>
            <Text numberOfLines={2} adjustsFontSizeToFit maxFontSizeMultiplier={TextCap.label} style={[Type.line.medium.sm, styles.words, { color: lit === index || lit === EVERYBODY ? colors.text : colors.textMuted }]}>{figure.name}</Text>
          </View>
        </PressFade>
      ))}
    </MethodFrame>
  );
}

/** The field they stand on: one line, and a few fainter ones coming nearer. */
function Ground({ y, width, pen }: { y: number; width: number; pen: Pen }) {
  const lines = useMemo(() => [0, 6].map((down) => inPlace(`M0 ${y + down}Q${width / 2} ${y + down - 5} ${width} ${y + down}`, { scale: 1, x: 0, y: 0, at: (x, at) => ({ x, y: at }) })), [width, y]);
  return lines.map((path, index) => <Strand key={index} path={path} pen={pen} quiet={0.5 - index * 0.12} runs={index < 2} pace={0.04} shift={index * 0.4} />);
}

function Person({ x, y, tall, pen, still, on, met, shift }: { x: number; y: number; tall: number; pen: Pen; still: boolean; on: boolean; met: boolean; shift: number }) {
  const parts = useMemo(() => [robe(x, y, tall), head(x, y, tall), folds(x, y, tall)].map((d) => Skia.Path.MakeFromSVGString(d) ?? Skia.Path.Make()), [tall, x, y]);
  const share = on ? 1 : met ? 0.5 : 0.36;
  const lit = useDerivedValue(() => (still ? share : withTiming(share, LightMove.kindle)), [share, still]);
  const warm = useDerivedValue(() => (still ? Number(on) : withTiming(on ? 1 : 0, LightMove.kindle)), [on, still]);
  return (
    <>
      <Glow x={x} y={y - tall * 0.5} r={tall * 0.8} pen={pen} strength={pen.isDark ? 0.34 : 0.7} opacity={warm} />
      <Cut path={parts[0]} pen={pen} tint={on ? Tint.wash : Tint.whisper} />
      <Cut path={parts[1]} pen={pen} tint={on ? Tint.wash : Tint.whisper} />
      <Group opacity={lit}>
        <Strand path={parts[2]} pen={pen} quiet={0.45} runs={false} />
        <Strand path={parts[0]} pen={pen} quiet={0.95} weight={Stroke.strong} pace={0.07} shift={shift} runs={on} />
        <Strand path={parts[1]} pen={pen} quiet={0.95} weight={Stroke.strong} runs={false} />
      </Group>
    </>
  );
}

/** The light that is brought to one of them. */
function Lamp({ x, y, pen, still, on }: { x: SharedValue<number>; y: number; pen: Pen; still: boolean; on: boolean }) {
  const lit = useDerivedValue(() => (still ? Number(on) : withTiming(on ? 1 : 0, LightMove.kindle)), [on, still]);
  return (
    <Group opacity={lit}>
      <Glow x={x} y={y} r={Spacing['10']} pen={pen} strength={0.6} />
      <Glow x={x} y={y} r={Spacing['2.5']} pen={pen} strength={1} />
    </Group>
  );
}

const styles = StyleSheet.create({
  person: { position: 'absolute', justifyContent: 'flex-end' },
  name: { height: NAMES, justifyContent: 'center', paddingHorizontal: Spacing['1'] },
  words: { textAlign: 'center' },
});
