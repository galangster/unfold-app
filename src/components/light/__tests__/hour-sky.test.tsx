import renderer, { act } from 'react-test-renderer';

let mockReduced = false;
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: { accent: '#C8A55C', border: '#222222' } }) }));
jest.mock('@/components/icons', () => ({ MoonIcon: () => null }));
jest.mock('react-native-svg', () => {
  const { View: MockView } = require('react-native');
  return { __esModule: true, default: MockView, Defs: MockView, Line: MockView, LinearGradient: MockView, Path: MockView, RadialGradient: MockView, Ellipse: MockView, Stop: MockView };
});
let mockDraggable = true;
const mockStarts: unknown[] = [];
const mockHand: Record<string, (event?: { x: number }) => void> = {};
jest.mock('react-native-gesture-handler', () => {
  const pan: Record<string, unknown> = { enabled: (on: boolean) => { mockDraggable = on; return pan; }, activeOffsetX: () => pan, failOffsetY: () => pan };
  for (const name of ['onStart', 'onUpdate', 'onFinalize']) pan[name] = (heard: () => void) => { mockHand[name] = heard; return pan; };
  return { Gesture: { Pan: () => pan }, GestureDetector: ({ children }: { children: unknown }) => children };
});
jest.mock('react-native-reanimated', () => {
  const { View: MockView } = require('react-native');
  const { useRef } = require('react');
  return {
    __esModule: true,
    default: { View: MockView },
    Easing: { bezier: () => undefined, inOut: () => undefined, out: () => undefined, in: () => undefined },
    interpolate: () => 0,
    runOnJS: (call: unknown) => call,
    useAnimatedStyle: (make: () => object) => make(),
    useSharedValue: (start: unknown) => { const kept = useRef(null); if (!kept.current) { kept.current = { value: start }; mockStarts.push(start); } return kept.current; },
    withTiming: jest.fn((to: unknown) => to),
  };
});

const { StyleSheet } = jest.requireActual('react-native');
const { HourSky } = jest.requireActual<typeof import('../HourSky')>('../HourSky');
const { withTiming } = jest.requireMock('react-native-reanimated');
const onChange = jest.fn();
const onCommit = jest.fn();

let first: renderer.ReactTestRenderer;
/** Where the mark is drawn, as a share of the width. */
const markAt = () => {
  const mark = first.root.findAll((node) => StyleSheet.flatten(node.props.style)?.transform?.[1]?.translateY !== undefined)[0];
  return (StyleSheet.flatten(mark.props.style).transform[0].translateX + 22) / 400;
};

function draw(minutes: number) {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<HourSky minutes={minutes} label="Reminder time" valueText="7:15 AM" onChange={onChange} onCommit={onCommit} />); });
  first = tree;
  const sky = () => tree.root.findAllByProps({ testID: 'hour-sky' })[0].props;
  act(() => sky().onLayout({ nativeEvent: { layout: { width: 400 } } }));
  return sky;
}

beforeEach(() => {
  mockReduced = false;
  mockStarts.length = 0;
  jest.clearAllMocks();
});

describe('HourSky', () => {
  it('is one control that VoiceOver names, reads and steps by a quarter of an hour', () => {
    const sky = draw(435);
    expect(sky()).toMatchObject({ accessible: true, accessibilityRole: 'adjustable', accessibilityLabel: 'Reminder time', accessibilityValue: { text: '7:15 AM' } });
    sky().onAccessibilityAction({ nativeEvent: { actionName: 'increment' } });
    sky().onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } });
    expect(onCommit.mock.calls).toEqual([[450], [420]]);
  });

  it('steps over midnight', () => {
    draw(23 * 60 + 45)().onAccessibilityAction({ nativeEvent: { actionName: 'increment' } });
    draw(0)().onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } });
    expect(onCommit.mock.calls).toEqual([[0], [23 * 60 + 45]]);
  });

  it('tells each quarter hour once while it is carried, and commits the last one', () => {
    draw(435);
    mockHand.onStart();
    for (const x of [200, 201, 300]) mockHand.onUpdate({ x });
    expect(onChange.mock.calls).toEqual([[720], [1080]]);
    expect(onCommit).not.toHaveBeenCalled();
    mockHand.onFinalize();
    expect(onCommit.mock.calls).toEqual([[1080]]);
  });

  it.each([
    ['a moon before dawn', 60, 0.25],
    ['the sun', 13 * 60, 0.25],
    ['an evening moon', 22 * 60, 0.75],
  ])('brings in %s from its own side of the sky', (_, minutes, share) => {
    draw(minutes);
    expect(mockStarts[0]).toBe(share * 24 * 60);
    expect(withTiming).toHaveBeenCalledWith(minutes, expect.anything());
  });

  it('is already at its hour under Reduce Motion', () => {
    mockReduced = true;
    draw(435);
    expect(withTiming).not.toHaveBeenCalled();
    expect(markAt()).toBeCloseTo(435 / 1440);
  });

  it('only shows the hour where something else sets it', () => {
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(<HourSky minutes={480} />); });
    const sky = tree.root.findAllByProps({ testID: 'hour-sky' })[0].props;
    expect(mockDraggable).toBe(false);
    expect(sky.accessible).toBe(false);
    expect(sky.accessibilityElementsHidden).toBe(true);
    expect(sky.importantForAccessibility).toBe('no-hide-descendants');
  });
});
