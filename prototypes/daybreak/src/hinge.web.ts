import { useEffect } from 'react';
import { useSharedValue } from 'react-native-reanimated';

/** In a browser a test can stand in for the hands: window.setHinge(90). */
export function useHingeAngle() {
  const hinge = useSharedValue<{ angle: number; status: string } | null>(null);
  useEffect(() => { (globalThis as unknown as { setHinge?: (a: number | null) => void }).setHinge = (a) => hinge.set(a === null ? null : { angle: a, status: 'unknown' }); }, [hinge]);
  return hinge;
}
