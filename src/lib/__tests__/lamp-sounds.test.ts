import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { AccessibilityInfo, AppState } from 'react-native';
import { acquireAudioSession, getAudioSessionSnapshot } from '../audio-session-registry';
import { LampSound, loadLampSounds, loadTourSounds } from '../lamp-sounds';
import { getSoundEffectsEnabled } from '../success-cues';

jest.mock('../success-cues', () => ({ getSoundEffectsEnabled: jest.fn(() => true) }));
jest.mock('../logger', () => ({ logger: { warn: jest.fn() } }));

const made: { play: jest.Mock; seekTo: jest.Mock; remove: jest.Mock; pause: jest.Mock }[] = [];
let unload: () => void;
const settle = async () => { for (let i = 0; i < 8; i += 1) await Promise.resolve(); };
const played = () => made.flatMap((player, index) => player.play.mock.calls.map(() => index));

beforeEach(async () => {
  made.length = 0;
  AppState.currentState = 'active';
  jest.mocked(getSoundEffectsEnabled).mockReturnValue(true);
  jest.mocked(setAudioModeAsync).mockClear();
  jest.mocked(createAudioPlayer).mockImplementation((() => {
    const player = { play: jest.fn(), seekTo: jest.fn(async () => undefined), remove: jest.fn(), pause: jest.fn() };
    made.push(player);
    return player;
  }) as never);
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  unload = loadLampSounds();
  await settle();
});
afterEach(() => unload());

it('loads every sound first, then plays each from its start', async () => {
  expect(made).toHaveLength(14);
  LampSound.open();
  await settle();
  LampSound.near(2);
  LampSound.arrive(2);
  LampSound.close();
  await settle();
  expect(played()).toEqual([0, 1, 4, 10]);
  expect(made[4].seekTo).toHaveBeenCalledWith(0);
});

it('loads the tour’s sounds for the tour alone, and lets the last one fade first', async () => {
  jest.useFakeTimers();
  const over = loadTourSounds();
  await settle();
  expect(made).toHaveLength(19);
  LampSound.tour('reading');
  await settle();
  LampSound.tour('dawn');
  await settle();
  expect(played()).toEqual([14, 18]);
  // The lamp goes on in the same session, and what is fading is not cut short.
  LampSound.open();
  await settle();
  expect(made[18].pause).not.toHaveBeenCalled();
  expect(setAudioModeAsync).toHaveBeenCalledTimes(1);
  over();
  // Asked for again before the last one has faded, it keeps them.
  const overAgain = loadTourSounds();
  jest.advanceTimersByTime(10_000);
  expect(made[18].remove).not.toHaveBeenCalled();
  overAgain();
  expect(made[18].remove).not.toHaveBeenCalled();
  jest.runOnlyPendingTimers();
  expect(made.slice(14).every((player) => player.remove.mock.calls.length === 1)).toBe(true);
  expect(made.slice(0, 14).some((player) => player.remove.mock.calls.length > 0)).toBe(false);
  jest.useRealTimers();
});

it('looks after the tour’s sounds beside the side rail, where there is no lamp', async () => {
  unload();
  jest.useFakeTimers();
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(true);
  const spoken = loadTourSounds();
  await settle();
  LampSound.tour('reading');
  await settle();
  expect(made.flatMap((player) => player.play.mock.calls)).toEqual([]);
  spoken();
  jest.runOnlyPendingTimers();
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
  const over = loadTourSounds();
  await settle();
  LampSound.tour('reading');
  await settle();
  expect(getAudioSessionSnapshot().owner).toBe('lamp');
  over();
  jest.runOnlyPendingTimers();
  expect(getAudioSessionSnapshot().owner).toBeNull();
  jest.useRealTimers();
  unload = loadLampSounds();
});

it('goes on with the tour when folding takes the lamp away, and brings the lamp back with its sounds', async () => {
  jest.useFakeTimers();
  const over = loadTourSounds();
  await settle();
  LampSound.tour('reading');
  await settle();
  unload();
  expect(made.slice(0, 14).every((player) => player.remove.mock.calls.length === 1)).toBe(true);
  expect(made.slice(14).some((player) => player.remove.mock.calls.length > 0)).toBe(false);
  LampSound.tour('sky');
  await settle();
  // Only the tour's own sounds are held where there is no lamp.
  expect(made).toHaveLength(19);
  expect(played()).toEqual([14, 15]);
  over();
  jest.runOnlyPendingTimers();
  expect(made.slice(14).every((player) => player.remove.mock.calls.length === 1)).toBe(true);
  jest.useRealTimers();
  unload = loadLampSounds();
});

it('loads the lamp’s own sounds after a tour that came before any of them', async () => {
  unload();
  made.length = 0;
  jest.mocked(getSoundEffectsEnabled).mockReturnValue(false);
  unload = loadLampSounds();
  await settle();
  jest.mocked(getSoundEffectsEnabled).mockReturnValue(true);
  jest.useFakeTimers();
  const over = loadTourSounds();
  await settle();
  LampSound.tour('reading');
  await settle();
  expect(made).toHaveLength(5);
  LampSound.open();
  LampSound.near(2);
  await settle();
  expect(played()).toEqual([0, 5, 9]);
  over();
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
});

it('stops listening for a tour that another has followed before it faded', async () => {
  jest.useFakeTimers();
  const listen = jest.mocked(AppState.addEventListener);
  const before = listen.mock.results.length;
  const left = () => listen.mock.results.slice(before).filter(({ value }) => value.remove.mock.calls.length > 0).length;
  loadTourSounds()();
  const over = loadTourSounds();
  expect(left()).toBe(1);
  over();
  jest.runOnlyPendingTimers();
  expect(left()).toBe(2);
  jest.useRealTimers();
});

it('leaves other apps playing, keeps to the silent switch and gives way to anything that plays', async () => {
  LampSound.open();
  await settle();
  expect(setAudioModeAsync).toHaveBeenCalledWith(expect.objectContaining({ interruptionMode: 'mixWithOthers', playsInSilentMode: false }));
  const lease = acquireAudioSession({ owner: 'ambient' });
  expect(lease?.isActive()).toBe(true);
  lease?.release();
});

it('holds no session once its lamp is gone', async () => {
  LampSound.open();
  await settle();
  unload();
  expect(getAudioSessionSnapshot().owner).toBeNull();
  unload = loadLampSounds();
});

it('is silent with sound effects off', async () => {
  jest.mocked(getSoundEffectsEnabled).mockReturnValue(false);
  LampSound.open();
  LampSound.near(1);
  await settle();
  expect(played()).toEqual([]);
  expect(setAudioModeAsync).not.toHaveBeenCalled();
});

it.each(['ambient', 'voice-review', 'voice-recording'] as const)('never sounds over %s', async (owner) => {
  const lease = acquireAudioSession({ owner });
  LampSound.open();
  LampSound.near(1);
  await settle();
  expect(played()).toEqual([]);
  expect(setAudioModeAsync).not.toHaveBeenCalled();
  expect(lease?.isActive()).toBe(true);
  lease?.release();
});

it('is silent once something else starts to play', async () => {
  LampSound.open();
  await settle();
  const lease = acquireAudioSession({ owner: 'voice-review' });
  LampSound.arrive(0);
  await settle();
  expect(played()).toEqual([0]);
  lease?.release();
});

it('holds no session while the app is away', async () => {
  const listen = jest.spyOn(AppState, 'addEventListener');
  unload();
  unload = loadLampSounds();
  await settle();
  LampSound.open();
  await settle();
  expect(getAudioSessionSnapshot().owner).toBe('lamp');
  const [, tell] = listen.mock.calls.find(([event]) => event === 'change')!;
  tell('background');
  expect(getAudioSessionSnapshot().owner).toBeNull();
});

it('falls silent for a recording, and never closes the session under it', async () => {
  LampSound.open();
  await settle();
  const lease = acquireAudioSession({ owner: 'voice-recording' });
  expect(made[0].pause).toHaveBeenCalled();
  expect(jest.mocked(createAudioPlayer).mock.calls.every(([, options]) => (
    typeof options === 'object' && options.keepAudioSessionActive === true
  ))).toBe(true);
  expect(lease?.isActive()).toBe(true);
  lease?.release();
});

it('still sounds for the lamp that is left when another one goes', async () => {
  const unloadSecond = loadLampSounds();
  await settle();
  expect(made).toHaveLength(14);
  unloadSecond();
  LampSound.open();
  await settle();
  expect(played()).toEqual([0]);
});

it('loads nothing while sound effects are off, and all of it once they are on', async () => {
  unload();
  made.length = 0;
  jest.mocked(getSoundEffectsEnabled).mockReturnValue(false);
  unload = loadLampSounds();
  await settle();
  expect(made).toHaveLength(0);
  jest.mocked(getSoundEffectsEnabled).mockReturnValue(true);
  LampSound.open();
  await settle();
  expect(played()).toEqual([0]);
});

it('is silent under a screen reader', async () => {
  unload();
  made.length = 0;
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
  unload = loadLampSounds();
  await settle();
  LampSound.open();
  await settle();
  expect(played()).toEqual([]);
});

it('lets every player go', () => {
  unload();
  expect(made.every((player) => player.remove.mock.calls.length === 1)).toBe(true);
});
