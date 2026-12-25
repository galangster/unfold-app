import { act, create, type ReactTestRenderer } from 'react-test-renderer';

const mockTimed = jest.fn((to: unknown, _how: unknown) => to);
jest.mock('react-native-reanimated', () => {
  const { useRef } = jest.requireActual<typeof import('react')>('react');
  return {
    __esModule: true,
    default: { View: 'AnimatedView' },
    Easing: { bezier: () => 0, inOut: () => 0, out: () => 0, sin: 0, linear: 0 },
    useAnimatedStyle: (work: () => object) => ({ get opacity() { return (work() as { opacity: number }).opacity; } }),
    useSharedValue: (value: unknown) => useRef({ value }).current,
    withDelay: (_wait: number, to: unknown) => to,
    withTiming: (to: unknown, how: unknown) => mockTimed(to, how),
  };
});
let mockReduced = false;
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));

import { AppearsWhen } from '@/components/onboarding/AppearsWhen';

let tree: ReactTestRenderer | null = null;
const show = (ready: boolean) => act(() => {
  const element = <AppearsWhen ready={ready}>words</AppearsWhen>;
  if (tree) tree.update(element); else tree = create(element);
});
const opacity = () => (tree!.root.findByType('AnimatedView' as never).props.style as { opacity: number }[])[1].opacity;

beforeEach(() => { mockReduced = false; mockTimed.mockClear(); });
afterEach(() => { act(() => tree?.unmount()); tree = null; });

describe('AppearsWhen', () => {
  it('keeps its place unseen until it is time, and then comes in', () => {
    show(false);
    expect(opacity()).toBe(0);
    expect(mockTimed).not.toHaveBeenCalled();
    show(true);
    expect(mockTimed).toHaveBeenCalledTimes(1);
    expect(opacity()).toBe(1);
  });

  it('is there at once where nothing may move', () => {
    mockReduced = true;
    show(false);
    show(true);
    expect(mockTimed).not.toHaveBeenCalled();
    expect(opacity()).toBe(1);
  });
});
