import { useEffect, useState } from 'react';
import { Asset } from 'expo-asset';
import { AlphaType, ColorType, Skia, type SkImage } from '@shopify/react-native-skia';
import { logger } from '@/lib/logger';

let ready: SkImage | null = null;
let loading: Promise<void> | null = null;

/** Opened once, for every companion on every screen. */
async function load(): Promise<void> {
  try {
    const { localUri } = await Asset.fromModule(require('../../../assets/companion/shapes.webp')).downloadAsync();
    if (localUri) ready = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(localUri));
  } catch (error) {
    logger.warn('[Companion] shapes did not load', error);
  } finally {
    // It is asked for again by whoever needs it next.
    if (!ready) loading = null;
  }
}

let blank: SkImage | null = null;
/** One dark point, for a shader that has to have a picture. */
export function noShapes(): SkImage | null {
  blank ??= Skia.Image.MakeImage({ width: 1, height: 1, alphaType: AlphaType.Opaque, colorType: ColorType.RGBA_8888 }, Skia.Data.fromBytes(new Uint8Array([0, 0, 0, 255])), 4);
  return blank;
}

/** The picture every shape but the pearl is drawn from, or null until it is there. */
export function useShapesPicture(): SkImage | null {
  const [picture, setPicture] = useState(ready);
  useEffect(() => {
    if (picture) return;
    let isHere = true;
    loading ??= load();
    void loading.then(() => {
      if (isHere) setPicture(ready);
    });
    return () => {
      isHere = false;
    };
  }, [picture]);
  return picture;
}
