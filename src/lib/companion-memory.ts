/**
 * What the companion remembers about the reader between chats: short lines it
 * wrote to them, which they can read, remove or switch off. They are part of
 * the reader's profile, so they come back on a new phone and go when it is erased.
 */
import { v4 as uuidv4 } from 'uuid';
import { MAX_NOTES, resolveCompanionMemory, plainWords, type CompanionMemory, type CompanionNote } from '@/lib/companion-notes';
import { useUnfoldStore } from '@/lib/store';

export const companionMemory = (): CompanionMemory => resolveCompanionMemory(useUnfoldStore.getState().user?.companionMemory);

const save = (companionMemoryNow: CompanionMemory) => useUnfoldStore.getState().updateUser({ companionMemory: companionMemoryNow });

export const setRemembering = (on: boolean) => save({ ...companionMemory(), on });
export const setReadsNotes = (readsNotes: boolean) => save({ ...companionMemory(), readsNotes });

/** Keeps new notes and gives them back. What it already knows is not kept twice. */
export function rememberNotes(texts: readonly string[], at = Date.now()): CompanionNote[] {
  const memory = companionMemory();
  if (!memory.on || !useUnfoldStore.getState().user) return [];
  const known = new Set(memory.notes.map(({ text }) => plainWords(text)));
  const added = texts.flatMap((text): CompanionNote[] => {
    if (known.has(plainWords(text))) return [];
    known.add(plainWords(text));
    return [{ id: uuidv4(), text, at }];
  });
  if (added.length > 0) save({ ...memory, notes: [...memory.notes, ...added].slice(-MAX_NOTES) });
  return added;
}

export function forgetNotes(ids: readonly string[]): void {
  const memory = companionMemory();
  const notes = memory.notes.filter(({ id }) => !ids.includes(id));
  if (notes.length < memory.notes.length) save({ ...memory, notes });
}

export const forgetEverything = () => save({ ...companionMemory(), notes: [] });

/** Puts a forgotten note back where it was. */
export function restoreNote(note: CompanionNote): void {
  const memory = companionMemory();
  if (memory.notes.some(({ id }) => id === note.id)) return;
  // With no room left, the oldest of the others makes way for it.
  save({ ...memory, notes: [...memory.notes.slice(1 - MAX_NOTES), note].sort((a, b) => a.at - b.at) });
}
