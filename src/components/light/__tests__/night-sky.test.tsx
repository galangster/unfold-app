import { StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { DarkColors, LightColors } from '@/constants/colors';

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
    withDelay: (_wait: number, to: unknown) => to,
    withTiming: (to: unknown) => to,
  };
});
let mockReduced = false;
let mockDark = true;
const mockField = jest.fn();
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));
jest.mock('@/lib/theme', () => {
  const colors = jest.requireActual<typeof import('@/constants/colors')>('@/constants/colors');
  return { useTheme: () => ({ isDark: mockDark, colors: mockDark ? colors.DarkColors : colors.LightColors }) };
});
jest.mock('@/components/light/useLight', () => ({ useLight: () => ({ light: 'theme light', mode: mockDark ? 'dark' : 'light' }) }));
jest.mock('@/components/light/useLightSeen', () => ({ useLightSeen: () => true }));
jest.mock('@/components/light/LightPool', () => ({ LightPool: 'LightPool' }));
jest.mock('@/components/light/LightField', () => ({ channels: (color: string) => color, LightField: (props: unknown) => { mockField(props); return null; } }));
jest.mock('@/components/light/light-lines', () => ({ FIELD_KIT: '', lineEffect: () => ({}) }));

const { NightSky } = jest.requireActual<typeof import('@/components/light/NightSky')>('@/components/light/NightSky');

type Uniforms = { u_words: number[]; u_star: string; u_page?: string; u_sun: number; u_last: number; u_out: number; u_way: number };
const uniforms = () => (mockField.mock.calls.at(-1)?.[0] as { uniforms: { value: Uniforms } }).uniforms.value;

let tree: ReactTestRenderer | null = null;
const show = (element: React.ReactElement) => act(() => { if (tree) tree.update(element); else tree = create(element); });
const lay = (width: number, height: number) => act(() => {
  tree!.root.find((node) => (node.type as unknown) === 'View' && node.props.testID === 'night-sky')
    .props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width, height } } });
});
const kept = () => tree!.root.findAll((node) => (node.type as unknown) === 'AnimatedView' && node.props.testID === 'kept-star')
  .map((node) => StyleSheet.flatten(node.props.style) as { left: number; top: number; opacity: number });

beforeEach(() => { mockReduced = false; mockDark = true; mockField.mockClear(); });
afterEach(() => { act(() => tree?.unmount()); tree = null; });

describe('NightSky', () => {
  it('has one gold star for each day kept, above the words and on the page', () => {
    show(<NightSky kept={30} />);
    lay(400, 850);
    expect(kept()).toHaveLength(30);
    kept().forEach(({ left, top }) => {
      expect(top + 34).toBeLessThanOrEqual(850 * 0.3);
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left + 34).toBeLessThanOrEqual(400);
    });
  });

  it('keeps its stars where they are when the streak changes under it', () => {
    show(<NightSky kept={3} />);
    lay(400, 850);
    const places = () => kept().map(({ left, top }) => [left, top]);
    const before = places();
    show(<NightSky kept={0} />);
    expect(places()).toEqual(before);
  });

  it('is already dark and full of stars where nothing may move', () => {
    mockReduced = true;
    show(<NightSky kept={2} />);
    lay(400, 850);
    expect(uniforms()).toMatchObject({ u_sun: 1, u_out: 1, u_way: 1 });
    expect(kept().map(({ opacity }) => opacity)).toEqual([1, 1]);
  });

  it('clears the threads from where the words turn out to stand, and dims a kept star they stand over', () => {
    show(<NightSky kept={30} />);
    lay(400, 850);
    expect(uniforms().u_words).toEqual([850 * 0.3, 850 * 0.74]);
    const before = kept();
    show(<NightSky kept={30} stand={{ top: 120, bottom: 760 }} />);
    show(<NightSky kept={30} stand={{ top: 120, bottom: 760 }} />);
    expect(uniforms().u_words).toEqual([120, 760]);
    kept().forEach((star, index) => {
      expect([star.left, star.top]).toEqual([before[index].left, before[index].top]);
      expect(star.opacity).toBeCloseTo(star.top + 34 > 120 ? 0.2 : 1);
    });
    expect(new Set(kept().map(({ opacity }) => opacity)).size).toBe(2);
  });

  it('leaves more of the day on the horizon until it is deep', () => {
    show(<NightSky deep={false} />);
    lay(400, 850);
    const { u_sun, u_last } = uniforms();
    show(<NightSky deep />);
    expect(uniforms().u_sun).toBeGreaterThan(u_sun);
    expect(uniforms().u_last).toBeLessThan(u_last);
  });

  it('has stars of ink on paper, unless it is always night', () => {
    mockDark = false;
    show(<NightSky />);
    lay(400, 850);
    expect(uniforms().u_star).toBe(LightColors.accent);
    expect(uniforms().u_page).toBeUndefined();
    show(<NightSky always words={{ from: 0.4, to: 0.6 }} />);
    expect(uniforms()).toMatchObject({ u_star: DarkColors.text, u_page: DarkColors.background, u_words: [340, 510] });
  });
});
