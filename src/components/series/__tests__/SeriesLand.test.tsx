import renderer, { act } from 'react-test-renderer';
import { Touch } from '@/lib/haptics';
import { SeriesLand } from '../SeriesLand';

jest.mock('react-native-reanimated', () => {
  const chain: Record<string, unknown> = {};
  for (const step of ['duration', 'easing']) chain[step] = () => chain;
  return { __esModule: true, default: { View: 'View' }, Easing: new Proxy({}, { get: () => () => (t: number) => t }), FadeOut: chain };
});
jest.mock('@/lib/haptics');
jest.mock('@/components/light/PathLand', () => ({ PathLand: () => null }));
jest.mock('@/components/light/usePathLand', () => ({ usePathLand: () => ({ seconds: { value: 0 }, uniforms: { value: {} } }) }));
jest.mock('@/lib/store', () => ({ useUnfoldStore: (read: (state: object) => unknown) => read({ user: {} }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }) }));
jest.mock('@/lib/path-sounds', () => ({ pathSounds: new Proxy({}, { get: () => () => undefined }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: jest.requireActual('@/constants/colors').DarkColors }) }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false, entering: () => undefined, exiting: () => undefined }) }));

const felt = () => Object.entries(Touch).flatMap(([name, touch]) => jest.mocked(touch).mock.calls.map(() => name));

// Generating leaves this touch to the land.
it('is felt once, as the sun comes up on a series that is ready', () => {
  jest.useFakeTimers();
  let tree!: renderer.ReactTestRenderer;
  const at = (stage: 'still' | 'wait' | 'open') => <SeriesLand stage={stage} days={7}>{null}</SeriesLand>;
  act(() => { tree = renderer.create(at('wait')); });
  act(() => tree.update(at('still')));
  expect(felt()).toEqual([]);
  act(() => tree.update(at('open')));
  act(() => tree.update(at('open')));
  expect(felt()).toEqual(['blooms']);
  act(() => tree.unmount());
  jest.useRealTimers();
});
