import renderer, { act } from 'react-test-renderer';
import { StyleSheet, Text, View } from 'react-native';
import { LightMove, LightStep, Beats } from '@/constants/light';

const real = <T,>(piece: string) => jest.requireActual(`../${piece}`) as T;

let mockReduced = false;
const mockSoft = jest.fn();
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced, entering: () => undefined }) }));
jest.mock('@/hooks/useAppForegrounded', () => ({ useAppForegrounded: () => true }));
jest.mock('@/hooks/useLowPowerMode', () => ({ useLowPowerMode: () => false }));
jest.mock('@/lib/haptics', () => ({ Touch: { soft: () => mockSoft(), tap: jest.fn(), press: jest.fn() } }));
jest.mock('@/lib/arrive', () => ({ Arrive: { soft: () => undefined } }));
jest.mock('expo-router/react-navigation', () => ({ NavigationContext: require('react').createContext(undefined) }));
jest.mock('react-native-svg', () => ({
  __esModule: true, default: 'Svg', Circle: 'Circle', ClipPath: 'ClipPath', Defs: 'Defs', Ellipse: 'Ellipse',
  G: 'G', Line: 'Line', LinearGradient: 'LinearGradient', Path: 'Path', RadialGradient: 'RadialGradient', Stop: 'Stop',
}));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    isDark: true,
    colors: { accent: '#C8A55C', background: '#0A0A0A', contrastText: '#0A0A0A', text: '#FFFFFF', textMuted: '#999999', textSubtle: '#666666', border: '#222222', inputBackground: '#111111', buttonBackground: '#181818' },
  }),
}));
jest.mock('react-native-reanimated', () => {
  const { View: MockView } = require('react-native');
  const { useRef } = require('react');
  const curve = () => (t: number) => t;
  return {
    __esModule: true,
    default: { View: MockView, createAnimatedComponent: (of: unknown) => of },
    Easing: { bezier: curve, inOut: curve, out: curve, in: curve, ease: curve(), quad: curve(), linear: curve(), cubic: curve(), sin: curve() },
    cancelAnimation: jest.fn(),
    interpolate: (at: number, from: number[], to: number[]) => (at <= from[0] ? to[0] : to[to.length - 1]),
    useAnimatedProps: (make: () => object) => make(),
    useAnimatedStyle: (make: () => object) => make(),
    useReducedMotion: () => mockReduced,
    useSharedValue: (start: unknown) => useRef({ value: start }).current,
    withDelay: (_: number, to: unknown) => to,
    withRepeat: jest.fn((to: unknown) => to),
    withSequence: (...steps: unknown[]) => steps[steps.length - 1],
    withTiming: jest.fn((to: unknown) => to),
  };
});

const { withTiming, withRepeat } = jest.requireMock('react-native-reanimated');

const trees: renderer.ReactTestRenderer[] = [];
function draw(element: React.ReactElement) {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(element); });
  trees.push(tree);
  return { tree, show: (next: React.ReactElement) => act(() => { tree.update(next); }) };
}
const layout = (tree: renderer.ReactTestRenderer, width: number, height: number) => act(() => {
  tree.root.findAll((node) => (node.type as unknown) === 'View' && typeof node.props.onLayout === 'function')
    .forEach((node) => node.props.onLayout({ nativeEvent: { layout: { width, height, x: 0, y: 0 } } }));
});
const passes = () => withTiming.mock.calls.filter(([, move]: [number, unknown]) => move === LightMove.pass).length;

beforeEach(() => {
  mockReduced = false;
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => {
  act(() => { trees.splice(0).forEach((tree) => tree.unmount()); });
  jest.useRealTimers();
});

describe('the light in a button', () => {
  jest.doMock('@/components/light/LightPass', () => real('LightPass'));
  jest.doMock('@/components/light/TouchLight', () => real('TouchLight'));
  const { Button } = require('@/components/ui/Button') as typeof import('@/components/ui/Button');

  it('passes once when the button becomes usable, and not when it opens usable', () => {
    const { tree, show } = draw(<Button label="Continue" disabled onPress={() => {}} />);
    layout(tree, 300, 52);
    expect(passes()).toBe(0);
    show(<Button label="Continue" onPress={() => {}} />);
    layout(tree, 300, 52);
    expect(passes()).toBe(1);

    const open = draw(<Button label="Continue" onPress={() => {}} />);
    layout(open.tree, 300, 52);
    expect(passes()).toBe(1);
  });

  it('draws no light for a finger until there has been one', () => {
    const { tree } = draw(<Button label="Continue" onPress={() => {}} />);
    const pools = () => tree.root.findAll((node) => (node.type as unknown) === 'Ellipse').length;
    expect(pools()).toBe(0);
    const touchable = tree.root.findAll((node) => typeof node.props.onPressIn === 'function')[0];
    act(() => touchable.props.onPressIn({ nativeEvent: { locationX: 20, locationY: 10 } }));
    expect(pools()).toBeGreaterThan(0);
  });
});

describe('the fill of a chosen chip', () => {
  it('is there in the first frame, before the chip is measured', () => {
    const { Flood } = real<typeof import('../Flood')>('Flood');
    const chip = (on: boolean) => <Flood on={on} atOnce color="gold" radius={10} from={{ x: { value: -1 }, y: { value: -1 } } as never} />;
    const { tree, show } = draw(chip(false));
    // Caught a third of the way through spreading, and not measured yet.
    withTiming.mockImplementationOnce(() => 0.3);
    show(chip(true));
    show(chip(true));
    const filled = tree.root.findAll((node) => (node.type as unknown) === 'View').map((node) => StyleSheet.flatten(node.props.style));
    expect(filled.some((style) => style.backgroundColor === 'gold' && style.opacity === 1 && style.left === 0 && style.right === 0)).toBe(true);
  });
});

describe('RisingSun', () => {
  const { RisingSun } = real<typeof import('../RisingSun')>('RisingSun');
  const place = (tree: renderer.ReactTestRenderer) => tree.root
    .findAll((node) => (node.type as unknown) === 'View')
    .map((node) => StyleSheet.flatten(node.props.style)?.transform as { translateX?: number; translateY?: number }[] | undefined)
    .find((transform) => transform?.[0]?.translateX !== undefined);

  it('starts under the finger that finished the day', () => {
    const { tree } = draw(<RisingSun from={{ x: 120, y: 700 }} />);
    expect(place(tree)).toEqual([{ translateX: 120 }, { translateY: 700 }]);
  });

  it('is already up under Reduce Motion', () => {
    mockReduced = true;
    draw(<RisingSun from={{ x: 120, y: 700 }} />);
    expect(withTiming).not.toHaveBeenCalled();
  });
});

describe('DaySuns', () => {
  const { DaySuns } = real<typeof import('../DaySuns')>('DaySuns');
  const row = (done: boolean[]) => <View><DaySuns done={done} /></View>;

  it('answers once, when the newest day lights', () => {
    const { show } = draw(row([true, true, false]));
    act(() => { jest.advanceTimersByTime(Beats.days + LightStep.day - 1); });
    expect(mockSoft).not.toHaveBeenCalled();
    act(() => { jest.advanceTimersByTime(1); });
    show(row([true, true, false]));
    act(() => { jest.advanceTimersByTime(5000); });
    expect(mockSoft).toHaveBeenCalledTimes(1);
  });

  it('stays quiet when the page closes first', () => {
    const { tree } = draw(row([true, false]));
    act(() => tree.unmount());
    act(() => { jest.advanceTimersByTime(5000); });
    expect(mockSoft).not.toHaveBeenCalled();
  });
});

describe('RollingNumber', () => {
  it('shows the new count, and the old one only on its way out', () => {
    const { RollingNumber } = real<typeof import('../RollingNumber')>('RollingNumber');
    const { tree, show } = draw(<RollingNumber value={6} />);
    const words = () => tree.root.findAllByType(Text).map((node) => [node.props.children].flat().join(''));
    expect(words()).toContain('6');
    show(<RollingNumber value={7} />);
    expect(words()).toContain('7');
  });
});

describe('Horizon', () => {
  it('marks every other day, and fills the ones that were read', () => {
    const { Horizon } = real<typeof import('../Horizon')>('Horizon');
    const { tree } = draw(<Horizon day={3} total={7} />);
    layout(tree, 340, 124);
    const marks = tree.root.findAll((node) => (node.type as unknown) === 'Circle' && node.props.r < 4);
    expect(marks).toHaveLength(6);
    expect(marks.filter((mark) => mark.props.fill === '#C8A55C')).toHaveLength(2);
  });
});

describe('light that never stops', () => {
  it('rests while its screen is not in front', () => {
    const { Breathing } = real<typeof import('../Breathing')>('Breathing');
    const { NavigationContext } = require('expo-router/react-navigation');
    const heard: Record<string, () => void> = {};
    const navigation = { isFocused: () => true, addListener: (name: string, run: () => void) => { heard[name] = run; return () => {}; } };
    draw(<NavigationContext.Provider value={navigation as never}><Breathing><Text>light</Text></Breathing></NavigationContext.Provider>);
    expect(withRepeat).toHaveBeenCalledTimes(1);
    act(() => heard.blur());
    expect(withTiming).toHaveBeenLastCalledWith(1, LightMove.release);
    act(() => heard.focus());
    expect(withRepeat).toHaveBeenCalledTimes(2);
  });
});
