import { memo, useCallback, useEffect, useMemo } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { Canvas } from '@shopify/react-native-skia';
import { useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { SceneMove } from '@/constants/light';
import { Corner } from '@/constants/radius';
import { Size, Spacing, Stroke } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import type { DoorPlace, Place, SkyPlace } from '@/lib/meditation/places';
import { useTheme } from '@/lib/theme';
import { Scene, SKY_SIZE, useSceneInks, type Box, type SceneInks } from './scenes/Scene';
import { doorEffect, skyEffect } from './scenes/scenes';

/** Each tile starts a little after the one before it, as shares of the whole. */
const COMES = { each: 0.066, share: 0.4 } as const;
/** A door is drawn about ninety of its own points to each side. */
const DOOR_ROOM = 186;
/** Where a door's middle lies under the middle of its box, in its own points. */
const DOOR_DROP = 8;
const DOOR_EDGE = 16;
/** The room under a door for its name. */
const NAME_ROOM = Size.touch;
const AJAR = 0.5;

/** `from` is the touch on the page, or null when it was opened without one. */
export type Enter = (place: Place, from: readonly [number, number] | null) => void;

/** How much of the one at `index` has come. */
const comeOf = (all: number, index: number) => {
  'worklet';
  const own = Math.min(1, Math.max(0, (all - index * COMES.each) / COMES.share));
  return own * own * (3 - 2 * own);
};

/** They come once, when the page is first seen. */
export function useComing(): SharedValue<number> {
  const { reducedMotion } = useAccessibleAnimation();
  const come = useSharedValue(reducedMotion ? 1 : 0);
  useEffect(() => {
    come.value = reducedMotion ? 1 : withTiming(1, SceneMove.tiles);
  }, [come, reducedMotion]);
  return come;
}

interface GridProps<T extends Place> {
  places: readonly T[];
  width: number;
  columns: number;
  seconds: SharedValue<number>;
  come: SharedValue<number>;
  onEnter: Enter;
}

const cellsOf = (count: number, columns: number, width: number, height: number, gap: number): readonly Box[] => {
  const each = (width - gap * (columns - 1)) / columns;
  return Array.from({ length: count }, (_, i) => [(i % columns) * (each + gap), Math.floor(i / columns) * (height + gap), each, height] as const);
};

const useEnter = (place: Place, onEnter: Enter) =>
  useCallback(({ nativeEvent }: GestureResponderEvent) => {
    // TalkBack and a keyboard press without saying where.
    const { pageX, pageY } = nativeEvent;
    onEnter(place, Number.isFinite(pageX) && Number.isFinite(pageY) ? [pageX, pageY] : null);
  }, [onEnter, place]);

function SkyDrawing({ place, box, index, inks, seconds, come }: { place: SkyPlace; box: Box; index: number; inks: SceneInks; seconds: SharedValue<number>; come: SharedValue<number> }) {
  const unit = box[2] / SKY_SIZE.width;
  const { shows } = place;
  const told = useDerivedValue(() => ({ u_told: comeOf(come.value, index), u_view: [0, shows, unit, 0] }));
  const effect = useMemo(() => skyEffect(place.scene), [place.scene]);
  return <Scene effect={effect} box={box} area={SKY_AREA} inks={inks} seconds={seconds} told={told} corner={Corner.card} />;
}
const SKY_AREA = [SKY_SIZE.width, SKY_SIZE.height] as const;

function SkyName({ place, box, onEnter }: { place: SkyPlace; box: Box; onEnter: Enter }) {
  const { colors } = useTheme();
  const [left, top, width, height] = box;
  return (
    <PressFade
      onPress={useEnter(place, onEnter)}
      accessibilityRole="button"
      accessibilityLabel={place.name}
      accessibilityHint="Shows meditations for this feeling"
      style={[styles.sky, { left, top, width, height, borderColor: colors.border }]}
      testID={`meditate-sky-${place.id}`}
    >
      <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={TextCap.control} style={[styles.skyName, { color: colors.text }]}>{place.name}</Text>
    </PressFade>
  );
}

/** Ten skies, each a way someone feels. */
export const SkyTiles = memo(function SkyTiles({ places, width, columns, seconds, come, onEnter }: GridProps<SkyPlace>) {
  const inks = useSceneInks();
  const height = Math.max(Size.rowTall + Spacing['5'], Math.round((width / columns) * 0.47));
  const cells = useMemo(() => cellsOf(places.length, columns, width, height, Spacing['2']), [columns, height, places.length, width]);
  const tall = Math.ceil(places.length / columns) * (height + Spacing['2']) - Spacing['2'];
  return (
    <View style={{ width, height: tall }}>
      <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
        {places.map((place, i) => <SkyDrawing key={place.id} place={place} box={cells[i]!} index={i} inks={inks} seconds={seconds} come={come} />)}
      </Canvas>
      {places.map((place, i) => <SkyName key={place.id} place={place} box={cells[i]!} onEnter={onEnter} />)}
    </View>
  );
});

function DoorDrawing({ place, box, index, ajar, inks, seconds, come }: { place: DoorPlace; box: Box; index: number; ajar: boolean; inks: SceneInks; seconds: SharedValue<number>; come: SharedValue<number> }) {
  const unit = Math.min(box[2], box[3]) / DOOR_ROOM;
  const area = useMemo(() => [box[2] / unit, box[3] / unit] as const, [box, unit]);
  const told = useDerivedValue(() => ({
    u_told: comeOf(come.value, index),
    u_view: [0, 0, unit, 0],
    u_c: [area[0] / 2, area[1] / 2 + DOOR_DROP],
    u_open: ajar ? AJAR : 0,
  }));
  const effect = useMemo(() => doorEffect(place.scene), [place.scene]);
  return <Scene effect={effect} box={box} area={area} inks={inks} seconds={seconds} told={told} edge={DOOR_EDGE} />;
}

function DoorName({ place, box, ajar, onEnter }: { place: DoorPlace; box: Box; ajar: boolean; onEnter: Enter }) {
  const { colors } = useTheme();
  const [left, top, width, height] = box;
  return (
    <PressFade
      onPress={useEnter(place, onEnter)}
      accessibilityRole="button"
      accessibilityLabel={place.name}
      accessibilityHint={place.line}
      style={[styles.door, { left, top, width, height }]}
      testID={`meditate-door-${place.id}`}
    >
      <Text maxFontSizeMultiplier={TextCap.control} style={[styles.doorName, { color: ajar ? colors.accent : colors.text }]}>{place.name}</Text>
    </PressFade>
  );
}

/** Nine doors, each a place of its own. The one for this hour stands ajar. */
export const DoorTiles = memo(function DoorTiles({ places, width, columns, seconds, come, onEnter, ajar }: GridProps<DoorPlace> & { ajar: string | null }) {
  const inks = useSceneInks();
  const drawn = Math.round((width - Spacing['2'] * (columns - 1)) / columns);
  const cells = useMemo(() => cellsOf(places.length, columns, width, drawn + NAME_ROOM, Spacing['2']), [columns, drawn, places.length, width]);
  const boxes = useMemo(() => cells.map(([x, y, w]): Box => [x, y, w, drawn]), [cells, drawn]);
  const tall = Math.ceil(places.length / columns) * (drawn + NAME_ROOM + Spacing['2']) - Spacing['2'];
  return (
    <View style={{ width, height: tall }}>
      <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
        {places.map((place, i) => <DoorDrawing key={place.id} place={place} box={boxes[i]!} index={i} ajar={place.id === ajar} inks={inks} seconds={seconds} come={come} />)}
      </Canvas>
      {places.map((place, i) => <DoorName key={place.id} place={place} box={cells[i]!} ajar={place.id === ajar} onEnter={onEnter} />)}
    </View>
  );
});

const styles = StyleSheet.create({
  sky: { position: 'absolute', justifyContent: 'flex-end', paddingHorizontal: Spacing['4'], paddingBottom: Spacing['3'], borderRadius: Corner.card, borderWidth: Stroke.hair },
  skyName: { ...Type.block.title.xl },
  door: { position: 'absolute', justifyContent: 'flex-end', alignItems: 'center' },
  doorName: { ...Type.block.title.lg, minHeight: NAME_ROOM - Spacing['1'], textAlign: 'center' },
});
