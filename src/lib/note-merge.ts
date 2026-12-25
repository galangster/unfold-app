import { stripHtml } from './note-html';
import type { Note } from './store';
import { holdsWholeWords } from './text-merge';

const KEPT_COPY_LABEL = '(other copy)';

const same = (left: unknown, right: unknown) => JSON.stringify(left ?? null) === JSON.stringify(right ?? null);

/** What a reader would miss: the words, and any picture or recording. */
const visible = (html: string) => (
  [stripHtml(html), ...(html.match(/<(img|video|audio)\b[^>]*>/gi) ?? [])].filter(Boolean).join('\n')
);

/** Two names for one note: neither is dropped. */
function mergeTitles(base: Note | null, local: Note, remote: Note): string {
  if (local.title === remote.title || base?.title === remote.title) return local.title;
  if (base?.title === local.title || holdsWholeWords(remote.title, local.title)) return remote.title;
  if (holdsWholeWords(local.title, remote.title)) return local.title;
  return `${local.title} / ${remote.title}`;
}

/**
 * Merge this device's unsent note with another device's copy. `base` is the
 * note as both last agreed on it, or null when it is not known. A field only
 * one side changed takes that side's version, and the newer copy decides the
 * rest. A note is formatted, so when both sides rewrote the text it cannot be
 * joined safely: this device's text stays in the note and the other text is
 * returned as a note of its own.
 */
export function mergeNoteThreeWay(base: Note | null, local: Note, remote: Note): { note: Note; otherCopy: Note | null } {
  const newer = remote.updatedAt > local.updatedAt ? remote : local;
  const pick = <K extends keyof Note>(field: K): Note[K] => {
    if (base && same(local[field], base[field])) return remote[field];
    if (base && same(remote[field], base[field])) return local[field];
    return newer[field];
  };
  const note: Note = {
    ...remote,
    title: mergeTitles(base, local, remote),
    content: pick('content'),
    category: pick('category'),
    tags: pick('tags'),
    isFavorite: pick('isFavorite'),
    scriptureRefs: pick('scriptureRefs'),
    folderId: pick('folderId'),
    createdAt: [local.createdAt, remote.createdAt].sort()[0],
    updatedAt: newer.updatedAt,
  };

  const bothRewrote = !same(local.content, remote.content)
    && (!base || (!same(local.content, base.content) && !same(remote.content, base.content)));
  if (!bothRewrote) return { note, otherCopy: null };

  const localText = visible(local.content);
  const remoteText = visible(remote.content);
  if (!remoteText || localText === remoteText || holdsWholeWords(localText, remoteText)) {
    return { note: { ...note, content: local.content }, otherCopy: null };
  }
  if (!localText || holdsWholeWords(remoteText, localText)) {
    return { note: { ...note, content: remote.content }, otherCopy: null };
  }
  return {
    // The other name goes with the other text.
    note: { ...note, title: base && same(local.title, base.title) ? remote.title : local.title, content: local.content },
    otherCopy: {
      ...remote,
      // Named by the copy it keeps, so a second answer with the same row adds nothing.
      id: `${remote.id}_${Date.parse(remote.updatedAt) || 0}`,
      title: `${remote.title.trim() || 'Note'} ${KEPT_COPY_LABEL}`,
    },
  };
}

export type DeletedNote = { note: Note; deletedAt: string };

export const sameWords = (left: Note, right: Note) => left.title === right.title && left.content === right.content;

/** Whether `note` already says everything `other` says. */
export function holdsNoteWords(note: Note, other: Note): boolean {
  const holds = (text: string, part: string) => !part.trim() || holdsWholeWords(text, part);
  return holds(note.title, other.title) && holds(visible(note.content), visible(other.content));
}

export function newNoteId(): string {
  return `note_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/** The same note under an id of its own, for when its words differ from another copy's. */
export function asOwnNote(note: Note): Note {
  return { ...note, id: `${note.id}_${Date.parse(note.updatedAt) || 0}` };
}

const asOwnDeletedNote = ({ note, deletedAt }: DeletedNote): DeletedNote => ({ note: asOwnNote(note), deletedAt });

/** How long Recently Deleted keeps what was deleted. */
export const DAYS_KEPT = 30;

/** Puts a note in Recently Deleted. An older copy of it with other words stays there too. */
export function parkNote(deletedNotes: readonly DeletedNote[], parked: DeletedNote): DeletedNote[] {
  return [
    parked,
    ...deletedNotes
      .filter((entry) => entry.note.id !== parked.note.id || !sameWords(entry.note, parked.note))
      .map((entry) => (entry.note.id === parked.note.id ? asOwnDeletedNote(entry) : entry)),
  ];
}

/** Takes restored notes out of Recently Deleted. A copy with other words than the live note stays. */
export function unparkNotes(deletedNotes: readonly DeletedNote[], ids: ReadonlySet<string>, notes: readonly Note[]): DeletedNote[] {
  return deletedNotes.flatMap((entry) => {
    if (!ids.has(entry.note.id)) return [entry];
    const live = notes.find((note) => note.id === entry.note.id);
    return !live || sameWords(live, entry.note) ? [] : [asOwnDeletedNote(entry)];
  });
}
