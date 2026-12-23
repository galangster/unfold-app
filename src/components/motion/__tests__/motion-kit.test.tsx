import React from 'react';
import { StyleSheet, Text } from 'react-native';
import renderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { Ceremony, Follow, Glide, Passage, Travel } from '@/constants/animations';
import { coastTo, heldWithin, nearestStop } from '../follow';
import { Presence } from '../Presence';
import { Swap } from '../Swap';
import { PlaceChange } from '../PlaceChange';
import { GrowInto } from '../GrowInto';
import { useChoice } from '../useChoice';
import { ceremonyPart, useCeremony } from '../useCeremony';
import { useFollow } from '../useFollow';
import { InTurn, dawnLength } from '../InTurn';
import { useGlide } from '../useGlide';

type Move = { kind: string; to: number; config: Record<string, unknown>; done?: (finished: boolean) => void };
let mockReducedMotion = false;
const mockScrollTo = jest.fn();
const mockMoves: Move[] = [];
const mockPan: Record<string, (event: Record<string, number>, ok?: boolean) => void> = {};

jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReducedMotion }) }));
jest.mock('react-native-gesture-handler', () => {
  const pan: Record<string, unknown> = {};
  for (const name of ['activeOffsetX', 'activeOffsetY', 'failOffsetX', 'failOffsetY']) pan[name] = () => pan;
  for (const name of ['onStart', 'onUpdate', 'onFinalize']) pan[name] = (handler: never) => { mockPan[name] = handler; return pan; };
  return { Gesture: { Pan: () => pan } };
});
jest.mock('react-native-reanimated', () => {
  const ReactActual = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  const move = (kind: string) => (to: number, config: Record<string, unknown>, done?: (finished: boolean) => void) => {
    mockMoves.push({ kind, to, config, done });
    return to;
  };
  return {
    __esModule: true,
    default: { View },
    useSharedValue: (value: unknown) => ReactActual.useRef({ value }).current,
    useAnimatedStyle: (style: () => unknown) => style(),
    withTiming: move('timing'),
    withSpring: move('spring'),
    cancelAnimation: jest.fn(),
    useAnimatedReaction: jest.fn(),
    scrollTo: (...args: unknown[]) => mockScrollTo(...args),
    runOnJS: (fn: unknown) => fn,
    interpolate: (at: number, [a, b]: number[], [from, to]: number[]) => from + ((at - a) / (b - a)) * (to - from),
    interpolateColor: (at: number, _: number[], colors: string[]) => colors[at],
    Easing: { bezier: () => 'curve', inOut: () => 'curve', out: () => 'curve', linear: 'linear' },
  };
});

const render = (element: React.ReactElement) => {
  let tree!: ReactTestRenderer;
  act(() => { tree = renderer.create(element); });
  return tree;
};
const last = () => mockMoves[mockMoves.length - 1];
const words = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map((node: ReactTestInstance) => node.props.children);

beforeEach(() => {
  mockReducedMotion = false;
  mockMoves.length = 0;
});

describe('following a finger', () => {
  it('coasts further the faster it was thrown, in the direction it was thrown', () => {
    expect(coastTo(100, 0)).toBe(100);
    expect(coastTo(0, 1000)).toBeCloseTo(499);
    expect(coastTo(0, -1000)).toBeCloseTo(-499);
  });

  it('rests at the closest stop', () => {
    expect(nearestStop(140, [0, 100, 200])).toBe(100);
    expect(nearestStop(-80, [0, 100])).toBe(0);
  });

  it('gives less and less past an edge, never more than its room', () => {
    expect(heldWithin(50, 0, 100, 80)).toBe(50);
    const near = heldWithin(120, 0, 100, 80) - 100;
    const far = heldWithin(300, 0, 100, 80) - 100;
    expect(near).toBeGreaterThan(0);
    expect(near).toBeLessThan(20);
    expect(far).toBeGreaterThan(near);
    expect(heldWithin(100_000, 0, 100, 80)).toBeLessThan(180);
    expect(heldWithin(-20, 0, 100, 80)).toBeCloseTo(-near);
    expect(heldWithin(300, 0, 100, 0)).toBe(100);
  });

  const STOPS = [0, 100, 200];
  function Followed({ onSettle }: { onSettle: (stop: number) => void }) {
    const { position } = useFollow({ axis: 'x', stops: STOPS, onSettle });
    return <Text>{position.value}</Text>;
  }

  it('is caught where it is and carries the speed of the throw to its stop', () => {
    const onSettle = jest.fn();
    render(<Followed onSettle={onSettle} />);
    mockPan.onStart({ translationX: 10 });
    mockPan.onUpdate({ translationX: 50 });
    mockPan.onFinalize({ velocityX: 300 }, true);
    expect(last()).toMatchObject({ kind: 'spring', to: 200, config: { ...Follow.rest, velocity: 300 } });
    expect(onSettle).toHaveBeenCalledWith(200);
  });

  it('leaves a moving thing alone when a touch never becomes a drag', () => {
    render(<Followed onSettle={jest.fn()} />);
    mockPan.onFinalize({ velocityX: 0 }, false);
    expect(mockMoves).toHaveLength(0);
  });

  it('goes to its stop without coasting under Reduce Motion', () => {
    mockReducedMotion = true;
    render(<Followed onSettle={jest.fn()} />);
    mockPan.onStart({ translationX: 0 });
    mockPan.onFinalize({ velocityX: 0 }, true);
    expect(last()).toMatchObject({ kind: 'timing', config: Passage.still });
  });
});

describe('Presence', () => {
  const piece = (visible: boolean, more = {}) => <Presence visible={visible} {...more}><Text>Be still</Text></Presence>;

  it('stays until it has left, out of reach meanwhile', () => {
    const onLeave = jest.fn();
    const tree = render(piece(true, { onLeave }));
    act(() => tree.update(piece(false, { onLeave })));
    expect(words(tree)).toEqual(['Be still']);
    expect(tree.root.findAllByProps({ pointerEvents: 'none', accessibilityElementsHidden: true }).length).toBeGreaterThan(0);
    act(() => last().done?.(true));
    expect(words(tree)).toEqual([]);
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it('turns around when it is called back halfway', () => {
    const onLeave = jest.fn();
    const tree = render(piece(true, { onLeave }));
    act(() => tree.update(piece(false, { onLeave })));
    const leaving = last();
    act(() => tree.update(piece(true, { onLeave })));
    act(() => leaving.done?.(false));
    expect(words(tree)).toEqual(['Be still']);
    expect(onLeave).not.toHaveBeenCalled();
    expect(last()).toMatchObject({ to: 1, config: Passage.arrive });
  });

  it('is simply there when it should not appear', () => {
    const onArrive = jest.fn();
    render(piece(true, { appear: false, onArrive }));
    expect(mockMoves).toHaveLength(0);
    expect(onArrive).not.toHaveBeenCalled();
  });

  it('only fades under Reduce Motion', () => {
    mockReducedMotion = true;
    const tree = render(piece(true, { testID: 'piece' }));
    expect(last().config).toBe(Passage.still);
    const style = StyleSheet.flatten(tree.root.findAll((node) => node.props.testID === 'piece' && Array.isArray(node.props.style))[0].props.style);
    expect(Math.abs(style.transform[0].translateY)).toBe(0);
  });
});

it('Swap keeps the old thing until it has faded, then only the new one', () => {
  const tree = render(<Swap id="a"><Text>Loading</Text></Swap>);
  act(() => tree.update(<Swap id="b"><Text>Ready</Text></Swap>));
  expect(words(tree)).toEqual(['Loading', 'Ready']);
  act(() => tree.root.findAll((node) => typeof node.props.onLayout === 'function')[0].props.onLayout());
  const leaving = mockMoves.filter((move) => move.to === 0).pop();
  act(() => leaving?.done?.(true));
  expect(words(tree)).toEqual(['Ready']);
});

describe('PlaceChange', () => {
  const places = (current: number) => <>{[0, 1].map((index) => <PlaceChange key={index} index={index} current={current}><Text>{index}</Text></PlaceChange>)}</>;

  it('moves only the place that is arriving', () => {
    const tree = render(places(0));
    expect(mockMoves).toHaveLength(0);
    act(() => tree.update(places(1)));
    expect(mockMoves).toHaveLength(1);
    expect(last()).toMatchObject({ to: 1, config: Passage.arrive });
    expect(Travel.place).toBeLessThan(44);
  });
});

it('a choice moves only when it changes, and is quicker under Reduce Motion', () => {
  function Option({ on }: { on: boolean }) {
    const { surfaceStyle } = useChoice(on, { background: ['paper', 'gold'], border: ['line', 'gold'] });
    return <Text>{(surfaceStyle as unknown as { backgroundColor: string }).backgroundColor}</Text>;
  }
  const tree = render(<Option on={false} />);
  act(() => tree.update(<Option on={false} />));
  expect(mockMoves).toHaveLength(0);
  act(() => tree.update(<Option on />));
  expect(last()).toMatchObject({ to: 1, config: Passage.touch });
  mockReducedMotion = true;
  act(() => tree.update(<Option on={false} />));
  expect(last()).toMatchObject({ to: 0, config: Passage.still });
});

it('GrowInto keeps the page until it has gone back, and fades when there is nowhere to grow from', () => {
  const page = (open: boolean, from: { x: number; y: number; width: number; height: number } | null) => (
    <GrowInto open={open} from={from} fromRadius={14} backgroundColor="paper"><Text>Page</Text></GrowInto>
  );
  const tree = render(page(true, { x: 24, y: 300, width: 300, height: 80 }));
  expect(last()).toMatchObject({ to: 1, config: Passage.open });
  act(() => tree.update(page(false, { x: 24, y: 300, width: 300, height: 80 })));
  expect(words(tree)).toEqual(['Page']);
  act(() => last().done?.(true));
  expect(words(tree)).toEqual([]);
  act(() => tree.update(page(true, null)));
  expect(words(tree)).toEqual(['Page']);
});

describe('a long moment', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  const first = jest.fn();
  const second = jest.fn();
  let complete: () => void;
  const beats = [{ at: 0, play: first }, { at: 1300, play: second }];
  function Moment({ playing }: { playing: boolean }) {
    ({ complete } = useCeremony(playing, beats));
    return null;
  }
  beforeEach(() => { first.mockClear(); second.mockClear(); });

  it('plays each beat at its time', () => {
    render(<Moment playing />);
    act(() => { jest.advanceTimersByTime(1299); });
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
    act(() => { jest.advanceTimersByTime(1); });
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('ends at once on a tap, with no late vibration', () => {
    render(<Moment playing />);
    act(() => { jest.advanceTimersByTime(200); complete(); jest.advanceTimersByTime(5000); });
    expect(second).not.toHaveBeenCalled();
    expect(last().config).toBe(Passage.still);
  });

  it('stops with its screen', () => {
    const tree = render(<Moment playing />);
    act(() => { jest.advanceTimersByTime(10); });
    act(() => tree.unmount());
    act(() => { jest.advanceTimersByTime(5000); });
    expect(second).not.toHaveBeenCalled();
  });

  it('is one short fade under Reduce Motion', () => {
    mockReducedMotion = true;
    render(<Moment playing />);
    act(() => { jest.advanceTimersByTime(5000); });
    expect(mockMoves).toHaveLength(1);
    expect(last().config).toBe(Passage.still);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
  });

  it('starts each part on time and slows as it lands', () => {
    expect(ceremonyPart(100, 200, 400)).toBe(0);
    expect(ceremonyPart(400, 200, 400)).toBeCloseTo(0.875);
    expect(ceremonyPart(900, 200, 400)).toBe(1);
  });
});

describe('a page arriving in turn', () => {
  const styleAt = (time: number, turn: number) => {
    const clock = { value: time } as unknown as Parameters<typeof InTurn>[0]['clock'];
    const tree = render(<InTurn clock={clock} turn={turn}><Text>A Quiet Yes</Text></InTurn>);
    return StyleSheet.flatten(tree.root.findAll((node) => Array.isArray(node.props.style))[0].props.style);
  };

  it('brings the top of the page first and ends with everything in place', () => {
    expect(styleAt(100, 0).opacity).toBeGreaterThan(styleAt(100, 1).opacity);
    expect(styleAt(100, 3).opacity).toBe(0);
    const end = styleAt(dawnLength('usual', 4), 3);
    expect(end.opacity).toBe(1);
    expect(Math.abs(end.transform[0].translateY)).toBe(0);
  });

  it('keeps the first opening of the day inside the longest a ceremony may run', () => {
    expect(dawnLength('first', 8)).toBeLessThanOrEqual(Ceremony.length);
  });

  it('only fades under Reduce Motion', () => {
    mockReducedMotion = true;
    expect(Math.abs(styleAt(100, 0).transform[0].translateY)).toBe(0);
  });
});

it('a glide goes in one long move, or at once under Reduce Motion', () => {
  let glide!: ReturnType<typeof useGlide>;
  const scroller = {} as Parameters<typeof useGlide>[0];
  function Page() {
    glide = useGlide(scroller);
    return null;
  }
  const tree = render(<Page />);
  glide.glideTo(0, 700);
  expect(last()).toMatchObject({ to: 700, config: Glide });
  last().done?.(false);
  expect(mockScrollTo).not.toHaveBeenCalled();
  mockReducedMotion = true;
  act(() => tree.update(<Page />));
  glide.glideTo(0, 700);
  expect(last().config).toEqual({ duration: 0 });
  last().done?.(true);
  expect(mockScrollTo).toHaveBeenCalledWith(scroller, 0, 700, false);
});
