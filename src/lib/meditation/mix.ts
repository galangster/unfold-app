import { getAmbientTrack, type AmbientTrackId } from '@/lib/ambient-audio-catalog';

/**
 * The sound around a meditation: music, a place, and what is alive in it. Each
 * has its own level, and `blend` leans the whole toward the sound (0) or the
 * voice (1).
 */
export const LAYERS = ['music', 'setting', 'life'] as const;
export type Layer = (typeof LAYERS)[number];
export const LAYER_NAMES: Record<Layer, string> = { music: 'Music', setting: 'Place', life: 'Life' };

export interface Sound {
  id: string;
  name: string;
  source: number;
}

const song = (id: AmbientTrackId): Sound => {
  const { title, source } = getAmbientTrack(id);
  return { id, name: title, source };
};

export const SOUNDS: Record<Layer, readonly Sound[]> = {
  music: [song('silent-warmth'), song('river-thread'), song('galactic-drift'), song('alpine-serenity')],
  setting: [
    { id: 'rain', name: 'Light rain', source: require('../../../assets/audio/meditation/rain.m4a') },
    { id: 'stream', name: 'Stream', source: require('../../../assets/audio/meditation/stream.m4a') },
    { id: 'waves', name: 'Ocean waves', source: require('../../../assets/audio/meditation/waves.m4a') },
    { id: 'pines', name: 'Wind in the pines', source: require('../../../assets/audio/meditation/pines.m4a') },
  ],
  life: [
    { id: 'dawn', name: 'Birds at dawn', source: require('../../../assets/audio/meditation/dawn.m4a') },
    { id: 'crickets', name: 'Crickets', source: require('../../../assets/audio/meditation/crickets.m4a') },
  ],
};

export type LayerMix = { sound: string | null; level: number };
export type Mix = Record<Layer, LayerMix> & { blend: number };

/** Both at their own level. */
export const EVEN = 0.5;
/** This close to even is even. */
const SNAP = 0.03;

export const DEFAULT_MIX: Mix = {
  music: { sound: 'silent-warmth', level: 35 },
  setting: { sound: 'stream', level: 50 },
  life: { sound: 'dawn', level: 30 },
  blend: EVEN,
};

/** What a session that is for right now starts with: one quiet sound, whatever the reader last chose. */
export const CALM_MIX: Mix = {
  music: { sound: null, level: 35 },
  setting: { sound: 'rain', level: 32 },
  life: { sound: null, level: 30 },
  blend: EVEN,
};

export const PRESETS: readonly { id: string; name: string; mix: Omit<Mix, 'blend'> }[] = [
  { id: 'garden', name: 'Garden morning', mix: { music: { sound: 'silent-warmth', level: 30 }, setting: { sound: 'pines', level: 40 }, life: { sound: 'dawn', level: 35 } } },
  { id: 'rain', name: 'Rainy evening', mix: { music: { sound: 'river-thread', level: 35 }, setting: { sound: 'rain', level: 55 }, life: { sound: 'crickets', level: 22 } } },
  { id: 'sea', name: 'By the sea', mix: { music: { sound: null, level: 35 }, setting: { sound: 'waves', level: 55 }, life: { sound: null, level: 28 } } },
  { id: 'off', name: 'Silence', mix: { music: { sound: null, level: 35 }, setting: { sound: null, level: 50 }, life: { sound: null, level: 30 } } },
];

export const soundOf = (layer: Layer, id: string | null): Sound | null => SOUNDS[layer].find((sound) => sound.id === id) ?? null;

export const snapBlend = (blend: number): number => (Math.abs(blend - EVEN) <= SNAP ? EVEN : Math.min(1, Math.max(0, blend)));

/** Hearing is not a straight line, so the slider's lower half is where most of the choice is. */
const loudness = (level: number): number => (level / 100) ** 2 * 0.9;

export const layerGain = (mix: Mix, layer: Layer): number =>
  mix[layer].sound === null ? 0 : loudness(mix[layer].level) * Math.min(1, 2 * (1 - mix.blend));

export const voiceGain = (mix: Mix): number => Math.min(1, 2 * mix.blend);

/** The preset this is, or null once anything has been changed. Two silences are the same at any level. */
export const presetOf = (mix: Mix): string | null =>
  PRESETS.find((preset) => LAYERS.every((layer) => {
    const [a, b] = [mix[layer], preset.mix[layer]];
    return a.sound === b.sound && (a.sound === null || a.level === b.level);
  }))?.id ?? null;

/** In a few words, for the row that opens the mixer. */
export const mixName = (mix: Mix): string => {
  const preset = PRESETS.find(({ id }) => id === presetOf(mix));
  if (preset) return preset.name;
  return LAYERS.flatMap((layer) => soundOf(layer, mix[layer].sound)?.name ?? []).join(', ');
};

/** What was saved, with anything this version doesn't know put back to its default. */
export function readMix(saved: unknown): Mix {
  const from = (saved && typeof saved === 'object' ? saved : {}) as Partial<Record<keyof Mix, unknown>>;
  const layer = (name: Layer): LayerMix => {
    const was = from[name] as Partial<LayerMix> | undefined;
    const sound = was?.sound === null || (typeof was?.sound === 'string' && soundOf(name, was.sound)) ? was.sound : DEFAULT_MIX[name].sound;
    const level = typeof was?.level === 'number' && Number.isFinite(was.level) ? Math.min(100, Math.max(0, was.level)) : DEFAULT_MIX[name].level;
    return { sound, level };
  };
  const blend = typeof from.blend === 'number' && Number.isFinite(from.blend) ? snapBlend(from.blend) : EVEN;
  return { music: layer('music'), setting: layer('setting'), life: layer('life'), blend };
}
