import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Measure, Spacing } from '@/constants/spacing';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useTabBarContentHeight } from '@/hooks/useSideRail';
import { adaptivePaneLane, resolveAdaptivePanes } from '@/lib/adaptive-layout';
import { useAmbientSoundChrome } from '@/lib/ambient-sound-chrome';
import { useFloatingFloor } from '@/lib/floating-floor';

/**
 * Where something may float at the foot of the page: above the home indicator,
 * the lamp, a note set aside and the players, inside the safe area, and beside the fold on an
 * open folding phone. The player itself passes `over: 'page'`.
 */
export function useFloatingPlace({ maxWidth = Measure.dock, over = 'player' }: { maxWidth?: number; over?: 'page' | 'player' } = {}) {
  const insets = useSafeAreaInsets();
  const layout = useAdaptiveLayout();
  const lamp = useTabBarContentHeight();
  const player = useAmbientSoundChrome((chrome) => chrome.playerDockHeight);
  const lane = adaptivePaneLane(layout, resolveAdaptivePanes(layout), { margin: Spacing[4], maxWidth });
  const note = useFloatingFloor((floor) => floor.note);
  const narration = useFloatingFloor((floor) => floor.narration);
  const above = [note, narration, over === 'player' ? player : 0].reduce((sum, height) => sum + (height > 0 ? height + Spacing[2] : 0), 0);
  return { ...lane, bottom: insets.bottom + Spacing[2] + lamp + above };
}
