import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { adaptiveSheetPlacement } from '@/lib/adaptive-layout';

/** Where a bottom sheet sits across the window: clear of both side insets, and centered where the window is wide. */
export function useSheetPlacement(): { left: number; width: number } {
  return adaptiveSheetPlacement(useAdaptiveLayout());
}
