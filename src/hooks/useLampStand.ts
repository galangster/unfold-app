import { useScreenReaderEnabled } from '@/hooks/useScreenReaderEnabled';
import { useSideRail } from '@/hooks/useSideRail';
import { LAMP_ROOM, type LampStand } from '@/lib/side-rail';
import { useUIState } from '@/lib/ui-state';

/** How the lamp stands. Someone who uses a screen reader can't reach a lamp that has sunk, so for them it stays up. */
export function useLampStand(): LampStand {
  const screenReader = useScreenReaderEnabled();
  const hidden = useUIState((state) => state.tabBarHidden);
  const mode = useUIState((state) => state.tabBarHideMode);
  if (!hidden) return 'up';
  if (mode === 'instant') return 'gone';
  return screenReader ? 'up' : 'low';
}

/** Room the lamp takes right now, for what floats over it: less once it has sunk, and none beside the rail. */
export function useLampRoom(): number {
  const stand = useLampStand();
  return useSideRail() ? 0 : LAMP_ROOM[stand];
}
