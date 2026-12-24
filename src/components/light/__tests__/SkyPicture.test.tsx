import { StyleSheet } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { Circle, Path } from 'react-native-svg';
import { figureOutline, SKY_FIGURES } from '@/lib/sky-figures';
import type { SkyPicture as Picture } from '../SkyPicture';

// jest.setup.js stands in for the light pieces. This is the real one.
const { SkyPicture } = jest.requireActual<{ SkyPicture: typeof Picture }>('../SkyPicture');

let mockReduced = false;
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: jest.requireActual('@/constants/colors').DarkColors }) }));
jest.mock('../LightPool', () => ({ LightPool: () => null }));
jest.mock('react-native-svg', () => ({
  __esModule: true, default: 'Svg', Circle: 'Circle', Defs: 'Defs', Path: 'Path', RadialGradient: 'RadialGradient', Stop: 'Stop',
}));
jest.mock('react-native-reanimated', () => {
  const { useRef } = jest.requireActual<typeof import('react')>('react');
  return {
    __esModule: true,
    default: { View: jest.requireActual<typeof import('react-native')>('react-native').View },
    Easing: new Proxy({}, { get: () => () => 0 }),
    cancelAnimation: () => undefined,
    useSharedValue: (value: number) => useRef({ value }).current,
    useAnimatedStyle: (style: () => object) => style(),
    withDelay: jest.fn((_ms: number, value: unknown) => value),
    withTiming: jest.fn((value: unknown) => value),
  };
});
const { withDelay, withTiming } = jest.requireMock('react-native-reanimated');

const draw = (at: number) => {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<SkyPicture figure={SKY_FIGURES[at]} width={240} />); });
  return tree;
};

describe('SkyPicture', () => {
  beforeEach(() => { mockReduced = false; withDelay.mockClear(); withTiming.mockClear(); });

  it.each(SKY_FIGURES.map(({ key }, at) => [key, at] as const))('draws every star and line of %s', (_key, at) => {
    const tree = draw(at);
    const stars = tree.root.findAllByType(Circle).filter((star) => star.props.r < 5).map((star) => [star.props.cx, star.props.cy]);
    expect(stars).toEqual(SKY_FIGURES[at].points);
    expect(tree.root.findByType(Path).props.d).toBe(figureOutline(SKY_FIGURES[at]));
  });

  it.each(SKY_FIGURES.map(({ key }, at) => [key, at] as const))('lights %s a few stars at a time, evenly spaced, and the lines last', (_key, at) => {
    const tree = draw(at);
    const turns = withDelay.mock.calls.map(([ms]: [number]) => ms).sort((a: number, b: number) => a - b);
    expect(turns).toHaveLength(6);
    expect(new Set(turns.slice(1).map((ms: number, i: number) => ms - turns[i])).size).toBe(1);
    const drawings = tree.root.findAll((node) => (node.type as unknown) === 'Svg');
    const [lines, ...groups] = drawings;
    expect(lines.findAllByType(Path)).toHaveLength(1);
    groups.forEach((group) => expect(group.findAllByType(Circle).length).toBeGreaterThan(0));
  });

  it('stands complete under Reduce Motion', () => {
    mockReduced = true;
    const tree = draw(0);
    expect(withTiming).not.toHaveBeenCalled();
    const shown = tree.root.findAll((node) => typeof node.type === 'string').map((node) => StyleSheet.flatten(node.props.style)?.opacity).filter((opacity) => opacity !== undefined);
    expect(shown).toEqual(Array(6).fill(1));
  });

  it('is there at once, in two layers, as one of many', () => {
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(<SkyPicture figure={SKY_FIGURES[0]} width={120} still />); });
    expect(withTiming).not.toHaveBeenCalled();
    expect(tree.root.findAll((node) => (node.type as unknown) === 'Svg')).toHaveLength(2);
    expect(tree.root.findAllByType(Circle)).toHaveLength(SKY_FIGURES[0].points.length * 2);
  });
});
