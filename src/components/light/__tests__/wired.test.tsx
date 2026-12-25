import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { AppState, Dimensions, StyleSheet, Text } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { SKY_FIGURES } from '@/lib/sky-figures';
import { Daybreak, LightMove } from '@/constants/light';
import { Touch } from '@/lib/haptics';

const real = <T, >(piece: string) => jest.requireActual(`../${piece}`) as T;

let mockReduced = false;
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced, entering: () => undefined }) }));
jest.mock('@/hooks/useAppForegrounded', () => ({ useAppForegrounded: () => true }));
jest.mock('@/hooks/useLowPowerMode', () => ({ useLowPowerMode: () => false }));
jest.mock('@/lib/haptics');
jest.mock('@/lib/arrive', () => ({ Arrive: { soft: () => undefined } }));
jest.mock('expo-router/react-navigation', () => ({ NavigationContext: require('react').createContext(undefined) }));
jest.mock('react-native-svg', () => ({
  __esModule: true, default: 'Svg', Circle: 'Circle', ClipPath: 'ClipPath', Defs: 'Defs', Ellipse: 'Ellipse',
  G: 'G', Line: 'Line', LinearGradient: 'LinearGradient', Rect: 'Rect', Path: 'Path', RadialGradient: 'RadialGradient', Stop: 'Stop',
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
    const { tree } = draw(<Button variant="secondary" label="Not now" onPress={() => {}} />);
    const pools = () => tree.root.findAll((node) => (node.type as unknown) === 'Ellipse').length;
    expect(pools()).toBe(0);
    const touchable = tree.root.findAll((node) => typeof node.props.onPressIn === 'function')[0];
    act(() => touchable.props.onPressIn({ nativeEvent: { locationX: 20, locationY: 10 } }));
    expect(pools()).toBeGreaterThan(0);
  });

  it('is the sunrise on a gold button, and only while it can be used', () => {
    const { FirstLight } = jest.requireMock('@/components/light/FirstLight') as { FirstLight: React.ComponentType };
    const suns = (element: React.ReactElement) => draw(element).tree.root.findAllByType(FirstLight).length;
    expect(suns(<Button label="Continue" onPress={() => {}} />)).toBe(1);
    expect(suns(<Button label="Continue" loading onPress={() => {}} />)).toBe(1);
    expect(suns(<Button label="Continue" disabled onPress={() => {}} />)).toBe(0);
    expect(suns(<Button label="Delete" variant="destructive" onPress={() => {}} />)).toBe(0);
    expect(suns(<Button label="Not now" variant="secondary" onPress={() => {}} />)).toBe(0);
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

describe('DayFinish', () => {
  const { DayFinish } = real<typeof import('../DayFinish')>('DayFinish');
  const { DaySky } = jest.requireMock('@/components/light/DaySky');
  const clock = { value: 0 } as SharedValue<number>;
  const scene = (over: object = {}) => (
    <DayFinish frame={{ x: 0, y: 60, width: 390, height: 400 }} figure={SKY_FIGURES[0]} land="lake" kept={[true, true, false]} day={1} last={false} clock={clock} hurried={false} settled={false} {...over} />
  );
  beforeEach(() => { clock.value = 0; AppState.currentState = 'active'; });

  it('leaves the ground to the land, and keeps the plain horizon where a phone cannot draw one', () => {
    const { landEffect } = jest.requireMock('@/components/light/land-shaders');
    expect(draw(scene()).tree.root.findByType(DaySky).props.open).toBe(true);
    landEffect.mockReturnValueOnce(null);
    expect(draw(scene()).tree.root.findByType(DaySky).props.open).toBe(false);
  });

  it('lights the land it is given, hurries it at a tap, and keeps it still with Reduce Motion', () => {
    const { DayLand } = jest.requireMock('@/components/light/DayLand');
    const { tree, show } = draw(scene());
    const land = () => React.Children.toArray(tree.root.findByType(DaySky).props.children)
      .find((child): child is React.ReactElement<React.ComponentProps<typeof import('../DayLand').DayLand>> => React.isValidElement(child) && child.type === DayLand)!.props;
    expect(land()).toMatchObject({ name: 'lake', width: 390, height: 400, above: 60, still: false, hurried: false });
    show(scene({ hurried: true }));
    expect(land()).toMatchObject({ still: false, hurried: true });
    mockReduced = true;
    show(scene());
    expect(land().still).toBe(true);
  });

  it('is felt as one sunrise, begun with the scene and ended with it', () => {
    const { tree } = draw(scene());
    expect(Touch.sunrise).toHaveBeenCalledTimes(1);
    expect(Touch.sunrise).toHaveBeenCalledWith(false);
    act(() => { jest.advanceTimersByTime(Daybreak.over); });
    expect(Touch.lit).not.toHaveBeenCalled();
    expect(Touch.still).not.toHaveBeenCalled();
    act(() => { tree.unmount(); });
    expect(Touch.still).toHaveBeenCalledTimes(1);
  });

  it('goes to the end when it is skipped, and the star is felt once', () => {
    const { show } = draw(scene());
    show(scene({ hurried: true }));
    expect(clock.value).toBe(Daybreak.over);
    act(() => { jest.advanceTimersByTime(Daybreak.pictured); });
    expect(Touch.still).toHaveBeenCalledTimes(1);
    expect(Touch.lit).toHaveBeenCalledTimes(1);
  });

  it('still ends on a touch when the last day is skipped before its picture is lit', () => {
    const { show } = draw(scene({ last: true }));
    act(() => { jest.advanceTimersByTime(Daybreak.pictured - 500); });
    show(scene({ last: true, hurried: true }));
    expect(Touch.lit).toHaveBeenCalledTimes(1);
  });

  it('stays quiet when the screen reader comes on after it is done', () => {
    const { show } = draw(scene());
    act(() => { jest.advanceTimersByTime(Daybreak.over); });
    show(scene({ settled: true, hurried: true }));
    expect(Touch.lit).not.toHaveBeenCalled();
  });

  it('holds the sky still once it has settled', () => {
    const { tree, show } = draw(scene());
    expect(tree.root.findByType(DaySky).props.still).toBe(false);
    show(scene({ settled: true }));
    expect(tree.root.findByType(DaySky).props.still).toBe(true);
  });

  it('is already finished under Reduce Motion', () => {
    mockReduced = true;
    const { tree } = draw(scene({ last: true }));
    expect(clock.value).toBe(Daybreak.pictured);
    expect(tree.root.findByType(DaySky).props.landing.at.value).toBe(1);
    expect(tree.root.findByType(DaySky).props.whole.value).toBe(1);
  });
});

describe('DaySky', () => {
  const { DaySky } = real<typeof import('../DaySky')>('DaySky');
  const sky = (over: object = {}) => draw(
    <DaySky width={390} height={400} figure={SKY_FIGURES[0]} kept={[true, false, true, false]} next={1} dawn="waits" {...over} />,
  ).tree.root;
  const glows = (root: renderer.ReactTestInstance) => root.findAll((node) => (node.type as unknown) === 'Circle' && String(node.props.fill).startsWith('url(')).length;

  it('lights one star for each day that was read, and leaves a skipped day dark', () => {
    expect(glows(sky())).toBe(2);
    expect(glows(sky({ kept: [false, false, false, false] }))).toBe(0);
  });

  it('draws the star that is landing once', () => {
    expect(glows(sky({ landing: { day: 2, at: { value: 0 } } }))).toBe(1);
  });

  it('fades out at both sides only in a column narrower than the window', () => {
    const { width } = Dimensions.get('window');
    const sides = (root: renderer.ReactTestInstance) => root.findAll((node) => node.props.testID === 'sky-sides').length;
    expect(sides(sky({ width }))).toBe(0);
    expect(sides(sky({ width: width - 1 }))).toBeGreaterThan(0);
  });

  it('is hidden from VoiceOver', () => {
    expect(sky().findAll((node) => node.props.accessibilityElementsHidden === true).length).toBeGreaterThan(0);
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

describe('LinesToCome', () => {
  const { LinesToCome } = real<typeof import('../LinesToCome')>('LinesToCome');
  const lines = [{ width: '80%', height: 9 }, { width: '50%', height: 9 }] as const;
  const lights = (root: renderer.ReactTestInstance) => root.findAllByProps({ testID: 'line-light' })
    .filter((node) => (node.type as unknown) === 'View' || typeof node.type !== 'string')
    .map((node) => StyleSheet.flatten(node.props.style).opacity);

  it('passes light down the lines while its screen is in front', () => {
    draw(<LinesToCome lines={lines} />);
    expect(withRepeat).toHaveBeenCalledTimes(1);
  });

  it('stops when its screen is no longer in front', () => {
    const { NavigationContext } = require('expo-router/react-navigation');
    const { cancelAnimation } = jest.requireMock('react-native-reanimated');
    const heard: Record<string, () => void> = {};
    const navigation = { isFocused: () => true, addListener: (name: string, run: () => void) => { heard[name] = run; return () => {}; } };
    draw(<NavigationContext.Provider value={navigation as never}><LinesToCome lines={lines} /></NavigationContext.Provider>);
    cancelAnimation.mockClear();
    act(() => heard.blur());
    expect(cancelAnimation).toHaveBeenCalledTimes(1);
    expect(withRepeat).toHaveBeenCalledTimes(1);
  });

  it('is only the shape of the words with Reduce Motion', () => {
    mockReduced = true;
    const { tree } = draw(<LinesToCome lines={lines} />);
    expect(withRepeat).not.toHaveBeenCalled();
    expect(lights(tree.root).every((opacity) => opacity === 0)).toBe(true);
  });
});

describe('light that never stops', () => {
  it('comes to rest when its scene is over', () => {
    const { Breathing } = real<typeof import('../Breathing')>('Breathing');
    const { show } = draw(<Breathing><Text>light</Text></Breathing>);
    expect(withRepeat).toHaveBeenCalledTimes(1);
    show(<Breathing still><Text>light</Text></Breathing>);
    expect(withTiming).toHaveBeenLastCalledWith(1, LightMove.release);
    expect(withRepeat).toHaveBeenCalledTimes(1);
  });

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

describe('the ring of a streak', () => {
  const ring = (props: { days: number; toward?: number; waits?: boolean }) => {
    const { StreakSky } = real<typeof import('../StreakSky')>('StreakSky');
    let tree!: ReturnType<typeof renderer.create>;
    act(() => { tree = renderer.create(<StreakSky {...props} />); });
    // The sun is drawn from circles too, all around its own center.
    const points = tree.root.findAll((node) => (node.type as unknown) === 'Circle' && !(node.props.cx === 16 && node.props.cy === 16));
    const ahead = points.filter((point) => point.props.fillOpacity !== undefined).length;
    const reach = Math.max(...points.map(({ props: { cx, cy } }) => Math.hypot(cx - 120, cy - 120)));
    const next = tree.root.findAll((node) => typeof node.type === 'function' && node.type.name === 'Breathing')[0];
    const nextRests = next?.props.still;
    act(() => tree.unmount());
    return { kept: points.length - ahead, ahead, reach, nextRests };
  };

  it('has a place for every day up to the next level', () => {
    // The thirteenth place is the empty ring that waits, so it is in neither count.
    expect(ring({ days: 12, toward: 30, waits: true })).toMatchObject({ kept: 12, ahead: 17 });
  });

  it('has every place empty before the first day', () => {
    expect(ring({ days: 0, toward: 7, waits: true })).toMatchObject({ kept: 0, ahead: 6 });
  });

  it('holds only the days that were kept when nothing is ahead', () => {
    expect(ring({ days: 120 })).toMatchObject({ kept: 120, ahead: 0 });
  });

  it('stays inside its own drawing after years', () => {
    expect(ring({ days: 1460 }).reach).toBeLessThan(120);
  });

  it('breathes at the next place until today is read', () => {
    expect(ring({ days: 3, toward: 7, waits: true }).nextRests).toBe(false);
    expect(ring({ days: 3, toward: 7, waits: false }).nextRests).toBe(true);
  });
});

describe('the field of every day read', () => {
  const { daysOfLight } = real<typeof import('../DaysOfLight')>('DaysOfLight');
  const nearest = (points: { x: number; y: number }[]) => Math.min(...points.flatMap((a, i) => points.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));

  it.each([1, 7, 48, 365])('has a light of its own for each of %i days', (days) => {
    const { points, dot } = daysOfLight(days, 240);
    expect(points).toHaveLength(days);
    // None touches another, the edge, or the sun.
    expect(nearest(points)).toBeGreaterThan(dot * 2);
    points.forEach(({ x, y }) => {
      const out = Math.hypot(x - 120, y - 120);
      expect(out + dot).toBeLessThan(120);
      expect(out - dot).toBeGreaterThan(240 * 0.12);
    });
  });

  it('leaves the middle clear for words when it is asked to', () => {
    daysOfLight(300, 900, 320).points.forEach(({ x, y }) => expect(Math.hypot(x - 450, y - 450)).toBeGreaterThan(319));
  });

  it('stops adding points after years, and does nothing with none', () => {
    expect(daysOfLight(5000, 240).points).toHaveLength(1000);
    expect(daysOfLight(0, 240).points).toHaveLength(0);
  });
});
