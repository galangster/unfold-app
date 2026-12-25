import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ALL_WELCOMES } from '@/lib/welcome-back';

jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => 0 }) }));
jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: () => null, setItem: () => undefined } }));
const mockScene = { strike: jest.fn(), bed: jest.fn(), leave: jest.fn(), stop: jest.fn(), over: false };
const mockStart = jest.fn((_given: { quiet: string; full: string; ready: string[] }) => mockScene);
jest.mock('@/lib/scene-sound', () => ({ SCENE_FADES: 900, startSceneSound: (given: never) => mockStart(given) }));
jest.mock('@/lib/reveal-sound-assets', () => ({ REVEAL_SOUNDS: { arrive: 'arrive', touch: 'touch' } }));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { startWelcomeSound } from '@/lib/welcome-sound';
import { WELCOME_SCORES } from '@/lib/welcome-sound-assets';
/* eslint-enable import/first */

beforeEach(() => jest.clearAllMocks());

it('has every sound it asks for', () => {
  const kept = readdirSync(join(__dirname, '../../../assets/audio/welcome'));
  for (const welcome of ALL_WELCOMES) for (const part of ['quiet', 'full', 'open']) expect(kept).toContain(`${welcome}-${part}.m4a`);
  for (let note = 1; note <= 10; note += 1) expect(existsSync(join(__dirname, `../../../assets/audio/welcome/note-${note}.m4a`))).toBe(true);
});

it.each(ALL_WELCOMES)('%s comes in with the light, opens once, and is heard to its end', (welcome) => {
  const score = WELCOME_SCORES[welcome];
  const sound = startWelcomeSound(welcome);
  expect(mockStart.mock.calls[0][0].ready).toEqual(expect.arrayContaining([score.open, ...score.steps]));
  sound.follow(0.4);
  expect(mockScene.bed).toHaveBeenLastCalledWith(0.6, 0.4);
  sound.play('step', 1);
  expect(mockScene.strike).toHaveBeenLastCalledWith(score.steps[0]);
  sound.play('step', 99);
  expect(mockScene.strike).toHaveBeenLastCalledWith(score.steps.at(-1));
  sound.play('open', 0);
  expect(mockScene.bed).toHaveBeenLastCalledWith(0, 0);
  sound.follow(0.9);
  expect(mockScene.bed).toHaveBeenLastCalledWith(0, 0);
  sound.leave(false);
  expect(mockScene.leave.mock.calls[0][0]).toBeGreaterThan(10_000);
});

it('goes quiet at once after Skip', () => {
  const sound = startWelcomeSound('sky');
  sound.leave(true);
  expect(mockScene.leave).toHaveBeenCalledWith(900);
});
