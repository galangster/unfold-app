import { AccessibilityInfo, AppState } from 'react-native';

interface Player { volume: number; play: jest.Mock; pause: jest.Mock; remove: jest.Mock; options: object; end: () => void }
const mockPlayers: Player[] = [];
jest.mock('expo-audio', () => ({
  createAudioPlayer: jest.fn((_source: number, options: object) => {
    let tell: (status: { didJustFinish: boolean }) => void = () => undefined;
    const player = {
      options, volume: 1, play: jest.fn(), pause: jest.fn(), remove: jest.fn(),
      addListener: (_name: string, heard: typeof tell) => { tell = heard; return { remove: jest.fn() }; },
      end: () => tell({ didJustFinish: true }),
    };
    mockPlayers.push(player);
    return player;
  }),
}));
jest.mock('@/lib/logger', () => ({ logger: { warn: jest.fn() } }));
let mockOn = true;
jest.mock('@/lib/success-cues', () => ({ getSoundEffectsEnabled: () => mockOn }));
let mockActive = false;
const mockLease = { configure: jest.fn(async () => true), release: jest.fn(() => { mockActive = false; }), isActive: () => mockActive };
const mockAcquire = jest.fn((_asked: { onInvalidated: () => void; mode: object }): typeof mockLease | null => { mockActive = true; return mockLease; });
jest.mock('@/lib/audio-session-registry', () => ({ acquireAudioSession: (asked: never) => mockAcquire(asked) }));

const listeners: Record<string, (value: never) => void> = {};
let reader = false;
let sound: typeof import('../first-run-sound');
const settle = async () => { for (let turn = 0; turn < 8; turn += 1) await Promise.resolve(); };

beforeAll(() => {
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockImplementation(async () => reader);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((name: string, heard: never) => { listeners[name] = heard; return { remove: jest.fn() }; }) as never);
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((name: string, heard: never) => { listeners[name] = heard; return { remove: jest.fn() }; }) as never);
  // It listens from the moment it is loaded.
  sound = jest.requireActual('../first-run-sound');
});
beforeEach(() => {
  jest.useFakeTimers();
  Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
  listeners.change('background' as never);
  jest.clearAllMocks();
  mockPlayers.length = 0;
  mockOn = true;
  reader = false;
});
afterEach(() => jest.useRealTimers());

it('plays a page’s swell along with what is on already, and lets the last one go under it', async () => {
  sound.soundPage('hook');
  await settle();
  expect(mockAcquire.mock.calls[0][0].mode).toMatchObject({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false });
  sound.soundPage('solution');
  await settle();
  expect(mockPlayers.map(({ play }) => play.mock.calls.length)).toEqual([1, 1]);
  for (const { options } of mockPlayers) expect(options).toMatchObject({ keepAudioSessionActive: true });
  jest.advanceTimersByTime(1100);
  expect(mockPlayers.map(({ remove }) => remove.mock.calls.length)).toEqual([1, 0]);
  expect(mockAcquire).toHaveBeenCalledTimes(1);
});

it('leaves the page’s swell alone when an answer lights a verse', async () => {
  sound.soundPage('name');
  await settle();
  sound.soundAnswer();
  sound.soundVerse();
  await settle();
  jest.advanceTimersByTime(1100);
  expect(mockPlayers).toHaveLength(3);
  expect(mockPlayers[0].remove).not.toHaveBeenCalled();
});

it('gives the audio session back once nothing sounds, and at once in the background', async () => {
  sound.soundPage('hook');
  await settle();
  jest.advanceTimersByTime(17_000);
  expect(mockLease.release).toHaveBeenCalledTimes(1);
  sound.soundPage('solution');
  await settle();
  listeners.change('background' as never);
  expect(mockLease.release).toHaveBeenCalledTimes(2);
  for (const { remove } of mockPlayers) expect(remove).toHaveBeenCalledTimes(1);
});

it('is quiet with sound effects off, for a screen reader, and on a page without a sound of its own', async () => {
  mockOn = false;
  sound.soundPage('hook');
  await settle();
  mockOn = true;
  reader = true;
  sound.soundPage('hook');
  await settle();
  reader = false;
  sound.soundPage('founderNote');
  await settle();
  expect(mockPlayers).toHaveLength(0);
});

it('lets go of each sound as it ends, and of the session with the last of them', async () => {
  sound.soundPage('hook');
  await settle();
  for (let touch = 0; touch < 5; touch += 1) sound.soundVerse();
  await settle();
  mockPlayers.slice(1).forEach(({ end }) => end());
  expect(mockPlayers.slice(1).every(({ remove }) => remove.mock.calls.length === 1)).toBe(true);
  expect(mockLease.release).not.toHaveBeenCalled();
  mockPlayers[0].end();
  expect(mockLease.release).toHaveBeenCalledTimes(1);
});

it('gives the session back when a page without a sound has let the last one go', async () => {
  sound.soundPage('hook');
  await settle();
  sound.soundPage('founderNote');
  jest.advanceTimersByTime(1100);
  expect(mockLease.release).toHaveBeenCalledTimes(1);
});

it('leaves the session to Today while its last sound rings out', async () => {
  const { createAudioSessionRegistry } = jest.requireActual('@/lib/audio-session-registry') as typeof import('../audio-session-registry');
  const registry = createAudioSessionRegistry(async () => undefined);
  mockAcquire.mockImplementationOnce((asked) => registry.acquire({ ...asked, owner: 'success-cue' }) as never);
  sound.soundPage('leaving');
  await settle();
  expect(registry.acquire({ owner: 'lamp' })).toBeNull();
  sound.ringOutFirstRun();
  expect(registry.acquire({ owner: 'lamp' })?.isActive()).toBe(true);
  jest.advanceTimersByTime(1500);
  expect(mockPlayers[0].remove).not.toHaveBeenCalled();
  jest.advanceTimersByTime(2000);
  expect(mockPlayers[0].remove).toHaveBeenCalledTimes(1);
});
