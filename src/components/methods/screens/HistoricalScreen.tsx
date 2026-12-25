import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Group, Paint, Picture, Skia, createPicture, type SkPath } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { useFlow } from '@/components/light/useFlow';
import { PressFade } from '@/components/ui/PressFade';
import { alpha } from '@/components/ui/utils';
import { PressOpacity, Size, Stroke } from '@/constants/spacing';
import { Tint, Veil } from '@/constants/tint';
import { Touch } from '@/lib/haptics';
import { BUILDING_ART, BUILDING_VIEW, type Building, type Face } from '../buildings';
import { citedIn } from '../kit/cited';
import { Drawing, Glow, Spark, inPlace, usePen, type Pen } from '../kit/Drawing';
import { from, own, quote } from '../kit/fit';
import { MethodFrame, StepSurface } from '../kit/MethodFrame';
import { Stack } from '../kit/Stack';
import { fitView, useRoom, type View2D } from '../kit/useRoom';
import { useSteps } from '../kit/useSteps';
import type { ShapedScreenProps } from '../ShapedScreen';

const REACH = 190;
/** How high the lid goes before it is gone (points of the drawing). */
const LIFT = 96;

/**
 * Historical and cultural study. The place the verse happens in, as a small
 * model on a table. The reader lifts the roof off, and inside are the things
 * anyone back then would have known.
 */
export function HistoricalScreen({ experience, reference, ...screen }: ShapedScreenProps<'historical_cultural'>) {
  const { still } = screen;
  const { place, line, spots, translation } = experience;
  const building: Building = BUILDING_ART[place];
  const room = useRoom({ art: 0.62 });
  const pen = usePen(useFlow(still));
  const view = useMemo(() => fitView(BUILDING_VIEW, room.art), [room.art]);
  const steps = useSteps({ count: 2, way: 'up', reach: REACH, still });
  const { at, step } = steps;
  const [here, setHere] = useState(-1);
  const [seen, setSeen] = useState<readonly number[]>([]);
  const open = step === 1;
  const all = seen.length === spots.length;

  const pages = useMemo(() => ({
    shut: [quote(line.text), from(citedIn(reference, translation).verse(line.verse))],
    spots: spots.map((spot) => [quote(spot.title), own(spot.text)]),
  }), [line, reference, spots, translation]);
  const everyPage = useMemo(() => [pages.shut, ...pages.spots], [pages]);
  const look = (index: number) => {
    Touch.select();
    setHere(index);
    if (!seen.includes(index)) setSeen([...seen, index]);
  };
  const again = () => {
    setHere(-1);
    setSeen([]);
    steps.again();
  };
  const next = () => {
    const unseen = spots.findIndex((_, index) => !seen.includes(index));
    if (!open) steps.next();
    else if (unseen >= 0) look(unseen);
  };
  const lines = open && here >= 0 ? pages.spots[here] : pages.shut;
  const cue = !open ? 'Swipe up to lift the roof.' : all ? 'Now read the line again.' : 'Tap a light to see what they knew.';
  const lid = { house: 'roof', tent: 'cloth', boat: 'deck', temple: 'roof', palace: 'roof', prison: 'roof' }[place];

  return (
    <MethodFrame screen={screen} cue={open ? cue : cue.replace('roof', lid)} says={lines.map((said) => said.text).join('. ')} done={open && all} onAgain={again} testID="historical-screen">
      <Drawing width={room.width} height={room.height}>
        <Model building={building} view={view} pen={pen} at={at} />
        {spots.map((spot, index) => (
          <Mark key={spot.at} at={at} x={view.at(...building.spots[spot.at]).x} y={view.at(...building.spots[spot.at]).y} pen={pen} on={here === index} seen={seen.includes(index)} index={index} />
        ))}
      </Drawing>
      <StepSurface steps={{ ...steps, next }} label={`A ${place}`} value={lines.map((said) => said.text).join('. ')} />
      {open ? spots.map((spot, index) => {
        const { x, y } = view.at(...building.spots[spot.at]);
        return (
          <PressFade
            key={spot.at}
            activeOpacity={PressOpacity.none}
            accessibilityRole="button"
            accessibilityLabel={spot.title}
            onPress={() => look(index)}
            style={[styles.spot, { left: x - Size.touch / 2, top: y - Size.touch / 2 }]}
            testID={`historical-spot-${index}`}
          />
        );
      }) : null}
      <View pointerEvents="none"><Stack lines={lines} all={everyPage} name={open ? here : 'shut'} rect={room.words} still={still} rest={room.aside ? 'center' : 'start'} /></View>
    </MethodFrame>
  );
}

/** Every face once, from back to front, kept as one picture: nothing in it moves by itself. */
const drawn = (faces: readonly Face[], view: View2D, pen: Pen) => {
  const parts: { path: SkPath; face: Face }[] = faces.map((face) => ({ path: inPlace(face.d, view), face }));
  return createPicture((canvas) => {
    const paint = (color: string) => {
      const made = Skia.Paint();
      made.setAntiAlias(true);
      made.setColor(Skia.Color(color));
      return made;
    };
    const page = paint(pen.page);
    const edge = paint(alpha(pen.line, pen.isDark ? Veil.muted : Veil.strong));
    const thin = paint(alpha(pen.line, Tint.bold));
    for (const stroke of [edge, thin]) {
      stroke.setStyle(1);
      stroke.setStrokeJoin(1);
      stroke.setStrokeCap(1);
      stroke.setStrokeWidth(Stroke.line);
    }
    for (const { path, face } of parts) {
      if (face.tint > 0) {
        canvas.drawPath(path, page);
        canvas.drawPath(path, paint(alpha(pen.light, face.tint * (pen.isDark ? 1 : 1.5))));
      }
      canvas.drawPath(path, face.fine ? thin : edge);
    }
  });
};

function Model({ building, view, pen, at }: { building: Building; view: View2D; pen: Pen; at: SharedValue<number> }) {
  const base = useMemo(() => drawn(building.base, view, pen), [building, pen, view]);
  const lid = useMemo(() => drawn(building.lid, view, pen), [building, pen, view]);
  const middle = view.at(178, 236);
  const lifted = useDerivedValue(() => [{ translateY: -LIFT * view.scale * Math.min(1, Math.max(0, at.value)) }], [view.scale]);
  const there = useDerivedValue(() => 1 - Math.min(1, Math.max(0, (at.value - 0.35) / 0.55)));
  const inside = useDerivedValue(() => 0.35 + 0.65 * Math.min(1, Math.max(0, at.value)));
  return (
    <>
      <Glow x={middle.x} y={middle.y} r={210 * view.scale} pen={pen} strength={pen.isDark ? 0.36 : 0.7} opacity={inside} />
      <Picture picture={base} />
      <Group transform={lifted} layer={<Paint opacity={there} />}><Picture picture={lid} /></Group>
    </>
  );
}

/** A light on something worth knowing. */
function Mark({ x, y, at, pen, on, seen, index }: { x: number; y: number; at: SharedValue<number>; pen: Pen; on: boolean; seen: boolean; index: number }) {
  const there = useDerivedValue(() => Math.min(1, Math.max(0, (at.value - 0.7) / 0.3)));
  const beat = useDerivedValue(() => (on || seen ? 1 : 0.55 + 0.35 * Math.sin(pen.seconds.value * 1.7 + index)), [index, on, seen]);
  return (
    <Group opacity={there}>
      <Spark x={x} y={y} pen={pen} r={on ? 7 : 5} reach={on ? 7 : 4} on={on ? 1 : seen ? 0.75 : beat} />
    </Group>
  );
}

const styles = StyleSheet.create({ spot: { position: 'absolute', width: Size.touch, height: Size.touch } });
