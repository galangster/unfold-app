import { act, fireEvent, render } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { impactAsync } from 'expo-haptics';
import { METHOD_SAMPLES } from '@/lib/method-experience-samples';
import { MethodReader } from '../MethodReader';

let mockScreenReader = false;
let mockReduced = false;
let mockFontScale = 1;
let mockHeight = 852;
/** Set to a list to keep timed moves from finishing until the test says so. */
let mockHeldBack: (() => void)[] | null = null;
type Handler = (event?: unknown, done?: boolean) => void;
/** What each gesture was told to do, by kind, as the screen last drew it. */
const mockGestures: Record<string, Record<string, Handler>> = {};

jest.mock('@/hooks/useScreenReaderEnabled', () => ({ useScreenReaderEnabled: () => mockScreenReader }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 393, height: mockHeight, scale: 3, fontScale: mockFontScale }),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }) }));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(), selectionAsync: jest.fn(), notificationAsync: jest.fn(),
  ImpactFeedbackStyle: {}, NotificationFeedbackType: {},
}));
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
    const gesture: Record<string, unknown> = {};
    for (const name of ['enabled', 'activeOffsetX', 'activeOffsetY', 'failOffsetY']) gesture[name] = () => gesture;
    for (const name of ['onStart', 'onUpdate', 'onEnd']) gesture[name] = (handler: Handler) => { said[name] = handler; return gesture; };
    return gesture;
  };
  return { Gesture: { Pan: make('pan'), Tap: make('tap'), Race: () => ({}) }, GestureDetector: ({ children }: { children: unknown }) => children };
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
    withTiming: over,
  };
});

const open = (id: string, onClose = jest.fn()) => {
  const sample = METHOD_SAMPLES.find((one) => one.id === id)!;
  const tree = render(<MethodReader experience={sample.experience} reference={sample.reference} onClose={onClose} />);
  return { ...tree, onClose, sample, again: () => tree.rerender(<MethodReader experience={sample.experience} reference={sample.reference} onClose={onClose} />) };
};
const wait = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });

beforeEach(() => {
  jest.useFakeTimers();
  mockScreenReader = false;
  mockReduced = false;
  mockFontScale = 1;
  mockHeight = 852;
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

describe('the plain page', () => {
  it.each(METHOD_SAMPLES.map((one) => [one.id]))('has every word of %s, and its verses named', (id) => {
    mockScreenReader = true;
    const { getAllByText, sample } = open(id);
    const { experience } = sample;
    const words = experience.method === 'lectio_divina' ? experience.phrases.flatMap((phrase) => [phrase.text, phrase.thought])
      : experience.method === 'poetry_psalms' ? [...experience.pairs.flatMap((pair) => [pair.night, pair.morning]), experience.after]
        : [...experience.beats.map((beat) => beat.text), experience.turn.text, experience.meaning, experience.question];
    for (const text of words) expect(getAllByText(text).length).toBeGreaterThan(0);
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
