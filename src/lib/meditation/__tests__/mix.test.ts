import { CALM_MIX, DEFAULT_MIX, layerGain, LAYERS, mixName, PRESETS, presetOf, readMix, snapBlend, SOUNDS, voiceGain, type Mix } from '../mix';
import { MEDITATION_DEFAULTS, readKept, unfinished, useMeditationChoices } from '../state';

const preset = (id: string): Mix => ({ ...PRESETS.find((one) => one.id === id)!.mix, blend: 0.5 });

describe('the sound around a meditation', () => {
  it('has the voice and the sound both whole in the middle, and one gone at each end', () => {
    const at = (blend: number) => ({ ...DEFAULT_MIX, blend });
    expect(voiceGain(at(0.5))).toBe(1);
    expect(voiceGain(at(0))).toBe(0);
    expect(voiceGain(at(1))).toBe(1);
    expect(layerGain(at(1), 'music')).toBe(0);
    expect(layerGain(at(0), 'music')).toBe(layerGain(at(0.5), 'music'));
    expect(layerGain(at(0.75), 'music')).toBeCloseTo(layerGain(at(0.5), 'music') / 2);
    expect([0.48, 0.52, 0.4].map(snapBlend)).toEqual([0.5, 0.5, 0.4]);
  });

  it('gets louder all the way up and never clips', () => {
    const heard = [0, 20, 60, 100].map((level) => layerGain({ ...DEFAULT_MIX, setting: { sound: 'rain', level } }, 'setting'));
    expect(heard).toEqual([...heard].sort((a, b) => a - b));
    expect(heard[0]).toBe(0);
    expect(heard[3]).toBeLessThanOrEqual(1);
  });

  it('knows a preset, until something in it changes', () => {
    for (const { id, name } of PRESETS) {
      expect(presetOf(preset(id))).toBe(id);
      expect(mixName(preset(id))).toBe(name);
    }
    expect(presetOf({ ...preset('rain'), setting: { sound: 'rain', level: 54 } })).toBeNull();
    // A layer that is off has no level to speak of.
    expect(presetOf({ ...preset('off'), music: { sound: null, level: 90 } })).toBe('off');
    expect(mixName(CALM_MIX)).toBe('Light rain');
  });

  it('only names sounds there are', () => {
    for (const mix of [DEFAULT_MIX, CALM_MIX, ...PRESETS.map(({ id }) => preset(id))]) expect(readMix(mix)).toEqual(mix);
    for (const layer of LAYERS) expect(new Set(SOUNDS[layer].map(({ id }) => id)).size).toBe(SOUNDS[layer].length);
  });

  it.each([undefined, null, 'x', [], { music: 4, setting: { sound: 'gone', level: Number.NaN }, blend: 'x' }])('reads %j as the usual one', (saved) => {
    expect(readMix(saved)).toEqual(DEFAULT_MIX);
  });
});

describe('what is kept for next time', () => {
  beforeEach(() => useMeditationChoices.setState(MEDITATION_DEFAULTS));

  it('drops what this version cannot play', () => {
    expect(readKept(null)).toEqual(MEDITATION_DEFAULTS);
    const kept = readKept({ length: 'huge', guidance: 'quiet', voice: 'silas', words: false, saved: ['storm', 'gone', 4], visits: [{ id: 'gone', when: 1 }, null, { id: 'storm', when: 2, place: 90, length: 'long', guidance: 'some' }, { id: 'worry', when: 'x' }] });
    expect(kept).toMatchObject({ length: 'standard', guidance: 'quiet', voice: 'silas', words: false, saved: ['storm'], visits: [{ id: 'storm', when: 2, place: 90, length: 'long', guidance: 'some' }] });
  });

  it('keeps one visit for each, newest first', () => {
    const { visit, toggleSaved } = useMeditationChoices.getState();
    const at = (id: string, when: number, place: number | null) => visit({ id, when, place, length: 'short', guidance: 'full' });
    at('storm', 1, 50);
    at('worry', 2, null);
    expect(unfinished(useMeditationChoices.getState().visits)?.id).toBe('storm');
    at('storm', 3, null);
    expect(useMeditationChoices.getState().visits.map(({ id }) => id)).toEqual(['storm', 'worry']);
    expect(unfinished(useMeditationChoices.getState().visits)).toBeUndefined();
    toggleSaved('storm');
    toggleSaved('worry');
    toggleSaved('storm');
    expect(useMeditationChoices.getState().saved).toEqual(['worry']);
  });
});
