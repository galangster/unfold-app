/**
 * The shape of what the companion remembers, how it is read back from storage
 * or a reply, and how words find a note. `companion-memory` keeps it.
 */
export interface CompanionNote {
  id: string;
  /** Written to the reader, as in "Your daughter is Ellie." */
  text: string;
  /** When it was kept, in milliseconds. */
  at: number;
}

export interface CompanionMemory {
  on: boolean;
  /** Whether it may look things up in their Bible highlights, Bible notes and notebook. */
  readsNotes: boolean;
  /** Oldest first. */
  notes: CompanionNote[];
}

export const MAX_NOTES = 60;
/** What a request holds. The server keeps a little less, so its own notes always fit. */
const MAX_LENGTH = 240;

const EMPTY: CompanionMemory = { on: true, readsNotes: true, notes: [] };

/** Two notes that differ only in case or punctuation say the same. */
export const plainWords = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Reads what was stored, from this phone or another. Both switches are on until the reader turns them off. */
export function resolveCompanionMemory(value: unknown): CompanionMemory {
  if (!value || typeof value !== 'object') return EMPTY;
  const { on, readsNotes, notes } = value as { on?: unknown; readsNotes?: unknown; notes?: unknown };
  const kept = (Array.isArray(notes) ? notes : []).flatMap((note): CompanionNote[] => {
    const { id, text, at } = (note ?? {}) as Partial<CompanionNote>;
    return typeof id === 'string' && typeof text === 'string' && text.trim() ? [{ id, text, at: Number(at) || 0 }] : [];
  });
  return { on: on !== false, readsNotes: readsNotes !== false, notes: kept.slice(-MAX_NOTES) };
}

/** Reads the new notes a reply came with, or nothing if it didn't say. Anything malformed is left out. */
export function readRemembered(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.flatMap((item) => {
    const text = typeof item === 'string' ? item.replace(/\s+/g, ' ').trim() : '';
    return text && text.length <= MAX_LENGTH ? [text] : [];
  });
}

/** Words that say nothing about which note is meant. */
const FILLER = new Set('the and that this about have has are was were for with from you your yours mine our they them their his her she him what who when remember know note'.split(' '));
const words = (text: string) => plainWords(text).split(' ').filter((word) => word.length > 2 && !FILLER.has(word));

/** The reader says "my son" and "I'm", and the note about it says "your son" and "you are". */
const AS_WRITTEN: Record<string, string> = { my: 'your', mine: 'yours', i: 'you', me: 'you', am: 'are', myself: 'yourself' };
const asWritten = (text: string) =>
  plainWords(text.replace(/\b(i|you)['’](?:m|re)\b/gi, '$1 are').replace(/\b(i|you)['’]ve\b/gi, '$1 have'))
    .split(' ').map((word) => AS_WRITTEN[word] ?? word).join(' ');

/**
 * The one note that says just this. Nothing looser is sure enough to forget
 * without asking: "my dad is dying" is not the note "Your dad is caring for
 * your dying grandmother."
 */
export function certainNote(said: string, notes: readonly CompanionNote[]): CompanionNote | undefined {
  const meant = asWritten(said);
  return meant ? notes.find(({ text }) => asWritten(text) === meant) : undefined;
}

/** The notes a reader may mean by these words, best first. Notes that fit equally well all come back. */
export function findNotes(said: string, notes: readonly CompanionNote[]): CompanionNote[] {
  const exact = notes.filter(({ text }) => plainWords(text) === plainWords(said));
  if (exact.length > 0) return exact;
  const meant = words(said);
  if (meant.length === 0) return [];
  const scored = notes.map((note) => {
    const has = new Set(words(note.text));
    return { note, score: meant.filter((word) => has.has(word)).length };
  });
  const best = Math.max(0, ...scored.map(({ score }) => score));
  return best * 2 >= meant.length ? scored.filter(({ score }) => score === best).map(({ note }) => note) : [];
}
