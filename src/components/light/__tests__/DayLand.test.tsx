import renderer, { act } from 'react-test-renderer';
import { LANDS, LAND_RESTS } from '@/lib/day-lands';

jest.mock('@shopify/react-native-skia', () => ({
  Canvas: 'Canvas', Group: 'Group', Path: 'Path', RadialGradient: 'RadialGradient',
}));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: { accent: '#C8A55C', background: '#0A0A0A' } }) }));
jest.mock('react-native-reanimated', () => {
  const { useRef } = require('react');
  const curve = () => (t: number) => t;
  return {
    __esModule: true,
    Easing: { bezier: curve, inOut: curve, out: curve, in: curve, ease: curve(), quad: curve(), linear: curve() },
    cancelAnimation: jest.fn(),
    interpolate: (at: number, [a, b]: number[], [c, d]: number[]) => c + (d - c) * Math.min(1, Math.max(0, (at - a) / (b - a))),
    useDerivedValue: (make: () => unknown) => ({ value: make() }),
    useSharedValue: (start: unknown) => useRef({ value: start }).current,
    withTiming: jest.fn((to: unknown) => to),
  };
});

const { DayLand } = jest.requireActual('../DayLand') as typeof import('../DayLand');
const { withTiming } = jest.requireMock('react-native-reanimated');

const draw = (element: React.ReactElement) => {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(element); });
  return tree;
};
const all = (tree: renderer.ReactTestRenderer, type: string) => tree.root.findAll((node) => (node.type as unknown) === type);

beforeEach(() => jest.clearAllMocks());

it.each(LANDS)('draws %s at rest without moving anything', (name) => {
  const tree = draw(<DayLand name={name} width={393} height={358} still />);
  expect(all(tree, 'Path').length).toBeGreaterThan(3);
  expect(withTiming).not.toHaveBeenCalled();
});

it('at rest keeps nothing that was only passing through', () => {
  const passing = (element: React.ReactElement) => all(draw(element), 'Path').filter(({ props }) => typeof props.color === 'string' && props.opacity);
  expect(passing(<DayLand name="lanterns" width={393} height={358} still />)).toHaveLength(0);
  const skipped = passing(<DayLand name="lanterns" width={393} height={358} hurried />);
  expect(skipped.length).toBeGreaterThan(10);
  for (const { props } of skipped) expect(props.opacity.value).toBe(0);
});

it('plays through once, and a tap takes it to the same end', () => {
  const tree = draw(<DayLand name="lake" width={393} height={358} />);
  expect(withTiming).toHaveBeenCalledTimes(2);
  for (const call of withTiming.mock.calls) expect(call).toEqual([LAND_RESTS, expect.objectContaining({ duration: LAND_RESTS })]);
  withTiming.mockClear();
  act(() => { tree.update(<DayLand name="lake" width={393} height={358} hurried />); });
  // The scene goes to its end, and the wind dies down where it was rather than racing there.
  expect(withTiming.mock.calls.map(([to]: [number]) => to)).toEqual([LAND_RESTS, 0]);
  for (const [, { duration }] of withTiming.mock.calls) expect(duration).toBeLessThan(1000);
});
