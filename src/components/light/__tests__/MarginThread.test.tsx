import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet } from 'react-native';

const mockDelay = jest.fn((_wait: number, to: unknown) => to);
jest.mock('react-native-reanimated', () => {
  const { useRef } = jest.requireActual<typeof import('react')>('react');
  return {
    __esModule: true,
    default: { View: 'AnimatedView' },
    Easing: { bezier: () => 0, inOut: () => 0, out: () => 0, sin: 0, linear: 0 },
    useAnimatedStyle: (work: () => object) => work(),
    useSharedValue: (value: unknown) => useRef({ value }).current,
    withDelay: (wait: number, to: unknown) => mockDelay(wait, to),
    withTiming: (to: unknown) => to,
  };
});
let mockReduced = false;
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: { accent: '#c8a55c' } }) }));
jest.mock('@/components/light/useLight', () => ({ useLight: () => ({ light: '#c8a55c', mode: 'dark' }) }));
jest.mock('@/components/light/LightPool', () => ({ LightPool: 'LightPool' }));
const { MarginThread } = jest.requireActual<typeof import('@/components/light/MarginThread')>('@/components/light/MarginThread');

let tree: ReactTestRenderer;
const show = (now: boolean) => {
  act(() => { tree = create(<MarginThread now={now} top={100} bottom={180} left={16} />); });
  const mark = tree.toJSON() as unknown as { props: { style: object; pointerEvents: string } };
  return { ...mark.props, style: StyleSheet.flatten(mark.props.style) as Record<string, number> };
};
afterEach(() => { act(() => tree.unmount()); mockReduced = false; mockDelay.mockClear(); });

it('is as tall as the verses of today’s reading', () => {
  const { style, pointerEvents } = show(true);
  expect(style).toMatchObject({ top: 100, height: 80 });
  expect(pointerEvents).toBe('none');
});

it('is one ember where an older reading begins, around its place', () => {
  const { style } = show(false);
  expect(style.top + style.height / 2).toBe(100);
  expect(style.left + style.width / 2).toBe(16);
});

it('is simply there where nothing may move', () => {
  mockReduced = true;
  expect(show(true).style.opacity).toBe(1);
  expect(mockDelay).not.toHaveBeenCalled();
});
