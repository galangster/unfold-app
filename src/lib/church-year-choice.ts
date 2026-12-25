import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { mmkvStorage } from '@/lib/mmkv-storage';

export const YEAR_CHOICE_KEY = 'church-year-choice';

export const YEAR_KEEPS = ['every', 'two', 'none'] as const;
export type YearKeep = (typeof YEAR_KEEPS)[number];
export const YEAR_EASTERS = ['western', 'eastern'] as const;
export type YearEaster = (typeof YEAR_EASTERS)[number];

/** How much of the church year someone keeps, and whose Easter. */
export interface YearChoice { keep: YearKeep; easter: YearEaster }

export const YEAR_CHOICE_DEFAULTS: YearChoice = { keep: 'every', easter: 'western' };

export const YEAR_KEEP_WORDS: Record<YearKeep, { label: string; description: string }> = {
  every: { label: 'Every season', description: 'From Advent to Pentecost, as each one comes.' },
  two: { label: 'Christmas and Easter', description: 'Just the two great days, and nothing between.' },
  none: { label: 'Not for me', description: 'The year leaves Today. Settings can bring it back.' },
};

const oneOf = <T extends string>(options: readonly T[], value: unknown, or: T): T => (options.includes(value as T) ? (value as T) : or);

export function readYearChoice(saved: unknown): YearChoice {
  const from = (saved && typeof saved === 'object' ? saved : {}) as Partial<Record<keyof YearChoice, unknown>>;
  return { keep: oneOf(YEAR_KEEPS, from.keep, YEAR_CHOICE_DEFAULTS.keep), easter: oneOf(YEAR_EASTERS, from.easter, YEAR_CHOICE_DEFAULTS.easter) };
}

export const useYearChoice = create<YearChoice>()(
  persist(() => YEAR_CHOICE_DEFAULTS, {
    name: YEAR_CHOICE_KEY,
    storage: createJSONStorage(() => mmkvStorage),
    merge: (saved) => readYearChoice(saved),
  }),
);

export const chooseYear = (change: Partial<YearChoice>): void => { useYearChoice.setState(change); };
