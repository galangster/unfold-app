import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { AccessibilityInfo, AppState, type AppStateStatus } from 'react-native';
import fs from 'node:fs';
import path from 'node:path';
import { acquireAudioSession, getAudioSessionSnapshot } from '../audio-session-registry';
import { LANDS } from '../day-lands';
import { FINISH_SOUNDS, PLAIN_SUNRISE } from '../finish-sound-assets';
import { JOINS_WITHIN, playFinishSound, type FinishSound } from '../finish-sounds';
import { getSoundEffectsEnabled } from '../success-cues';

jest.mock('../success-cues', () => ({ getSoundEffectsEnabled: jest.fn(() => true) }));
jest.mock('../logger', () => ({ logger: { warn: jest.fn() } }));

type Status = { didJustFinish?: boolean; error?: string };
const player = {
  isLoaded: true, volume: 1, play: jest.fn(), pause: jest.fn(), remove: jest.fn(), seekTo: jest.fn(async () => undefined),
  addListener: jest.fn((_: string, tell: (status: Status) => void) => { status = tell; return { remove: jest.fn() }; }),
};
let status: (status: Status) => void = () => undefined;
let app: (state: AppStateStatus) => void = () => undefined;
let reader: (on: boolean) => void = () => undefined;
let sound: FinishSound;
const pass = (time: number) => jest.advanceTimersByTimeAsync(time);
const begin = async (land = LANDS[0]) => { sound = playFinishSound(land); await pass(0); };

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  AppState.currentState = 'active';
  player.isLoaded = true;
  player.volume = 1;
  jest.mocked(getSoundEffectsEnabled).mockReturnValue(true);
  jest.mocked(createAudioPlayer).mockImplementation((() => player) as never);
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_, tell) => { reader = tell as never; return { remove: jest.fn() } as never; });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, tell) => { app = tell as typeof app; return { remove: jest.fn() } as never; });
});
afterEach(async () => {
  sound.fade(1);
  await pass(100);
  expect(getAudioSessionSnapshot().owner).toBeNull();
  jest.useRealTimers();
});

it('has a file for every land', async () => {
  await begin();
  const files = fs.readdirSync(path.join(__dirname, '../../../assets/audio/finish'));
  LANDS.forEach((land) => expect(FINISH_SOUNDS[land]).toBeDefined());
  expect(files.filter((name) => name.endsWith('.m4a')).sort()).toEqual([...Object.keys(FINISH_SOUNDS), 'sunrise'].map((name) => `${name}.m4a`).sort());
});

it('starts from the top with the scene, and lets other apps play on', async () => {
  await begin('city');
  expect(createAudioPlayer).toHaveBeenCalledWith(FINISH_SOUNDS.city, expect.objectContaining({ keepAudioSessionActive: true, autoResumeOnInterruption: false }));
  expect(setAudioModeAsync).toHaveBeenCalledWith(expect.objectContaining({ interruptionMode: 'mixWithOthers', playsInSilentMode: false }));
  expect(player.play).toHaveBeenCalledTimes(1);
  expect(player.seekTo).not.toHaveBeenCalled();
  expect(player.volume).toBe(1);
});

it('gives a land without a sound of its own a plain sunrise', async () => {
  await begin('somewhere new' as never);
  expect(createAudioPlayer).toHaveBeenCalledWith(PLAIN_SUNRISE, expect.anything());
});

it('waits for the reader’s own music, then joins the scene where the light is', async () => {
  const music = acquireAudioSession({ owner: 'ambient' });
  await begin();
  await pass(300);
  expect(player.play).not.toHaveBeenCalled();
  music?.release();
  await pass(50);
  expect(player.seekTo).toHaveBeenCalledWith(0.35, 0, 0);
  expect(player.play).toHaveBeenCalledTimes(1);
  expect(player.volume).toBe(0);
  await pass(600);
  expect(player.volume).toBe(1);
});

it.each(['ambient', 'narration', 'voice-recording'] as const)('stays quiet for good when %s goes on', async (owner) => {
  const lease = acquireAudioSession({ owner });
  await begin();
  await pass(JOINS_WITHIN + 200);
  lease?.release();
  await pass(1000);
  expect(player.play).not.toHaveBeenCalled();
  expect(player.remove).toHaveBeenCalledTimes(1);
});

it('gives up on a file that does not load', async () => {
  player.isLoaded = false;
  await begin();
  await pass(JOINS_WITHIN + 200);
  expect(player.play).not.toHaveBeenCalled();
  expect(player.remove).toHaveBeenCalledTimes(1);
  expect(getAudioSessionSnapshot().owner).toBeNull();
});

it('is gone at once when a recording begins', async () => {
  await begin();
  const lease = acquireAudioSession({ owner: 'voice-recording' });
  expect(player.pause).toHaveBeenCalledTimes(1);
  expect(player.remove).toHaveBeenCalledTimes(1);
  expect(lease?.isActive()).toBe(true);
  lease?.release();
});

it('fades and never cuts, and a second fade changes nothing', async () => {
  await begin();
  sound.fade(1000);
  let before = 1;
  for (let i = 0; i < 9; i += 1) {
    await pass(100);
    expect(player.volume).toBeLessThan(before);
    before = player.volume;
    if (i === 4) sound.fade(10);
  }
  expect(player.remove).not.toHaveBeenCalled();
  await pass(200);
  expect(player.volume).toBe(0);
  expect(player.remove).toHaveBeenCalledTimes(1);
});

it('never starts after a tap to the end that comes before it', async () => {
  player.isLoaded = false;
  await begin();
  sound.fade(1000);
  player.isLoaded = true;
  await pass(1000);
  expect(player.play).not.toHaveBeenCalled();
});

it.each([['ends', () => status({ didJustFinish: true })], ['fails', () => status({ error: 'broken' })], ['is left behind', () => app('background')], ['meets a screen reader', () => reader(true)]])('lets everything go when it %s', async (_, happens) => {
  await begin();
  happens();
  expect(player.remove).toHaveBeenCalledTimes(1);
  expect(getAudioSessionSnapshot().owner).toBeNull();
});

it('is not made at all with sound effects off, under a screen reader or away from the app', async () => {
  jest.mocked(getSoundEffectsEnabled).mockReturnValue(false);
  await begin();
  jest.mocked(getSoundEffectsEnabled).mockReturnValue(true);
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(true);
  await begin();
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
  AppState.currentState = 'background';
  await begin();
  await pass(500);
  expect(createAudioPlayer).not.toHaveBeenCalled();
  expect(setAudioModeAsync).not.toHaveBeenCalled();
});

it.each([['a tap to the end', () => sound.fade(1000)], ['leaving the app', () => app('background')]])('does not start when %s comes while it finds its place', async (_, happens) => {
  let found: () => void = () => undefined;
  player.seekTo.mockImplementationOnce(() => new Promise((resolve) => { found = () => resolve(undefined); }));
  const music = acquireAudioSession({ owner: 'ambient' });
  await begin();
  await pass(300);
  music?.release();
  await pass(50);
  expect(player.seekTo).toHaveBeenCalledTimes(1);
  happens();
  found();
  await pass(100);
  expect(player.play).not.toHaveBeenCalled();
  expect(player.remove).toHaveBeenCalledTimes(1);
});
