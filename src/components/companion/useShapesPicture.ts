import { useEffect, useState } from 'react';
import { Asset } from 'expo-asset';
import { AlphaType, ColorType, Skia, type SkImage } from '@shopify/react-native-skia';
import { logger } from '@/lib/logger';

let ready: SkImage | null = null;
let loading: Promise<void> | null = null;
/** Told once it is there, also when it comes after it was given up. */
const waiting = new Set<() => void>();

const ANSWERS_WITHIN_MS = 8_000;

/** Opened once, for every companion on every screen. */
function open(): Promise<void> {
  if (!loading) {
    let gaveUp: ReturnType<typeof setTimeout> | undefined;
    // A phone may never answer. Then it counts as failed too.
    const tooLong = new Promise<void>((resolve) => { gaveUp = setTimeout(resolve, ANSWERS_WITHIN_MS); });
    loading = Promise.race([load(), tooLong]).finally(() => {
      clearTimeout(gaveUp);
      // One that failed can be asked for again.
      loading = null;
    });
  }
  return loading;
}

async function load(): Promise<void> {
  try {
    const { localUri } = await Asset.fromModule(require('../../../assets/companion/shapes.webp')).downloadAsync();
    if (!localUri) return;
    const picture = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(localUri));
    ready ??= picture;
    if (ready) waiting.forEach((take) => take());
  } catch (error) {
    logger.warn('[Companion] shapes did not load', error);
  }
}

let blank: SkImage | null = null;
/** One dark point, for a shader that has to have a picture. */
export function noShapes(): SkImage | null {
  blank ??= Skia.Image.MakeImage({ width: 1, height: 1, alphaType: AlphaType.Opaque, colorType: ColorType.RGBA_8888 }, Skia.Data.fromBytes(new Uint8Array([0, 0, 0, 255])), 4);
  return blank;
}

/** Long enough for the picture to open, too short to be missed. */
const PATIENCE_MS = 400;
/** When it is tried again, each time after the one before failed. */
const AGAIN_MS = [1_000, 5_000, 30_000, 120_000];

/** The picture every shape but the pearl is drawn from. `isLate` once it is worth being a pearl until it comes. */
export function useShapesPicture(): { shapes: SkImage | null; isLate: boolean } {
  const [shapes, setShapes] = useState(ready);
  const [isLate, setIsLate] = useState(false);
  useEffect(() => {
    if (shapes) return;
    let isHere = true;
    let again: ReturnType<typeof setTimeout> | undefined;
    const take = () => setShapes(ready);
    waiting.add(take);
    const ask = (tries: number) => {
      void open().then(() => {
        if (!isHere) return;
        if (ready) return take();
        setIsLate(true);
        if (tries < AGAIN_MS.length) again = setTimeout(() => ask(tries + 1), AGAIN_MS[tries]);
      });
    };
    ask(0);
    const patience = setTimeout(() => setIsLate(true), PATIENCE_MS);
    return () => {
      isHere = false;
      waiting.delete(take);
      clearTimeout(patience);
      clearTimeout(again);
    };
  }, [shapes]);
  return { shapes, isLate };
}
