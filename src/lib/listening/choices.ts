import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { mmkvStorage } from '@/lib/mmkv-storage';

export const LISTENING_STORAGE_KEY = 'listening-choices';

/** The four ways to listen. The first is the one everybody starts with. */
export const WAYS = [
  { id: 'sky', name: 'Sky of sentences', line: 'Every sentence is a star to go back to' },
  { id: 'words', name: 'Lit words', line: 'The page lights up as it is read' },
  { id: 'land', name: 'Voice and land', line: 'The voice becomes hills under a rising sun' },
  { id: 'flame', name: 'Bedside flame', line: 'A flame that grows small and goes out' },
] as const;
export type Way = (typeof WAYS)[number]['id'];

export const PACES = [
  { rate: 0.85, name: 'Slower' },
  { rate: 1, name: 'Natural' },
  { rate: 1.2, name: 'Faster' },
] as const;
export type Pace = (typeof PACES)[number]['rate'];

/** The voices a reading can be heard in. The first is the one everybody starts with. */
export const VOICES = [
  { id: 'heart', name: 'Heart', line: 'A woman, American' },
  { id: 'michael', name: 'Michael', line: 'A man, American' },
  { id: 'emma', name: 'Emma', line: 'A woman, British' },
  { id: 'george', name: 'George', line: 'A man, British' },
] as const;
export type VoiceId = (typeof VOICES)[number]['id'];

interface Kept {
  way: Way;
  pace: Pace;
  music: boolean;
  voice: VoiceId;
  /** When a day was last heard (ms). Whoever listens finds the next day ready. */
  heardAt: number | null;
  /** The server's last word on whether readings can be heard, for when the phone is offline. */
  open: boolean;
}

export const LISTENING_DEFAULTS: Kept = { way: WAYS[0].id, pace: 1, music: true, voice: VOICES[0].id, heardAt: null, open: false };

/** What was saved, without anything this version doesn't have. */
export function readKept(saved: unknown): Kept {
  const from = (saved && typeof saved === 'object' ? saved : {}) as Partial<Record<keyof Kept, unknown>>;
  return {
    way: WAYS.find(({ id }) => id === from.way)?.id ?? LISTENING_DEFAULTS.way,
    pace: PACES.find(({ rate }) => rate === from.pace)?.rate ?? LISTENING_DEFAULTS.pace,
    music: typeof from.music === 'boolean' ? from.music : LISTENING_DEFAULTS.music,
    voice: VOICES.find(({ id }) => id === from.voice)?.id ?? LISTENING_DEFAULTS.voice,
    heardAt: typeof from.heardAt === 'number' ? from.heardAt : LISTENING_DEFAULTS.heardAt,
    open: from.open === true,
  };
}

export const useListeningChoices = create<Kept>()(
  persist(() => LISTENING_DEFAULTS, {
    name: LISTENING_STORAGE_KEY,
    storage: createJSONStorage(() => mmkvStorage),
    merge: (saved, current) => ({ ...current, ...readKept(saved) }),
  }),
);
