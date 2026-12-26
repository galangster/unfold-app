/**
 * Words typed but not saved yet. An editor saves a moment after the reader
 * pauses, so a crash in the middle of a sentence would lose that sentence.
 * Each keystroke is kept here first, and the next launch puts back whatever
 * no save picked up.
 */
import { mmkvStorage } from './mmkv-storage';

export const WRITING_DRAFTS_KEY = 'writing-drafts-v1';

/** One field of a day's entry: the page, a SOAP field, a prayer begun there or on the wall of prayers, how one was answered, or the answer to a question. */
export type JournalDraftField = 'content' | 'prayer' | 'prayer:wall' | `how:${string}` | `soap:${string}` | `answer:${string}`;

/** `base` is the saved text the draft was typed over. */
export type JournalDraft = { devotionalId: string; dayNumber: number; field: JournalDraftField; base: string; text: string };
/** `baseTitle` and `base` are the saved note the draft was typed over. */
export type NoteDraft = { id: string; title: string; content: string; baseTitle: string; base: string; typedAt: string };

export type WritingDrafts = { journal: Record<string, JournalDraft>; notes: Record<string, NoteDraft> };

const journalKey = ({ devotionalId, dayNumber, field }: Pick<JournalDraft, 'devotionalId' | 'dayNumber' | 'field'>) => (
  JSON.stringify([devotionalId, dayNumber, field])
);

export function readWritingDrafts(): WritingDrafts {
  const raw = mmkvStorage.getItem(WRITING_DRAFTS_KEY);
  const empty: WritingDrafts = { journal: {}, notes: {} };
  if (typeof raw !== 'string') return empty;
  try {
    const parsed = JSON.parse(raw) as Partial<WritingDrafts> | null;
    return { journal: { ...parsed?.journal }, notes: { ...parsed?.notes } };
  } catch {
    return empty;
  }
}

function writeWritingDrafts(drafts: WritingDrafts): void {
  if (Object.keys(drafts.journal).length + Object.keys(drafts.notes).length === 0) {
    mmkvStorage.removeItem(WRITING_DRAFTS_KEY);
  } else mmkvStorage.setItem(WRITING_DRAFTS_KEY, JSON.stringify(drafts));
}

export function keepJournalDraft(draft: JournalDraft): void {
  const drafts = readWritingDrafts();
  drafts.journal[journalKey(draft)] = draft;
  writeWritingDrafts(drafts);
}

/** Once a save has taken the words, or the reader took them back. */
export function dropJournalDraft(draft: Pick<JournalDraft, 'devotionalId' | 'dayNumber' | 'field'>): void {
  const drafts = readWritingDrafts();
  const key = journalKey(draft);
  if (!(key in drafts.journal)) return;
  delete drafts.journal[key];
  writeWritingDrafts(drafts);
}

export function keepNoteDraft(draft: NoteDraft): void {
  const drafts = readWritingDrafts();
  drafts.notes[draft.id] = draft;
  writeWritingDrafts(drafts);
}

export function dropNoteDraft(id: string): void {
  const drafts = readWritingDrafts();
  if (!(id in drafts.notes)) return;
  delete drafts.notes[id];
  writeWritingDrafts(drafts);
}

/** After a launch put these drafts back. One typed since then stays. */
export function settleWritingDrafts(recovered: WritingDrafts): void {
  const drafts = readWritingDrafts();
  for (const [key, draft] of Object.entries(recovered.journal)) {
    if (drafts.journal[key]?.text === draft.text) delete drafts.journal[key];
  }
  for (const [id, draft] of Object.entries(recovered.notes)) {
    if (drafts.notes[id]?.typedAt === draft.typedAt) delete drafts.notes[id];
  }
  writeWritingDrafts(drafts);
}

/** Whether words typed on this day still wait for a save. */
export function hasJournalDrafts(devotionalId: string, dayNumber: number): boolean {
  return Object.values(readWritingDrafts().journal)
    .some((draft) => draft.devotionalId === devotionalId && draft.dayNumber === dayNumber);
}

/** The deletion of a series put its unsaved words in Recently Deleted. */
export function dropSeriesDrafts(devotionalId: string): void {
  const drafts = readWritingDrafts();
  drafts.journal = Object.fromEntries(
    Object.entries(drafts.journal).filter(([, draft]) => draft.devotionalId !== devotionalId),
  );
  writeWritingDrafts(drafts);
}
