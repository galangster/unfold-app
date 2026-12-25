import { act, fireEvent, render } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { impactAsync } from 'expo-haptics';
import { METHOD_SAMPLES } from '@/lib/method-experience-samples';
import { INDUCTIVE_LETTERS, SHAPED_METHODS, readShaped, schemaOf, shapedFault, type AnyShaped, type ShapedMethod } from '@/lib/method-shapes';
import { Touch } from '@/lib/haptics';
import { MethodReader } from '../MethodReader';

let mockScreenReader = false;
let mockReduced = false;
let mockFontScale = 1;
let mockWidth = 393;
let mockHeight = 852;
let mockInsets = { top: 59, bottom: 34, left: 0, right: 0 };
/** Set to a list to keep timed moves from finishing until the test says so. */
let mockHeldBack: (() => void)[] | null = null;
type Handler = (event?: unknown, done?: boolean) => void;
/** What each gesture was told to do, by kind, as the screen last drew it. */
const mockGestures: Record<string, Record<string, Handler>> = {};

jest.mock('@/hooks/useScreenReaderEnabled', () => ({ useScreenReaderEnabled: () => mockScreenReader }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: mockHeight, scale: 3, fontScale: mockFontScale }),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => mockInsets }));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(), selectionAsync: jest.fn(), notificationAsync: jest.fn(),
  ImpactFeedbackStyle: {}, NotificationFeedbackType: {},
}));
// Drawings are looked at in a browser. Here a path answers anything asked of it with itself.
jest.mock('@shopify/react-native-skia', () => {
  const path: unknown = new Proxy(() => undefined, {
    get: (_held, name) => (name === Symbol.toPrimitive ? () => 0 : name === Symbol.iterator ? undefined : path),
    apply: () => path,
  });
  return new Proxy({ __esModule: true, Skia: path }, { get: (held, name) => (name in held ? held[name as 'Skia'] : /^[A-Z]/.test(String(name)) ? () => null : () => path) });
});
jest.mock('../method-shaders', () => ({ fieldEffect: () => null }));
jest.mock('@/components/light/LightField', () => ({ LightField: () => null, channels: () => [0, 0, 0] }));
jest.mock('@/components/light/useFlow', () => ({ useFlow: () => ({ value: 0 }) }));
jest.mock('@/components/light/useLightSeen', () => ({ useLightSeen: () => true }));
jest.mock('@/lib/useReadingFont', () => ({ useReadingFont: () => ({ body: 'Body' }) }));
jest.mock('@/lib/theme', () => {
  const { DarkColors } = jest.requireActual('@/constants/colors');
  return { useTheme: () => ({ isDark: true, colors: DarkColors }), FixedTheme: ({ children }: { children: unknown }) => children };
});
jest.mock('react-native-gesture-handler', () => {
  const make = (kind: string) => () => {
    const said: Record<string, Handler> = {};
    mockGestures[kind] = said;
    // Every setting gives the gesture back, and every handler is kept.
    const gesture: Record<string, unknown> = new Proxy({}, {
      get: (_held, name: string) => (value: unknown) => {
        if (name.startsWith('on')) said[name] = value as Handler;
        return gesture;
      },
    });
    return gesture;
  };
  return { Gesture: { Pan: make('pan'), Tap: make('tap'), LongPress: make('press'), Race: () => ({}), Simultaneous: () => ({}), Exclusive: () => ({}) }, GestureHandlerRootView: jest.requireActual('react-native').View, GestureDetector: ({ children }: { children: unknown }) => children };
});
jest.mock('react-native-reanimated', () => {
  const { View, ScrollView, Text } = jest.requireActual('react-native');
  const { useEffect, useRef } = jest.requireActual('react');
  const chain: Record<string, unknown> = {};
  for (const name of ['duration', 'easing', 'delay']) chain[name] = () => chain;
  // Every timed move is over at once, so a test sees where things end.
  const over = (to: number, _how?: unknown, done?: (finished: boolean) => void) => {
    if (mockHeldBack && done) mockHeldBack.push(() => done(true)); else done?.(true);
    return to;
  };
  return {
    __esModule: true,
    default: { View, ScrollView, Text, createAnimatedComponent: (part: unknown) => part },
    Easing: { ease: 0, quad: 0, linear: 0, out: () => 0, in: () => 0, inOut: () => 0, bezier: () => 0 },
    FadeIn: chain, FadeOut: chain, FadeInDown: chain, FadeOutDown: chain, SlideInDown: chain, SlideOutDown: chain,
    cancelAnimation: () => { mockHeldBack = mockHeldBack && []; },
    ReduceMotion: { Never: 'never' },
    interpolateColor: (_at: number, _in: number[], colors: string[]) => colors[0],
    runOnJS: (run: unknown) => run,
    useAnimatedProps: () => ({}),
    useAnimatedStyle: () => ({}),
    useDerivedValue: (read: () => unknown) => ({ value: read() }),
    useReducedMotion: () => mockReduced,
    useAnimatedReaction: (read: () => number, react: (now: number, before: number | null) => void) => {
      const before = useRef(null);
      useEffect(() => { const now = read(); react(now, before.current); before.current = now; });
    },
    useSharedValue: (first: unknown) => useRef({ value: first }).current,
    withDelay: (_ms: number, to: unknown) => to,
    withRepeat: (to: unknown) => to,
    withSequence: (...moves: unknown[]) => moves[moves.length - 1],
    withSpring: over,
    interpolate: (_at: number, _in: number[], out: number[]) => out[0],
    withTiming: over,
  };
});

const open = (id: string, onClose = jest.fn()) => {
  const sample = METHOD_SAMPLES.find((one) => one.id === id)!;
  const tree = render(<MethodReader experience={sample.experience} reference={sample.reference} verses={sample.verses} onClose={onClose} />);
  return { ...tree, onClose, sample, again: () => tree.rerender(<MethodReader experience={sample.experience} reference={sample.reference} verses={sample.verses} onClose={onClose} />) };
};
/** Everything a page of `method-shapes` says. */
const saidBy = (experience: Parameters<typeof shapedFault>[0]) => {
  const { said } = readShaped(experience.method, experience);
  return [...said.day.map((quote) => quote.text), ...said.other.map((quote) => quote.text), ...said.cites.map((cite) => cite.text), ...said.own];
};
const flat = (children: unknown): string => (Array.isArray(children) ? children.map(flat).join('') : typeof children === 'string' || typeof children === 'number' ? String(children) : '');
const wait = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });

beforeEach(() => {
  jest.useFakeTimers();
  mockScreenReader = false;
  mockReduced = false;
  mockFontScale = 1;
  mockWidth = 393;
  mockHeight = 852;
  mockInsets = { top: 59, bottom: 34, left: 0, right: 0 };
  mockHeldBack = null;
});
afterEach(() => jest.useRealTimers());

describe('which version opens', () => {
  it('opens the one read by touch', () => {
    expect(open('lectio').getByTestId('lectio-screen')).toBeTruthy();
  });
  it('opens the plain page for a screen reader', () => {
    mockScreenReader = true;
    expect(open('poetry').getByTestId('method-plain-page')).toBeTruthy();
  });
  it('opens the plain page for very large text, sooner on a small phone', () => {
    mockFontScale = 1.2;
    expect(open('narrative').getByTestId('narrative-screen')).toBeTruthy();
    mockHeight = 667;
    expect(open('narrative').getByTestId('method-plain-page')).toBeTruthy();
    mockHeight = 852;
    mockFontScale = 1.5;
    expect(open('narrative').getByTestId('method-plain-page')).toBeTruthy();
  });
  it('goes between the two, and keeps what the reader picked', () => {
    const { getByTestId } = open('lectio');
    fireEvent.press(getByTestId('method-plain'));
    expect(getByTestId('method-plain-page')).toBeTruthy();
    fireEvent.press(getByTestId('method-touch'));
    expect(getByTestId('lectio-screen')).toBeTruthy();
  });
  it('stays as it is under a hand when VoiceOver or larger text comes on', () => {
    const tree = open('lectio');
    fireEvent(tree.getByTestId('method-touch-page'), 'touchStart');
    fireEvent.press(tree.getByTestId('lectio-phrase-3'));
    mockScreenReader = true;
    mockFontScale = 2;
    tree.again();
    expect(tree.getByText(/What are you leaning on this week/)).toBeTruthy();
  });
});

describe('every method', () => {
  it.each(METHOD_SAMPLES.map((one) => [one.id]))('opens %s by touch, with a way out and a plain page, and nothing to finish yet', (id) => {
    for (const reduced of [false, true]) {
      mockReduced = reduced;
      mockHeldBack = [];
      const { getByTestId, queryByTestId, unmount } = open(id);
      expect(getByTestId('method-touch-page')).toBeTruthy();
      // Without movement a breath prayer is a still page, ready from the start.
      if (id !== 'breath' || !reduced) expect(queryByTestId('method-go-on')).toBeNull();
      fireEvent.press(getByTestId('method-plain'));
      expect(getByTestId('method-plain-page')).toBeTruthy();
      unmount();
    }
  });
});

describe('as many words as a page may hold', () => {
  const PROSE = 'and the light shines on in the darkness because the father has sent his servant into the world to bring back everyone who wandered from the long road home and then ';
  type Schema = { type?: string; description?: string; enum?: unknown; items?: Schema; properties?: Record<string, Schema> };
  /** The sample, with every line as long and every list as full as the server is allowed to send. */
  const fill = (value: unknown, schema: Schema, method: ShapedMethod): unknown => {
    const numbers = (schema.description?.match(/\d+/g) ?? []).map(Number);
    if (Array.isArray(value)) return Array.from({ length: numbers[numbers.length - 1] }, (_, i) => fill(value[i % value.length], schema.items ?? {}, method));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([name, part]) => [name, fill(part, schema.properties?.[name] ?? {}, method)]));
    return typeof value === 'string' && schema.description?.startsWith('At most') ? PROSE.slice(0, method === 'inductive_oia' && numbers[0] > 100 ? INDUCTIVE_LETTERS / 4 : numbers[0]).trim() : value;
  };
  const full = (method: ShapedMethod) => {
    const sample = METHOD_SAMPLES.find(({ experience }) => experience.method === method)!;
    return { sample, experience: fill(sample.experience, { properties: schemaOf(method) as Record<string, Schema> }, method) as AnyShaped };
  };
  const WINDOWS: [string, number, number, typeof mockInsets][] = [
    ['an iPhone', 393, 852, { top: 59, bottom: 34, left: 0, right: 0 }],
    ['a small iPhone', 375, 667, { top: 20, bottom: 0, left: 0, right: 0 }],
    ['a closed iPhone Duo', 466, 678, { top: 20, bottom: 20, left: 0, right: 84 }],
    ['an open iPhone Duo', 669, 951, { top: 20, bottom: 20, left: 0, right: 0 }],
    ['an iPad on its side', 1376, 1032, { top: 24, bottom: 20, left: 0, right: 0 }],
  ];
  /** A whole verse and all that is said of it: on a small phone the longest get the plain page, which scrolls. */
  const plainly = (method: ShapedMethod, height: number) => method === 'verse_mapping' && height < 700;
  it.each(WINDOWS.flatMap(([name, ...window]) => SHAPED_METHODS.filter((method) => !plainly(method, window[1])).map((method) => [method, name, ...window] as const)))('%s fits on %s', (method, _name, width, height, insets) => {
    [mockWidth, mockHeight, mockInsets] = [width, height, insets];
    const { sample, experience } = full(method);
    const { queryByTestId } = render(<MethodReader experience={experience} reference={sample.reference} verses={sample.verses} onClose={jest.fn()} />);
    expect(queryByTestId('method-touch-page')).toBeTruthy();
  });
});

it('gives a page that is too long for the window as a plain one, with no way to the other', () => {
  [mockWidth, mockHeight, mockInsets] = [375, 667, { top: 20, bottom: 0, left: 0, right: 0 }];
  const sample = METHOD_SAMPLES.find(({ experience }) => experience.method === 'covenant_study')!;
  const { queryByTestId } = render(<MethodReader experience={{ ...sample.experience, meaning: 'He stays. '.repeat(80) } as AnyShaped} reference={sample.reference} verses={sample.verses} onClose={jest.fn()} />);
  expect(queryByTestId('method-plain-page')).toBeTruthy();
  expect(queryByTestId('method-touch')).toBeNull();
});

describe('without a finger on the screen', () => {
  const STEPPED = ['character', 'expository', 'word', 'rhetorical', 'comparative', 'typological', 'crossref', 'topical', 'thread', 'redemptive', 'prophetic', 'discovery', 'storytelling'];
  it.each(STEPPED)('reaches the end of %s with VoiceOver, one step at a time', (id) => {
    const tree = open(id);
    for (let i = 0; i < 12 && !tree.queryByTestId('method-go-on'); i += 1) {
      fireEvent(tree.getByTestId('method-surface'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
      wait(3000);
      tree.again();
    }
    expect(tree.getByTestId('method-go-on')).toBeTruthy();
    fireEvent.press(tree.getByTestId('method-again'));
    wait(3000);
    expect(tree.queryByTestId('method-go-on')).toBeNull();
  });
});

describe('the plain page', () => {
  it.each(METHOD_SAMPLES.map((one) => [one.id]))('has every word of %s, and its verses named', (id) => {
    mockScreenReader = true;
    const { getAllByText, sample } = open(id);
    const { experience } = sample;
    const words = experience.method === 'lectio_divina' ? experience.phrases.flatMap((phrase) => [phrase.text, phrase.thought])
      : experience.method === 'poetry_psalms' ? [...experience.pairs.flatMap((pair) => [pair.night, pair.morning]), experience.after]
        : experience.method === 'narrative_study' ? [...experience.beats.map((beat) => beat.text), experience.turn.text, experience.meaning, experience.question]
          : saidBy(experience);
    const page = getAllByText(/./).map((node) => flat(node.props.children)).join(' ');
    for (const text of words) expect(page).toContain(text);
    expect(getAllByText(/ BSB$/).length).toBeGreaterThan(0);
  });
});

describe('lectio divina', () => {
  it('chooses words, holds them, rests and goes on', () => {
    const { getByTestId, getByText, queryByTestId, onClose } = open('lectio');
    expect(queryByTestId('lectio-hold')).toBeNull();
    fireEvent.press(getByTestId('lectio-phrase-3'));
    expect(getByText(/What are you leaning on this week/)).toBeTruthy();
    fireEvent(getByTestId('lectio-hold'), 'pressIn');
    expect(getByText('Rest here as long as you like.')).toBeTruthy();
    expect(queryByTestId('lectio-hold')).toBeNull();
    expect(queryByTestId('method-go-on')).toBeNull();
    wait(3000);
    fireEvent.press(getByTestId('method-go-on'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it('needs no holding from a keyboard, which presses without a finger', () => {
    const { getByTestId, getByText } = open('lectio');
    fireEvent.press(getByTestId('lectio-phrase-0'));
    fireEvent.press(getByTestId('lectio-hold'));
    expect(getByText('Rest here as long as you like.')).toBeTruthy();
  });
  it('opens on the second tap for anyone who cannot hold', () => {
    const { getByTestId, getByText, queryByText } = open('lectio');
    fireEvent.press(getByTestId('lectio-phrase-0'));
    mockHeldBack = [];
    const tap = () => { for (const event of ['pressIn', 'pressOut']) fireEvent(getByTestId('lectio-hold'), event); };
    tap();
    expect(getByText('Hold a little longer, or tap again to rest.')).toBeTruthy();
    expect(queryByText('Rest here as long as you like.')).toBeNull();
    tap();
    expect(getByText('Rest here as long as you like.')).toBeTruthy();
  });
  it('opens on the first tap with VoiceOver on', () => {
    mockScreenReader = true;
    const { getByTestId, getByText } = open('lectio');
    fireEvent.press(getByTestId('method-touch'));
    fireEvent.press(getByTestId('lectio-phrase-0'));
    mockHeldBack = [];
    for (const event of ['pressIn', 'pressOut']) fireEvent(getByTestId('lectio-hold'), event);
    expect(getByText('Rest here as long as you like.')).toBeTruthy();
  });
  it('hums under the thumb for as long as it holds', () => {
    const hold = jest.spyOn(Touch, 'hold');
    const letGo = jest.spyOn(Touch, 'letGo');
    const { getByTestId } = open('lectio');
    fireEvent.press(getByTestId('lectio-phrase-0'));
    mockHeldBack = [];
    fireEvent(getByTestId('lectio-hold'), 'pressIn');
    expect(hold).toHaveBeenCalled();
    expect(letGo).not.toHaveBeenCalled();
    fireEvent(getByTestId('lectio-hold'), 'pressOut');
    expect(letGo).toHaveBeenCalledTimes(1);
    hold.mockRestore();
    letGo.mockRestore();
  });
  it('asks again when a longer hold slips a second time', () => {
    const { getByTestId, queryByText } = open('lectio');
    fireEvent.press(getByTestId('lectio-phrase-0'));
    mockHeldBack = [];
    for (let i = 0; i < 2; i++) {
      fireEvent(getByTestId('lectio-hold'), 'pressIn');
      wait(1500);
      fireEvent(getByTestId('lectio-hold'), 'pressOut');
      fireEvent.press(getByTestId('lectio-hold'));
    }
    expect(queryByText('Rest here as long as you like.')).toBeNull();
  });
  it('still answers a keyboard after a finger slid off the button', () => {
    const { getByTestId, getByText } = open('lectio');
    fireEvent.press(getByTestId('lectio-phrase-0'));
    mockHeldBack = [];
    fireEvent(getByTestId('lectio-hold'), 'pressIn');
    wait(1500);
    fireEvent(getByTestId('lectio-hold'), 'pressOut');
    wait(1);
    fireEvent.press(getByTestId('lectio-hold'));
    expect(getByText('Rest here as long as you like.')).toBeTruthy();
  });
  it('cannot be held while the words are on their way back', () => {
    const { getByTestId, queryByTestId, UNSAFE_getAllByProps } = open('lectio');
    fireEvent.press(getByTestId('lectio-phrase-0'));
    mockHeldBack = [];
    fireEvent.press(getByTestId('lectio-back'));
    expect(UNSAFE_getAllByProps({ pointerEvents: 'none' }).some((node) => node.findAllByProps({ testID: 'lectio-hold' }).length > 0)).toBe(true);
    act(() => mockHeldBack?.forEach((finish) => finish()));
    expect(queryByTestId('lectio-hold')).toBeNull();
  });
  it('starts over from the whole passage', () => {
    const { getByTestId, getByText, queryByTestId } = open('lectio');
    fireEvent.press(getByTestId('lectio-phrase-2'));
    fireEvent.press(getByTestId('lectio-hold'));
    wait(3000);
    fireEvent.press(getByTestId('method-again'));
    expect(getByText('Read slowly. Touch the words that stay.')).toBeTruthy();
    expect(queryByTestId('method-go-on')).toBeNull();
    fireEvent.press(getByTestId('lectio-phrase-1'));
    fireEvent.press(getByTestId('lectio-hold'));
    expect(getByText('Rest here as long as you like.')).toBeTruthy();
  });
  it('lets the reader choose other words', () => {
    const { getByTestId, queryByTestId } = open('lectio');
    fireEvent.press(getByTestId('lectio-phrase-0'));
    fireEvent.press(getByTestId('lectio-back'));
    expect(queryByTestId('lectio-hold')).toBeNull();
    fireEvent.press(getByTestId('lectio-phrase-1'));
    expect(getByTestId('lectio-hold')).toBeTruthy();
  });
});

describe('poetry', () => {
  const drag = (x: number, velocityX = 0) => act(() => {
    mockGestures.pan.onStart();
    mockGestures.pan.onUpdate({ translationX: x });
    mockGestures.pan.onEnd({ velocityX }, true);
  });
  it('ends when the morning is drawn across, and not before', () => {
    const { queryByTestId } = open('poetry');
    drag(-60);
    expect(queryByTestId('method-go-on')).toBeNull();
    drag(-250);
    expect(queryByTestId('method-go-on')).toBeTruthy();
  });
  it('follows a flick', () => {
    const { queryByTestId } = open('poetry');
    drag(-40, -900);
    expect(queryByTestId('method-go-on')).toBeTruthy();
  });
  it('takes the morning buttons away as soon as night is drawn back', () => {
    const tree = open('poetry');
    drag(-400);
    expect(tree.queryByTestId('method-go-on')).toBeTruthy();
    act(() => {
      mockGestures.pan.onStart();
      mockGestures.pan.onUpdate({ translationX: 200 });
    });
    tree.again();
    expect(tree.queryByTestId('method-go-on')).toBeNull();
  });
  it('goes back to night on a short, quick flick', () => {
    const tree = open('poetry');
    drag(-400);
    drag(8, 900);
    tree.again();
    expect(tree.queryByTestId('method-go-on')).toBeNull();
  });
  it('is still morning when a call takes the drag away before night is back', () => {
    const { queryByTestId } = open('poetry');
    drag(-400);
    act(() => {
      mockGestures.pan.onStart();
      mockGestures.pan.onUpdate({ translationX: 8 });
      mockGestures.pan.onEnd({ velocityX: 0 }, false);
    });
    expect(queryByTestId('method-go-on')).toBeTruthy();
  });
  it('comes across in one step without a drag', () => {
    const { getByTestId, queryByTestId } = open('poetry');
    fireEvent(getByTestId('poetry-knob'), 'accessibilityTap');
    expect(getByTestId('method-go-on')).toBeTruthy();
    fireEvent.press(getByTestId('method-again'));
    expect(queryByTestId('method-go-on')).toBeNull();
    act(() => mockGestures.tap.onEnd({}, true));
    expect(getByTestId('method-go-on')).toBeTruthy();
  });
});

describe('what VoiceOver hears', () => {
  it('says each new cue once, though a psalm is drawn twice', () => {
    const say = jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear();
    const { getByTestId, sample } = open('poetry');
    expect(say).not.toHaveBeenCalled();
    fireEvent(getByTestId('poetry-knob'), 'accessibilityTap');
    if (sample.experience.method !== 'poetry_psalms') throw new Error('wrong sample');
    expect(say.mock.calls).toEqual([[sample.experience.after]]);
  });
});

describe('a story', () => {
  const tap = (tree: ReturnType<typeof open>) => {
    act(() => mockGestures.tap.onEnd({}, true));
    tree.again();
  };
  it('tells every step in turn, then turns', () => {
    const tree = open('narrative');
    const { experience } = tree.sample;
    if (experience.method !== 'narrative_study') throw new Error('wrong sample');
    for (const beat of experience.beats) {
      expect(tree.getByTestId('narrative-words').props.children).toBe(beat.text);
      tap(tree);
    }
    wait(2000);
    expect(tree.getByTestId('narrative-words').props.children).toBe(experience.turn.text);
    wait(4000);
    fireEvent.press(tree.getByTestId('method-again'));
    expect(tree.getByTestId('narrative-words').props.children).toBe(experience.beats[0].text);
  });
  it('stays where it is left when the hand lifts early', () => {
    const tree = open('narrative');
    act(() => {
      mockGestures.pan.onStart();
      mockGestures.pan.onUpdate({ translationY: 90 });
      mockGestures.pan.onEnd({}, true);
    });
    tree.again();
    expect(tree.queryByText('Keep pulling.')).toBeTruthy();
    expect(tree.queryByText('This is where it turns.')).toBeNull();
  });
  const lift = (by: number, done: boolean) => {
    const tree = open('narrative');
    act(() => {
      mockGestures.pan.onStart();
      mockGestures.pan.onUpdate({ translationY: by });
      mockGestures.pan.onEnd({}, done);
    });
    tree.again();
    wait(2000);
    return tree;
  };
  // 218 of 256 points is past the last step and short of the end of the string.
  it('turns wherever it says to let go, not only at the very end', () => {
    expect(lift(218, true).getByText('This is where it turns.')).toBeTruthy();
  });
  it('does not turn when the drag is taken away by a call or a swipe', () => {
    const tree = lift(250, false);
    expect(tree.queryByText('This is where it turns.')).toBeNull();
    expect(tree.getByText('Now let go.')).toBeTruthy();
  });
  it('turns once, however fast it is tapped', () => {
    lift(250, false);
    const { onEnd } = mockGestures.tap;
    jest.mocked(impactAsync).mockClear();
    act(() => { onEnd({}, true); onEnd({}, true); });
    expect(impactAsync).toHaveBeenCalledTimes(1);
  });
  it('lets go from the end of the string', () => {
    const tree = open('narrative');
    act(() => {
      mockGestures.pan.onStart();
      mockGestures.pan.onUpdate({ translationY: 260 });
      mockGestures.pan.onEnd({}, true);
    });
    wait(2000);
    expect(tree.getByText('This is where it turns.')).toBeTruthy();
  });
  it('tells it all without movement', () => {
    mockReduced = true;
    const tree = open('narrative');
    act(() => {
      mockGestures.pan.onStart();
      mockGestures.pan.onUpdate({ translationY: 260 });
      mockGestures.pan.onEnd({}, true);
    });
    expect(tree.getByTestId('method-go-on')).toBeTruthy();
  });
});

describe('a page written by the reader', () => {
  const start = (onKeep: jest.Mock) => {
    const sample = METHOD_SAMPLES.find(({ experience }) => experience.method === 'soap_journal')!;
    return render(<MethodReader experience={sample.experience} reference={sample.reference} verses={sample.verses} onClose={jest.fn()} onKeep={onKeep} />);
  };
  const write = (tree: ReturnType<typeof start>, field: string, words: string) => fireEvent.changeText(tree.getByTestId(`soap-${field}`), words);
  const last = (onKeep: jest.Mock) => onKeep.mock.calls[onKeep.mock.calls.length - 1]?.[0];

  it('is kept a moment after the writing stops', () => {
    const onKeep = jest.fn();
    const tree = start(onKeep);
    fireEvent.press(tree.getAllByTestId('soap-line')[0]);
    wait(2000);
    expect(onKeep).not.toHaveBeenCalled();
    write(tree, 'observation', 'He goes');
    write(tree, 'observation', 'He goes first.');
    wait(2000);
    expect(onKeep).toHaveBeenCalledTimes(1);
    expect(last(onKeep)).toMatchObject({ observation: 'He goes first.', application: '', prayer: '' });
  });
  it('is kept when the reader leaves mid-word', () => {
    const onKeep = jest.fn();
    const tree = start(onKeep);
    fireEvent.press(tree.getAllByTestId('soap-line')[0]);
    wait(2000);
    write(tree, 'observation', 'He goes fir');
    tree.unmount();
    expect(last(onKeep).observation).toBe('He goes fir');
  });
  it('is still there after a look at the plain page', () => {
    const onKeep = jest.fn();
    const tree = start(onKeep);
    fireEvent.press(tree.getAllByTestId('soap-line')[0]);
    wait(2000);
    write(tree, 'observation', 'He goes first.');
    fireEvent.press(tree.getByTestId('method-plain'));
    fireEvent.press(tree.getByTestId('method-touch'));
    tree.unmount();
    expect(last(onKeep).observation).toBe('He goes first.');
  });
  it('leaves the journal alone when nothing was written', () => {
    const onKeep = jest.fn();
    start(onKeep).unmount();
    expect(onKeep).not.toHaveBeenCalled();
  });
});

describe('a place to look around in', () => {
  it('counts what the lamp stayed with, and waits for the reader before it is light', () => {
    const tree = open('ignatian');
    const { experience } = tree.sample;
    if (experience.method !== 'ignatian_contemplation') throw new Error('wrong sample');
    experience.spots.forEach((_, index) => {
      fireEvent.press(tree.getByTestId(`ignatian-spot-${index}`));
      tree.again();
      if (index === 0) expect(tree.queryByTestId('ignatian-light')).toBeNull();
      wait(1000);
    });
    wait(60000);
    expect(tree.queryByTestId('method-go-on')).toBeNull();
    expect(tree.getByText('You have seen it all. Tap for the light.')).toBeTruthy();
    fireEvent.press(tree.getByTestId('ignatian-light'));
    wait(3000);
    expect(tree.getByTestId('method-go-on')).toBeTruthy();
  });
});

describe('a text without its numbers', () => {
  it('can be cleared and divided without a finger to point with', () => {
    const tree = open('manuscript');
    const paper = () => tree.getByHintText(/verse/);
    expect(paper().props.accessibilityHint).toBe('Takes the verse numbers off');
    fireEvent(paper(), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
    wait(3000);
    expect(paper().props.accessibilityHint).toBe('Begins a new thought at the next verse');
    fireEvent(paper(), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
    wait(3000);
    expect(tree.getByTestId('manuscript-screen')).toBeTruthy();
  });
});

describe('a page read a line at a time', () => {
  it('goes one line on for one swipe, however long', () => {
    mockReduced = true;
    const tree = open('lament');
    const { experience } = tree.sample;
    if (experience.method !== 'lament_study') throw new Error('wrong sample');
    act(() => {
      mockGestures.pan.onStart();
      mockGestures.pan.onUpdate({ translationY: -600 });
      mockGestures.pan.onEnd({ velocityX: 0, velocityY: -900 }, true);
    });
    tree.again();
    expect(tree.getByText(experience.dark[1].thought)).toBeTruthy();
    expect(tree.queryByText('You can stop at any line.')).toBeTruthy();
  });
});

it('keeps the words a reader put in a psalm behind the plain page', () => {
  const tree = open('praying');
  fireEvent.press(tree.getByTestId('praying-anywhere'));
  fireEvent.changeText(tree.getByTestId('praying-own'), 'the news every morning');
  fireEvent.press(tree.getByTestId('praying-put'));
  wait(3000);
  fireEvent.press(tree.getByTestId('method-plain'));
  fireEvent.press(tree.getByTestId('method-touch'));
  expect(JSON.stringify(tree.toJSON())).toContain('the news every morning');
});
