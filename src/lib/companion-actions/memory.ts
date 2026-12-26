import { companionMemory, forgetEverything, forgetNotes, rememberNotes, restoreNote, setReadsNotes, setRemembering } from '@/lib/companion-memory';
import { certainNote, findNotes } from '@/lib/companion-notes';
import { DEVICE_WORD } from '@/lib/device-word';
import { isLockedNow } from '@/lib/journal-lock';
import type { AskedAction } from './asked';
import type { ActionOutcome, CompanionActionDefinition } from './types';

const TITLE = 'What I remember';
/** More than this is easier to look through on its page. */
const MAX_CHOICES = 4;

const page = { label: 'Open', href: { pathname: '/companion-memory' } };

/** What the reader has the companion remember, and forget. */
export const MEMORY_ACTIONS: CompanionActionDefinition[] = [
  {
    id: 'memory.open', group: 'companion', icon: 'heart', title: 'What you remember about me', example: 'What do you remember about me',
    run: () => {
      const { on, notes } = companionMemory();
      const nothing = on ? 'Nothing yet. I’ll keep it here as we talk.' : 'Nothing. Remembering is off, and you can turn it on here.';
      return {
        state: 'opened', go: true, title: TITLE, open: page, mood: 'tender',
        text: notes.length > 0 ? 'Here’s what I’ve kept. Remove anything you like.' : nothing,
      };
    },
  },
  {
    id: 'memory.keep', group: 'companion', icon: 'heart', title: 'Remember things about me', example: 'Stop remembering things about me',
    // `keep` holds what the reply wanted to remember while it was off, and `drop` takes that back.
    run: ({ on, keep, drop }) => {
      const before = companionMemory().on;
      const next = on !== false;
      setRemembering(next);
      if (drop) forgetNotes(String(drop).split(' '));
      const kept = next && keep ? rememberNotes(String(keep).split('\n')) : [];
      const added = kept.length > 0 ? `. Remembered: ${kept.map(({ text }) => text).join(' ')}` : '';
      return {
        state: 'done', title: 'Remembering', detail: next ? `On${added}` : 'Off',
        text: next ? 'I’ll remember what matters to you.' : 'I’ll keep nothing new, and leave what I have alone.',
        undo: { id: 'memory.keep', args: { on: before, ...(kept.length > 0 ? { drop: kept.map(({ id }) => id).join(' ') } : {}) } }, reaction: 'nod',
      };
    },
  },
  {
    id: 'memory.notes', group: 'companion', icon: 'book', title: 'Look at my Bible highlights and notes', example: 'Stop reading my Bible notes',
    run: ({ on }) => {
      const before = companionMemory().readsNotes;
      // Asked for by its name alone, it doesn't say which way. This one is never guessed.
      if (typeof on !== 'boolean') {
        return { state: 'opened', go: true, title: TITLE, open: page, text: before ? 'I can look them up. You can turn that off here.' : 'I don’t look at them. You can turn that on here.' };
      }
      setReadsNotes(on);
      return {
        state: 'done', title: 'Your Bible highlights and notes', detail: on ? 'I can look them up' : 'Kept from me',
        text: on ? (isLockedNow() ? 'You can ask me about anything you’ve marked in your Bible, and about your notebook once you open your journal.' : 'You can ask me about anything you’ve marked or written.') : `I won’t look in your Bible highlights, Bible notes or notebook from this ${DEVICE_WORD}. I still see what you mark in readings, and your journal unless it’s locked.`,
        undo: { id: 'memory.notes', args: { on: before } }, reaction: 'nod',
      };
    },
  },
  {
    id: 'memory.forget', group: 'companion', icon: 'trash', title: 'Forget something', example: 'Forget something you remember',
    hears: ({ text }) => !text || Boolean(certainNote(String(text), companionMemory().notes)),
    run: ({ text, note, all, sure }): ActionOutcome => {
      const { notes } = companionMemory();
      if (notes.length === 0) return { state: 'dismissed', text: 'There’s nothing I’ve kept about you.', title: TITLE, wordsMatter: true };
      if (all && sure) {
        forgetEverything();
        return { state: 'done', text: 'Forgotten, all of it.', title: 'Nothing remembered', reaction: 'nod' };
      }
      if (all) {
        return {
          state: 'offered', text: 'Should I forget everything I remember about you?', title: TITLE,
          options: [{ label: 'Forget everything', destructive: true, call: { id: 'memory.forget', args: { all: true, sure: true } } }], keep: 'Keep it',
        };
      }
      const said = String(text ?? '');
      const certain = note ? notes.find(({ id }) => id === note) : certainNote(said, notes);
      if (certain) {
        const { id, text: kept, at } = certain;
        forgetNotes([id]);
        return {
          state: 'done', text: 'Forgotten.', title: 'No longer remembered', detail: kept,
          undo: { id: 'memory.restore', args: { note: id, text: kept, at } }, reaction: 'nod',
        };
      }
      const meant = findNotes(said, notes);
      const choices = meant.length > 0 ? meant : notes;
      if (choices.length > MAX_CHOICES) {
        return { state: 'opened', text: 'I’m not sure which one you mean. They’re all here.', title: TITLE, open: page, wordsMatter: true };
      }
      let question = 'Which one should I forget?';
      if (meant.length === 1) question = 'Is this the one to forget?';
      else if (said && meant.length === 0) question = 'I don’t have that one. Did you mean one of these?';
      return {
        state: 'offered', text: question, title: TITLE,
        options: choices.map(({ id, text: label }) => ({ label, call: { id: 'memory.forget', args: { note: id } } })), keep: 'Keep them all',
      };
    },
  },
  {
    id: 'memory.restore', group: 'companion', icon: 'heart', title: 'Remember it again', example: '', internal: true,
    run: ({ note, text, at }) => {
      if (!note || !text) return { state: 'failed', text: 'I don’t have that one anymore.', title: TITLE };
      restoreNote({ id: String(note), text: String(text), at: Number(at) });
      return { state: 'done', text: 'I’ll remember it.', title: 'Remembered again', detail: String(text), reaction: 'nod' };
    },
  },
];

/**
 * Fits what a reply asks of the memory to the notes as they stood before it
 * added its own: which one to forget, and what to keep once remembering is on.
 */
export function settleAsked(actions: AskedAction[] | undefined, remember: readonly string[] = []): AskedAction[] | undefined {
  const { on, notes } = companionMemory();
  return actions?.map((action) => {
    if (action.id === 'memory.forget' && action.args?.text) {
      const note = certainNote(String(action.args.text), notes);
      return note ? { ...action, args: { ...action.args, note: note.id } } : action;
    }
    if (action.id === 'memory.keep' && action.args?.on !== false && !on && remember.length > 0) {
      return { ...action, args: { on: true, keep: remember.join('\n') } };
    }
    return action;
  });
}
