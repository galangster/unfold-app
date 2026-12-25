import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Flow, LightMove, Night } from '@/constants/light';

jest.mock('react-native-reanimated', () => {
  const { useRef } = jest.requireActual<typeof import('react')>('react');
  return {
    __esModule: true,
    default: { View: 'AnimatedView' },
    Easing: { bezier: () => 0, inOut: () => 0, out: () => 0, sin: 0, linear: 0 },
    cancelAnimation: () => undefined,
    interpolate: (at: number, [from, to]: number[]) => Math.min(1, Math.max(0, (at - from) / (to - from))),
    useAnimatedStyle: (work: () => object) => work(),
    useDerivedValue: (work: () => unknown) => ({ get value() { return work(); } }),
    useSharedValue: (value: unknown) => useRef({ value }).current,
    withTiming: (to: unknown) => to,
  };
});
const mockNow = { value: 0 };
const mockSeconds = { value: 0 };
let mockSeen = true;
const mockField = jest.fn();
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: { accent: 'gold' } }) }));
jest.mock('@/components/light/useLight', () => ({ useLight: () => ({ light: 'gold', mode: 'dark' }) }));
jest.mock('@/components/light/useLightSeen', () => ({ useLightSeen: () => mockSeen }));
jest.mock('@/components/light/useFlow', () => ({ inSteps: (at: number) => at, useOpening: () => ({ now: mockNow, seconds: mockSeconds }) }));
jest.mock('@/components/light/LightField', () => ({ channels: (color: string) => color, LightField: (props: unknown) => { mockField(props); return null; } }));
jest.mock('@/components/light/light-lines', () => ({ FIELD_KIT: '', lineEffect: () => ({}) }));

const { NightSky } = jest.requireActual<typeof import('@/components/light/NightSky')>('@/components/light/NightSky');

/** How long a change takes on the clock of the stars (seconds). */
const TURNS = (LightMove.set.duration / 1000) * Flow.pace;
const FIRST = { top: 200, bottom: 600 };
const THEN = { top: 100, bottom: 700 };
const words = () => (mockField.mock.calls.at(-1)?.[0] as { uniforms: { value: { u_words: number[] } } }).uniforms.value.u_words.map(Math.round);

let tree: ReactTestRenderer;
const show = (stand: { top: number; bottom: number }) => act(() => { tree.update(<NightSky stand={stand} />); });

beforeEach(() => {
  mockSeen = true;
  mockNow.value = 0;
  mockSeconds.value = 0;
  act(() => { tree = create(<NightSky stand={FIRST} />); });
  act(() => {
    tree.root.find((node) => (node.type as unknown) === 'View' && node.props.testID === 'night-sky')
      .props.onLayout({ nativeEvent: { layout: { width: 400, height: 850 } } });
  });
  mockNow.value = Night.lasts;
  mockSeconds.value = 20;
});
afterEach(() => act(() => tree.unmount()));

it('clears around words that change place slowly, on the clock of the stars', () => {
  show(THEN);
  expect(words()).toEqual([200, 600]);
  mockSeconds.value = 20 + TURNS / 2;
  expect(words()).toEqual([150, 650]);
  mockSeconds.value = 20 + TURNS;
  expect(words()).toEqual([100, 700]);
});

it('turns back from where it is', () => {
  show(THEN);
  mockSeconds.value = 20 + TURNS / 2;
  show(FIRST);
  expect(words()).toEqual([150, 650]);
  mockSeconds.value = 20 + TURNS * 1.5;
  expect(words()).toEqual([200, 600]);
});

it('gets there on a clock of its own where the stars rest', () => {
  mockSeen = false;
  show(THEN);
  expect(words()).toEqual([100, 700]);
});

it('finishes a change that the stars stop in the middle of', () => {
  show(THEN);
  mockSeconds.value = 20 + TURNS / 2;
  expect(words()).toEqual([150, 650]);
  mockSeen = false;
  show(THEN);
  expect(words()).toEqual([100, 700]);
});
