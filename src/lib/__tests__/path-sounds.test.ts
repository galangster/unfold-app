jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => (t: number) => t }) }));
const mockSounds: { over: boolean; first: unknown; strike: jest.Mock; bed: jest.Mock; ready: jest.Mock; leave: jest.Mock }[] = [];
jest.mock('@/lib/scene-sound', () => ({
  SCENE_FADES: 900,
  startSceneSound: jest.fn(({ first }: { first: unknown }) => {
    const sound = { over: false, first, strike: jest.fn(), bed: jest.fn(), ready: jest.fn(), leave: jest.fn() };
    mockSounds.push(sound);
    return sound;
  }),
}));
jest.mock('@/lib/path-sound-assets', () => ({
  PATH_SOUNDS: { quiet: 'quiet', full: 'full', arrive: 'arrive', give: 'give', write: 'write', open: 'open', steps: ['one', 'two', 'three'] },
  GROUND_SOUNDS: { grass: 'grass', water: 'water', heights: 'heights', rain: 'rain', stars: 'stars', dawn: 'dawn' },
}));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { landFor } from '@/lib/path-land';
import { pathSounds } from '@/lib/path-sounds';
/* eslint-enable import/first */

beforeEach(() => { jest.useFakeTimers(); mockSounds.length = 0; });
afterEach(() => { pathSounds.letGo(); jest.runAllTimers(); jest.useRealTimers(); });

it('goes on from the questions into the wait without starting again', () => {
  pathSounds.hold();
  pathSounds.follow(0.5);
  // The next screen may come before or after the first one has gone.
  pathSounds.letGo();
  jest.advanceTimersByTime(300);
  pathSounds.hold();
  jest.advanceTimersByTime(5000);
  expect(mockSounds).toHaveLength(1);
  expect(mockSounds[0].first).toBe('arrive');
  expect(mockSounds[0].leave).not.toHaveBeenCalled();
});

it('goes quiet once no screen has it, and lets a sunrise be heard to its end', () => {
  pathSounds.hold();
  pathSounds.letGo();
  jest.advanceTimersByTime(1500);
  expect(mockSounds[0].leave).toHaveBeenCalledWith(900);
  pathSounds.hold();
  pathSounds.open();
  pathSounds.letGo();
  jest.advanceTimersByTime(1500);
  expect(mockSounds[1].strike).toHaveBeenCalledWith('open');
  expect(mockSounds[1].bed).toHaveBeenLastCalledWith(0, 0);
  expect(mockSounds[1].leave).toHaveBeenCalledWith(12000);
});

it('comes back on the next page after a recording took the sound', () => {
  pathSounds.hold();
  mockSounds[0].over = true;
  pathSounds.follow(0.4);
  expect(mockSounds).toHaveLength(2);
  expect(mockSounds[1].bed).toHaveBeenLastCalledWith(0.6, 0.4);
  // A series that is ready while the sound is gone still has its sunrise.
  mockSounds[1].over = true;
  pathSounds.open();
  expect(mockSounds[2].first).toBe('open');
});

it('has a screen’s own sound ready before its touch', () => {
  pathSounds.ready(7);
  pathSounds.hold();
  pathSounds.ready(7);
  expect(mockSounds[0].ready).toHaveBeenCalledWith(7);
  expect(mockSounds[0].strike).not.toHaveBeenCalled();
});

it('plays the land that comes', () => {
  pathSounds.hold();
  for (const theme of ['rest', 'courage', 'lament', 'wonder', 'hope', 'trust'] as const) pathSounds.land(landFor({ theme }));
  expect(mockSounds[0].strike.mock.calls.map(([source]) => source)).toEqual(['water', 'heights', 'rain', 'stars', 'dawn', 'grass']);
  pathSounds.step(9);
  expect(mockSounds[0].strike).toHaveBeenLastCalledWith('three');
});
