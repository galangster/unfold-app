import { Redirect } from 'expo-router';
import { NewSeries } from '@/components/series/NewSeries';
import { AlwaysDarkTheme } from '@/lib/theme';
import { useHasHydrated, useUnfoldStore } from '@/lib/store';

/** Where a reader who has finished setup begins another series. Dark in every theme, like the land it is made in. */
export default function NewSeriesScreen() {
  const hydrated = useHasHydrated();
  const ready = useUnfoldStore((state) => state.user?.hasCompletedOnboarding === true);
  if (!hydrated) return null;
  if (!ready) return <Redirect href="/onboarding" />;
  return <AlwaysDarkTheme><NewSeries /></AlwaysDarkTheme>;
}
