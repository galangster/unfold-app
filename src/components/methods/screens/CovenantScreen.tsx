import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Circle, Skia, type SkPath } from '@shopify/react-native-skia';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useFlow } from '@/components/light/useFlow';
import { AppText as Text } from '@/components/ui/AppText';
import { LightMove, Study } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Size, Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { TextCap, Type } from '@/constants/typography';
import { useTheme } from '@/lib/theme';
import { citedIn } from '../kit/cited';
import { Drawing, Glow, Spark, Strand, usePen, type Pen } from '../kit/Drawing';
import { from, own, quote } from '../kit/fit';
import { MethodFrame } from '../kit/MethodFrame';
import { Stack } from '../kit/Stack';
import { useHold } from '../kit/useHold';
import { useRoom } from '../kit/useRoom';
import { SIGNS } from '../method-words';
import type { ShapedScreenProps } from '../ShapedScreen';

const KNOB = Size.action + Spacing['10'];
const NAME = Spacing['40'];
/** How far the two strands stand from the middle of the cord, and how often they cross (points). */
const TWIST = { wide: 4.5, long: 34 };
const POINTS = 90;

/** Where the cord hangs at this height: slack with nobody on it, straight while it is held, and swinging a little once it is let go. */
const swayAt = (share: number, held: number, since: number, seconds: number) => {
  'worklet';
  const slack = (1 - held) * 9 * Math.sin(seconds * 1.6) * Math.sin(Math.PI * share);
  return since > 0 ? Math.exp(-since * 0.6) * Math.sin(since * 1.9) * 22 * share * share : slack;
};

/**
 * Covenant. A cord of two strands comes down from above, and the reader holds
 * the lower end while the signs God gave light up along it. Then they let go,
 * and it does not fall.
 */
export function CovenantScreen({ experience, reference, ...screen }: ShapedScreenProps<'covenant_study'>) {
  const { still } = screen;
  const { colors } = useTheme();
  const room = useRoom({ art: 0.64, tight: 0.54 });
  const seconds = useFlow(still);
  const pen = usePen(seconds);
  const since = useSharedValue(0);
  const [told, setTold] = useState(false);
  const hold = useHold({
    still,
    beats: SIGNS.length,
    onLetGo: () => {
      setTold(true);
      up.value = still ? 1 : withTiming(1, LightMove.turn);
      since.value = still ? Study.swell.duration / 1000 : withTiming(Study.swell.duration / 1000, Study.swell);
    },
  });
  const { held } = hold;

  const x = room.art.x + room.art.width / 2;
  const top = room.art.y - Spacing['2'];
  /** While it is held the cord takes the whole page. Let go, it is drawn up, and the words come under it. */
  // The knob hangs from the end of the cord, and all of it stays on the screen.
  const low = room.aside ? room.art.y + room.art.height : Math.min(room.foot.y, room.height - room.bottom - KNOB);
  const high = room.aside ? low : room.art.y + room.art.height - Spacing['4'];
  const up = useSharedValue(0);
  const end = useDerivedValue(() => low + (high - low) * up.value, [high, low]);

  const strand = (side: 1 | -1) => () => {
    'worklet';
    const path = Skia.PathBuilder.Make();
    for (let i = 0; i <= POINTS; i += 1) {
      const share = i / POINTS;
      const y = top + (end.value - top) * share;
      const px = x + swayAt(share, held.value, since.value, seconds.value) + side * TWIST.wide * Math.sin((y / TWIST.long) * Math.PI);
      if (i === 0) path.moveTo(px, y); else path.lineTo(px, y);
    }
    return path.build();
  };
  const one = useDerivedValue<SkPath>(strand(1), [top, x]);
  const two = useDerivedValue<SkPath>(strand(-1), [top, x]);
  const endX = useDerivedValue(() => x + swayAt(1, held.value, since.value, seconds.value), [x]);
  const glow = useDerivedValue(() => 0.35 + 0.65 * held.value, [held]);

  const cited = citedIn(reference, experience.translation);
  const after = useMemo(() => [[quote(experience.line.text), from(cited.verse(experience.line.verse)), own(experience.meaning)]], [cited, experience]);
  const cue = told
    ? 'You let go. It did not fall.'
    : hold.full ? 'Now let go.' : hold.holding ? 'God is holding the other end.' : 'This is your end. Hold on to it.';
  const again = () => {
    setTold(false);
    since.value = 0;
    up.value = still ? 0 : withTiming(0, LightMove.travel);
    hold.again();
  };
  const filled = useAnimatedStyle(() => ({ opacity: Tint.soft + held.value * Tint.lineStrong }));

  return (
    <MethodFrame screen={screen} cue={cue} says={told ? `${cue} ${experience.line.text} ${experience.meaning}` : cue} done={told} onAgain={again} testID="covenant-screen">
      <Drawing width={room.width} height={room.height}>
        <Glow x={x} y={top} r={Math.min(room.art.height, 460)} pen={pen} strength={pen.isDark ? 0.42 : 0.75} opacity={glow} />
        <Strand path={one} pen={pen} quiet={0.8} weight={Stroke.ring} pace={0.09} />
        <Strand path={two} pen={pen} quiet={0.45} weight={Stroke.ring} pace={0.09} shift={0.5} />
        {SIGNS.map((sign, index) => (
          <Sign key={sign.ref} index={index} x={x} top={top} end={end} held={held} since={since} pen={pen} />
        ))}
        {told ? <Spark x={endX} y={end} pen={pen} r={5} /> : null}
      </Drawing>
      {SIGNS.map((sign, index) => (
        <Name key={sign.ref} index={index} held={held} x={x} top={top} end={end} name={sign.name} cited={cited.at(sign.ref)} />
      ))}
      {told ? null : (
        <GestureDetector gesture={hold.gesture}>
          <View
            collapsable={false}
            style={[styles.knob, { left: x - KNOB / 2, top: low, borderColor: colors.accent }]}
            accessible
            accessibilityRole="button"
            accessibilityLabel={hold.full ? 'Let go' : 'Hold your end of the cord'}
            accessibilityActions={[{ name: 'activate' }]}
            onAccessibilityAction={hold.act}
            testID="covenant-hold"
          >
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.filled, { backgroundColor: colors.accent }, filled]} />
            <Text maxFontSizeMultiplier={TextCap.control} style={[Type.line.medium.base, { color: colors.text }]}>{hold.full ? 'Let go' : hold.holding ? 'Holding' : 'Hold'}</Text>
          </View>
        </GestureDetector>
      )}
      <Stack lines={told ? after[0] : null} all={after} name="after" rect={room.words} still={still} />
    </MethodFrame>
  );
}

/** Where along the cord each sign hangs. */
const shareOf = (index: number) => {
  'worklet';
  return 0.1 + index * 0.2;
};
const litAt = (held: number, index: number) => {
  'worklet';
  return Math.min(1, Math.max(0, held * (SIGNS.length + 0.4) - index));
};

/** One sign on the cord. It moves with it. */
function Sign({ index, x, top, end, held, since, pen }: { index: number; x: number; top: number; end: SharedValue<number>; held: SharedValue<number>; since: SharedValue<number>; pen: Pen }) {
  const on = useDerivedValue(() => litAt(held.value, index), [index]);
  const at = useDerivedValue(() => x + swayAt(shareOf(index), held.value, since.value, pen.seconds.value), [index, x]);
  const y = useDerivedValue(() => top + (end.value - top) * shareOf(index), [index, top]);
  return (
    <>
      <Circle cx={at} cy={y} r={6} color={pen.page} />
      <Spark x={at} y={y} pen={pen} r={5} reach={5} on={on} />
    </>
  );
}

function Name({ index, held, x, top, end, name, cited }: { index: number; held: SharedValue<number>; x: number; top: number; end: SharedValue<number>; name: string; cited: string }) {
  const { colors } = useTheme();
  const seen = useAnimatedStyle(() => ({ opacity: litAt(held.value, index), transform: [{ translateY: top + (end.value - top) * shareOf(index) - NAME / 2 }] }), [index, top]);
  const right = index % 2 === 0;
  return (
    <Animated.View pointerEvents="none" style={[styles.name, { top: 0, left: right ? x + Spacing['7'] : x - Spacing['7'] - NAME, alignItems: right ? 'flex-start' : 'flex-end' }, seen]}>
      <Text maxFontSizeMultiplier={TextCap.label} style={[Type.block.title.lg, { color: colors.text }]}>{name}</Text>
      <Text maxFontSizeMultiplier={TextCap.label} style={[Type.block.text.xs, { color: colors.textMuted }]}>{cited}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  filled: { borderRadius: Radius.full },
  knob: { position: 'absolute', width: KNOB, height: KNOB, borderRadius: Radius.full, borderWidth: Stroke.strong, alignItems: 'center', justifyContent: 'center' },
  name: { position: 'absolute', width: NAME, height: NAME, justifyContent: 'center' },
});
