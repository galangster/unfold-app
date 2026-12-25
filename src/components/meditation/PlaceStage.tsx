import { memo, useEffect, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { Canvas } from '@shopify/react-native-skia';
import Animated, { runOnJS, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { Passage } from '@/constants/animations';
import { SceneMove } from '@/constants/light';
import { fullness } from '@/lib/meditation/assemble';
import type { DoorPlace } from '@/lib/meditation/places';
import { Scene, SKY_SIZE, useSceneInks, type Box, type SceneInks, type Told } from './scenes/Scene';
import { doorEffect, skyEffect, type SkyName } from './scenes/scenes';

/** The soft edge of what is coming in. */
const FEATHER = 260;
/** Where a door stands, as a share of the page's height, and how large it is next to its own points. */
const DOOR = { at: 0.29, unit: 1.62, widest: 1.7, near: 7.5 } as const;

export type Layer = { key: number; from: readonly [number, number] } & ({ kind: 'sky'; scene: SkyName } | { kind: 'door'; place: DoorPlace });

interface Stand {
  width: number;
  height: number;
  /** The middle of the pane the scene stands in. */
  middle: number;
}

/** The page a door is drawn on: its unit and the middle of the door, before and after someone has walked in. */
const doorAt = ({ height, middle }: Stand, light: readonly [number, number], through: number) => {
  'worklet';
  const own = DOOR.unit * Math.min(DOOR.widest, (middle * 2) / SKY_SIZE.width, height / SKY_SIZE.height);
  const unit = own * DOOR.near ** through;
  // The light in the doorway stays where it is while everything grows around it.
  const lightAt = [middle + light[0] * own * (1 - through), height * DOOR.at + light[1] * own * (1 - through)];
  return { unit, x: lightAt[0]! - light[0] * unit, y: lightAt[1]! - light[1] * unit };
};

const farthest = ([x, y]: readonly [number, number], width: number, height: number) =>
  Math.hypot(Math.max(x, width - x), Math.max(y, height - y));

interface LayerProps extends Stand {
  layer: Layer;
  inks: SceneInks;
  seconds: SharedValue<number>;
  calm: SharedValue<number>;
  /** How far the light's breath is moved from the clock's (seconds). */
  breath: SharedValue<number>;
  through: SharedValue<number>;
  /** Where words lie, on the page: the middle and half the size. */
  words: readonly [number, number, number, number];
  still: boolean;
  onWhole: (key: number) => void;
}

function StageLayer({ layer, width, height, middle, inks, seconds, calm, breath, through, words, still, onWhole }: LayerProps) {
  const come = useSharedValue(0);
  const open = useSharedValue(still ? 1 : 0);
  const { key, kind } = layer;
  useEffect(() => {
    come.value = withTiming(1, still ? Passage.still : SceneMove[kind], (whole) => { if (whole) runOnJS(onWhole)(key); });
    if (!still) open.value = withDelay(SceneMove.stands, withTiming(1, SceneMove.opens));
  }, [come, key, kind, onWhole, open, still]);

  const [fromX, fromY] = layer.from;
  const reach = farthest(layer.from, width, height) + FEATHER;
  const light = layer.kind === 'door' ? layer.place.light : null;
  const box = useMemo((): Box => [0, 0, width, height], [height, width]);
  // A sky reaches as far to one side of its light as to the other, so where the light stands off the middle, part of it is off the page.
  const half = Math.max(middle, width - middle);
  const off = half - middle;
  const area = useMemo(() => [half * 2, height] as const, [half, height]);
  const [wordsX, wordsY, wordsHalf, wordsTall] = words;
  const told = useDerivedValue((): Told => {
    // `u_from` is on the page, whatever the size of the scene.
    const coming = still || come.value >= 1 ? [0, 0, 0, 0] : [fromX, fromY, come.value * reach, FEATHER];
    if (!light) return { u_from: coming, u_calm: calm.value, u_breath: fullness(seconds.value + breath.value), u_view: [off, 0, 1, 0], u_words: [wordsX + off, wordsY, wordsHalf, wordsTall] };
    const { unit, x, y } = doorAt({ width, height, middle }, light, through.value);
    return { u_from: coming, u_open: open.value, u_view: [0, 0, unit, 0], u_c: [x / unit, y / unit] };
  });
  const appears = useAnimatedStyle(() => ({ opacity: still ? come.value : 1 }));
  const effect = useMemo(() => (layer.kind === 'door' ? doorEffect(layer.place.scene) : skyEffect(layer.scene)), [layer]);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, appears]}>
      <Canvas style={StyleSheet.absoluteFill}>
        <Scene effect={effect} box={box} area={area} inks={inks} seconds={seconds} told={told} />
      </Canvas>
    </Animated.View>
  );
}

/**
 * The sky or the door behind the page, and what it turns into. Each new one
 * comes out of the place that was touched, over the one before it, which is let
 * go once it can't be seen any more.
 */
export const PlaceStage = memo(function PlaceStage({ layers, entered, seconds, calm, breath, words, still, onWhole, ...stand }: Stand & {
  layers: readonly Layer[];
  /** Whether someone has walked through the door. */
  entered: boolean;
  seconds: SharedValue<number>;
  calm: SharedValue<number>;
  breath: SharedValue<number>;
  words: LayerProps['words'];
  still: boolean;
  onWhole: (key: number) => void;
}) {
  const inks = useSceneInks();
  const through = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    through.value = withTiming(entered ? 1 : 0, SceneMove.through);
  }, [entered, still, through]);
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
      testID="meditate-stage"
    >
      {layers.map((layer) => (
        <StageLayer key={layer.key} layer={layer} inks={inks} seconds={seconds} calm={calm} breath={breath} through={through} words={words} still={still} onWhole={onWhole} {...stand} />
      ))}
    </Animated.View>
  );
});
