import { Dimensions } from 'react-native';

export interface SkyFrame { x: number; y: number; width: number; height: number }

let last: { frame: SkyFrame; window: { width: number; height: number } } | null = null;

/** Today says where its sky is, so the finish can open on the same horizon. */
export function publishSkyFrame(frame: SkyFrame) {
  if (frame.width <= 0 || frame.height <= 0) return;
  const { width, height } = Dimensions.get('window');
  last = { frame, window: { width, height } };
}

let measure: ((done: () => void) => void) | null = null;

/** Today's sky can be asked where it is, not only when it is laid out: scrolling moves it without a new layout. */
export function watchSky(asked: (done: () => void) => void): () => void {
  measure = asked;
  return () => { if (measure === asked) measure = null; };
}

/** Has Today say again where its sky is now. */
export const measureSky = () => new Promise<void>((done) => { if (measure) measure(done); else done(); });

/** Where Today's sky was last seen, unless the window has changed shape since. */
export function readSkyFrame(window: { width: number; height: number }): SkyFrame | null {
  if (!last || last.window.width !== window.width || last.window.height !== window.height) return null;
  return last.frame;
}

/** Room for a title on two lines, its day and the button. */
const WORDS = 250;
const SHORTEST = 210;
const TALLEST = 420;

/** How tall the sky is on a page that shows this much without scrolling. */
export function skyHeight(pageHeight: number): number {
  return Math.round(Math.min(TALLEST, Math.max(SHORTEST, pageHeight - WORDS)));
}
