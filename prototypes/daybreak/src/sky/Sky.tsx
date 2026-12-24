import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAnimatedReaction, useDerivedValue, useFrameCallback, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';
import { ramp, SKY as TIME, SPREAD, WAVE } from '../motion';
import { SKY } from './shader';

/**
 * One sky under everything. It never cuts: a place asks it to move, and it springs there from the speed it already has.
 * x and y are the sun in points. `lift` is the hinge: 0 before dawn, 1 flat or no hinge.
 */
export type SkyValues = { x: number; y: number; rise: number; bloom: number; night: number; hr: number; /** How much of the story's own morning stands over the hour. */ morn: number; veil: number; lift: number; /** 1 is the sun itself. At 0 it has gone into its lamp, and only its light is left. */ disc: number; /** How much of a kept verse's gold it has taken on. */ gold: number };
type Key = keyof SkyValues;
type Store = { s: SkyValues; v: SkyValues; to: SkyValues; om: SkyValues; t: number; skipped: number };
const KEYS: Key[] = ['x', 'y', 'rise', 'bloom', 'night', 'hr', 'morn', 'veil', 'lift', 'disc', 'gold'];
const all = (n: number): SkyValues => ({ x: n, y: n, rise: n, bloom: n, night: n, hr: n, morn: n, veil: n, lift: n, disc: n, gold: n });
/** The canvas is drawn at this share of its size and scaled up. The sky is soft, so the eye can't tell and the phone stays cool. */
const SHARE = 0.5;

export type SkyHandle = {
  store: SharedValue<Store>;
  drawn: SharedValue<SkyValues & { t: number }>;
  /** A ring of light going out through the clouds from a point. `p` is 0 to 1. */
  ring: SharedValue<{ x: number; y: number; p: number }>;
  send: (from: { x: number; y: number }) => void;
  /** From React. */
  to: (o: Partial<SkyValues>, seconds?: number) => void;
  set: (o: Partial<SkyValues>) => void;
  /** From a worklet. */
  toUI: (o: Partial<SkyValues>, seconds?: number) => void;
};

export function useSky(first: Partial<SkyValues>, still: boolean): SkyHandle {
  const start: SkyValues = { x: 196, y: 372, rise: 1, bloom: 0, night: 0, hr: 0, morn: 0, veil: 1, lift: 1, disc: 1, gold: 0, ...first };
  const store = useSharedValue<Store>({ s: { ...start }, v: all(0), to: { ...start }, om: all(TIME.rate), t: 40, skipped: 0 });
  const drawn = useSharedValue<SkyValues & { t: number }>({ ...start, t: 40 });
  const quiet = useSharedValue(still);
  const ring = useSharedValue({ x: 0, y: 0, p: 1 });
  const went = useSharedValue(1);
  const origin = useSharedValue({ x: 0, y: 0 });
  useAnimatedReaction(() => went.value, (p) => { ring.value = { ...origin.value, p }; });
  useEffect(() => { quiet.set(still); }, [still, quiet]);

  useFrameCallback((frame) => {
    'worklet';
    const dt = Math.min(0.05, (frame.timeSincePreviousFrame ?? 16) / 1000);
    let moving = false;
    const now = store.value;
    const s = { ...now.s };
    const v = { ...now.v };
    for (const k of KEYS) {
      const x = s[k] - now.to[k];
      if (quiet.value) { s[k] = now.to[k]; v[k] = 0; if (x !== 0) moving = true; continue; }
      const w = now.om[k];
      const e = Math.exp(-w * dt);
      const b = v[k] + w * x;
      s[k] = now.to[k] + (x + b * dt) * e;
      v[k] = (v[k] - w * b * dt) * e;
      const near = k === 'x' || k === 'y' ? 0.05 : 0.0005;
      if (Math.abs(x) > near || Math.abs(v[k]) > near) moving = true;
    }
    // At rest only the clouds drift, which 20 frames a second is plenty for.
    const t = quiet.value ? 40 : now.t + dt;
    const skipped = moving ? 0 : now.skipped + dt;
    const draw = moving || (!quiet.value && skipped > 0.048);
    // Nothing follows the store, only `drawn`, so it is kept without telling anyone. Telling them would wake every style that holds the sky, on every frame.
    store.modify((n) => { n.s = s; n.v = v; n.t = t; n.skipped = draw ? 0 : skipped; return n; }, false);
    if (draw) drawn.value = { ...s, t };
  });

  return useMemo(() => {
    const toUI = (o: Partial<SkyValues>, seconds: number = TIME.rest) => {
      'worklet';
      const now = store.value;
      const to = { ...now.to, ...o };
      const om = { ...now.om };
      const v = { ...now.v };
      for (const k of KEYS) if (o[k] !== undefined) {
        om[k] = TIME.rate / seconds;
        // Thrown faster than its spring can hold, it would sail past and sink back. It arrives, and stays.
        const x = now.s[k] - to[k];
        if (v[k] * x < 0 && Math.abs(v[k]) > om[k] * Math.abs(x)) v[k] = -om[k] * x;
      }
      store.value = { ...now, v, to, om };
    };
    const setUI = (o: Partial<SkyValues>) => {
      'worklet';
      const now = store.value;
      const v = { ...now.v };
      for (const k of KEYS) if (o[k] !== undefined) v[k] = 0;
      const s = { ...now.s, ...o };
      store.value = { ...now, s, v, to: { ...now.to, ...o } };
      drawn.value = { ...s, t: now.t };
    };
    const send = (o: { x: number; y: number }) => { if (still) return; origin.value = o; went.value = 0; went.value = withTiming(1, { duration: WAVE.ms, easing: SPREAD }); };
    return { store, drawn, ring, send, toUI, to: (o, sec) => scheduleOnUI(toUI, o, sec), set: (o) => scheduleOnUI(setUI, o) };
  }, [store, drawn, ring, went, origin, still]);
}

const program = Skia.RuntimeEffect.Make(SKY);
if (!program) throw new Error('The sky program did not compile.');

type Uniforms = { R: number[]; px: number; T: number; rise: number; night: number; bloom: number; hr: number; morn: number; veil: number; disc: number; gold: number; sun: number[]; fade: number[]; foot: number[]; leaf: number[]; leafn: number[]; leafd: number[]; dawnat: number[]; ends: number[]; ride: number; plum: number[]; rose: number[]; wave: number[] };
/** Open, the reading's page is the sky itself, lit behind the words. Where it starts and is whole, its papers as red, green and blue from 0 to 1, and how much there is of each. */
export type Leaf = { from: number; to: number; night: number[]; day: number[]; /** The page of the reading, once it is morning. */ late: number[]; by: SharedValue<{ /** Whether that is the page on the screen. */ late: boolean; /** It thins into the sky above this height. */ top: number; /** And below the first of these, down to the second, from as strong as the third. */ ends: number[]; night: number; day: number }>; plum: number[]; rose: number[] };
const NONE = [0, 0, 0];
/** The two heights are never the same, which a shader can't be trusted with. */
const NO_FOOT = [0, 0, 1];
export const NO_END = [99998, 99999, 1];

type Props = {
  sky: SkyHandle;
  width: number;
  height: number;
  /** Draw only this much from the top, fading out between the two heights. It covers what scrolls under the sun. */
  band?: { from: number; to: number; amount: SharedValue<number>; /** It also covers what leaves by the page's foot, this tall, and rises with the page's lower edge. */ foot?: { tall: number; edge: SharedValue<number> } };
  leaf?: Leaf;
  /** Night turning to morning: how far down the light has come up to, and how tall its edge is. */
  dawn?: { front: SharedValue<number>; /** Where the sun is across the screen. On a phone's page it keeps clear of the words, and the sky's own sun behind the page goes with it. */ x: SharedValue<number>; soft: number; /** How far below the light's edge the sun is, as a share of the height. */ ride: number };
  /** The page hides all of it, so there is nothing to draw. */
  covered?: SharedValue<boolean>;
  /** How much of the sun itself this sky shows, from 0 to 1. A lifted page takes the sun up with its own strip of sky, and there is only one. */
  sun?: SharedValue<number>;
};

export function Sky({ sky, width, height, band, leaf, dawn, covered, sun }: Props) {
  const { drawn, ring } = sky;
  const from = band?.from ?? 0;
  const to = band?.to ?? 1;
  const amount = band?.amount;
  const foot = band?.foot;
  const uniforms = useSharedValue<Uniforms>({ R: [width * SHARE, height * SHARE], px: SHARE, T: 40, rise: 0, night: 0, bloom: 0, hr: 0, morn: 0, veil: 1, disc: 1, gold: 0, sun: [0, height * 2], fade: [band ? 1 : 0, from, to], foot: NO_FOOT, leaf: [0, 1, 0, 0], leafn: NONE, leafd: NONE, dawnat: [0, 1, 0], ends: NO_END, ride: 0, plum: NONE, rose: NONE, wave: [0, 0, 0, 0] });
  useAnimatedReaction(() => {
    // A band nobody can see isn't drawn.
    if ((amount && amount.value === 0) || covered?.value) return null;
    const s = drawn.value;
    const g = ring.value;
    // While the phone unfolds the sun is held lower and the day is held back, so the hands raise it.
    const y = s.y + Math.max(0, height * 0.93 - s.y) * 0.85 * (1 - ramp(0, 1, s.lift));
    return {
      R: [width * SHARE, height * SHARE], px: SHARE, T: s.t, rise: Math.min(s.rise, ramp(0.04, 0.8, s.lift)), night: s.night, bloom: s.bloom,
      hr: s.hr, morn: s.morn, veil: s.veil, disc: s.disc * (sun?.value ?? 1), gold: s.gold, sun: [dawn?.x.value ?? s.x, y],
      // Until the light has come up the page, the strip melts into the night over its full height. It has no edge then.
      fade: [band ? 1 : 0, from * (1 - ramp(to, height * 0.6, dawn?.front.value ?? 0)), to],
      foot: foot ? [1, height - foot.edge.value - foot.tall, height - foot.edge.value - foot.tall * 0.2] : NO_FOOT,
      leaf: leaf ? [leaf.from, leaf.to, leaf.by.value.night, leaf.by.value.day] : [0, 1, 0, 0], leafn: leaf?.night ?? NONE, leafd: (leaf?.by.value.late ? leaf.late : leaf?.day) ?? NONE,
      dawnat: [dawn?.front.value ?? 0, dawn?.soft ?? 1, leaf?.by.value.top ?? 0], ends: leaf?.by.value.ends ?? NO_END, ride: dawn?.ride ?? 0, plum: leaf?.plum ?? NONE, rose: leaf?.rose ?? NONE,
      wave: [g.x, g.y, g.p * WAVE.reach, g.p >= 1 ? 0 : WAVE.light * (1 - g.p) * (1 - g.p) * (1 - ramp(WAVE.spent[0], WAVE.spent[1], g.p)) * Math.min(1, g.p * 8)],
    };
  }, (next) => { if (next) uniforms.value = next; }, [width, height, from, to, band, leaf, dawn, covered, sun]);
  const h = band && !foot ? Math.min(height, to) : height;
  const opacity = useDerivedValue(() => (amount ? amount.value : 1), [amount]);
  return (
    <View pointerEvents="none" accessible={false} style={[styles.clip, { width, height: h }]}>
      <View style={{ width: width * SHARE, height: h * SHARE, transform: [{ scale: 1 / SHARE }], transformOrigin: 'top left' }}>
        <Canvas style={styles.fill}>
          <Fill opacity={opacity}>
            <Shader source={program!} uniforms={uniforms} />
          </Fill>
        </Canvas>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 }, clip: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' } });
