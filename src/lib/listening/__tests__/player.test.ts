import type { AudioStatus } from 'expo-audio';

interface Fake { isLoaded: boolean; currentStatus: { isLoaded: boolean; playing: boolean }; source: unknown; playing: boolean; currentTime: number; volume: number; loop: boolean; told: (status: Partial<AudioStatus>) => void; play: jest.Mock; pause: jest.Mock; remove: jest.Mock; seekTo: jest.Mock; setPlaybackRate: jest.Mock; setActiveForLockScreen: jest.Mock; clearLockScreenControls: jest.Mock }
const mockPlayers: Fake[] = [];
let mockLoaded = true;
const mockApp: { currentState: string; tells: (() => void)[] } = { currentState: 'active', tells: [] };
jest.mock('react-native', () => ({ AppState: { get currentState() { return mockApp.currentState; }, addEventListener: (_: string, told: () => void) => { mockApp.tells.push(told); return { remove: () => { mockApp.tells = []; } }; } } }));
jest.mock('expo-audio', () => ({
  createAudioPlayer: (source: unknown) => {
    const player: Fake = {
      source, isLoaded: mockLoaded, currentStatus: { isLoaded: mockLoaded, playing: false }, playing: false, currentTime: 0, volume: 1, loop: false, told: () => {},
      play: jest.fn(() => { player.playing = true; player.currentStatus.playing = true; }),
      pause: jest.fn(() => { player.playing = false; player.currentStatus.playing = false; }),
      remove: jest.fn(),
      seekTo: jest.fn(async (to: number) => { player.currentTime = to; }),
      setPlaybackRate: jest.fn(), setActiveForLockScreen: jest.fn(), clearLockScreenControls: jest.fn(),
    };
    (player as unknown as { addListener: unknown }).addListener = (_: string, heard: Fake['told']) => {
      player.told = heard;
      return { remove: () => { player.told = () => {}; } };
    };
    mockPlayers.push(player);
    return player;
  },
}));
const mockLease = { isActive: () => true, configure: jest.fn(async () => true), release: jest.fn() };
let mockTaken = () => {};
jest.mock('@/lib/audio-session-registry', () => ({
  acquireAudioSession: jest.fn((asked: { onInvalidated: () => void }) => { mockTaken = asked.onInvalidated; return mockLease; }),
  retryAudioAfterInterruption: jest.fn(),
}));
jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} } }));

import { acquireAudioSession } from '@/lib/audio-session-registry';
import { LISTENING_DEFAULTS, useListeningChoices } from '../choices';
import type { Narration } from '../model';
import { beginListening, hopSentence, leaveListening, listenFrom, musicWhileListening, paceListening, pauseListening, placeOf, resumeListening, toggleListening, useListening } from '../player';

const sentence = (from: number, to: number) => ({ from, to, words: [{ text: 'word', from, to }] });
const narration: Narration = {
  seconds: 40, loudness: '0'.repeat(2000),
  parts: [{ kind: 'title', sentences: [sentence(1, 3)] }, { kind: 'paragraph', sentences: [sentence(5, 12), sentence(13, 20)] }, { kind: 'paragraph', sentences: [sentence(22, 38)] }],
};
const recording = { id: 'one', title: 'One', narration, sound: 'voice' };
const voice = () => mockPlayers.filter(({ source }) => source === 'voice').at(-1)!;
const music = () => mockPlayers.find(({ loop }) => loop);
const settle = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
const status = () => useListening.getState().status;
const place = () => placeOf(useListening.getState());
const says = (told: Partial<AudioStatus>) => voice().told({ isLoaded: true, didJustFinish: false, playing: true, timeControlStatus: 'playing', currentTime: voice().currentTime, ...told });
const speaks = (at: number) => { voice().currentTime = at; says({}); };
const stands = () => { voice().playing = false; voice().currentStatus.playing = false; says({ playing: false, timeControlStatus: 'paused' }); };
const begin = async () => { beginListening(recording); await settle(); speaks(0); };

beforeEach(() => {
  jest.useFakeTimers();
  mockPlayers.length = 0;
  mockLoaded = true;
  mockApp.currentState = 'active';
  jest.clearAllMocks();
  mockLease.configure.mockImplementation(async () => true);
  useListeningChoices.setState(LISTENING_DEFAULTS);
});
afterEach(() => { leaveListening(); jest.useRealTimers(); });

it('moves only once the sound does, and keeps with it', async () => {
  beginListening(recording);
  await settle();
  jest.advanceTimersByTime(2000);
  expect(place()).toBe(0);
  speaks(0);
  jest.advanceTimersByTime(4000);
  expect(place()).toBeCloseTo(4);
  speaks(3.5);
  expect(place()).toBeCloseTo(3.5);
});

it('goes on with the same reading when its page opens again', async () => {
  await begin();
  jest.advanceTimersByTime(6000);
  beginListening(recording);
  expect(place()).toBeCloseTo(6);
  expect(mockPlayers.filter(({ source }) => source === 'voice')).toHaveLength(1);
});

it('stops and goes on from the same place', async () => {
  await begin();
  jest.advanceTimersByTime(6000);
  voice().currentTime = 6;
  pauseListening();
  jest.advanceTimersByTime(5000);
  expect([status(), place()]).toEqual(['paused', 6]);
  toggleListening();
  await settle();
  expect(voice().play).toHaveBeenCalledTimes(2);
});

it('goes to a sentence, and does not follow the voice back while it is on its way', async () => {
  await begin();
  listenFrom(13);
  speaks(0.3);
  expect(place()).toBe(13);
  await settle();
  expect(voice().seekTo).toHaveBeenCalledWith(13, 0, 0);
  hopSentence(1);
  await settle();
  expect(place()).toBe(22);
});

it('reads on from the last place asked for when two are asked for at once', async () => {
  await begin();
  listenFrom(13);
  listenFrom(22);
  await settle();
  speaks(22);
  expect(place()).toBe(22);
  expect(voice().play).toHaveBeenCalledTimes(2);
});

it('stops for the lock screen, but not for a moment of loading', async () => {
  await begin();
  jest.advanceTimersByTime(4000);
  voice().currentTime = 4;
  says({ playing: false, timeControlStatus: 'paused' });
  jest.advanceTimersByTime(100);
  says({});
  jest.advanceTimersByTime(1000);
  expect(status()).toBe('playing');
  voice().currentTime = 5;
  stands();
  jest.advanceTimersByTime(400);
  expect([status(), place()]).toEqual(['paused', 5]);
  says({});
  expect(status()).toBe('playing');
});

it('is over after the last word, and begins again from the first', async () => {
  await begin();
  says({ didJustFinish: true, playing: false });
  expect([status(), place()]).toEqual(['ended', 40]);
  jest.advanceTimersByTime(7000);
  expect(mockLease.release).toHaveBeenCalled();
  resumeListening();
  await settle();
  expect([status(), place()]).toEqual(['playing', 0]);
});

it('lights each part that the voice comes to, but not one that was jumped to', async () => {
  await begin();
  const before = mockPlayers.length;
  speaks(5);
  expect(mockPlayers).toHaveLength(before + 1);
  speaks(0);
  speaks(22);
  expect(mockPlayers).toHaveLength(before + 1);
});

it('lets the music come up under the voice, and go when it isn’t wanted', async () => {
  await begin();
  jest.advanceTimersByTime(3000);
  expect(music()!.volume).toBeCloseTo(0.5);
  musicWhileListening(false);
  jest.advanceTimersByTime(1500);
  expect(music()!.volume).toBe(0);
  expect(music()!.pause).toHaveBeenCalled();
});

it('has no music and no lights for someone who wants none', async () => {
  useListeningChoices.setState({ music: false });
  await begin();
  speaks(5);
  expect(mockPlayers).toHaveLength(1);
});

it('changes pace where it is', async () => {
  await begin();
  jest.advanceTimersByTime(4000);
  paceListening(1.2);
  jest.advanceTimersByTime(5000);
  expect(place()).toBeCloseTo(10);
  expect(voice().setPlaybackRate).toHaveBeenLastCalledWith(1.2, 'high');
});

it('stands still and lets go of the sound when something else takes it', async () => {
  await begin();
  jest.advanceTimersByTime(4000);
  mockTaken();
  expect(status()).toBe('paused');
  expect(voice().remove).toHaveBeenCalled();
  resumeListening();
  await settle();
  expect(mockPlayers.filter(({ source }) => source === 'voice')).toHaveLength(2);
  expect(voice().seekTo).toHaveBeenCalledWith(4, 0, 0);
});

it('stands still when there is no sound to be had', async () => {
  mockLease.configure.mockImplementation(async () => false);
  beginListening(recording);
  await settle();
  expect(status()).toBe('paused');
});

it('lets the app’s own sounds be heard once it has stood still, and takes the sound again', async () => {
  await begin();
  pauseListening();
  expect(mockLease.release).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1000);
  expect(mockLease.release).toHaveBeenCalledTimes(1);
  resumeListening();
  await settle();
  expect(acquireAudioSession).toHaveBeenCalledTimes(2);
  expect(status()).toBe('playing');
});

it('stays stopped when its page is opened again', async () => {
  await begin();
  pauseListening();
  beginListening(recording);
  await settle();
  expect(status()).toBe('paused');
});

it('goes where it was sent, though its end is told in the same moment', async () => {
  await begin();
  listenFrom(5);
  says({ didJustFinish: true, playing: false });
  await settle();
  expect([status(), place()]).toEqual(['playing', 5]);
  expect(voice().play).toHaveBeenCalledTimes(2);
});

it('reads again while its music is still going out, though Android calls an ended voice not loaded', async () => {
  await begin();
  jest.advanceTimersByTime(3000);
  says({ didJustFinish: true, playing: false });
  voice().isLoaded = false;
  jest.advanceTimersByTime(1000);
  resumeListening();
  await settle();
  expect(voice().play).toHaveBeenCalledTimes(2);
  expect([status(), place()]).toEqual(['playing', 0]);
});

it('hears Play on the lock screen after a pause that came before the voice had begun', async () => {
  await begin();
  stands();
  jest.advanceTimersByTime(400);
  resumeListening();
  pauseListening();
  await settle();
  says({});
  expect(status()).toBe('playing');
});

it('stays paused though a voice on its way to a sentence still says that it plays', async () => {
  await begin();
  listenFrom(13);
  await settle();
  // Android, while it is loading there.
  voice().playing = false;
  pauseListening();
  says({ isLoaded: false });
  expect(status()).toBe('paused');
});

it('rests the music that was turned off on the way to a sentence', async () => {
  await begin();
  jest.advanceTimersByTime(3000);
  listenFrom(13);
  musicWhileListening(false);
  await settle();
  jest.advanceTimersByTime(1500);
  expect(music()!.volume).toBe(0);
});

it('waits until a new voice is loaded before it is sent to its place', async () => {
  await begin();
  jest.advanceTimersByTime(4000);
  mockTaken();
  mockLoaded = false;
  resumeListening();
  await settle();
  expect(voice().seekTo).not.toHaveBeenCalled();
  says({ playing: false, timeControlStatus: 'paused' });
  await settle();
  expect(voice().seekTo).toHaveBeenCalledWith(4, 0, 0);
});

it('stands still when the voice breaks off', async () => {
  await begin();
  says({ playing: false, error: 'gone' });
  expect(status()).toBe('paused');
  expect(voice().remove).toHaveBeenCalled();
});

describe('out of sight, where Android runs no timers', () => {
  it('ends the music with the last word', async () => {
    await begin();
    jest.advanceTimersByTime(3000);
    mockApp.currentState = 'background';
    says({ didJustFinish: true, playing: false });
    expect(status()).toBe('ended');
    expect(music()!.remove).toHaveBeenCalled();
    expect(mockLease.release).toHaveBeenCalled();
  });
  it('rests the music when the lock screen stops the voice', async () => {
    await begin();
    jest.advanceTimersByTime(3000);
    mockApp.currentState = 'background';
    stands();
    expect(status()).toBe('paused');
    expect(music()!.pause).toHaveBeenCalled();
  });
  it('takes a voice that stopped just before as stopped, with no music either', async () => {
    useListeningChoices.setState({ music: false });
    await begin();
    stands();
    expect(status()).toBe('playing');
    mockApp.currentState = 'background';
    mockApp.tells.forEach((told) => told());
    expect(status()).toBe('paused');
  });
  it('ends a fade that had begun before', async () => {
    await begin();
    jest.advanceTimersByTime(3000);
    says({ didJustFinish: true, playing: false });
    jest.advanceTimersByTime(1000);
    mockApp.currentState = 'background';
    mockApp.tells.forEach((told) => told());
    expect(music()!.remove).toHaveBeenCalled();
  });
});

it('says nothing more once it has been left', async () => {
  beginListening(recording);
  leaveListening();
  await settle();
  expect(status()).toBe('idle');
  expect(mockPlayers).toHaveLength(0);
});
