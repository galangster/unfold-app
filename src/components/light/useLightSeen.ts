import { useContext, useEffect, useState } from 'react';
import { NavigationContext } from 'expo-router/react-navigation';
import { useAppForegrounded } from '@/hooks/useAppForegrounded';
import { useLowPowerMode } from '@/hooks/useLowPowerMode';

/**
 * Whether light that never stops moving is worth moving: its screen is in front,
 * the app is open and the phone is not saving power. Something outside every
 * screen, such as an overlay, counts as in front. Light that comes to rest by
 * itself may finish its way while the phone saves power (`savingToo`).
 */
export function useLightSeen(savingToo = false): boolean {
  const navigation = useContext(NavigationContext);
  const foregrounded = useAppForegrounded();
  const saving = useLowPowerMode();
  const [focused, setFocused] = useState(() => navigation?.isFocused() ?? true);

  useEffect(() => {
    if (!navigation) return;
    const offs = [
      navigation.addListener('focus', () => setFocused(true)),
      navigation.addListener('blur', () => setFocused(false)),
    ];
    return () => offs.forEach((off) => off());
  }, [navigation]);

  return focused && foregrounded && (savingToo || saving !== true);
}
