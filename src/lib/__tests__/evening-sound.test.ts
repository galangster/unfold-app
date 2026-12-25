const mockSounds: { asked: { first: unknown; ready: unknown[] }; strike: jest.Mock; bed: jest.Mock; leave: jest.Mock }[] = [];
jest.mock('@/lib/scene-sound', () => ({
  SCENE_FADES: 900,
  startSceneSound: jest.fn((asked: { first: unknown; ready: unknown[] }) => {
    const sound = { asked, strike: jest.fn(), bed: jest.fn(), leave: jest.fn() };
    mockSounds.push(sound);
    return sound;
  }),
}));
jest.mock('@/lib/evening-sound-assets', () => ({
  EVENING_SOUNDS: {
    quiet: 'quiet', full: 'full', arrive: 'arrive', take: 'take', verse: 'verse', night: 'night',
    go: ['go-1', 'go-2', 'go-3', 'go-4', 'go-5'], kept: ['kept-1', 'kept-2', 'kept-3', 'kept-4', 'kept-5'],
  },
}));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { startEveningSound } from '@/lib/evening-sound';
/* eslint-enable import/first */

beforeEach(() => { jest.useFakeTimers(); mockSounds.length = 0; });
afterEach(() => jest.useRealTimers());

it('gets quieter with every light, and opens for the verse', () => {
  const evening = startEveningSound();
  const [sound] = mockSounds;
  // Everything a touch can ask for is loaded before the touch.
  expect(sound.asked.ready).toEqual(expect.arrayContaining(['take', 'go-1', 'go-5', 'kept-1', 'kept-5', 'verse', 'night']));
  for (let order = 0; order < 5; order++) evening.go(order);
  const beds = sound.bed.mock.calls.map(([quiet]) => quiet);
  expect(beds).toEqual([...beds].sort((a, b) => b - a));
  expect(beds.at(-1)).toBeGreaterThan(0.5);
  evening.verse();
  expect(sound.bed).toHaveBeenLastCalledWith(0, 1);
});

it('lets goodnight be heard to its end, and doesn’t play all night', () => {
  const evening = startEveningSound();
  const [sound] = mockSounds;
  evening.night();
  expect(sound.bed.mock.calls.at(-1)![0]).toBeGreaterThan(0);
  jest.advanceTimersByTime(10 * 60 * 1000);
  expect(sound.bed).toHaveBeenLastCalledWith(0, 0);
  evening.leave();
  expect(sound.leave).toHaveBeenCalledWith(14500);
});

it('goes on where it was after an interruption, without arriving again', () => {
  const evening = startEveningSound();
  evening.go(0);
  evening.go(1);
  startEveningSound(evening.beds);
  const [before, after] = mockSounds;
  expect(before.asked.first).toBe('arrive');
  expect(after.asked.first).toBeUndefined();
  expect(after.bed.mock.calls).toEqual([before.bed.mock.calls.at(-1)]);
});

it('goes quiet at once for someone who leaves early', () => {
  const evening = startEveningSound();
  evening.take();
  evening.leave();
  expect(mockSounds[0].leave).toHaveBeenCalledWith(900);
});
