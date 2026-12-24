/**
 * What makes a companion the reader's own: what it is made of, and its halo.
 * Kept on this device, like the text size of the reader.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { mmkvStorage } from './mmkv-storage';

export const COMPANION_TONE_NAMES = ['pearl', 'honey', 'rose', 'sage', 'sky', 'dusk'] as const;
export type CompanionTone = (typeof COMPANION_TONE_NAMES)[number];

export const COMPANION_HALOS = ['ring', 'twin', 'stars', 'laurel'] as const;
export type CompanionHalo = (typeof COMPANION_HALOS)[number];

export const COMPANION_LOOK_STORAGE_KEY = 'unfold-companion-look';

const START = { tone: 'pearl', halo: 'ring' } as const satisfies { tone: CompanionTone; halo: CompanionHalo };

interface CompanionLookState {
  tone: CompanionTone;
  halo: CompanionHalo;
  setTone: (tone: CompanionTone) => void;
  setHalo: (halo: CompanionHalo) => void;
  reset: () => void;
}

const oneOf = <T extends string>(names: readonly T[], value: unknown, start: T): T =>
  names.includes(value as T) ? (value as T) : start;

export const useCompanionLook = create<CompanionLookState>()(
  persist(
    (set) => ({
      ...START,
      setTone: (tone) => set({ tone }),
      setHalo: (halo) => set({ halo }),
      reset: () => set(START),
    }),
    {
      name: COMPANION_LOOK_STORAGE_KEY,
      storage: createJSONStorage(() => mmkvStorage),
      partialize: ({ tone, halo }) => ({ tone, halo }),
      merge: (saved, current) => {
        const { tone, halo } = (saved ?? {}) as Partial<CompanionLookState>;
        return { ...current, tone: oneOf(COMPANION_TONE_NAMES, tone, START.tone), halo: oneOf(COMPANION_HALOS, halo, START.halo) };
      },
    },
  ),
);
