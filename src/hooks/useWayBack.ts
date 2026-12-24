import { useMemo } from 'react';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { useUnfoldStore } from '@/lib/store';
import { resolveWayBack, type WayBack } from '@/lib/way-back';

/** What waits for the reader in the daily reading, or null when nothing does. */
export function useWayBack(): WayBack | null {
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const currentDevotionalId = useUnfoldStore((s) => s.currentDevotionalId);
  const premiumPolicy = usePremiumAccessPolicy();
  const now = useCalendarNow();
  return useMemo(
    () => resolveWayBack({ devotionals, currentDevotionalId, premiumPolicy, now }),
    [devotionals, currentDevotionalId, premiumPolicy, now],
  );
}
