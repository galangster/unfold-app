import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { mmkvStorage } from '@/lib/mmkv-storage';
import { findMeditation } from './library';
import { DEFAULT_MIX, readMix, type Mix } from './mix';
import { GUIDANCE, LENGTHS, VOICES, type Guidance, type Length, type Voice } from './model';

export const MEDITATION_STORAGE_KEY = 'meditation-choices';

export interface Visit {
  id: string;
  /** When it was last played (ms). */
  when: number;
  /** Where it was left (seconds), or null once it was heard to the end. */
  place: number | null;
  /** The length it was left at, since a place means nothing without it. */
  length: Length;
  guidance: Guidance;
}

interface Kept {
  length: Length;
  guidance: Guidance;
  voice: Voice;
  /** Whether the words are shown as they are said. */
  words: boolean;
  mix: Mix;
  saved: readonly string[];
  /** Newest first, one for each meditation. */
  visits: readonly Visit[];
}

interface MeditationState extends Kept {
  set: (change: Partial<Pick<Kept, 'length' | 'guidance' | 'voice' | 'words' | 'mix'>>) => void;
  toggleSaved: (id: string) => void;
  visit: (visit: Visit) => void;
}

const VISITS_KEPT = 30;

export const MEDITATION_DEFAULTS: Kept = {
  length: 'standard',
  guidance: 'full',
  voice: 'phoebe',
  words: true,
  mix: DEFAULT_MIX,
  saved: [],
  visits: [],
};

const oneOf = <T extends string>(options: readonly T[], value: unknown, or: T): T => (options.includes(value as T) ? (value as T) : or);
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** What was saved, without anything this version can't play. */
export function readKept(saved: unknown): Kept {
  const from = (saved && typeof saved === 'object' ? saved : {}) as Partial<Record<keyof Kept, unknown>>;
  return {
    length: oneOf(LENGTHS, from.length, MEDITATION_DEFAULTS.length),
    guidance: oneOf(GUIDANCE, from.guidance, MEDITATION_DEFAULTS.guidance),
    voice: oneOf(VOICES, from.voice, MEDITATION_DEFAULTS.voice),
    words: typeof from.words === 'boolean' ? from.words : MEDITATION_DEFAULTS.words,
    mix: readMix(from.mix),
    saved: listOf(from.saved).filter((id): id is string => typeof id === 'string' && findMeditation(id) !== undefined),
    visits: listOf(from.visits).flatMap((entry) => {
      const was = (entry && typeof entry === 'object' ? entry : {}) as Partial<Visit>;
      if (typeof was.id !== 'string' || !findMeditation(was.id) || !Number.isFinite(was.when)) return [];
      return [{
        id: was.id,
        when: was.when!,
        place: Number.isFinite(was.place) ? was.place! : null,
        length: oneOf(LENGTHS, was.length, MEDITATION_DEFAULTS.length),
        guidance: oneOf(GUIDANCE, was.guidance, MEDITATION_DEFAULTS.guidance),
      }];
    }),
  };
}

export const useMeditationChoices = create<MeditationState>()(
  persist(
    (set) => ({
      ...MEDITATION_DEFAULTS,
      set: (change) => set(change),
      toggleSaved: (id) => set(({ saved }) => ({ saved: saved.includes(id) ? saved.filter((one) => one !== id) : [id, ...saved] })),
      visit: (visit) => set(({ visits }) => ({ visits: [visit, ...visits.filter(({ id }) => id !== visit.id)].slice(0, VISITS_KEPT) })),
    }),
    {
      name: MEDITATION_STORAGE_KEY,
      storage: createJSONStorage(() => mmkvStorage),
      partialize: ({ length, guidance, voice, words, mix, saved, visits }): Kept => ({ length, guidance, voice, words, mix, saved, visits }),
      merge: (saved, current) => ({ ...current, ...readKept(saved) }),
    },
  ),
);

/** The one to pick up again: the last one left before its end. */
export const unfinished = (visits: readonly Visit[]): Visit | undefined => visits.find(({ place }) => place !== null);
