import type { SkImage } from '@shopify/react-native-skia';
import { create } from 'zustand';

/**
 * The last moment of a new day's opening. The scene has settled into a picture
 * of the reading; that picture is held over the whole window while the reader
 * comes up under it, and then it goes. Nothing the reader sees moves while the
 * screens change.
 */
export interface RevealHandoff {
  id: string;
  image: SkImage;
  /** It is on the screen, so what is under it may change. */
  presented: boolean;
  readerReady: boolean;
  onPresented: () => void;
}

export const useRevealHandoff = create<{ handoff: RevealHandoff | null }>(() => ({ handoff: null }));

/** It never covers the reader longer than this, whatever the reader does (ms). */
export const REVEAL_HANDOFF_LIMIT_MS = 4000;
/** If it can't be shown by then, the screens change without it (ms). */
export const REVEAL_HANDOFF_PRESENT_MS = 500;
/** The canvas goes with the state; its picture is freed a moment later (ms). */
const DISPOSE_AFTER_MS = 40;

let count = 0;

/** Holds `image` over the window. `onPresented` is called once, when it is there or can't be. */
export function beginRevealHandoff(image: SkImage, onPresented: () => void): string {
  const current = useRevealHandoff.getState().handoff;
  if (current) clearRevealHandoff(current.id);
  count += 1;
  const id = `reveal-${count}`;
  useRevealHandoff.setState({ handoff: { id, image, presented: false, readerReady: false, onPresented } });
  return id;
}

const current = (id: string | undefined) => {
  const { handoff } = useRevealHandoff.getState();
  return handoff && handoff.id === id ? handoff : null;
};

export const isRevealHandoff = (id: string | undefined): boolean => current(id) !== null;

export function markRevealHandoffPresented(id: string): void {
  const handoff = current(id);
  if (!handoff || handoff.presented) return;
  useRevealHandoff.setState({ handoff: { ...handoff, presented: true } });
  handoff.onPresented();
}

export function markRevealReaderReady(id: string | undefined): void {
  const handoff = current(id);
  if (handoff?.presented && !handoff.readerReady) useRevealHandoff.setState({ handoff: { ...handoff, readerReady: true } });
}

export function clearRevealHandoff(id: string): void {
  const handoff = current(id);
  if (!handoff) return;
  useRevealHandoff.setState({ handoff: null });
  setTimeout(() => handoff.image.dispose(), DISPOSE_AFTER_MS);
  // The screens still have to change if it was cleared before it was shown.
  if (!handoff.presented) handoff.onPresented();
}
