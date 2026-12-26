import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { State } from 'react-native-gesture-handler';
import { lampPlaces, LAMP_RISE } from '@/lib/lamp';
import { useTodayTour } from '@/lib/today-tour';
import { Lamp, type LampItem } from '../Lamp';

type Touch = { absoluteX: number; absoluteY: number; state?: number };
type Handlers = Record<string, (event: Touch, done?: boolean) => void>;
const mockGestures: Handlers[] = [];
const mockHovers: Handlers[] = [];
jest.mock('react-native-gesture-handler', () => {
  const make = () => {
    const handlers: Record<string, unknown> = {};
    const made: Record<string, unknown> = { handlers };
    for (const option of ['minDistance', 'maxPointers', 'shouldCancelWhenOutside', 'enabled']) made[option] = () => made;
    for (const event of ['onBegin', 'onUpdate', 'onEnd', 'onFinalize']) made[event] = (run: unknown) => { handlers[event] = run; return made; };
    return made;
  };
  return {
    Gesture: { Pan: make, Hover: make, Simultaneous: (touch: { handlers: Handlers }, hover: { handlers: Handlers }) => ({ handlers: touch.handlers, hover: hover.handlers }) },
    GestureDetector: ({ gesture, children }: { gesture: { handlers: Handlers; hover: Handlers }; children: React.ReactNode }) => {
      mockHovers[gesture.handlers.onBegin ? 0 : 1] = gesture.hover;
      if (gesture.handlers.onBegin) mockGestures[0] = gesture.handlers;
      else mockGestures[1] = gesture.handlers;
      return children;
    },
    State: { FAILED: 1, CANCELLED: 3, END: 5 },
  };
});
jest.mock('react-native-reanimated', () => {
  const { useRef } = require('react');
  const { View } = require('react-native');
  const curve = () => (t: number) => t;
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (part: unknown) => part },
    interpolateColor: (_at: number, _from: number[], colors: string[]) => colors[0],
    Easing: { bezier: curve, inOut: curve, out: curve, in: curve, ease: curve(), quad: curve(), linear: curve() },
    runOnJS: (run: unknown) => run,
    useAnimatedStyle: (make: () => unknown) => make(),
    useDerivedValue: (make: () => unknown) => ({ get value() { return make(); } }),
    useReducedMotion: () => false,
    useSharedValue: (start: unknown) => useRef({ value: start }).current,
    withSpring: (to: unknown) => to,
    withTiming: (to: unknown, _move: unknown, done?: (finished: boolean) => void) => { done?.(true); return to; },
  };
});
const mockField = jest.fn();
jest.mock('@shopify/react-native-skia', () => ({ Skia: {} }));
jest.mock('@/components/light/LightField', () => ({ LightField: (props: unknown) => { mockField(props); return null; } }));
jest.mock('@/components/light/lamp-shader', () => ({ lampEffect: () => ({}) }));
jest.mock('@/components/light/useFlow', () => ({ inSteps: (at: number) => at }));
const mockClock = { clock: { value: 0 }, wake: jest.fn(), rest: jest.fn() };
jest.mock('../useLampClock', () => ({ useLampClock: () => mockClock }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: new Proxy({}, { get: () => '#222222' }) }) }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false }) }));
jest.mock('@/components/ProfileAvatar', () => ({ ProfileAvatar: () => null }));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@/lib/lamp-sounds', () => ({ LampSound: { open: jest.fn(), close: jest.fn(), near: jest.fn(), arrive: jest.fn() }, loadLampSounds: () => jest.fn() }));
jest.mock('@/lib/haptics');
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }) }));

const NAMES = ['Today', 'Devotional', 'Bible', 'Theo', 'Journal', 'You'];
const WINDOW = { width: 393, height: 852, scale: 3, fontScale: 1 };
const AT = { x: WINDOW.width / 2, y: WINDOW.height - 34 - LAMP_RISE };
const went = jest.fn();
const items = (lit = 0): LampItem[] => NAMES.map((label, index) => ({
  key: label, label, accessibilityLabel: `${label} tab`, testID: `bottom-tab-${label.toLowerCase()}`,
  lit: index === lit, face: label === 'You', onPress: () => went(label),
}));
const lamp = (props: Partial<React.ComponentProps<typeof Lamp>> = {}) => (
  <Lamp items={items()} lane={{ left: 0, width: WINDOW.width }} quiet={false} gone={false} onRect={jest.fn()} {...props} />
);
const spot = (right: number, up: number, state?: number) => ({ absoluteX: AT.x + right, absoluteY: AT.y - up, state });
const down = () => act(() => mockGestures[0].onBegin(spot(0, 0)));
const move = (right: number, up: number) => act(() => mockGestures[0].onUpdate(spot(right, up)));
const lift = (right = 0, up = 0, state: number = State.END) => act(() => mockGestures[0].onFinalize(spot(right, up, state), state === State.END));
const uniforms = () => mockField.mock.calls.at(-1)[0].uniforms.value;
const isOpen = () => screen.getByTestId('lamp-light', { includeHiddenElements: true }).props.accessibilityState.expanded;

beforeEach(() => {
  jest.useFakeTimers();
  went.mockClear();
  mockClock.clock.value = 0;
  mockClock.wake.mockClear();
  mockClock.rest.mockClear();
  jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue(WINDOW);
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

describe('Lamp', () => {
  it('opens as the finger lands, and goes where it slides once it lets go', () => {
    render(lamp());
    down();
    expect(isOpen()).toBe(true);
    move(-34, 90);
    move(-40, 160);
    expect(went).not.toHaveBeenCalled();
    lift(-40, 160);
    expect(went.mock.calls).toEqual([['Bible']]);
    expect(isOpen()).toBe(false);
  });

  it('shows its places by itself when asked to, once', () => {
    const { rerender } = render(lamp({ gone: true }));
    expect(isOpen()).toBe(false);
    rerender(lamp({ opens: true }));
    expect(isOpen()).toBe(true);
    down();
    lift();
    expect(isOpen()).toBe(false);
    rerender(lamp({ opens: true, items: items(1) }));
    expect(isOpen()).toBe(false);
  });

  it('takes a quick flick for the same thing', () => {
    render(lamp());
    down();
    move(66, 44);
    lift(66, 44);
    expect(went.mock.calls).toEqual([['You']]);
  });

  it('warms under a pointer, and lets go when the pointer leaves', () => {
    render(lamp());
    act(() => mockHovers[0].onBegin(spot(0, 0)));
    expect(uniforms().u_press).toBe(0.5);
    expect(isOpen()).toBe(false);
    act(() => mockHovers[0].onFinalize(spot(0, 60)));
    expect(uniforms().u_press).toBe(0);
  });

  it('stays warm under a pointer that has clicked', () => {
    render(lamp());
    act(() => mockHovers[0].onBegin(spot(0, 0)));
    down();
    expect(uniforms().u_press).toBe(1);
    lift();
    expect(uniforms().u_press).toBe(0.5);
  });

  it('goes to the lit place when the click lands beside its name', () => {
    render(lamp());
    down();
    lift();
    act(() => mockHovers[1].onUpdate(spot(-40, 160)));
    fireEvent.press(screen.getByTestId('lamp-away'));
    expect(went.mock.calls).toEqual([['Bible']]);
  });

  it('closes when the click lands far from the names', () => {
    render(lamp());
    down();
    lift();
    act(() => mockHovers[1].onUpdate(spot(-40, 160)));
    act(() => mockHovers[1].onUpdate(spot(-40, 500)));
    expect(uniforms().u_near[2]).toBe(0);
    fireEvent.press(screen.getByTestId('lamp-away'));
    expect(isOpen()).toBe(false);
    expect(went).not.toHaveBeenCalled();
  });

  it('closes on a tap after a press on a name was let go of', () => {
    render(lamp());
    down(); lift(0, 0, State.FAILED);
    fireEvent(screen.getByTestId('bottom-tab-bible'), 'pressIn');
    fireEvent.press(screen.getByTestId('lamp-away'));
    expect(isOpen()).toBe(false);
    expect(went).not.toHaveBeenCalled();
  });

  it('keeps its press while the pointer that holds it slides off', () => {
    render(lamp());
    act(() => mockHovers[0].onBegin(spot(0, 0)));
    down();
    act(() => mockHovers[0].onFinalize(spot(0, 90)));
    expect(uniforms().u_press).toBe(1);
    lift(0, 0, State.FAILED);
    expect(uniforms().u_press).toBe(0);
  });

  it('wakes the place a pointer is over, and goes there only on a click', () => {
    render(lamp());
    down();
    lift();
    act(() => mockHovers[1].onUpdate(spot(-40, 160)));
    expect(uniforms().u_near[2]).toBe(1);
    act(() => mockHovers[1].onFinalize(spot(-40, 900)));
    expect(uniforms().u_near[2]).toBe(0);
    expect(isOpen()).toBe(true);
    expect(went).not.toHaveBeenCalled();
  });

  it('goes nowhere when the finger comes back to the lamp', () => {
    render(lamp());
    down();
    move(0, 140);
    move(0, 12);
    lift(0, 12);
    expect(went).not.toHaveBeenCalled();
    expect(isOpen()).toBe(false);
  });

  it('goes nowhere when the phone takes the touch away', () => {
    render(lamp());
    down();
    move(0, 140);
    lift(0, 140, State.CANCELLED);
    expect(went).not.toHaveBeenCalled();
    expect(isOpen()).toBe(false);
  });

  it('counts the end of a flick too quick to be told on its way', () => {
    render(lamp());
    down();
    lift(-40, 160);
    expect(went.mock.calls).toEqual([['Bible']]);
  });

  it('leaves no light behind when a second finger comes', () => {
    render(lamp());
    down();
    move(0, 140);
    lift(0, 140, State.FAILED);
    expect(went).not.toHaveBeenCalled();
    expect(isOpen()).toBe(false);
    expect(uniforms().u_light_at).toEqual([0, 0]);
    expect(uniforms().u_near).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('does not follow a finger that is still down once something has closed it', () => {
    const view = render(lamp());
    down();
    move(0, 140);
    view.rerender(lamp({ gone: true }));
    move(0, 160);
    lift(0, 160);
    expect(went).not.toHaveBeenCalled();
    expect(uniforms().u_light_at).toEqual([0, 0]);
    expect(uniforms().u_near).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('stays open after a tap, for a tap on a name', () => {
    render(lamp());
    down();
    lift(0, 0, State.FAILED);
    expect(isOpen()).toBe(true);
    fireEvent.press(screen.getByTestId('bottom-tab-theo'));
    expect(went.mock.calls).toEqual([['Theo']]);
    expect(isOpen()).toBe(false);
  });

  it('closes on a tap elsewhere, and on a second tap on the lamp', () => {
    render(lamp());
    down(); lift(0, 0, State.FAILED);
    fireEvent.press(screen.getByTestId('lamp-away', { includeHiddenElements: true }));
    expect(isOpen()).toBe(false);
    down(); lift(0, 0, State.FAILED);
    down(); lift(0, 0, State.FAILED);
    expect(isOpen()).toBe(false);
    expect(went).not.toHaveBeenCalled();
  });

  it('goes to a place only once, however often it is tapped', () => {
    render(lamp());
    down(); lift(0, 0, State.FAILED);
    const name = screen.getByTestId('bottom-tab-bible');
    fireEvent.press(name);
    fireEvent.press(name);
    expect(went).toHaveBeenCalledTimes(1);
  });

  it('tells a screen reader where the reader is, and gives it every place as an action', () => {
    render(lamp({ items: items(2) }));
    const light = screen.getByTestId('lamp-light');
    expect(light.props.accessibilityValue).toEqual({ text: 'Bible' });
    expect(light.props.accessibilityActions.map((action: { label: string }) => action.label)).toEqual(NAMES);
    fireEvent(light, 'accessibilityAction', { nativeEvent: { actionName: 'Journal' } });
    expect(went.mock.calls).toEqual([['Journal']]);
    fireEvent(light, 'accessibilityTap');
    expect(screen.getByLabelText('Devotional tab')).toBeTruthy();
    expect(screen.getByLabelText('Bible tab').props.accessibilityState.selected).toBe(true);
  });

  it('tells the tour of Today what is done with it, by hand and by a screen reader', () => {
    const tour = () => useTodayTour.getState();
    const box = { x: 0, y: 0, width: 10, height: 10 };
    const begin = () => act(() => {
      tour().start('today');
      tour().set({ on: { spot: 'places', rect: box, words: box, leaving: null, shows: true } });
    });
    begin();
    render(lamp());
    down();
    move(-40, 160);
    expect(tour().lamp).toMatchObject({ open: true, near: 2 });
    move(0, 0);
    expect(tour().lamp.near).toBe(-1);
    lift();
    begin();
    fireEvent(screen.getByTestId('lamp-light'), 'accessibilityAction', { nativeEvent: { actionName: 'Journal' } });
    expect(tour().lamp.chosen).toBe(true);
    act(() => tour().stop('today'));
  });

  it('hides its names from a screen reader until it is opened', () => {
    render(lamp());
    expect(screen.queryByLabelText('Bible tab')).toBeNull();
  });

  it('says where a place leads from the page now, over its name and to VoiceOver', () => {
    const led = items().map((item) => (item.label === 'Bible' ? { ...item, line: 'Psalm 23:1' } : item));
    render(lamp({ items: led }));
    down(); lift();
    expect(screen.getAllByText('Psalm 23:1')).toHaveLength(1);
    expect(screen.getByTestId('bottom-tab-bible').props.accessibilityHint).toBe('Psalm 23:1');
    expect(screen.getByTestId('bottom-tab-journal').props.accessibilityHint).toBeUndefined();
    const labels = screen.getByTestId('lamp-light').props.accessibilityActions.map(({ label }: { label: string }) => label);
    expect(labels).toContain('Bible, Psalm 23:1');
    expect(labels).toContain('Journal');
  });

  it('is out of reach while something stands in its place, and closes for it', () => {
    const view = render(lamp());
    down(); lift(0, 0, State.FAILED);
    view.rerender(lamp({ gone: true }));
    expect(isOpen()).toBe(false);
    expect(screen.queryByTestId('lamp-light')).toBeNull();
  });

  it('wakes its clock each time it opens, and times a sign from when the light came to it', () => {
    render(lamp());
    mockClock.clock.value = 900000;
    down();
    expect(mockClock.wake).toHaveBeenCalledTimes(1);
    move(0, 140);
    mockClock.clock.value = 901500;
    expect(uniforms().u_since[2]).toBeCloseTo(1.5);
    lift(0, 140, State.CANCELLED);
    expect(mockClock.rest).toHaveBeenCalled();
  });

  it('gives its shader nothing new at rest, however long it stands, and holds still while it is gone', () => {
    const view = render(lamp());
    const before = uniforms();
    mockClock.clock.value = 500000;
    expect(uniforms()).toEqual(before);
    expect(uniforms().u_since).toBe(before.u_since);
    view.rerender(lamp({ gone: true }));
    expect(mockField.mock.calls.at(-1)[0].seconds.value).toBe(0);
  });

  it('tells its shader all it asks for', () => {
    const { LAMP_SOURCE } = jest.requireActual('@/components/light/lamp-shader') as typeof import('@/components/light/lamp-shader');
    render(lamp());
    const own = [...LAMP_SOURCE.matchAll(/uniform float\d? (u_\w+)(?:\[\d\])?;/g)].map(([, name]) => name);
    const kit = ['u_size', 'u_t', 'u_px', 'u_line', 'u_light', 'u_page', 'u_paper'];
    const given = mockField.mock.calls.at(-1)[0].uniforms.value;
    expect(Object.keys(given).sort()).toEqual(own.filter((name) => !kit.includes(name)).sort());
    expect(given.u_to).toHaveLength(lampPlaces(393, 1).length * 2);
  });
});
