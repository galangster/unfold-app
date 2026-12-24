import * as Haptics from 'expo-haptics';
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

/**
 * What the hand feels. Few, soft, and only when light gathers or something lands.
 * Swells need the small native module in modules/swell. Without it the landings are still felt.
 */
type Curve = [seconds: number, strength: number][];
type Taps = [seconds: number, strength: number, sharpness: number][];
type Native = { isSupported: () => boolean; play: (curve: number[][], taps: number[][]) => void; stop: () => void };
const native = Platform.OS === 'ios' ? requireOptionalNativeModule<Native>('Swell') : null;
const swells = native?.isSupported() ?? false;
const can = Platform.OS === 'ios';
const { Soft, Light } = Haptics.ImpactFeedbackStyle;

function play(curve: Curve, taps: Taps, style: Haptics.ImpactFeedbackStyle) {
  if (swells) { native!.play(curve, taps); return; }
  if (can) for (const [at] of taps) setTimeout(() => void Haptics.impactAsync(style).catch(() => undefined), at * 1000);
}

export const feel = {
  /** The sun coming up, and one soft touch as it comes to rest. */
  sunrise: (seconds: number) => play([[0, 0], [seconds * 0.35, 0.1], [seconds * 0.75, 0.32], [seconds, 0.12], [seconds + 0.25, 0]], [[seconds, 0.45, 0.1]], Soft),
  /** Light running along a verse for as long as it runs, then it is kept. */
  keep: (seconds: number) => play([[0, 0.08], [seconds * 0.8, 0.24], [seconds, 0]], [[seconds, 0.6, 0.35]], Light),
  /** Two slow touches with the light between them. */
  amen: (dawn: number) => play([[0, 0.12], [dawn, 0.5], [dawn + 0.5, 0.3], [dawn + 1.5, 0]], [[0, 0.6, 0.05], [dawn, 0.75, 0.05]], Soft),
  /** The spark becoming today. */
  kindle: () => play([[0, 0.4], [0.12, 0.25], [0.5, 0]], [[0, 0.65, 0.5]], Light),
  /** A finger on something that will answer. */
  press: () => play([], swells ? [[0, 0.28, 0.45]] : [], Soft),
  /** Light drawn in for as long as a finger stays. */
  gather: (seconds: number) => play([[0, 0.05], [seconds, 0.6], [seconds + 0.4, 0.45], [seconds + 2, 0]], [], Soft),
  /** A page coming to rest. */
  land: () => play([], [[0, 0.42, 0.2]], Light),
  soft: () => play([], [[0, 0.5, 0.05]], Soft),
  /** One size to the next. */
  tick: () => { if (can) void Haptics.selectionAsync().catch(() => undefined); },
  stop: () => { if (swells) native!.stop(); },
};
