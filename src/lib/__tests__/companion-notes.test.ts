import { findNotes, readRemembered, resolveCompanionMemory } from '../companion-notes';

const note = (id: string, text: string, at = 1) => ({ id, text, at });

describe('reading back what the companion remembers', () => {
  it('is on with nothing kept until something is stored', () => {
    expect(resolveCompanionMemory(undefined)).toEqual({ on: true, readsNotes: true, notes: [] });
    expect(resolveCompanionMemory({ on: false })).toEqual({ on: false, readsNotes: true, notes: [] });
    expect(resolveCompanionMemory({ readsNotes: false })).toEqual({ on: true, readsNotes: false, notes: [] });
  });

  it('leaves out what is malformed, and keeps the newest when there are too many', () => {
    const many = Array.from({ length: 70 }, (_, index) => note(`n${index}`, `Note ${index}`));
    const { notes } = resolveCompanionMemory({ on: 'yes', notes: [null, { id: 1, text: 'x' }, { id: 'a', text: ' ' }, ...many] });
    expect(notes).toHaveLength(60);
    expect(notes[59].id).toBe('n69');
  });

  it('takes only short lines of text from a reply', () => {
    expect(readRemembered([' Your daughter is\nEllie. ', 4, '', 'x'.repeat(400)])).toEqual(['Your daughter is Ellie.']);
    expect(readRemembered('Your daughter is Ellie.')).toBeUndefined();
  });
});

describe('finding the note a reader means', () => {
  const notes = [note('ellie', 'Your daughter is Ellie, and she is nine.'), note('work', 'You work nights at the hospital.'), note('mom', 'Your mom has surgery on January 5.')];
  it.each([
    ['my daughter is Ellie', ['ellie']],
    ['that I work at the hospital', ['work']],
    ['You work nights at the hospital', ['work']],
    ['my mom’s surgery', ['mom']],
    ['my dog', []],
    ['that', []],
  ])('%s', (said, ids) => {
    expect(findNotes(said, notes).map(({ id }) => id)).toEqual(ids);
  });
});
