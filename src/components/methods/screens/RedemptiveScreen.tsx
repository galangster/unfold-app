import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { Group, Skia } from '@shopify/react-native-skia';
import Animated, { interpolate, useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { useFlow } from '@/components/light/useFlow';
import { AppText as Text } from '@/components/ui/AppText';
import { Spacing, Stroke } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { STORY } from '@/lib/method-shapes';
import { useTheme } from '@/lib/theme';
import { citedIn } from '../kit/cited';
import { Drawing, Glow, Spark, Strand, usePen } from '../kit/Drawing';
import { from, own, presetFor, quote } from '../kit/fit';
import { MethodFrame, StepSurface } from '../kit/MethodFrame';
import { StackPages, useFitted } from '../kit/Stack';
import { useRoom, type Rect } from '../kit/useRoom';
import { useSteps } from '../kit/useSteps';
import { STORY_END, STORY_PARTS, storyEnd } from '../method-words';
import type { ShapedScreenProps } from '../ShapedScreen';

const REACH = 280;
/** How near the page starts to the one line. */
const NEAR = 9;
/** How much of a quarter each part's own arc takes, in degrees either way. */
const HALF = 38;
const NAME = Type.block.title.lg;

/**
 * Redemptive history. One line, so near that it is the whole page. The reader
 * steps back from it, and it turns out to be a point on one circle: creation,
 * the fall, the rescue, and all things new.
 */
export function RedemptiveScreen({ experience, reference, ...screen }: ShapedScreenProps<'redemptive_historical'>) {
  const { still } = screen;
  const { line, part, why, translation } = experience;
  const { colors } = useTheme();
  const room = useRoom({ art: 0.56 });
  const { art } = room;
  const pen = usePen(useFlow(still));
  const steps = useSteps({ count: 2, way: 'down', reach: REACH, still });
  const { at, step } = steps;
  const back = useDerivedValue(() => Math.min(1, Math.max(0, at.value)));
  const here = STORY.indexOf(part);
  const middle = { x: art.x + art.width / 2, y: art.y + art.height / 2 };
  const side = Math.min(Spacing['24'], art.width * 0.21);
  const r = Math.min((art.width - side * 2) / 2, (art.height - NAME.lineHeight * 2 - Spacing['6']) / 2);
  const angle = ((here * 90 - 90) * Math.PI) / 180;
  const point = { x: middle.x + r * Math.cos(angle), y: middle.y + r * Math.sin(angle) };
  const arcs = useMemo(() => STORY.map((_, index) => Skia.PathBuilder.Make().addArc(Skia.XYWHRect(middle.x - r, middle.y - r, r * 2, r * 2), index * 90 - 90 - HALF, HALF * 2).build()), [middle.x, middle.y, r]);

  // The page looks at the line from close by, and then from far enough to see all of it.
  const zoom = useDerivedValue(() => Math.pow(NEAR, 1 - back.value));
  const eye = useDerivedValue(() => ({ x: middle.x + (point.x - middle.x) * back.value, y: middle.y + (point.y - middle.y) * back.value }), [middle.x, middle.y, point.x, point.y]);
  const camera = useDerivedValue(() => [{ translateX: eye.value.x }, { translateY: eye.value.y }, { scale: zoom.value }, { translateX: -point.x }, { translateY: -point.y }], [point.x, point.y]);
  const circle = useDerivedValue(() => interpolate(back.value, [0.55, 0.9], [0, 1], 'clamp'));
  const x = useDerivedValue(() => eye.value.x);
  const y = useDerivedValue(() => eye.value.y);

  const near: Rect = art;
  const sizes = useFitted(useMemo(() => [[quote(line.text)]], [line.text]), { width: near.width, height: near.height * 0.7 });
  const words = useAnimatedStyle(() => ({ opacity: interpolate(back.value, [0.3, 0.6], [1, 0], 'clamp'), transform: [{ translateX: eye.value.x - middle.x }, { translateY: eye.value.y - middle.y }, { scale: interpolate(back.value, [0, 0.8], [1, 0.12], 'clamp') }] }), [middle.x, middle.y]);
  const told = STORY_PARTS[here];
  const pages = useMemo(() => {
    const cited = citedIn(reference, translation);
    return [[from(cited.verse(line.verse))], [own(why), quote(storyEnd(translation)), from(cited.at(STORY_END.ref))]];
  }, [line.verse, reference, translation, why]);
  const spots = [
    { left: middle.x - r, width: r * 2, top: middle.y - r - NAME.lineHeight - Spacing['3'] },
    { left: middle.x + r + Spacing['2'], width: side - Spacing['2'], top: middle.y - NAME.lineHeight },
    { left: middle.x - r, width: r * 2, top: middle.y + r + Spacing['3'] },
    { left: middle.x - r - side, width: side - Spacing['2'], top: middle.y - NAME.lineHeight },
  ];

  return (
    <MethodFrame screen={screen} cue={steps.done ? 'That line is one point in this story.' : 'Swipe down to step back from the line.'} says={step === 1 ? `${told.name}. ${told.says} ${pages[1].map((said) => said.text).join(' ')}` : undefined} done={steps.done} onAgain={steps.again} testID="redemptive-screen">
      <Drawing width={room.width} height={room.height}>
        <Glow x={middle.x} y={middle.y} r={Math.max(r * 2.1, 220)} pen={pen} strength={pen.isDark ? 0.4 : 0.8} />
        <Group opacity={circle}>
          <Group transform={camera}>
            {arcs.map((path, index) => <Strand key={index} path={path} pen={pen} quiet={index === here ? 0.95 : 0.42} weight={index === here ? Stroke.ring : Stroke.line} pace={0.08} shift={index * 0.25} />)}
          </Group>
          <Spark x={x} y={y} pen={pen} r={6} reach={8} />
        </Group>
      </Drawing>
      <Animated.View pointerEvents="none" style={[styles.at, styles.middle, { left: near.x, top: near.y, width: near.width, height: near.height }, words]}>
        <Text maxFontSizeMultiplier={TextCap.display} style={[presetFor('quote', sizes.quote, sizes.own), styles.words, { color: colors.text }]}>{line.text}</Text>
      </Animated.View>
      {STORY_PARTS.map((one, index) => <Name key={one.id} at={back} text={one.name} on={index === here} place={spots[index]} />)}
      <Told at={back} text={told.says} place={{ x: middle.x - r * 0.68, y: middle.y - r * 0.6, width: r * 1.36, height: r * 1.2 }} />
      <StackPages pages={pages} at={at} step={step} rect={room.words} axis="y" rest={room.aside ? 'center' : 'start'} />
      <StepSurface steps={steps} label="The whole story" value={step === 0 ? line.text : `${told.name}. ${told.says}`} />
    </MethodFrame>
  );
}

const shown = (back: number) => {
  'worklet';
  return Math.min(1, Math.max(0, (back - 0.78) / 0.22));
};

function Name({ at, text, on, place }: { at: SharedValue<number>; text: string; on: boolean; place: { left: number; top: number; width: number } }) {
  const { colors } = useTheme();
  const seen = useAnimatedStyle(() => ({ opacity: shown(at.value) }));
  return <Animated.View pointerEvents="none" style={[styles.at, place, seen]}><Text maxFontSizeMultiplier={TextCap.fixed} style={[NAME, styles.words, { color: on ? colors.text : colors.textMuted }]}>{text}</Text></Animated.View>;
}

/** What that part of the story is, in the middle of it. */
function Told({ at, text, place }: { at: SharedValue<number>; text: string; place: Rect }) {
  const { colors } = useTheme();
  const seen = useAnimatedStyle(() => ({ opacity: shown(at.value) }));
  return <Animated.View pointerEvents="none" style={[styles.at, styles.middle, { left: place.x, top: place.y, width: place.width, height: place.height }, seen]}><Text maxFontSizeMultiplier={TextCap.fixed} style={[Type.block.text.base, styles.words, { color: colors.text }]}>{text}</Text></Animated.View>;
}

const styles = StyleSheet.create({
  at: { position: 'absolute' },
  middle: { justifyContent: 'center', alignItems: 'center' },
  words: { textAlign: 'center' },
});
