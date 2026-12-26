import { act, renderHook } from '@testing-library/react-native';
import { Spacing } from '@/constants/spacing';
import { useAmbientPlayerScrollPadding, useAmbientSoundChrome } from '@/lib/ambient-sound-chrome';
import { useFloatingFloor } from '@/lib/floating-floor';

afterEach(() => {
  useFloatingFloor.setState({ note: 0, voice: 0 });
  useAmbientSoundChrome.getState().setPlayerDockHeight(0);
});

it('leaves room at the end of a page for the player, a note set aside and a reading that is heard', async () => {
  const { result } = await renderHook(() => useAmbientPlayerScrollPadding(100));
  expect(result.current).toBe(100);

  await act(async () => useFloatingFloor.setState({ note: 64 }));
  expect(result.current).toBe(100 + 64 + Spacing[4]);

  await act(async () => useAmbientSoundChrome.getState().setPlayerDockHeight(80));
  expect(result.current).toBe(100 + 80 + 64 + 2 * Spacing[4]);

  await act(async () => useFloatingFloor.setState({ voice: 56 }));
  expect(result.current).toBe(100 + 80 + 64 + 56 + 3 * Spacing[4]);
});
