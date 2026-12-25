import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Circle, Group, Path, RadialGradient, Skia, vec, type SkPath } from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS, useAnimatedReaction, useDerivedValue, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { useFlow } from '@/components/light/useFlow';
import { PressFade } from '@/components/ui/PressFade';
import { alpha } from '@/components/ui/utils';
import { beat } from '@/constants/animations';
import { LightMove } from '@/constants/light';
import { PressOpacity, Size, Spacing, Stroke } from '@/constants/spacing';
import { Touch } from '@/lib/haptics';
import { citedIn } from '../kit/cited';
import { Dots } from '../kit/Dots';
import { Drawing, Glow, inPlace, usePen, type Pen } from '../kit/Drawing';
import { from, own, quote } from '../kit/fit';
import { AtNight, MethodFrame } from '../kit/MethodFrame';
import { Stack } from '../kit/Stack';
import { fitView, useRoom, type View2D } from '../kit/useRoom';
import { SCENE_ART, SCENE_VIEW, type Part, type Scene } from '../scenes';
import type { ShapedScreenProps } from '../ShapedScreen';

/** How near the lamp must come to find something (points of the drawing). */
const NEAR = 54;
/** Whom the lamp is for: whatever it comes near, or nothing while it is not in a hand. Else the one place it was sent to. */
const ANY = -1;
const NOTHING = -2;
/** How long the words of a place stand before it counts as seen (ms). */
const STAYS = 500;
const LAMP = { small: 168, large: 620 } as const;

/**
 * Ignatian contemplation. A dark place, and a lamp in the reader's hand. Where
 * the light falls there is something to see or hear, and each thing says
 * whether it is in the text or imagined. At the end the whole place is light.
 */
export function IgnatianScreen(props: ShapedScreenProps<'ignatian_contemplation'>) {
  return <AtNight><Ignatian {...props} /></AtNight>;
}

function Ignatian({ experience, reference, ...screen }: ShapedScreenProps<'ignatian_contemplation'>) {
  const { still } = screen;
  const { spots, stay, translation, scene: name } = experience;
  const scene: Scene = SCENE_ART[name];
  const room = useRoom({ art: 0.62 });
  const seconds = useFlow(still);
  const pen = usePen(seconds);
  const view = fitView(SCENE_VIEW, room.art);
  const { scale, x: left, y: top } = view;
  const places = useMemo(() => spots.map((spot) => ({ x: left + scene.spots[spot.at][0] * scale, y: top + scene.spots[spot.at][1] * scale })), [left, scale, scene, spots, top]);
  const lampX = useSharedValue(left + SCENE_VIEW[0] * scale * 0.5);
  const lampY = useSharedValue(top + SCENE_VIEW[1] * scale * 0.86);
  const aim = useSharedValue(NOTHING);
  const calm = useSharedValue(0);
  const [found, setFound] = useState<readonly number[]>([]);
  const [here, setHere] = useState(-1);
  const [done, setDone] = useState(false);
  const all = found.length === spots.length;

  const see = useCallback((index: number) => {
    setHere(index);
    if (index < 0) return;
    Touch.select();
  }, []);
  // Something is found once its words have stood for a moment, not when the lamp goes straight on to the next.
  useEffect(() => {
    if (here < 0 || found.includes(here)) return;
    const timer = setTimeout(() => setFound((held) => (held.includes(here) ? held : [...held, here])), STAYS);
    return () => clearTimeout(timer);
  }, [found, here]);
  useAnimatedReaction(() => {
    let best = -1;
    let nearest = NEAR * scale;
    for (let i = 0; i < places.length; i += 1) {
      if (aim.value !== ANY && aim.value !== i) continue;
      const away = Math.hypot(places[i].x - lampX.value, places[i].y - lampY.value);
      if (away < nearest) { nearest = away; best = i; }
    }
    return best;
  }, (now, before) => { if (now >= 0 && now !== before) runOnJS(see)(now); }, [aim, places, scale, see]);

  /** Everything has been seen, and the reader asks for the light. Until then each place can be read again. */
  const light = () => {
    setDone(true);
    Touch.blooms();
    aim.value = NOTHING;
    calm.value = still ? 1 : withDelay(beat(2), withTiming(1, LightMove.turn));
  };

  const walk = (x: number, y: number, to: number) => {
    aim.value = to;
    lampX.value = still ? x : withTiming(x, LightMove.travel);
    lampY.value = still ? y : withTiming(y, LightMove.travel);
  };
  const again = () => {
    setFound([]);
    setHere(-1);
    setDone(false);
    calm.value = still ? 0 : withTiming(0, LightMove.travel);
    walk(left + SCENE_VIEW[0] * scale * 0.5, top + SCENE_VIEW[1] * scale * 0.86, NOTHING);
  };
  // The scene is laid out anew when the window changes, and the lamp goes along.
  useEffect(() => {
    lampX.value = here < 0 ? left + SCENE_VIEW[0] * scale * 0.5 : places[here].x;
    lampY.value = here < 0 ? top + SCENE_VIEW[1] * scale * 0.86 : places[here].y;
    // Only for a new layout: `here` changes under a moving lamp.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, places, scale, top]);
  const fromX = useSharedValue(0);
  const fromY = useSharedValue(0);
  const drag = useMemo(() => Gesture.Pan().minDistance(6)
    .onStart(() => { aim.value = ANY; fromX.value = lampX.value; fromY.value = lampY.value; })
    // The lamp goes ahead of the thumb, so the thumb never covers what it lights.
    .onUpdate((event) => {
      lampX.value = Math.min(room.art.x + room.art.width, Math.max(room.art.x, fromX.value + event.translationX * 1.15));
      lampY.value = Math.min(room.art.y + room.art.height, Math.max(room.art.y, fromY.value + event.translationY * 1.15));
    }), [aim, fromX, fromY, lampX, lampY, room.art]);

  const pages = useMemo(() => {
    const cited = citedIn(reference, translation);
    return {
      start: [own('It is dark. You are standing in it.')],
      spots: spots.map((spot) => [quote(spot.text), from(spot.from === 'text' ? `In the text, ${cited.verse(spot.verse)}` : 'Imagined, not in the text')]),
      stay: [quote(stay.text), from(cited.verse(stay.verse))],
    };
  }, [reference, spots, stay, translation]);
  const everyPage = useMemo(() => [pages.start, ...pages.spots, pages.stay], [pages]);
  const lines = done ? pages.stay : here < 0 ? pages.start : pages.spots[here];
  const cue = done ? 'Stay here a minute. Tell Him what you saw.' : here < 0 ? 'Move the lamp. See who is there.' : all ? 'You have seen it all. Tap for the light.' : 'Keep looking around.';

  return (
    <MethodFrame screen={screen} cue={cue} says={lines.map((line) => line.text).join('. ')} done={done} onAgain={again} testID="ignatian-screen">
      <Drawing width={room.width} height={room.height}>
        <Place scene={scene} view={view} pen={pen} x={lampX} y={lampY} calm={calm} width={room.width} deep={room.height} />
        {places.map((place, index) => (found.includes(index) ? null : <Ember key={index} x={place.x} y={place.y} index={index} pen={pen} />))}
        <Lamp x={lampX} y={lampY} calm={calm} pen={pen} />
      </Drawing>
      <GestureDetector gesture={drag}><View style={StyleSheet.absoluteFill} collapsable={false} testID="ignatian-lamp">
        {all && !done ? <PressFade activeOpacity={PressOpacity.none} accessibilityRole="button" accessibilityLabel="Let the light in" onPress={light} style={StyleSheet.absoluteFill} testID="ignatian-light" /> : null}
      </View></GestureDetector>
      {done ? null : spots.map((spot, index) => (
        <PressFade
          key={spot.at}
          activeOpacity={PressOpacity.none}
          accessibilityRole="button"
          accessibilityLabel={spot.at}
          accessibilityHint="Brings the lamp here"
          onPress={() => walk(places[index].x, places[index].y, index)}
          style={[styles.spot, { left: places[index].x - Size.touch / 2, top: places[index].y - Size.touch / 2 }]}
          testID={`ignatian-spot-${index}`}
        />
      ))}
      <Stack lines={lines} all={everyPage} name={done ? 'stay' : here} rect={room.words} still={still} />
      {done ? null : <View style={[styles.dots, { left: room.words.x, width: room.words.width, top: room.foot.y + Spacing['8'] }]}><Dots count={spots.length} lit={found.length} /></View>}
    </MethodFrame>
  );
}

/** The scene, seen by the lamp: every line is as bright as it is near. */
function Place({ scene, view, pen, x, y, calm, width, deep }: { scene: Scene; view: View2D; pen: Pen; x: SharedValue<number>; y: SharedValue<number>; calm: SharedValue<number>; width: number; deep: number }) {
  const { water, rocks, parts } = scene;
  const paths = useMemo(() => parts.map((part) => ({ part, path: inPlace(part.d, view) })), [parts, view]);
  const c = useDerivedValue(() => vec(x.value, y.value));
  const r = useDerivedValue(() => (LAMP.small + (LAMP.large - LAMP.small) * calm.value) * Math.max(1, view.scale) * (1 + 0.015 * Math.sin(pen.seconds.value * 5.1) * (1 - calm.value)), [view.scale]);
  const middle = view.at(SCENE_VIEW[0] / 2, water?.y ?? 0);
  const rock = useDerivedValue(() => {
    if (!rocks) return [{ rotate: 0 }, { translateY: 0 }];
    const rough = 1 - 0.85 * calm.value;
    return [{ rotate: 0.085 * rough * Math.sin(pen.seconds.value * 1.25) }, { translateY: 7 * rough * Math.sin(pen.seconds.value * 1.6 + 1) }];
  }, [rocks]);
  const ink = { c, r, pen };
  return (
    <>
      {water ? <Water {...ink} view={view} water={water} calm={calm} width={width} deep={deep} rows={[-0.5, 0]} /> : null}
      <Group origin={vec(middle.x, middle.y)} transform={rock}>
        {paths.map(({ part, path }, index) => <Piece key={index} part={part} path={path} {...ink} />)}
      </Group>
      {water?.front ? <Water {...ink} view={view} water={water} calm={calm} width={width} deep={deep} rows={[0.55, 1, 1.5, 2.1]} solid /> : null}
    </>
  );
}

type Ink = { c: SharedValue<{ x: number; y: number }>; r: SharedValue<number>; pen: Pen };
const LIT = [0, 0.34, 0.7, 1];
/** A brush that is bright under the lamp and all but gone away from it. */
function Lit({ c, r, pen, strength }: Ink & { strength: number }) {
  const colors = [1, 0.8, 0.26, 0.09].map((share, index) => alpha(index === 0 ? pen.light : pen.line, share * strength));
  return <RadialGradient c={c} r={r} colors={colors} positions={LIT} />;
}
function Piece({ part, path, ...ink }: Ink & { part: Part; path: SkPath }) {
  return (
    <>
      {part.solid ? <Path path={path} color={ink.pen.page} /> : null}
      {part.solid ? <Path path={path}><Lit {...ink} strength={0.09} /></Path> : null}
      <Path path={path} style="stroke" strokeWidth={part.fine ? Stroke.line : Stroke.strong} strokeCap="round" strokeJoin="round"><Lit {...ink} strength={part.fine ? 0.55 : 1} /></Path>
    </>
  );
}

function Water({ c, r, pen, view, water, calm, width, deep, rows, solid = false }: Ink & { view: View2D; water: { y: number; high: number }; calm: SharedValue<number>; width: number; deep: number; rows: readonly number[]; solid?: boolean }) {
  return rows.map((row, index) => <Wave key={row} c={c} r={r} pen={pen} view={view} water={water} calm={calm} width={width} deep={deep} row={row} way={index % 2 === 0 ? 1 : -1} solid={solid} />);
}
function Wave({ c, r, pen, view, water, calm, width, deep, row, way, solid }: Ink & { view: View2D; water: { y: number; high: number }; calm: SharedValue<number>; width: number; deep: number; row: number; way: number; solid: boolean }) {
  const base = view.y + (water.y + row * 30) * view.scale;
  const line = (closed: boolean) => () => {
    'worklet';
    if (closed && !solid) return Skia.PathBuilder.Make().build();
    const high = water.high * view.scale * (1 - 0.9 * calm.value);
    const path = Skia.PathBuilder.Make();
    for (let x = -12; x <= width + 12; x += 12) {
      const phase = x / (50 * view.scale) + way * pen.seconds.value * 1.2 + row * 2.3;
      const y = base + high * (0.7 * Math.sin(phase) + 0.3 * Math.sin(phase * 2.1 + row));
      if (x === -12) path.moveTo(x, y); else path.lineTo(x, y);
    }
    if (closed) path.lineTo(width + 12, deep).lineTo(-12, deep).close();
    return path.build();
  };
  const surface = useDerivedValue(line(false), [base, view.scale, water.high, way, width]);
  const body = useDerivedValue(line(true), [base, deep, solid, view.scale, water.high, way, width]);
  return (
    <>
      {solid ? <Path path={body} color={pen.page} /> : null}
      {solid ? <Path path={body}><Lit c={c} r={r} pen={pen} strength={0.05} /></Path> : null}
      <Path path={surface} style="stroke" strokeWidth={Stroke.strong}><Lit c={c} r={r} pen={pen} strength={0.9} /></Path>
    </>
  );
}

/** Something not seen yet: the faintest spark, so nobody has to hunt in the dark. */
function Ember({ x, y, index, pen }: { x: number; y: number; index: number; pen: Pen }) {
  const lit = useDerivedValue(() => 0.45 + 0.35 * Math.sin(pen.seconds.value * 1.6 + index * 1.7), [index]);
  return <Group opacity={lit}><Glow x={x} y={y} r={14} pen={pen} strength={0.5} /><Circle cx={x} cy={y} r={2} color={pen.light} /></Group>;
}

function Lamp({ x, y, calm, pen }: { x: SharedValue<number>; y: SharedValue<number>; calm: SharedValue<number>; pen: Pen }) {
  const seen = useDerivedValue(() => 1 - calm.value);
  const pool = useDerivedValue(() => LAMP.small + 340 * calm.value);
  const strength = useDerivedValue(() => 1 - 0.45 * calm.value);
  return (
    <>
      <Glow x={x} y={y} r={pool} pen={pen} strength={0.34} opacity={strength} />
      <Group opacity={seen}>
        <Circle cx={x} cy={y} r={15} color={pen.light} style="stroke" strokeWidth={Stroke.line} opacity={0.6} />
        <Circle cx={x} cy={y} r={4} color={pen.text} />
      </Group>
    </>
  );
}

const styles = StyleSheet.create({
  spot: { position: 'absolute', width: Size.touch, height: Size.touch },
  dots: { position: 'absolute' },
});
