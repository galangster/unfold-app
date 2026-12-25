import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Group, vec } from '@shopify/react-native-skia';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useFlow } from '@/components/light/useFlow';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { alpha } from '@/components/ui/utils';
import { LightMove } from '@/constants/light';
import { Corner } from '@/constants/radius';
import { Measure, Size, Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { TextCap, Type } from '@/constants/typography';
import { Touch } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';
import { citedIn } from '../kit/cited';
import { Cut, Drawing, Glow, Spark, Strand, inPlace, usePen, type Pen } from '../kit/Drawing';
import { from, own, presetFor, quote } from '../kit/fit';
import { MethodFrame } from '../kit/MethodFrame';
import { Stack, useFitted } from '../kit/Stack';
import { centered, useRoom } from '../kit/useRoom';
import type { ShapedScreenProps } from '../ShapedScreen';

/** How far the beam tips for the heaviest weight (radians). */
const TIPS = 0.21;
const PLATE = 11;
const CASE = Type.line.medium.base;

/**
 * Wisdom. Two proverbs that seem to say opposite things hang on one balance.
 * The reader puts a real situation on it, and it tips to the one that fits:
 * neither is wrong, and wisdom is knowing which one today needs.
 */
export function WisdomScreen({ experience, reference, ...screen }: ShapedScreenProps<'wisdom_study'>) {
  const { still } = screen;
  const { left, right, cases, translation } = experience;
  const { colors } = useTheme();
  const room = useRoom({ art: 0.5 });
  const pen = usePen(useFlow(still));
  const [picked, setPicked] = useState(-1);
  const [seen, setSeen] = useState<ReadonlySet<number>>(new Set());
  const tip = useSharedValue(0);
  const target = picked < 0 ? 0 : (cases[picked].heavier === 'left' ? -1 : 1) * (TIPS / 3) * cases[picked].by;
  useEffect(() => { tip.value = still ? target : withTiming(target, LightMove.turn); }, [still, target, tip]);
  const pick = (index: number) => {
    Touch.press();
    setPicked(index);
    setSeen(new Set([...seen, index]));
  };
  const done = seen.size === cases.length;

  const art = centered(room.art, Measure.dialog, Math.min(room.art.height, 420));
  const middle = art.x + art.width / 2;
  const arm = art.width / 4 + Spacing['1'];
  const beam = art.y + Spacing['5'] + arm * TIPS;
  const wide = art.width / 2 - Spacing['4'];
  const swing = arm * Math.sin(TIPS);
  const under = Math.min(170, Math.max(96, art.height * 0.6));
  const string = Math.max(30, art.height - (beam - art.y) - swing - PLATE - under);
  // It never quite rests until something is put on it.
  const angle = useDerivedValue(() => tip.value + (still ? 0 : (picked < 0 ? 0.024 : 0.006) * Math.sin(pen.seconds.value * 0.9)), [picked, still]);
  const pans = [{ ...left, way: -1 }, { ...right, way: 1 }] as const;
  const sizes = useFitted(useMemo(() => [[quote(left.text)], [quote(right.text)]], [left.text, right.text]), { width: wide, height: under - Spacing['3'] });
  const face = presetFor('quote', sizes.quote, sizes.own);
  const cited = citedIn(reference, translation);
  const pages = useMemo(() => cases.map((one) => [own(one.why)]), [cases]);

  const buttons = Size.touch * cases.length + Spacing['2'] * (cases.length - 1);
  const answer = { ...room.words, height: room.words.height - buttons - Spacing['3'] };
  const heavier = picked < 0 ? null : cases[picked].heavier;

  return (
    <MethodFrame screen={screen} cue={done ? 'Both are true. Wisdom is knowing when.' : picked < 0 ? 'They say opposite things. Pick a situation.' : 'Try another. See which one is heavier.'} says={picked < 0 ? undefined : cases[picked].why} done={done} onAgain={() => { setPicked(-1); setSeen(new Set()); }} testID="wisdom-screen">
      <Drawing width={room.width} height={room.height}>
        <Glow x={middle} y={beam + string * 0.6} r={art.width * 0.6} pen={pen} strength={pen.isDark ? 0.3 : 0.6} />
        <Balance middle={middle} beam={beam} arm={arm} string={string} foot={art.y + art.height} angle={angle} wide={wide} pen={pen} />
      </Drawing>
      {pans.map((pan) => (
        <Pan key={pan.way} way={pan.way} middle={middle} top={beam + string + PLATE + Spacing['2']} arm={arm} wide={wide} angle={angle}>
          <Text maxFontSizeMultiplier={TextCap.display} style={[face, styles.words, { color: heavier && (heavier === 'left') !== (pan.way < 0) ? colors.textMuted : colors.text }]}>{pan.text}</Text>
        </Pan>
      ))}
      <Stack lines={picked < 0 ? [from(`${cited.at(left.ref)}. ${cited.at(right.ref)}.`)] : pages[picked]} all={pages} name={picked} rect={answer} still={still} />
      <View pointerEvents="box-none" style={[styles.cases, { left: room.words.x, width: room.words.width, top: answer.y + answer.height + Spacing['3'], height: buttons }]}>
        {cases.map((one, index) => (
          <PressScale
            key={index}
            accessibilityRole="button"
            accessibilityState={{ selected: picked === index }}
            onPress={() => pick(index)}
            style={[styles.case, { borderColor: picked === index ? colors.accent : colors.border, backgroundColor: picked === index ? alpha(colors.accent, Tint.wash) : colors.backgroundElevated }]}
            testID={`wisdom-${index}`}
          >
            <Text maxFontSizeMultiplier={TextCap.label} numberOfLines={1} adjustsFontSizeToFit style={[CASE, { color: colors.text }]}>{one.when}</Text>
          </PressScale>
        ))}
      </View>
    </MethodFrame>
  );
}

/** The words that hang under a pan and go up and down with it. */
function Pan({ way, middle, top, arm, wide, angle, children }: { way: 1 | -1; middle: number; top: number; arm: number; wide: number; angle: SharedValue<number>; children: ReactNode }) {
  const hung = useAnimatedStyle(() => ({ transform: [{ translateX: middle + way * arm * Math.cos(angle.value) - wide / 2 }, { translateY: top + way * arm * Math.sin(angle.value) }] }), [arm, middle, top, way, wide]);
  return <Animated.View pointerEvents="none" style={[styles.pan, { width: wide }, hung]}>{children}</Animated.View>;
}

function Balance({ middle, beam, arm, string, foot, angle, wide, pen }: { middle: number; beam: number; arm: number; string: number; foot: number; angle: SharedValue<number>; wide: number; pen: Pen }) {
  const place = useMemo(() => ({ scale: 1, x: middle, y: beam, at: (x: number, y: number) => ({ x, y }) }), [beam, middle]);
  const post = useMemo(() => inPlace(`M0 0V${foot - beam}M-26 ${foot - beam}H26`, place), [beam, foot, place]);
  const bar = useMemo(() => inPlace(`M${-arm} 0C${-arm * 0.6} -11 ${-arm * 0.2} -8 0 -7C${arm * 0.2} -8 ${arm * 0.6} -11 ${arm} 0C${arm * 0.6} -2 ${arm * 0.2} 5 0 6C${-arm * 0.2} 5 ${-arm * 0.6} -2 ${-arm} 0Z`, place), [arm, place]);
  const turn = useDerivedValue(() => [{ rotate: angle.value }]);
  return (
    <>
      <Strand path={post} pen={pen} quiet={0.6} weight={Stroke.strong} pace={0.05} />
      <Group origin={vec(middle, beam)} transform={turn}>
        <Cut path={bar} pen={pen} tint={0.3} />
        <Strand path={bar} pen={pen} quiet={0.85} weight={Stroke.strong} pace={0.07} />
      </Group>
      <Spark x={middle} y={beam} pen={pen} r={5} reach={7} />
      {([-1, 1] as const).map((way) => <Hung key={way} way={way} middle={middle} beam={beam} arm={arm} string={string} angle={angle} half={wide * 0.4} pen={pen} />)}
    </>
  );
}

/** Drawn at its own size around zero, and moved from there. */
const AS_IS = { scale: 1, x: 0, y: 0, at: (x: number, y: number) => ({ x, y }) };
function Hung({ way, middle, beam, arm, string, angle, half, pen }: { way: 1 | -1; middle: number; beam: number; arm: number; string: number; angle: SharedValue<number>; half: number; pen: Pen }) {
  const strings = useMemo(() => inPlace(`M0 0L${-half} ${string}M0 0L${half} ${string}`, AS_IS), [half, string]);
  const plate = useMemo(() => inPlace(`M${-half} ${string}H${half}C${half * 0.7} ${string + PLATE * 1.5} ${-half * 0.7} ${string + PLATE * 1.5} ${-half} ${string}Z`, AS_IS), [half, string]);
  const hung = useDerivedValue(() => [{ translateX: middle + way * arm * Math.cos(angle.value) }, { translateY: beam + way * arm * Math.sin(angle.value) }], [arm, beam, middle, way]);
  return (
    <Group transform={hung}>
      <Strand path={strings} pen={pen} quiet={0.45} runs={false} />
      <Cut path={plate} pen={pen} tint={0.34} />
      <Strand path={plate} pen={pen} quiet={0.85} weight={Stroke.strong} pace={0.1} />
    </Group>
  );
}

const styles = StyleSheet.create({
  words: { textAlign: 'center' },
  pan: { position: 'absolute', left: 0, top: 0 },
  cases: { position: 'absolute', gap: Spacing['2'] },
  case: { height: Size.touch, justifyContent: 'center', alignItems: 'center', paddingHorizontal: Spacing['4'], borderRadius: Corner.card, borderWidth: Stroke.line },
});
