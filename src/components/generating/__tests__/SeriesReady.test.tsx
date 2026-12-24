import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { Dimensions } from 'react-native';
import { SeriesReady } from '../SeriesReady';
import { DaySky } from '@/components/light/DaySky';
import { skyFigureFor } from '@/lib/sky-figures';

jest.mock('react-native-reanimated', () => {
  const { View, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const chain: Record<string, unknown> = {};
  for (const step of ['duration', 'delay', 'easing']) chain[step] = () => chain;
  return {
    __esModule: true,
    default: { View, Text, createAnimatedComponent: (component: unknown) => component },
    Easing: new Proxy({}, { get: () => () => 0 }),
    FadeIn: chain,
    FadeInUp: chain,
    FadeInDown: chain,
    FadeOut: chain,
    cancelAnimation: () => undefined,
    interpolate: () => 0,
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: () => ({}),
    withDelay: (_ms: number, value: unknown) => value,
    withRepeat: (value: unknown) => value,
    withTiming: (value: unknown) => value,
  };
});

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ isDark: true, colors: jest.requireActual('@/constants/colors').DarkColors }),
}));
jest.mock('@/hooks/useAccessibility', () => ({
  useAccessibleAnimation: () => ({ reducedMotion: true, entering: () => undefined, exiting: () => undefined }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));

const firstDay = { title: 'The door was never locked', scriptureReference: 'Lamentations 3:22–23' };

function draw(over: Partial<React.ComponentProps<typeof SeriesReady>> = {}) {
  const onBegin = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <SeriesReady seriesId="dev-1" title="Rest for the long road" totalDays={7} firstDay={firstDay} newToTheSky onBegin={onBegin} {...over} />,
    );
  });
  const words = (node: unknown): string => {
    if (node === null || node === undefined || typeof node === 'boolean') return '';
    if (typeof node !== 'object') return String(node);
    if (Array.isArray(node)) return node.map(words).join('');
    return words((node as { children?: unknown }).children);
  };
  return { tree, onBegin, said: words(tree.toJSON()) };
}

describe('SeriesReady', () => {
  it('opens on the sky of this series, with no star yet and the first place waiting', () => {
    const sky = draw().tree.root.findByType(DaySky).props;
    expect(sky.figure).toBe(skyFigureFor('dev-1'));
    expect(sky.kept).toEqual(Array(7).fill(false));
    expect(sky.next).toBe(0);
    expect(sky.dawn).toBe('waits');
  });

  it('gives the sky up to the words when the text is large', () => {
    const real = Dimensions.get('window');
    const heightAt = (fontScale: number) => {
      const size = { width: 375, height: 667, scale: 2, fontScale };
      act(() => Dimensions.set({ window: size, screen: size }));
      return draw().tree.root.findByType(DaySky).props.height;
    };
    const [usual, large] = [heightAt(1), heightAt(3)];
    act(() => Dimensions.set({ window: real, screen: real }));
    expect(large).toBeLessThan(usual);
    expect(large).toBeGreaterThan(100);
  });

  it('typesets straight apostrophes', () => {
    expect(draw({ title: "God's own" }).said).toContain('God’s own');
  });

  it('says what Day 1 is', () => {
    const { said } = draw();
    expect(said).toContain('Your 7-day series');
    expect(said).toContain('Day 1: The door was never locked');
    expect(said).toContain('Lamentations 3:22–23');
  });

  it('says that the days draw a picture, never which one', () => {
    const { said } = draw();
    expect(said).toContain('Each day you read lights a star.');
    expect(said).toContain('on Day 7.');
    expect(said).not.toContain(skyFigureFor('dev-1').name);
  });

  it('leaves the stars out for a reader who has seen a picture, and for a single day', () => {
    expect(draw({ newToTheSky: false }).said).not.toContain('star');
    expect(draw({ totalDays: 1 }).said).not.toContain('star');
  });

  it('still opens Day 1 when the first day has not reached the store', () => {
    const { tree, onBegin, said } = draw({ firstDay: undefined });
    expect(said).not.toContain('Day 1:');
    act(() => tree.root.findAll((node) => node.props.accessibilityLabel === 'Begin Day 1' || node.props.label === 'Begin Day 1')[0].props.onPress());
    expect(onBegin).toHaveBeenCalledTimes(1);
  });
});
