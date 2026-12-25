import { create } from 'zustand';
import { Spacing } from '@/constants/spacing';
import { TAB_BAR_CONTENT_HEIGHT } from '@/lib/side-rail';

const FOOT_GAP = Spacing['3'];

/** The dock is laid out above a lamp that is up, and moves down from there as the lamp makes room. */
export function getNoteDraftDockOffset({ safeAreaBottom, lampRoom, tabBarContentHeight = TAB_BAR_CONTENT_HEIGHT }: {
  safeAreaBottom: number;
  /** What the lamp takes right now (`useLampRoom`). */
  lampRoom: number;
  /** 0 when the tabs sit in the side rail. */
  tabBarContentHeight?: number;
}): { bottom: number; translateY: number } {
  const foot = Math.max(safeAreaBottom, Spacing['2']);
  if (tabBarContentHeight === 0) return { bottom: foot + FOOT_GAP, translateY: 0 };
  const above = (room: number) => foot + (room > 0 ? room + Spacing['2'] : FOOT_GAP);
  const bottom = above(tabBarContentHeight);
  return { bottom, translateY: bottom - above(lampRoom) };
}

export type NoteDraftDock = {
  noteId: string;
  title: string;
  preview: string;
  updatedAt: string;
};

type NoteDraftDockState = {
  draft: NoteDraftDock | null;
  setDraft: (draft: NoteDraftDock) => void;
  clearDraft: () => void;
};

export function buildNoteDraftDockPreview({
  title,
  plainText,
}: {
  title: string;
  plainText: string;
}): { title: string; preview: string } {
  const cleanTitle = title.trim();
  const cleanPreview = plainText.replace(/\s+/g, ' ').trim();

  return {
    title: cleanTitle || cleanPreview.slice(0, 42) || 'Untitled note',
    preview: cleanPreview || 'Draft saved — tap to restore.',
  };
}

export const useNoteDraftDock = create<NoteDraftDockState>((set) => ({
  draft: null,
  setDraft: (draft) => set({ draft }),
  clearDraft: () => set({ draft: null }),
}));
