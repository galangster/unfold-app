import renderer, { act } from 'react-test-renderer';
import { StyleSheet } from 'react-native';
import { Flow } from '@/constants/light';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: 'View' },
  Easing: { bezier: () => 0, inOut: () => 0, out: () => 0, in: () => 0, ease: 0, quad: 0, linear: 0 },
  cancelAnimation: jest.fn(),
  interpolate: (at: number, [a, b]: number[], [c, d]: number[]) => c + (d - c) * Math.min(1, Math.max(0, (at - a) / (b - a))),
  useAnimatedStyle: (make: () => object) => make(),
  useDerivedValue: (make: () => unknown) => ({ get value() { return make(); } }),
  useSharedValue: (value: unknown) => require('react').useRef({ value }).current,
  withTiming: jest.fn((to: unknown) => to),
}));
jest.mock('@/components/light/LightField', () => ({ LightField: 'LightField' }));
jest.mock('@/components/light/useLightSeen', () => ({ useLightSeen: () => true }));
jest.mock('../morning-lines', () => ({ morningEffect: (name: string) => name }));

const { MorningLines } = jest.requireActual('../MorningLines') as typeof import('../MorningLines');
const { withTiming } = jest.requireMock('react-native-reanimated');
const HEIGHT = require('react-native').Dimensions.get('window').height as number;

function draw(up: number, still = false) {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<MorningLines name="dawn" lift={{ value: -up } as never} enough={-120} still={still} />); });
  const field = tree.root.find((node) => (node.type as unknown) === 'LightField').props;
  const place = tree.root.find((node) => (node.type as unknown) === 'View').props;
  return { field, style: StyleSheet.flatten(place.style) as { opacity: number; transform: { translateY: number }[] } };
}
beforeEach(() => jest.clearAllMocks());

it('fills with light as the words are lifted, and is full where they leave', () => {
  const light = [0, 60, 120, 300].map((up) => draw(up).field.uniforms.value.u_lift);
  expect(light).toEqual([0, 0.5, 1, 1]);
});

it('stays in its place on the screen while the words go up', () => {
  for (const up of [0, 90, 400]) expect(draw(up).style.transform[0].translateY).toBeCloseTo(up);
});

it('is whole while a finger holds it, then gives way before the words are gone', () => {
  expect(draw(0).style.opacity).toBe(1);
  expect(draw(150).style.opacity).toBe(1);
  const between = draw(HEIGHT * 0.6).style.opacity;
  expect(between).toBeGreaterThan(0.3);
  expect(between).toBeLessThan(0.7);
  expect(draw(HEIGHT).style.opacity).toBe(0);
});

it('has its light at once and holds still under Reduce Motion', () => {
  const { field } = draw(0, true);
  expect(withTiming).not.toHaveBeenCalled();
  expect(field.uniforms.value.u_told).toBe(1);
  expect(field.seconds.value).toBeCloseTo((Flow.still / 1000) * Flow.pace, 1);
});
