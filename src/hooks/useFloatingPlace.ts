import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Measure, Spacing } from '@/constants/spacing';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useTabBarContentHeight } from '@/hooks/useSideRail';
import { adaptiveFloatLane } from '@/lib/adaptive-layout';
import { useAmbientSoundChrome } from '@/lib/ambient-sound-chrome';
import { useFloatingFloor } from '@/lib/floating-floor';

/**
 * Where something may float at the foot of the page: above the home indicator,
 * the lamp, a note set aside, the player and the reading being heard, in the middle of the
 * window, or beside the fold on an open folding phone. The player itself passes
 * `over: 'page'`, and the bar of the reading `over: 'player'`.
 */
export function useFloatingPlace({ maxWidth = Measure.dock, over = 'voice' }: { maxWidth?: number; over?: 'page' | 'player' | 'voice' } = {}) {
  const insets = useSafeAreaInsets();
  const layout = useAdaptiveLayout();
  const lamp = useTabBarContentHeight();
  const player = useAmbientSoundChrome((chrome) => chrome.playerDockHeight);
  const lane = adaptiveFloatLane(layout, { margin: Spacing[4], maxWidth });
  const note = useFloatingFloor((floor) => floor.note);
  const voice = useFloatingFloor((floor) => floor.voice);
  const above = [note, over === 'page' ? 0 : player, over === 'voice' ? voice : 0].reduce((sum, height) => sum + (height > 0 ? height + Spacing[2] : 0), 0);
  return { ...lane, bottom: insets.bottom + Spacing[2] + lamp + above };
}
