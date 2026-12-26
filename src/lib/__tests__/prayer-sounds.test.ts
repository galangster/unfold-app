const mockSound = { strike: jest.fn(), bed: jest.fn(), leave: jest.fn(), stop: jest.fn(), over: false };
const mockStart = jest.fn((_asked: object) => mockSound);
jest.mock('@/lib/scene-sound', () => ({ startSceneSound: (asked: object) => mockStart(asked) }));
jest.mock('@/lib/prayer-sound-assets', () => ({ PRAYER_SOUNDS: { quiet: 1, full: 2, near: 3, lit: 4, amen: 5, answered: 6, kept: 7 } }));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { prayerSound } from '@/lib/prayer-sounds';
/* eslint-enable import/first */

beforeEach(() => { jest.clearAllMocks(); mockSound.over = false; });

it('begins with the first lamp that is touched, and opens the chord under a hand', () => {
  const sound = prayerSound();
  expect(mockStart).not.toHaveBeenCalled();
  sound.play('near');
  expect(mockStart).toHaveBeenCalledWith(expect.objectContaining({ quiet: 1, full: 2, first: 3 }));
  expect(mockSound.strike).not.toHaveBeenCalled();
  sound.hold(true);
  expect(mockSound.bed).toHaveBeenLastCalledWith(0, 1);
  sound.hold(false);
  expect(mockSound.bed).toHaveBeenLastCalledWith(1, 0);
  sound.play('amen');
  expect(mockSound.strike).toHaveBeenCalledWith(5);
  expect(mockStart).toHaveBeenCalledTimes(1);
});

it('lets the last note ring when the lamp is left, and says nothing if nothing was heard', () => {
  const sound = prayerSound();
  sound.leave();
  expect(mockStart).not.toHaveBeenCalled();
  sound.play('kept');
  sound.leave();
  expect(mockSound.bed).toHaveBeenLastCalledWith(0, 0);
  expect(mockSound.leave).toHaveBeenCalled();
});

it('begins again after a recording took the sound', () => {
  const sound = prayerSound();
  sound.play('near');
  mockSound.over = true;
  sound.play('amen');
  expect(mockStart).toHaveBeenCalledTimes(2);
  expect(mockStart).toHaveBeenLastCalledWith(expect.objectContaining({ first: 5 }));
});
