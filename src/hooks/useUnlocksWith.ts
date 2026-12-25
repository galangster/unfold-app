import { useEffect, useState } from 'react';
import { useAppForegrounded } from '@/hooks/useAppForegrounded';
import { unlocksWith, type UnlocksWith } from '@/lib/journal-lock';

/** How this phone unlocks, asked again on each return from its own settings. Null until it answers. */
export function useUnlocksWith(): UnlocksWith | null {
  const foregrounded = useAppForegrounded();
  const [kind, setKind] = useState<UnlocksWith | null>(null);
  useEffect(() => {
    if (!foregrounded) return;
    let isCurrent = true;
    unlocksWith().then((answer) => { if (isCurrent) setKind(answer); }, () => {});
    return () => { isCurrent = false; };
  }, [foregrounded]);
  return kind;
}
