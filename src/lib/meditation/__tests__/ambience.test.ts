import { createAmbience, CROSSFADE_MS, type Loop } from '../ambience';
import { DEFAULT_MIX, layerGain, SOUNDS, type Mix } from '../mix';

interface Fake extends Loop { source: number; playing: boolean; gone: boolean }

function setup() {
  const made: Fake[] = [];
  const ambience = createAmbience((source) => {
    const one: Fake = {
      source, volume: 1, loop: false, playing: false, gone: false,
      play() { one.playing = true; },
      pause() { one.playing = false; },
      remove() { one.gone = true; },
    };
    made.push(one);
    return one;
  });
  return { ambience, made, going: () => made.filter((one) => !one.gone) };
}

const [first, second] = SOUNDS.setting;
const only = (id: string): Mix => ({
  ...DEFAULT_MIX,
  music: { ...DEFAULT_MIX.music, sound: null },
  life: { ...DEFAULT_MIX.life, sound: null },
  setting: { ...DEFAULT_MIX.setting, sound: id },
});

describe('the sound around a meditation', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('starts from nothing and comes up to the level that was set', () => {
    const { ambience, made } = setup();
    const mix = only(first!.id);
    ambience.set(mix);
    expect(made[0]).toMatchObject({ volume: 0, loop: true, playing: false });
    void ambience.to(1, 1000);
    expect(made[0]!.playing).toBe(true);
    jest.advanceTimersByTime(CROSSFADE_MS + 100);
    expect(made[0]!.volume).toBeCloseTo(layerGain(mix, 'setting'));
  });

  it('turns one sound into another without a gap, then lets the old one go', () => {
    const { ambience, made, going } = setup();
    ambience.set(only(first!.id));
    void ambience.to(1, 100);
    jest.advanceTimersByTime(CROSSFADE_MS + 100);
    ambience.set(only(second!.id));
    jest.advanceTimersByTime(CROSSFADE_MS / 2);
    expect(made).toHaveLength(2);
    expect(made[0]!.volume).toBeGreaterThan(0);
    expect(made[1]!.volume).toBeGreaterThan(0);
    jest.advanceTimersByTime(CROSSFADE_MS);
    expect(going()).toEqual([made[1]]);
  });

  it('turns round when the first sound is picked again before it has gone', () => {
    const { ambience, made, going } = setup();
    ambience.set(only(first!.id));
    void ambience.to(1, 100);
    jest.advanceTimersByTime(CROSSFADE_MS + 100);
    ambience.set(only(second!.id));
    jest.advanceTimersByTime(1000);
    ambience.set(only(first!.id));
    jest.advanceTimersByTime(CROSSFADE_MS + 100);
    expect(made).toHaveLength(2);
    expect(going()).toEqual([made[0]]);
  });

  it('answers once it is quiet, and leaves nothing playing or ticking at the end', async () => {
    const { ambience, going } = setup();
    ambience.set(DEFAULT_MIX);
    void ambience.to(1, 100);
    jest.advanceTimersByTime(CROSSFADE_MS * 2);
    const quiet = jest.fn();
    void ambience.to(0, 500).then(quiet);
    jest.advanceTimersByTime(400);
    await Promise.resolve();
    expect(quiet).not.toHaveBeenCalled();
    jest.advanceTimersByTime(200);
    await Promise.resolve();
    expect(quiet).toHaveBeenCalledTimes(1);
    ambience.end();
    expect(going()).toHaveLength(0);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('holds where it stands and goes on from there', () => {
    const { ambience, made } = setup();
    ambience.set(only(first!.id));
    void ambience.to(1, 100);
    jest.advanceTimersByTime(CROSSFADE_MS + 100);
    ambience.hold();
    expect(made[0]).toMatchObject({ playing: false, volume: 0, gone: false });
    void ambience.to(1, 100);
    jest.advanceTimersByTime(200);
    expect(made[0]!.playing).toBe(true);
    expect(made[0]!.volume).toBeGreaterThan(0);
  });
});
