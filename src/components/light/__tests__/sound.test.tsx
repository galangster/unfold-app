import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import { SoundBeat } from '@/constants/light';

let mockReduced = false;
let mockSeen = true;
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));
jest.mock('../useLightSeen', () => ({ useLightSeen: () => mockSeen }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: { accent: '#C8A55C', background: '#0A0A0A', text: '#FFFFFF' } }) }));
jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Circle: 'Circle', Defs: 'Defs', Ellipse: 'Ellipse', RadialGradient: 'RadialGradient', Stop: 'Stop' }));
jest.mock('react-native-reanimated', () => {
  const { View: MockView } = jest.requireActual('react-native');
  const { useRef } = jest.requireActual('react');
  const curve = () => (t: number) => t;
  return {
    __esModule: true,
    default: { View: MockView, createAnimatedComponent: (of: unknown) => of },
    Easing: { bezier: curve, inOut: curve, out: curve, in: curve, ease: curve(), quad: curve(), linear: curve() },
    cancelAnimation: jest.fn(),
    useAnimatedProps: (make: () => object) => make(),
    useAnimatedStyle: (make: () => object) => make(),
    useSharedValue: (start: unknown) => useRef({ value: start }).current,
    withSequence: jest.fn((...steps: unknown[]) => steps[0]),
    withRepeat: jest.fn((to: unknown) => to),
    withTiming: jest.fn((to: unknown) => to),
  };
});
const { SoundBars } = jest.requireActual('../SoundBars') as typeof import('../SoundBars');
const { TimeRing } = jest.requireActual('../TimeRing') as typeof import('../TimeRing');
const { withRepeat, withSequence, withTiming } = jest.requireMock('react-native-reanimated');

const draw = (element: React.ReactElement) => {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(element); });
  return tree;
};
beforeEach(() => { jest.clearAllMocks(); mockReduced = false; mockSeen = true; });

describe('SoundBars', () => {
  it('rise and fall only while the song plays in sight', () => {
    draw(<SoundBars playing color="#fff" />);
    expect(withRepeat).toHaveBeenCalledTimes(SoundBeat.length);
    // They come down before they start, so nothing snaps when a song goes on.
    expect(withSequence).toHaveBeenCalledWith(SoundBeat[0].low, SoundBeat[0].high);
    withRepeat.mockClear();
    draw(<SoundBars playing={false} color="#fff" />);
    mockSeen = false;
    draw(<SoundBars playing color="#fff" />);
    expect(withRepeat).not.toHaveBeenCalled();
  });

  it('stand still at their height with Reduce Motion', () => {
    mockReduced = true;
    draw(<SoundBars playing color="#fff" />);
    expect(withRepeat).not.toHaveBeenCalled();
    expect(withTiming).not.toHaveBeenCalled();
  });
});

describe('TimeRing', () => {
  const ring = (left: number) => <TimeRing size={100} left={left}><Text>4:00</Text></TimeRing>;
  it('draws in evenly with the time that is left, and never past either end', () => {
    const tree = draw(ring(0.5));
    act(() => tree.update(ring(0.49)));
    expect(withTiming).toHaveBeenLastCalledWith(0.49, expect.objectContaining({ duration: 1000 }));
    act(() => tree.update(ring(-1)));
    expect(withTiming).toHaveBeenLastCalledWith(0, expect.anything());
    act(() => tree.update(ring(4)));
    expect(withTiming).toHaveBeenLastCalledWith(1, expect.anything());
  });

  it('steps with Reduce Motion', () => {
    mockReduced = true;
    act(() => draw(ring(0.5)).update(ring(0.2)));
    expect(withTiming).not.toHaveBeenCalled();
  });
});
