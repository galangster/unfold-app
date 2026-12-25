import { AccessibilityInfo, AppState } from 'react-native';
import { REVEALS, type Reveal } from '@/lib/reveal-variant';

interface Player { source: string; loop: boolean; volume: number; currentTime: number; play: jest.Mock; pause: jest.Mock; remove: jest.Mock; seekTo: jest.Mock; options: object }
const mockPlayers: Player[] = [];
jest.mock('expo-audio', () => ({
  createAudioPlayer: jest.fn((source: string, options: object) => {
    const player = { source, options, loop: false, volume: 1, currentTime: 0, play: jest.fn(), pause: jest.fn(), remove: jest.fn(), seekTo: jest.fn(async () => undefined) };
    mockPlayers.push(player);
    return player;
  }),
}));
jest.mock('@/lib/logger', () => ({ logger: { warn: jest.fn() } }));
let mockOn = true;
jest.mock('@/lib/success-cues', () => ({ getSoundEffectsEnabled: () => mockOn }));
const mockLease = { configure: jest.fn(async () => true), release: jest.fn() };
const mockAcquire = jest.fn((_asked: { onInvalidated: () => void; mode: object }): typeof mockLease | null => mockLease);
jest.mock('@/lib/audio-session-registry', () => ({ audioSessionRegistry: { acquire: (asked: never) => mockAcquire(asked) } }));
jest.mock('@/lib/reveal-sound-assets', () => ({
  REVEAL_SOUNDS: { arrive: 'arrive', touch: 'touch', back: 'back', knock: 'knock', drops: ['drop-1', 'drop-2', 'drop-3', 'drop-4'] },
  REVEAL_SCORES: new Proxy({}, { get: (_, name: string) => ({ quiet: name === 'word' ? null : 'quiet', full: name === 'word' ? null : 'full', open: 'open', steps: name === 'word' ? [] : ['step-1', 'step-2'] }) }),
}));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { startRevealSound } from '@/lib/reveal-sound';
/* eslint-enable import/first */

const of = (source: string) => mockPlayers.find((player) => player.source === source);
const settle = async () => { for (let turn = 0; turn < 6; turn += 1) await Promise.resolve(); };
const listeners: Record<string, (value: never) => void> = {};
let reader = false;

beforeEach(() => {
  jest.useFakeTimers();
  // Whatever the last test left sounding goes quiet.
  listeners.change?.('background' as never);
  jest.clearAllMocks();
  mockPlayers.length = 0;
  mockOn = true;
  reader = false;
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockImplementation(async () => reader);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((name: string, heard: never) => { listeners[name] = heard; return { remove: jest.fn() }; }) as never);
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((name: string, heard: never) => { listeners[name] = heard; return { remove: jest.fn() }; }) as never);
});
afterEach(() => jest.useRealTimers());
const start = async (name: Reveal = 'first') => {
  const sound = startRevealSound(name);
  await settle();
  return sound;
};

it('brings in more of the chord as the light comes, and plays along with what is on already', async () => {
  const sound = await start();
  expect(mockAcquire.mock.calls[0][0].mode).toMatchObject({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false });
  // One that ends must leave the session to the others.
  for (const player of mockPlayers) expect(player.options).toMatchObject({ keepAudioSessionActive: true });
  jest.advanceTimersByTime(3000);
  expect([of('quiet')!.volume, of('full')!.volume].map((loud) => Math.round(loud))).toEqual([1, 0]);
  sound.follow(1);
  jest.advanceTimersByTime(40);
  // Gently, not at once.
  expect(of('full')!.volume).toBeLessThan(0.3);
  jest.advanceTimersByTime(3000);
  expect([of('quiet')!.volume, of('full')!.volume].map((loud) => Math.round(loud))).toEqual([0, 1]);
});

it('lets a loop that has gone quiet stand still, and brings it back when it is wanted', async () => {
  const sound = await start();
  jest.advanceTimersByTime(1000);
  sound.follow(1);
  jest.advanceTimersByTime(3000);
  expect(of('quiet')!.pause).toHaveBeenCalledTimes(1);
  expect(of('full')!.pause).not.toHaveBeenCalled();
  of('quiet')!.play.mockClear();
  sound.follow(0.5);
  expect(of('quiet')!.play).toHaveBeenCalledTimes(1);
});

it('plays only the loop that is wanted', async () => {
  await start();
  expect(of('quiet')!.play).toHaveBeenCalledTimes(1);
  expect(of('full')!.play).not.toHaveBeenCalled();
});

it('does not start behind another app', async () => {
  const front = AppState.currentState;
  AppState.currentState = 'background';
  await start();
  AppState.currentState = front;
  expect(mockAcquire).not.toHaveBeenCalled();
  expect(mockPlayers).toHaveLength(0);
});

it('stays silent once it was stopped, whatever is asked of it', async () => {
  const sound = await start();
  listeners.screenReaderChanged(true as never);
  for (const player of mockPlayers) player.play.mockClear();
  sound.follow(0.5);
  jest.advanceTimersByTime(1000);
  for (const player of mockPlayers) expect(player.play).not.toHaveBeenCalled();
});

it('strikes the notes of the way, from the start each time', async () => {
  const sound = await start();
  sound.play('step', 2);
  sound.play('step', 9);
  expect(of('step-2')!.play).toHaveBeenCalledTimes(2);
  of('touch')!.currentTime = 0.4;
  sound.play('touch', 0);
  expect(of('touch')!.seekTo).toHaveBeenCalledWith(0);
  sound.play('drop', 0);
  sound.play('drop', 0);
  expect(mockPlayers.filter(({ source }) => source.startsWith('drop'))).toHaveLength(2);
});

it('lets a day that has begun to open be heard to its end after the screen has gone', async () => {
  const sound = await start();
  sound.play('open', 0);
  sound.leave();
  jest.advanceTimersByTime(8000);
  expect(of('open')!.play).toHaveBeenCalledTimes(1);
  expect(of('open')!.remove).not.toHaveBeenCalled();
  expect(of('quiet')!.volume).toBeLessThan(0.01);
  jest.advanceTimersByTime(4000);
  for (const player of mockPlayers) expect(player.remove).toHaveBeenCalledTimes(1);
  expect(mockLease.release).toHaveBeenCalledTimes(1);
});

it('goes quiet soon when the screen is left unopened', async () => {
  (await start()).leave();
  jest.advanceTimersByTime(1000);
  expect(mockLease.release).toHaveBeenCalledTimes(1);
});

it('gives way at once to the sound of the same day on a page that was folded or turned', async () => {
  // One at a time, as the phone has it.
  let held = false;
  const once = () => { if (held) return null; held = true; return { ...mockLease, release: jest.fn(() => { held = false; }) }; };
  mockAcquire.mockImplementationOnce(once).mockImplementationOnce(once);
  const first = await start();
  first.play('open', 0);
  first.leave();
  const before = [...mockPlayers];
  const second = await start();
  for (const player of before) expect(player.remove).toHaveBeenCalledTimes(1);
  expect(mockPlayers.length).toBeGreaterThan(before.length);
  second.leave();
});

it('stops easing once the chord has arrived', async () => {
  const sound = await start();
  jest.advanceTimersByTime(5000);
  expect(jest.getTimerCount()).toBe(0);
  sound.follow(0.5);
  expect(jest.getTimerCount()).toBe(1);
  sound.leave();
});

it.each([
  ['the app goes to the background', () => listeners.change('background' as never)],
  ['a screen reader comes on', () => listeners.screenReaderChanged(true as never)],
  ['something else takes the sound', () => mockAcquire.mock.calls[0][0].onInvalidated()],
])('stops at once when %s', async (_, happens) => {
  const sound = await start();
  happens();
  for (const player of mockPlayers) expect(player.remove).toHaveBeenCalledTimes(1);
  sound.play('open', 0);
  expect(of('open')!.play).not.toHaveBeenCalled();
});

it.each([
  ['the setting is off', () => { mockOn = false; }],
  ['a screen reader is on', () => { reader = true; }],
  ['narration or music is on', () => { mockAcquire.mockReturnValueOnce(null); }],
  ['the phone gives no sound', () => { mockLease.configure.mockResolvedValueOnce(false); }],
])('stays silent when %s', async (_, set) => {
  set();
  const sound = await start();
  sound.play('open', 0);
  sound.leave();
  expect(mockPlayers).toHaveLength(0);
});

it('opens in silence when a player fails', async () => {
  jest.requireMock('expo-audio').createAudioPlayer.mockImplementationOnce(() => { throw new Error('no player'); });
  const sound = await start();
  expect(() => { sound.play('open', 0); sound.leave(); }).not.toThrow();
  expect(mockLease.release).toHaveBeenCalledTimes(1);
});

it('has a sound for every way, and silence before the word', () => {
  const { REVEAL_SCORES } = jest.requireActual('@/lib/reveal-sound-assets') as typeof import('@/lib/reveal-sound-assets');
  expect(Object.keys(REVEAL_SCORES).sort()).toEqual(Object.keys(REVEALS).sort());
  for (const [name, score] of Object.entries(REVEAL_SCORES)) {
    expect(score.open).toBeTruthy();
    expect([name, score.quiet === null, score.steps.length === 0]).toEqual([name, name === 'word', name === 'word']);
  }
});
