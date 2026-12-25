import renderer, { act } from 'react-test-renderer';
import { AmbientPlaybackControls } from '../AmbientPlaybackControls';
import { MusicLine } from '../MusicLine';
import { AMBIENT_TRACKS } from '@/lib/ambient-audio-catalog';
import { loudAround, loudnessOf, songShape } from '@/lib/ambient-loudness';

let mockReduced = false;
let mockSeen = true;
const mockSeek = jest.fn();
const mockSkip = jest.fn();
let mockAudio = { status: 'playing', selectedTrackId: 'river-thread', currentTime: 65, duration: 130, volume: 0.5 };
const mockGestures: Record<string, Record<string, (event: { x: number }, finished?: boolean) => void>> = {};
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));
jest.mock('@/components/light/useLightSeen', () => ({ useLightSeen: () => mockSeen }));
jest.mock('@/lib/ambient-audio', () => ({ seekAmbientSound: (second: number) => mockSeek(second), skipAmbientSound: (way: string) => mockSkip(way) }));
jest.mock('@/lib/ambient-audio-state', () => ({
  useAmbientAudioState: Object.assign((pick: (state: object) => unknown) => pick(mockAudio), { getState: () => mockAudio }),
}));
jest.mock('@/lib/haptics', () => ({ Touch: { tap: jest.fn() } }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: { accent: '#C8A55C', background: '#0A0A0A', backgroundElevated: '#141210', text: '#FFFFFF', textMuted: '#999999' } }) }));
jest.mock('@/components/ui/PressScale', () => ({ PressScale: 'PressScale' }));
jest.mock('@/components/light/LightField', () => ({ LightField: 'LightField' }));
jest.mock('@/components/light/light-lines', () => ({ FIELD_KIT: '', lineEffect: () => ({}) }));
jest.mock('react-native-gesture-handler', () => {
  const gesture = (name: string) => () => {
    mockGestures[name] = {};
    const chain: object = new Proxy({}, { get: (_, key: string) => (value: never) => { mockGestures[name][key] = value; return chain; } });
    return chain;
  };
  return { Gesture: { Pan: gesture('pan'), Tap: gesture('tap'), Exclusive: jest.fn() }, GestureDetector: ({ children }: { children: unknown }) => children };
});
jest.mock('react-native-reanimated', () => {
  const { View: MockView } = jest.requireActual('react-native');
  const { useRef } = jest.requireActual('react');
  const curve = () => (t: number) => t;
  const mockFlow = { setActive: jest.fn(), step: null as unknown, moved: null as unknown };
  return {
    __esModule: true,
    default: { View: MockView, createAnimatedComponent: (of: unknown) => of },
    Easing: { bezier: curve, inOut: curve, out: curve, in: curve, ease: curve(), quad: curve(), linear: curve(), cubic: curve() },
    mockFlow,
    runOnJS: (fn: unknown) => fn,
    useAnimatedReaction: (what: () => unknown, then: (now: unknown, before: unknown) => void) => { mockFlow.moved = () => then(what(), null); },
    cancelAnimation: jest.fn(),
    useAnimatedStyle: () => ({}),
    useDerivedValue: (make: () => unknown) => {
      const latest = useRef({ make, get value() { return this.make(); } }).current;
      latest.make = make;
      return latest;
    },
    useFrameCallback: (step: unknown) => { mockFlow.step = step; return mockFlow; },
    useReducedMotion: () => mockReduced,
    useSharedValue: (start: unknown) => useRef({ value: start }).current,
    withSequence: (...steps: unknown[]) => steps[0],
    withTiming: jest.fn((to: unknown) => to),
  };
});
const { withTiming, mockFlow } = jest.requireMock('react-native-reanimated');

const draw = (element: React.ReactElement) => {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(element); });
  return tree;
};
const bar = (tree: renderer.ReactTestRenderer) => tree.root.findAll((node) => node.props.testID === 'music-line')[0];
const layout = (tree: renderer.ReactTestRenderer) => act(() => bar(tree).props.onLayout({ nativeEvent: { layout: { width: 200 } } }));
const field = (tree: renderer.ReactTestRenderer) => tree.root.findAll((node) => (node.type as unknown) === 'LightField')[0].props;
/** What the shader is told once the lines are laid out, with every ease already over. */
const told = (over: object = {}) => {
  const tree = draw(line(over));
  layout(tree);
  return field(tree).uniforms.value;
};
/** Seconds of frames going by. */
const wait = (seconds: number) => { for (let i = 0; i < seconds * 60; i++) mockFlow.step({ timeSincePreviousFrame: 1000 / 60 }); };
const line = (over: object = {}) => (
  <MusicLine position={10} duration={100} playing volume={1} song={1} onSeek={mockSeek} onHold={jest.fn()} {...over} />
);

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockSeek.mockResolvedValue(undefined);
  mockReduced = false;
  mockSeen = true;
  mockAudio = { ...mockAudio, status: 'playing', currentTime: 65 };
});
afterEach(() => jest.useRealTimers());

describe('the line', () => {
  it('moves only while it plays in sight', () => {
    draw(line());
    expect(mockFlow.setActive.mock.calls).toEqual([[true]]);
    mockFlow.setActive.mockClear();
    mockSeen = false;
    draw(line());
    mockSeen = true;
    mockReduced = true;
    draw(line());
    expect(mockFlow.setActive.mock.calls).toEqual([[false], [false]]);
  });

  it('comes to rest slowly when the music stops, and only then stops the clock', () => {
    const tree = draw(line());
    mockFlow.setActive.mockClear();
    withTiming.mockClear();
    act(() => tree.update(line({ playing: false })));
    expect(withTiming.mock.calls.map(([to, { duration }]: [number, { duration: number }]) => [to, duration])).toEqual([[0, 1400], [0, 1400]]);
    jest.advanceTimersByTime(1300);
    expect(mockFlow.setActive).not.toHaveBeenCalled();
    jest.advanceTimersByTime(200);
    expect(mockFlow.setActive).toHaveBeenLastCalledWith(false);
  });

  it('is as bright as the music is loud, and lies low when it stops', () => {
    expect([told({ volume: 1 }), told({ volume: 0.5 }), told({ playing: false })].map((all) => Math.round(all.u_on * 100) / 100)).toEqual([1, 0.85, 0]);
  });

  it('has the shape of the song, and turns into the next one', () => {
    const tree = draw(line());
    layout(tree);
    const strings = () => {
      const { u_loud0, u_loud1, u_loud2, u_loud3 } = field(tree).uniforms.value;
      return [...u_loud0, ...u_loud1, ...u_loud2, ...u_loud3];
    };
    expect(strings()).toEqual(songShape(AMBIENT_TRACKS[1].id, 16));
    withTiming.mockClear();
    act(() => tree.update(line({ song: 4 })));
    expect(withTiming).toHaveBeenCalledWith([...songShape(AMBIENT_TRACKS[4].id, 16), expect.any(Number)], expect.objectContaining({ duration: 2400 }));
    act(() => tree.update(line({ song: 4, position: 10.5 })));
    expect(strings()).toEqual(songShape(AMBIENT_TRACKS[4].id, 16));
  });

  it('turns the short way from any song to any other', () => {
    const tree = draw(line({ song: 0 }));
    layout(tree);
    let before = field(tree).uniforms.value.u_shape;
    for (const song of [8, 0, 5, 1, 7, 2]) {
      act(() => tree.update(line({ song })));
      const now = field(tree).uniforms.value.u_shape;
      expect(Math.abs(now - before)).toBeLessThanOrEqual(Math.PI + 0.001);
      expect(Math.cos(now)).toBeCloseTo(Math.cos(song * 1.7));
      before = now;
    }
  });

  it('lifts at the light as loud as the song is there, and takes its time to follow', () => {
    const tree = draw(line({ position: 20 }));
    layout(tree);
    const lift = () => field(tree).uniforms.value.u_now;
    const there = loudAround(loudnessOf(AMBIENT_TRACKS[1].id), 20);
    expect(there).toBeGreaterThan(0.3);
    expect(lift()).toBe(0);
    wait(0.1);
    expect(lift()).toBeLessThan(there * 0.3);
    wait(4);
    expect(lift()).toBeCloseTo(there, 1);
  });

  it('keeps one clock while the player tells its seconds', () => {
    const tree = draw(line());
    const { step } = mockFlow;
    act(() => tree.update(line({ position: 10.5 })));
    expect(mockFlow.step).toBe(step);
  });

  it('moves on evenly between two tellings, travels a jump, and goes back to the start for a new song', () => {
    const tree = draw(line());
    withTiming.mockClear();
    jest.advanceTimersByTime(500);
    act(() => tree.update(line({ position: 10.5 })));
    expect(withTiming).toHaveBeenLastCalledWith(0.105, expect.objectContaining({ duration: 500 }));
    act(() => tree.update(line({ position: 60 })));
    expect(withTiming).toHaveBeenLastCalledWith(0.6, expect.objectContaining({ duration: 900 }));
    // The player's next telling comes before the light is there, and doesn't send it again.
    withTiming.mockClear();
    jest.advanceTimersByTime(300);
    act(() => tree.update(line({ position: 60.3 })));
    expect(withTiming).not.toHaveBeenCalled();
    // It makes up for it once it is.
    jest.advanceTimersByTime(700);
    act(() => tree.update(line({ position: 61 })));
    expect(withTiming).toHaveBeenLastCalledWith(0.61, expect.objectContaining({ duration: 700 }));
    act(() => tree.update(line({ position: 0, duration: 200 })));
    expect(withTiming).toHaveBeenLastCalledWith(0, expect.objectContaining({ duration: 900 }));
  });

  it('takes only the music itself for a light still on its way, and sends it again for another far place', () => {
    const tree = draw(line());
    act(() => tree.update(line({ position: 60 })));
    withTiming.mockClear();
    jest.advanceTimersByTime(300);
    act(() => tree.update(line({ position: 62.5 })));
    expect(withTiming).toHaveBeenLastCalledWith(0.625, expect.anything());
    act(() => tree.update(line({ position: 20 })));
    expect(withTiming).toHaveBeenLastCalledWith(0.2, expect.objectContaining({ duration: 900 }));
    // At rest nothing moves by itself, so every change is a place that was asked for.
    act(() => tree.update(line({ position: 20.5, playing: false })));
    expect(withTiming).toHaveBeenCalledWith(0.205, expect.anything());
  });

  it('leaves the light to the finger, and to the way it is going once let go', () => {
    const tree = draw(line());
    layout(tree);
    mockGestures.pan.onStart({ x: 160 });
    mockFlow.moved();
    withTiming.mockClear();
    // The second under the finger comes back as the position.
    act(() => tree.update(line({ position: 80 })));
    mockGestures.pan.onUpdate({ x: 170 });
    mockFlow.moved();
    act(() => tree.update(line({ position: 85 })));
    expect(withTiming).not.toHaveBeenCalled();
    act(() => { mockGestures.pan.onEnd({ x: 171 }, true); mockGestures.pan.onFinalize({ x: 171 }, true); });
    withTiming.mockClear();
    jest.advanceTimersByTime(100);
    act(() => tree.update(line({ position: 85.5 })));
    act(() => tree.update(line({ position: 86 })));
    expect(withTiming).not.toHaveBeenCalled();
    jest.advanceTimersByTime(900);
    act(() => tree.update(line({ position: 86.5 })));
    expect(withTiming).toHaveBeenLastCalledWith(0.865, expect.anything());
  });

  it('goes calmly to the start of a song that begins under the finger', () => {
    const tree = draw(line({ position: 60 }));
    layout(tree);
    mockGestures.pan.onStart({ x: 160 });
    mockFlow.moved();
    withTiming.mockClear();
    act(() => tree.update(line({ song: 2, position: 0 })));
    expect(withTiming).toHaveBeenCalledWith(0, expect.objectContaining({ duration: 900 }));
    expect(field(tree).uniforms.value.u_at).toBe(0);
    // The song's exact length comes in while the light is on its way, and doesn't send it again.
    withTiming.mockClear();
    jest.advanceTimersByTime(600);
    act(() => tree.update(line({ song: 2, position: 0, duration: 100.4 })));
    expect(withTiming).not.toHaveBeenCalled();
    // Also when it is as far along as the last one was.
    withTiming.mockClear();
    act(() => tree.update(line({ song: 3, position: 0 })));
    jest.advanceTimersByTime(1000);
    act(() => tree.update(line({ song: 3, position: 0.5 })));
    expect(withTiming).toHaveBeenLastCalledWith(0.005, expect.anything());
  });

  it('does not start again when a player at rest lands a hair away from where it was sent', () => {
    const tree = draw(line({ playing: false }));
    layout(tree);
    mockGestures.pan.onStart({ x: 160 });
    mockFlow.moved();
    act(() => { mockGestures.pan.onEnd({ x: 160 }, true); mockGestures.pan.onFinalize({ x: 160 }, true); });
    withTiming.mockClear();
    jest.advanceTimersByTime(100);
    act(() => tree.update(line({ playing: false, position: 79.98 })));
    expect(withTiming).not.toHaveBeenCalled();
  });

  it('follows the music again after a drag is cut off', () => {
    const tree = draw(line());
    layout(tree);
    mockGestures.pan.onStart({ x: 160 });
    mockFlow.moved();
    act(() => tree.update(line({ position: 80 })));
    mockGestures.pan.onFinalize({ x: 160 }, false);
    withTiming.mockClear();
    act(() => tree.update(line({ position: 11 })));
    expect(withTiming).toHaveBeenLastCalledWith(0.11, expect.anything());
  });

  it('takes the light from where it is when a finger comes back before it is home', () => {
    const tree = draw(line());
    layout(tree);
    mockGestures.pan.onStart({ x: 100 });
    // Cut off, and only half of the way back.
    withTiming.mockReturnValueOnce(0.5);
    mockGestures.pan.onFinalize({ x: 100 }, false);
    expect(field(tree).uniforms.value.u_at).toBeCloseTo(0.3, 2);
    withTiming.mockReturnValueOnce(0);
    mockGestures.pan.onStart({ x: 180 });
    expect(field(tree).uniforms.value.u_at).toBeCloseTo(0.3, 2);
  });

  it('goes from place to place without gliding while nobody sees it', () => {
    mockSeen = false;
    const tree = draw(line());
    withTiming.mockClear();
    act(() => tree.update(line({ position: 10.5 })));
    expect(withTiming).not.toHaveBeenCalled();
  });
});

describe('the controls', () => {
  it('says where the song is, and VoiceOver can move it', async () => {
    const tree = draw(<AmbientPlaybackControls onToggle={jest.fn()} />);
    expect(bar(tree).props.accessibilityValue).toEqual({ text: '1:05 of 2:10' });
    await act(async () => bar(tree).props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } }));
    await act(async () => bar(tree).props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } }));
    expect(mockSeek.mock.calls).toEqual([[75], [55]]);
  });

  it('goes where the light is taken, and holds that place until the player is there', async () => {
    let arrive!: () => void;
    mockSeek.mockReturnValue(new Promise<void>((done) => { arrive = done; }));
    const tree = draw(<AmbientPlaybackControls onToggle={jest.fn()} />);
    layout(tree);
    act(() => {
      mockGestures.pan.onStart({ x: 20 });
      mockGestures.pan.onUpdate({ x: 500 });
      mockGestures.pan.onEnd({ x: 500 }, true);
      mockGestures.pan.onFinalize({ x: 500 }, true);
    });
    expect(mockSeek).toHaveBeenCalledWith(130);
    expect(field(tree).uniforms.value.u_at).toBe(1);
    expect(bar(tree).props.accessibilityValue).toEqual({ text: '2:10 of 2:10' });
    await act(async () => arrive());
    expect(bar(tree).props.accessibilityValue).toEqual({ text: '1:05 of 2:10' });
  });

  it('brings the light to the finger, and says the second under it', () => {
    const hold = jest.fn();
    const tree = draw(line({ onHold: hold }));
    layout(tree);
    // Not there yet: the ease has only begun.
    withTiming.mockReturnValueOnce(0.25);
    mockGestures.pan.onStart({ x: 100 });
    expect(field(tree).uniforms.value.u_at).toBeCloseTo(0.1 + 0.4 * 0.25, 2);
    expect(withTiming).toHaveBeenCalledWith(1, expect.objectContaining({ duration: 420 }));
    mockFlow.moved();
    expect(hold).toHaveBeenLastCalledWith(50, 1);
    // Cut off, it goes back to the music.
    mockGestures.pan.onFinalize({ x: 100 }, false);
    expect(field(tree).uniforms.value.u_at).toBeCloseTo(0.1, 2);
    expect(hold).toHaveBeenLastCalledWith(null, 1);
  });

  it('goes the rest of the way, no slower and no faster, when the finger was quicker than the light', () => {
    const tree = draw(line({ playing: false }));
    layout(tree);
    withTiming.mockReturnValueOnce(0.25);
    mockGestures.pan.onStart({ x: 100 });
    mockGestures.pan.onUpdate({ x: -20 });
    withTiming.mockClear();
    mockGestures.pan.onEnd({ x: -20 }, true);
    // A quarter of the way there on a curve that slows evenly: the rest takes √¾ of its time.
    expect(withTiming).toHaveBeenCalledWith(0, expect.objectContaining({ duration: 420 * Math.sqrt(0.75) }));
    expect(field(tree).uniforms.value.u_at).toBe(0);
    expect(mockSeek).toHaveBeenCalledWith(0, 1);
  });

  it('lets go of a song that changes under the finger, and stays in its place', async () => {
    const tree = draw(<AmbientPlaybackControls onToggle={jest.fn()} />);
    layout(tree);
    const place = bar(tree).instance;
    act(() => { mockGestures.pan.onStart({ x: 150 }); mockFlow.moved(); });
    expect(bar(tree).props.accessibilityValue).toEqual({ text: '1:37 of 2:10' });
    for (const next of [{ status: 'loading', currentTime: 0 }, { status: 'playing', currentTime: 1 }]) {
      mockAudio = { ...mockAudio, selectedTrackId: 'silent-warmth', ...next };
      act(() => tree.update(<AmbientPlaybackControls onToggle={jest.fn()} />));
      expect(bar(tree).instance).toBe(place);
      // While it is on its way there is nothing to move through, and the button would stop it.
      expect(bar(tree).props.accessibilityState).toEqual({ disabled: next.status === 'loading' });
      expect(tree.root.findAll((node) => node.props.accessibilityLabel === 'Pause music').length).toBeGreaterThan(0);
    }
    // A word about the last song that was still on its way here.
    act(() => tree.root.find((node) => !!node.props.onHold).props.onHold(97, 1));
    expect(bar(tree).props.accessibilityValue).toEqual({ text: '0:01 of 2:10' });
    act(() => { mockGestures.pan.onEnd({ x: 150 }, true); mockGestures.pan.onFinalize({ x: 150 }, true); });
    expect(mockSeek).not.toHaveBeenCalled();
    mockAudio = { ...mockAudio, selectedTrackId: 'river-thread' };
  });

  it('says how long a song on its way is, and lets nothing move through it, also once it is stopped there', async () => {
    const tree = draw(<AmbientPlaybackControls onToggle={jest.fn()} />);
    layout(tree);
    for (const status of ['loading', 'paused']) {
      mockAudio = { ...mockAudio, status, selectedTrackId: 'silent-warmth', currentTime: 0, duration: 0 };
      act(() => tree.update(<AmbientPlaybackControls onToggle={jest.fn()} />));
      expect(bar(tree).props.accessibilityValue).toEqual({ text: '0:00 of 2:00' });
      expect([mockGestures.pan.enabled, mockGestures.tap.enabled]).toEqual([false, false]);
      await act(async () => bar(tree).props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } }));
    }
    expect(mockSeek).not.toHaveBeenCalled();
    // A place chosen in the last song, told only now.
    act(() => tree.root.find((node) => !!node.props.onHold).props.onSeek(97, 1));
    expect(mockSeek).not.toHaveBeenCalled();
    mockAudio = { ...mockAudio, selectedTrackId: 'river-thread', duration: 130 };
  });

  it('goes nowhere when a drag is cut off', () => {
    const tree = draw(<AmbientPlaybackControls onToggle={jest.fn()} />);
    layout(tree);
    act(() => {
      mockGestures.pan.onStart({ x: 20 });
      mockGestures.pan.onEnd({ x: 20 }, false);
      mockGestures.pan.onFinalize({ x: 20 }, false);
    });
    expect(mockSeek).not.toHaveBeenCalled();
    expect(bar(tree).props.accessibilityValue).toEqual({ text: '1:05 of 2:10' });
  });

  it('skips both ways, and says what the middle button does', () => {
    const toggle = jest.fn();
    const tree = draw(<AmbientPlaybackControls onToggle={toggle} />);
    const press = (label: string) => act(() => tree.root.findAll((node) => node.props.accessibilityLabel === label && !!node.props.onPress)[0].props.onPress());
    press('Previous song');
    press('Next song');
    press('Pause music');
    expect(mockSkip.mock.calls).toEqual([['previous'], ['next']]);
    expect(toggle).toHaveBeenCalledTimes(1);
  });

  it('has nothing to show before a song is on', () => {
    for (const status of ['off', 'loading']) {
      mockAudio = { ...mockAudio, status };
      expect(draw(<AmbientPlaybackControls onToggle={jest.fn()} />).toJSON()).toBeNull();
    }
  });
});
