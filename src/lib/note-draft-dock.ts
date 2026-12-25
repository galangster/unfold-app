import { create } from 'zustand';
import { Spacing } from '@/constants/spacing';
import { TAB_BAR_CONTENT_HEIGHT } from '@/lib/side-rail';

const DOCK_VISIBLE_TAB_BAR_OFFSET = TAB_BAR_CONTENT_HEIGHT + Spacing['2'];
const DOCK_HIDDEN_TAB_BAR_GAP = Spacing['3'];
/** Clear of the lamp where it has sunk to the foot of the page. */
const DOCK_SUNK_LAMP_GAP = Spacing['10'];

export function getNoteDraftDockOffset({
  safeAreaBottom,
  tabBarHidden,
  tabBarContentHeight = TAB_BAR_CONTENT_HEIGHT,
}: {
  safeAreaBottom: number;
  tabBarHidden: boolean;
  /** 0 when the tabs sit in the side rail. */
  tabBarContentHeight?: number;
}): { bottom: number; translateY: number } {
  if (tabBarContentHeight === 0) {
    return { bottom: Math.max(safeAreaBottom, 8) + DOCK_HIDDEN_TAB_BAR_GAP, translateY: 0 };
  }
  const bottom = Math.max(safeAreaBottom, 8) + DOCK_VISIBLE_TAB_BAR_OFFSET;
  return {
    bottom,
    translateY: tabBarHidden ? DOCK_VISIBLE_TAB_BAR_OFFSET - DOCK_SUNK_LAMP_GAP : 0,
  };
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
