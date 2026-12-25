import renderer, { act } from 'react-test-renderer';
import { Text, View } from 'react-native';

/** The real pieces, which jest.setup leaves out of every other test. */
const real = <T,>(piece: string) => jest.requireActual(`../${piece}`) as T;

let mockReduced = false;
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));
jest.mock('react-native-svg', () => {
  const { View: MockView } = require('react-native');
  return { __esModule: true, default: MockView, Circle: MockView, Defs: MockView, Ellipse: MockView, Line: MockView, Path: MockView, RadialGradient: MockView, Stop: MockView };
});
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: { accent: '#C8A55C', background: '#0A0A0A', text: '#FFFFFF' } }) }));
jest.mock('../useLightSeen', () => ({ useLightSeen: () => true }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));
jest.mock('react-native-reanimated', () => {
  const { View: MockView } = require('react-native');
  const { useRef } = require('react');
  const curve = () => (t: number) => t;
  return {
    __esModule: true,
    default: { View: MockView, createAnimatedComponent: (of: unknown) => of },
    Easing: { bezier: curve, inOut: curve, out: curve, in: curve, ease: curve(), quad: curve(), linear: curve(), cubic: curve(), sin: curve() },
    cancelAnimation: jest.fn(),
    interpolate: (at: number, from: number[], to: number[]) => {
      if (at <= from[0]) return to[0];
      for (let i = 1; i < from.length; i += 1) {
        if (at <= from[i]) return to[i - 1] + ((at - from[i - 1]) / (from[i] - from[i - 1])) * (to[i] - to[i - 1]);
      }
      return to[to.length - 1];
    },
    useAnimatedProps: (make: () => object) => make(),
    useAnimatedStyle: (make: () => object) => make(),
    useReducedMotion: () => mockReduced,
    useSharedValue: (start: unknown) => useRef({ value: start }).current,
    withDelay: (_: number, to: unknown) => to,
    withRepeat: (to: unknown) => to,
    withSequence: (...steps: unknown[]) => steps[steps.length - 1],
    withTiming: jest.fn((to: unknown) => to),
  };
});

const { withTiming } = jest.requireMock('react-native-reanimated');

function draw(element: React.ReactElement) {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(element); });
  return { tree, show: (next: React.ReactElement) => act(() => { tree.update(next); }) };
}

beforeEach(() => {
  mockReduced = false;
  withTiming.mockClear();
});

describe('Flood', () => {
  const { Flood } = real<typeof import('../Flood')>('Flood');
  const from = { x: { value: 12 }, y: { value: 8 }, spread: { value: 0 }, shown: { value: 0 } } as never;

  it('is already full for a choice made before it appeared', () => {
    draw(<Flood on color="gold" from={from} radius={10} />);
    expect(withTiming).not.toHaveBeenCalled();
  });

  it('spreads when the choice is made, and not under Reduce Motion', () => {
    const { show } = draw(<Flood on={false} color="gold" from={from} radius={10} />);
    show(<Flood on color="gold" from={from} radius={10} />);
    expect(withTiming).toHaveBeenCalledTimes(1);
    mockReduced = true;
    withTiming.mockClear();
    const still = draw(<Flood on={false} color="gold" from={from} radius={10} />);
    still.show(<Flood on color="gold" from={from} radius={10} />);
    expect(withTiming).not.toHaveBeenCalled();
  });
});

describe('TouchLight', () => {
  const { useTouchLight } = real<typeof import('../TouchLight')>('TouchLight');
  let held!: ReturnType<typeof useTouchLight>;
  function Pressable() {
    held = useTouchLight();
    return null;
  }

  it('gathers at the finger', () => {
    draw(<Pressable />);
    act(() => held.touch.onPressIn({ nativeEvent: { locationX: 30, locationY: 9 } } as never));
    expect([held.state.x.value, held.state.y.value, held.state.shown.value]).toEqual([30, 9, 1]);
    withTiming.mockClear();
    held.touch.onPressOut();
    expect(held.state.shown.value).toBe(0);
    // The light, and one ring that goes out from it.
    expect(withTiming).toHaveBeenCalledTimes(2);
    expect(held.state.gone.value).toBe(1);
    held.touch.onPressOut();
    expect(withTiming).toHaveBeenCalledTimes(3);
  });

  it('stays dark for a press with no place, and under Reduce Motion', () => {
    draw(<Pressable />);
    held.touch.onPressIn({ nativeEvent: {} } as never);
    expect(held.state.shown.value).toBe(0);
    mockReduced = true;
    draw(<Pressable />);
    expect(held.answers).toBe(false);
    held.touch.onPressIn({ nativeEvent: { locationX: 30, locationY: 9 } } as never);
    expect(held.state.shown.value).toBe(0);
  });
});

describe('Unveil', () => {
  const { Unveil } = real<typeof import('../Unveil')>('Unveil');

  it('is read whole while its words arrive one by one', () => {
    const { tree } = draw(<Unveil text={'Be still\nand know'} style={{ fontSize: 30 }} />);
    expect(tree.root.findAll((node) => node.type === View && node.props.accessibilityLabel === 'Be still and know')).toHaveLength(1);
    expect(tree.root.findAllByType(Text).map((node) => node.props.children)).toEqual(expect.arrayContaining(['Be', 'still', 'and', 'know']));
  });

  it('stands still from the first frame when it is already lit', () => {
    const { tree } = draw(<Unveil lit text="Be still" style={{ fontSize: 30 }} />);
    expect(tree.root.findAllByType(Text).map((node) => node.props.children)).toEqual(expect.arrayContaining(['Be', 'still']));
    expect(withTiming).not.toHaveBeenCalled();
  });

  it('is plain text under Reduce Motion', () => {
    mockReduced = true;
    const { tree } = draw(<Unveil text="Be still" style={{ fontSize: 30 }} />);
    expect(tree.root.findAllByType(Text).some((node) => node.props.children === 'Be still')).toBe(true);
    expect(withTiming).not.toHaveBeenCalled();
  });
});

describe('Kindled', () => {
  const { Kindled } = real<typeof import('../Kindled')>('Kindled');

  it('says once that it is lit, at once under Reduce Motion', () => {
    jest.useFakeTimers();
    const onLit = jest.fn();
    const { show } = draw(<Kindled visible={false} onLit={onLit} />);
    show(<Kindled visible onLit={onLit} />);
    expect(onLit).not.toHaveBeenCalled();
    act(() => { jest.runAllTimers(); });
    expect(onLit).toHaveBeenCalledTimes(1);
    mockReduced = true;
    const atOnce = jest.fn();
    draw(<Kindled visible onLit={atOnce} />);
    expect(atOnce).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });
});

describe('TravelingLine', () => {
  const { TravelingLine } = real<typeof import('../TravelingLine')>('TravelingLine');
  const line = (x: number, width = 40) => <TravelingLine x={x} width={width} reach={30} casts="down" color="gold" />;

  it('travels to a new place, and is put in place when its width changes', () => {
    const { show } = draw(line(0));
    show(line(80));
    expect(withTiming).toHaveBeenCalledTimes(2);
    withTiming.mockClear();
    show(line(90, 50));
    expect(withTiming).not.toHaveBeenCalled();
  });
});

describe('NightSky', () => {
  const { NightSky } = real<typeof import('../NightSky')>('NightSky');

  it('is already dark and still under Reduce Motion', () => {
    mockReduced = true;
    draw(<NightSky kept={3} />);
    expect(withTiming).not.toHaveBeenCalled();
  });

  it('keeps every day in gold above the words', () => {
    mockReduced = true;
    const { tree } = draw(<NightSky kept={30} />);
    const { height } = jest.requireActual('react-native').Dimensions.get('window');
    const { StyleSheet } = jest.requireActual('react-native');
    const kept = tree.root.findAll((node) => typeof node.type === 'string')
      .map((node) => StyleSheet.flatten(node.props.style))
      .filter((style) => style?.width === 34 && style.alignItems === 'center');
    expect(kept).toHaveLength(30);
    kept.forEach((style) => expect(style.top + 17).toBeLessThanOrEqual(height * 0.3));
  });

  it('keeps its stars where they are when the streak changes under it', () => {
    mockReduced = true;
    const { tree, show } = draw(<NightSky kept={3} />);
    const before = JSON.stringify(tree.toJSON());
    show(<NightSky kept={0} />);
    expect(JSON.stringify(tree.toJSON())).toBe(before);
  });
});

describe('InkStroke', () => {
  const { InkStroke } = real<typeof import('../InkStroke')>('InkStroke');

  it('draws a new mark and leaves an old one alone', () => {
    const { show } = draw(<InkStroke line={0} width={100} drawn={false} style={null}><View /></InkStroke>);
    expect(withTiming).not.toHaveBeenCalled();
    show(<InkStroke line={0} width={100} drawn style={null}><View /></InkStroke>);
    expect(withTiming).toHaveBeenCalledTimes(1);
  });
});

describe('TimeLeft', () => {
  const { TimeLeft } = real<typeof import('../TimeLeft')>('TimeLeft');

  it('runs for as long as the offer stands, and is not there under Reduce Motion', () => {
    draw(<TimeLeft duration={4000} color="#fff" />);
    expect(withTiming).toHaveBeenCalledWith(0, expect.objectContaining({ duration: 4000 }));
    mockReduced = true;
    expect(draw(<TimeLeft duration={4000} color="#fff" />).tree.toJSON()).toBeNull();
  });
});

describe('RollingNumber', () => {
  const { RollingNumber } = real<typeof import('../RollingNumber')>('RollingNumber');

  it('shows the number it leaves while the new one comes in', () => {
    const { tree, show } = draw(<RollingNumber value={2} />);
    expect(tree.root.findAllByType(Text)).toHaveLength(1);
    show(<RollingNumber value={3} />);
    expect(tree.root.findAllByType(Text).map((node) => node.props.children)).toEqual([3, 2]);
  });
});
