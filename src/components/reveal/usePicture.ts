import { useCallback, useEffect, useRef, useState } from 'react';
import type { View } from 'react-native';
import { makeImageFromView, type SkImage } from '@shopify/react-native-skia';

/** A canvas may still be drawing its last frame when its picture is let go (ms). */
const DISPOSE_AFTER_MS = 40;

/** `late`: a newer one was asked for meanwhile, or nobody is there to see it. */
export type Taken = 'taken' | 'missed' | 'late';

/**
 * A picture of a view, for a shader to draw. `take` replaces the last one, and
 * `keep` hands it over: from then on it is the caller's to free.
 */
export function usePicture() {
  const ref = useRef<View>(null);
  const [picture, setPicture] = useState<SkImage | null>(null);
  const mounted = useRef(true);
  const held = useRef<SkImage | null>(null);
  const asked = useRef(0);

  const hold = useCallback((next: SkImage | null) => {
    const last = held.current;
    held.current = next;
    if (last) setTimeout(() => last.dispose(), DISPOSE_AFTER_MS);
  }, []);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      hold(null);
    };
  }, [hold]);

  const take = useCallback(async (): Promise<Taken> => {
    asked.current += 1;
    const mine = asked.current;
    const next = ref.current ? await makeImageFromView(ref).catch(() => null) : null;
    if (!mounted.current || mine !== asked.current) {
      next?.dispose();
      return 'late';
    }
    if (!next) return 'missed';
    hold(next);
    setPicture(next);
    return 'taken';
  }, [hold]);

  const keep = useCallback(() => {
    const image = held.current;
    held.current = null;
    return image;
  }, []);

  return { ref, picture, take, keep };
}
