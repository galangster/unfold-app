import type React from 'react';
import { Keyboard, type View } from 'react-native';
import { create } from 'zustand';
import { Spacing } from '@/constants/spacing';
import { useFloatingFloor } from '@/lib/floating-floor';

export type AmbientSheetPanel = 'sounds' | 'timer';

type AmbientSoundChrome = {
  sheet: AmbientSheetPanel | null;
  returnFocusRef: React.RefObject<View | null> | null;
  todayReadingAvailable: boolean;
  playerDockHeight: number;
  /** Goodnight was said and the page is dark: the player isn't shown on it. */
  asleep: boolean;
  openSheet: (panel?: AmbientSheetPanel, trigger?: React.RefObject<View | null>) => void;
  closeSheet: () => void;
  registerEntry: (trigger: React.RefObject<View | null> | null) => void;
  setTodayReadingAvailable: (available: boolean) => void;
  setPlayerDockHeight: (height: number) => void;
  setAsleep: (asleep: boolean) => void;
};

/** Room at the end of a scrolling page for whatever stands at its foot, with space under and over each. */
export function useAmbientPlayerScrollPadding(basePadding: number): number {
  const dockHeight = useAmbientSoundChrome((state) => state.playerDockHeight);
  const note = useFloatingFloor((floor) => floor.note);
  const voice = useFloatingFloor((floor) => floor.voice);
  return [dockHeight, note, voice].reduce((sum, height) => sum + (height > 0 ? height + Spacing[4] : 0), basePadding);
}

export const useAmbientSoundChrome = create<AmbientSoundChrome>((set) => ({
  sheet: null,
  returnFocusRef: null,
  todayReadingAvailable: false,
  playerDockHeight: 0,
  asleep: false,
  openSheet: (panel = 'sounds', trigger) => {
    Keyboard.dismiss();
    set((state) => ({ sheet: panel, returnFocusRef: trigger ?? state.returnFocusRef }));
  },
  closeSheet: () => set({ sheet: null }),
  registerEntry: (returnFocusRef) => set({ returnFocusRef }),
  setAsleep: (asleep) => set({ asleep }),
  setTodayReadingAvailable: (todayReadingAvailable) => set({ todayReadingAvailable }),
  setPlayerDockHeight: (height) => set((state) => {
    const playerDockHeight = Math.max(0, height);
    return state.playerDockHeight === playerDockHeight ? state : { playerDockHeight };
  }),
}));
