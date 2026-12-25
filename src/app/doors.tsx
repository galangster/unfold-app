import { Redirect, useLocalSearchParams } from 'expo-router';
import { Doors } from '@/components/doors/Doors';
import { useHasHydrated, useUnfoldStore } from '@/lib/store';
import { AlwaysDarkTheme } from '@/lib/theme';

/** The doors to a reader's next series. Dark in every theme, like the land behind them. */
export default function DoorsScreen() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const hydrated = useHasHydrated();
  const ready = useUnfoldStore((state) => state.user?.hasCompletedOnboarding === true);
  if (!hydrated) return null;
  if (!ready) return <Redirect href="/onboarding" />;
  return <AlwaysDarkTheme><Doors from={from} /></AlwaysDarkTheme>;
}
