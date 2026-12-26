/**
 * What makes a companion the reader's own: its everyday shape, its color, and
 * its halo. Kept on this device, like the text size of the reader.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { CompanionForm } from './companion-forms';
import { mmkvStorage } from './mmkv-storage';

/** What it can be every day, in the order they stand beside each other. The other forms are only for a moment. */
export const COMPANION_SHAPES = ['pearl', 'flame', 'star', 'heart', 'cloud', 'sprout', 'lamb', 'lion'] as const satisfies readonly CompanionForm[];
export type CompanionShape = (typeof COMPANION_SHAPES)[number];

export const COMPANION_SHAPE_LABELS: Record<CompanionShape, string> = {
  pearl: 'Light', flame: 'Flame', star: 'Star', heart: 'Heart', cloud: 'Cloud', sprout: 'Sprout', lamb: 'Sheep', lion: 'Lion',
};

export const COMPANION_TONE_NAMES = ['pearl', 'honey', 'rose', 'sage', 'sky', 'dusk'] as const;
export type CompanionTone = (typeof COMPANION_TONE_NAMES)[number];

export const COMPANION_TONE_LABELS: Record<CompanionTone, string> = {
  pearl: 'Gold', honey: 'Yellow', rose: 'Peach', sage: 'Green', sky: 'Blue', dusk: 'Purple',
};

export const COMPANION_HALOS = ['ring', 'twin', 'stars', 'laurel'] as const;
export type CompanionHalo = (typeof COMPANION_HALOS)[number];

export const COMPANION_LOOK_STORAGE_KEY = 'unfold-companion-look';

const START = { shape: 'pearl', tone: 'pearl', halo: 'ring' } as const satisfies { shape: CompanionShape; tone: CompanionTone; halo: CompanionHalo };

interface CompanionLookState {
  shape: CompanionShape;
  tone: CompanionTone;
  halo: CompanionHalo;
  setShape: (shape: CompanionShape) => void;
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
      setShape: (shape) => set({ shape }),
      setTone: (tone) => set({ tone }),
      setHalo: (halo) => set({ halo }),
      reset: () => set(START),
    }),
    {
      name: COMPANION_LOOK_STORAGE_KEY,
      storage: createJSONStorage(() => mmkvStorage),
      partialize: ({ shape, tone, halo }) => ({ shape, tone, halo }),
      merge: (saved, current) => {
        const { shape, tone, halo } = (saved ?? {}) as Partial<CompanionLookState>;
        return {
          ...current,
          shape: oneOf(COMPANION_SHAPES, shape, START.shape),
          tone: oneOf(COMPANION_TONE_NAMES, tone, START.tone),
          halo: oneOf(COMPANION_HALOS, halo, START.halo),
        };
      },
    },
  ),
);
