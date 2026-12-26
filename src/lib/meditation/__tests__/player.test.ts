import { MEDITATIONS } from '../library';
import {
  beginMeditation, leaveMeditation, makeWayForVoice, mixMeditation, pauseMeditation, placeIn, resumeMeditation, seekMeditation, skipMeditation, useMeditationPlayer,
} from '../player';
import { CALM_MIX, DEFAULT_MIX } from '../mix';
import { MEDITATION_DEFAULTS, useMeditationChoices } from '../state';

type Listener = (status: Record<string, unknown>) => void;
const mockPlayers: { volume: number; loop: boolean; playing: boolean; gone: boolean; lock: boolean; listeners: Listener[] }[] = [];
jest.mock('expo-audio', () => ({
  createAudioPlayer: () => {
    const one = {
      volume: 1, loop: false, playing: false, gone: false, lock: false, listeners: [] as Listener[],
      play() { one.playing = true; },
      pause() { one.playing = false; },
      remove() { one.gone = true; },
      seekTo: async () => undefined,
      addListener(_: string, on: Listener) { one.listeners.push(on); return { remove: () => { one.listeners = one.listeners.filter((l) => l !== on); } }; },
      setActiveForLockScreen() { one.lock = true; },
      clearLockScreenControls() { one.lock = false; },
    };
    mockPlayers.push(one);
    return one;
  },
}));

let mockTaken: (() => void) | undefined;
let mockReady = true;
const mockRelease = jest.fn();
jest.mock('@/lib/audio-session-registry', () => ({
  retryAudioAfterInterruption: jest.fn(),
  acquireAudioSession: ({ onInvalidated }: { onInvalidated: () => void }) => {
    let active = true;
    mockTaken = () => { active = false; onInvalidated(); };
    return { isActive: () => active, configure: async () => mockReady, release: () => { active = false; mockRelease(); } };
  },
}));

const settle = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
const state = useMeditationPlayer.getState;
const now = () => placeIn(state());
const going = () => mockPlayers.filter((one) => !one.gone);
const one = MEDITATIONS.find((m) => m.practice !== 'now' && m.practice !== 'sleep')!;
const urgent = MEDITATIONS.find((m) => m.practice === 'now')!;
const begin = async (meditation = one) => { beginMeditation({ meditation }); await settle(); };

describe('playing a meditation', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockPlayers.length = 0;
    mockReady = true;
    mockRelease.mockClear();
    useMeditationChoices.setState(MEDITATION_DEFAULTS);
  });
  afterEach(async () => {
    leaveMeditation();
    jest.advanceTimersByTime(120_000);
    await settle();
    jest.useRealTimers();
  });

  it('moves with the clock, stands still when paused, and goes on from there', async () => {
    await begin();
    jest.advanceTimersByTime(30_000);
    expect(now()).toBeCloseTo(30, 0);
    pauseMeditation();
    jest.advanceTimersByTime(60_000);
    expect(state().status).toBe('paused');
    expect(now()).toBeCloseTo(30, 0);
    resumeMeditation();
    await settle();
    jest.advanceTimersByTime(5_000);
    expect(now()).toBeCloseTo(35, 0);
  });

  it('is gone at once for a reading read aloud, also while it goes out', async () => {
    await begin();
    leaveMeditation();
    expect(going()).not.toHaveLength(0);
    makeWayForVoice();
    expect(going()).toHaveLength(0);
    expect(mockRelease).toHaveBeenCalled();
    expect(state().status).toBe('idle');
  });

  it('skips and seeks inside the session only', async () => {
    await begin();
    skipMeditation(-15);
    expect(now()).toBe(0);
    seekMeditation(1e6);
    expect(now()).toBe(state().session!.seconds - 1);
  });

  it('gives way when a call takes the sound, and waits for the reader to come back', async () => {
    await begin();
    jest.advanceTimersByTime(40_000);
    mockTaken!();
    expect(state()).toMatchObject({ status: 'paused' });
    expect(mockPlayers.some((p) => p.playing)).toBe(false);
    resumeMeditation();
    await settle();
    expect(state()).toMatchObject({ status: 'playing' });
    expect(now()).toBeCloseTo(40, 0);
  });

  it('says it is paused when it cannot have the sound', async () => {
    mockReady = false;
    await begin();
    expect(state()).toMatchObject({ status: 'paused' });
  });

  it('follows pause and play on the lock screen', async () => {
    await begin();
    const keeper = mockPlayers.find((p) => p.lock)!;
    const say = (status: Record<string, unknown>) => keeper.listeners.forEach((l) => l({ isLoaded: true, ...status }));
    say({ playing: true });
    say({ playing: false, timeControlStatus: 'paused' });
    expect(state().status).toBe('paused');
    say({ playing: true });
    await settle();
    expect(state().status).toBe('playing');
  });

  it('is not started again by news from before a pause', async () => {
    await begin();
    const keeper = mockPlayers.find((p) => p.lock)!;
    const say = (status: Record<string, unknown>) => keeper.listeners.forEach((l) => l({ isLoaded: true, ...status }));
    say({ playing: true });
    jest.advanceTimersByTime(5_000);
    pauseMeditation();
    expect(keeper.playing).toBe(false);
    jest.advanceTimersByTime(300);
    say({ playing: true });
    await settle();
    expect(state().status).toBe('paused');
    // Once it has stopped, play is somebody's wish again.
    say({ playing: false, timeControlStatus: 'paused' });
    say({ playing: true });
    await settle();
    expect(state().status).toBe('playing');
  });

  it('can be stopped from the lock screen while the last sound goes out', async () => {
    await begin();
    const keeper = mockPlayers.find((p) => p.lock)!;
    const say = (status: Record<string, unknown>) => keeper.listeners.forEach((l) => l({ isLoaded: true, ...status }));
    say({ playing: true });
    jest.advanceTimersByTime(state().session!.seconds * 1000 + 1_000);
    expect(state().status).toBe('ended');
    say({ playing: false, timeControlStatus: 'paused' });
    expect(going()).toHaveLength(0);
  });

  it('is silent at once when something else wants the sound just after someone left', async () => {
    await begin();
    jest.advanceTimersByTime(10_000);
    leaveMeditation();
    jest.advanceTimersByTime(100);
    expect(going().length).toBeGreaterThan(0);
    mockTaken!();
    expect(going()).toHaveLength(0);
  });

  it('keeps the place of one left halfway, and forgets one that was never begun', async () => {
    await begin();
    jest.advanceTimersByTime(10_000);
    leaveMeditation();
    expect(useMeditationChoices.getState().visits).toHaveLength(0);
    await begin();
    jest.advanceTimersByTime(90_000);
    leaveMeditation();
    const [visit] = useMeditationChoices.getState().visits;
    expect(visit).toMatchObject({ id: one.id });
    expect(visit!.place).toBeCloseTo(90, 0);
    beginMeditation({ meditation: one, visit });
    await settle();
    expect(now()).toBeCloseTo(90, 0);
  });

  it('ends by itself, counts as heard, and lets everything go', async () => {
    await begin();
    seekMeditation(1e6);
    jest.advanceTimersByTime(2_000);
    expect(state().status).toBe('ended');
    expect(useMeditationChoices.getState().visits[0]).toMatchObject({ id: one.id, place: null });
    jest.advanceTimersByTime(20_000);
    await settle();
    expect(going()).toHaveLength(0);
    expect(mockRelease).toHaveBeenCalled();
  });

  it('keeps the sound of one begun right after another was left', async () => {
    await begin();
    jest.advanceTimersByTime(5_000);
    await begin(urgent);
    jest.advanceTimersByTime(5_000);
    await settle();
    expect(state()).toMatchObject({ status: 'playing', meditation: { id: urgent.id } });
    expect(going().some((p) => p.playing && p.volume > 0)).toBe(true);
  });

  it('keeps one for right now calm, whatever the reader usually hears', async () => {
    await begin(urgent);
    expect(state().mix).toEqual(CALM_MIX);
    mixMeditation({ ...DEFAULT_MIX, blend: 10 });
    expect(useMeditationChoices.getState().mix).not.toMatchObject({ blend: 10 });
  });
});
