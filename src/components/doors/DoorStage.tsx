import { useEffect, useMemo, useState } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import type { SharedValue } from 'react-native-reanimated';
import { useLight } from '@/components/light/useLight';
import { channels } from '@/components/light/LightField';
import { useLightSeen } from '@/components/light/useLightSeen';
import { Flow, Sunlit } from '@/constants/light';
import { loadDoor } from '@/lib/doors/load';
import type { DoorPlace } from '@/lib/doors/openings';
import type { TowerScene } from '@/lib/doors/scene';
import type { PathPage } from '@/lib/path-land';
import { logger } from '@/lib/logger';
import { useTheme } from '@/lib/theme';
import { DoorPainter, type Channels } from './door-painter';

/** Two dots to a point: on a screen with three the lines look the same, and there is less than half to draw. */
const DENSITY = 2;
/** Its edges are drawn this many times finer than its dots. */
const FINE = 4;
/** A page with more dots than this, on an iPad, gets half of that: its memory grows with both. */
const MANY_DOTS = 3_000_000;
/** After a pause it goes on from where it was, and doesn't jump (ms). */
const LONGEST_STEP = 50;
/** The words don't wait longer than this for a picture (ms). */
const PATIENCE = 3000;
/** Less than this can't be seen in how strong words are. */
const HARDLY = 0.004;

/**
 * Where the tower is drawn. It keeps the clock of the scene: sixty times a
 * second at most, only while the screen is in front, and not at all once
 * everything has come to rest and the lines no longer flow, which under Reduce
 * Motion they never do. A phone that can't
 * draw it still has every word and button, over the dark.
 */
export function DoorStage({ scene, page, said, covered }: {
  scene: TowerScene;
  page: PathPage;
  /** How much of its words the door in front has. */
  said: SharedValue<number>;
  /** Something stands over all of it, so it waits. */
  covered: boolean;
}) {
  const { colors } = useTheme();
  const { light } = useLight();
  const flows = useLightSeen();
  const seen = useLightSeen(true) && !covered;
  const [painter, setPainter] = useState<DoorPainter | null>(null);
  const [drawn, setDrawn] = useState<{ on: ExpoWebGLRenderingContext; size: string } | null>(null);
  /** The tower and the first door are there, or never will be. */
  const [ready, setReady] = useState(false);
  const { width, height } = page;
  // What it draws on keeps the size it was made with, so a folded or turned phone gets a new one.
  const size = `${width} ${height}`;
  const context = drawn?.size === size ? drawn.on : null;
  // Its view is gone, so it can't be used again should the phone come back to that size.
  if (drawn && !context) setDrawn(null);
  const shrunk = Math.min(1, DENSITY / PixelRatio.get());
  const inks = useMemo(() => ({
    line: channels(colors.accent) as unknown as Channels,
    light: channels(light) as unknown as Channels,
    page: channels(colors.background) as unknown as Channels,
    warm: channels(Sunlit.warm) as unknown as Channels,
  }), [colors.accent, colors.background, light]);

  // ── What it draws with ──
  // Making a painter asks the graphics chip many things, and iOS answers none while the app isn't in front: all of
  // the app would stand still until then. So one is begun, or made anew in other colors, only while the screen is seen.
  const [begun, setBegun] = useState<{ on: ExpoWebGLRenderingContext; inks: typeof inks; page: PathPage } | null>(null);
  if (seen && context && (begun?.on !== context || begun.inks !== inks || begun.page !== page)) setBegun({ on: context, inks, page });
  const draws = begun?.on === context ? begun : null;
  // What the drawing says of its own size has lost a dot to rounding on the largest iPhones.
  const dots = shrunk * PixelRatio.get();
  useEffect(() => {
    if (!draws) return;
    let made: DoorPainter;
    try {
      made = new DoorPainter(draws.on, draws.page, draws.inks, Math.round(draws.page.width * dots), Math.round(draws.page.height * dots));
    } catch (error) {
      logger.warn('[doors] this phone can’t draw them', error);
      setReady(true);
      return;
    }
    setPainter(made);
    return () => {
      setPainter(null);
      made.dispose();
    };
  }, [dots, draws]);

  // Another tower is drawn with the same painter, which only needs the doors it doesn't have yet.
  useEffect(() => {
    if (!painter) return;
    let gone = false;
    const add = async (name: DoorPlace | 'tower') => {
      if (painter.has(name)) return;
      try {
        const model = await loadDoor(name);
        if (gone || painter.has(name)) return;
        painter.add(name, model);
        scene.wakes();
      } catch (error) {
        logger.warn(`[doors] ${name} is missing`, error);
      }
    };
    void (async () => {
      // The door in front first, then the ones beside it.
      const { doors, index } = scene;
      const nearest = doors.map(({ place }, at) => ({ place, away: Math.min(Math.abs(at - index), doors.length - Math.abs(at - index)) })).sort((one, other) => one.away - other.away);
      await Promise.all([add('tower'), add(nearest[0].place)]);
      if (gone) return;
      setReady(true);
      for (const { place } of nearest.slice(1)) {
        if (gone) return;
        await add(place);
      }
    })();
    return () => { gone = true; };
  }, [painter, scene]);

  useEffect(() => {
    if (ready || !seen) return;
    const timer = setTimeout(() => setReady(true), PATIENCE);
    return () => clearTimeout(timer);
  }, [ready, seen]);

  // ── The clock ──
  useEffect(() => {
    if (!ready || !seen) return;
    let asked = 0;
    let before: number | null = null;
    let owed = 0;
    let idle = 0;
    const frame = (now: number) => {
      asked = 0;
      owed += Math.min(before === null ? Flow.frame : now - before, LONGEST_STEP);
      before = now;
      // A screen that is drawn twice as often waits for its second frame.
      if (owed >= Flow.frame * 0.75) {
        idle += owed;
        const moves = flows && !scene.still && idle < Flow.lasts;
        scene.step(owed, moves);
        owed = 0;
        if (Math.abs(said.value - scene.said) > HARDLY) said.value = scene.said;
        if (painter && context) {
          painter.paint(scene.frame());
          context.endFrameEXP();
        }
        if (!moves && scene.rests) {
          said.value = scene.said;
          before = null;
          return;
        }
      }
      asked = requestAnimationFrame(frame);
    };
    scene.wakes = () => {
      idle = 0;
      if (!asked) asked = requestAnimationFrame(frame);
    };
    scene.wakes();
    return () => {
      scene.wakes = () => {};
      cancelAnimationFrame(asked);
    };
  }, [context, flows, painter, ready, said, scene, seen]);

  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <GLView
        key={size}
        msaaSamples={width * height * (PixelRatio.get() * shrunk) ** 2 > MANY_DOTS ? FINE / 2 : FINE}
        onContextCreate={(on) => setDrawn({ on, size })}
        style={[styles.stage, { width: width * shrunk, height: height * shrunk, transform: [{ scale: 1 / shrunk }] }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { transformOrigin: 'top left' },
});
