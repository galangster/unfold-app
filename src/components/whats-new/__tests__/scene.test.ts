import { onceSoundIsFree, soundFreeIn } from '../scene';

jest.mock('@/lib/first-run-sound', () => ({ soundPage: jest.fn(), ringOutFirstRun: jest.fn() }));

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

describe('onceSoundIsFree', () => {
  it('waits until the last scene has let go of the sound, and a little longer', () => {
    const begin = jest.fn();
    soundFreeIn(800);
    onceSoundIsFree(begin);
    jest.advanceTimersByTime(800);
    expect(begin).not.toHaveBeenCalled();
    jest.advanceTimersByTime(100);
    expect(begin).toHaveBeenCalledTimes(1);
  });

  it('never begins for a scene that was left before that', () => {
    const begin = jest.fn();
    soundFreeIn(800);
    onceSoundIsFree(begin)();
    jest.advanceTimersByTime(5000);
    expect(begin).not.toHaveBeenCalled();
  });
});
