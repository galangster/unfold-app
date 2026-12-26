jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()) }));
jest.mock('expo-application', () => ({}));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn(), logBugEvent: jest.fn() }));
jest.mock('expo-crypto', () => ({ CryptoDigestAlgorithm: { SHA256: 'SHA256' }, digest: jest.fn(), randomUUID: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: jest.fn(), Directory: jest.fn(), Paths: { document: { uri: '' } } }));
jest.mock('expo-file-system/legacy', () => ({ documentDirectory: '', cacheDirectory: '' }));

import { companionMemory, forgetEverything, forgetNotes, rememberNotes, restoreNote, setRemembering } from '@/lib/companion-memory';
import { useJournalLock } from '@/lib/journal-lock';
import { useUnfoldStore } from '@/lib/store';
import { hearAction } from '../intent';
import { MEMORY_ACTIONS, settleAsked } from '../memory';
import type { ActionArgs, ActionContext, ActionOutcome } from '../types';

const run = (id: string, args: ActionArgs = {}) => MEMORY_ACTIONS.find((action) => action.id === id)!.run(args, {} as ActionContext) as ActionOutcome;
const texts = () => companionMemory().notes.map(({ text }) => text);

beforeEach(() => useUnfoldStore.setState({ user: { name: 'Sam' } as never }));

describe('keeping notes', () => {
  it('keeps what is new, once, and says which notes those are', () => {
    const [{ id: first }] = rememberNotes(['Your daughter is Ellie.', 'your daughter is Ellie'], 1);
    expect(rememberNotes(['Your daughter is Ellie!'], 2)).toEqual([]);
    expect(companionMemory().notes).toEqual([{ id: first, text: 'Your daughter is Ellie.', at: 1 }]);
    forgetNotes([first]);
    expect(texts()).toEqual([]);
  });

  it('keeps nothing while it is off, and leaves what it has', () => {
    rememberNotes(['You sing in the choir.']);
    setRemembering(false);
    expect(rememberNotes(['You have a dog.'])).toEqual([]);
    expect(texts()).toEqual(['You sing in the choir.']);
    forgetEverything();
    expect(companionMemory()).toEqual({ on: false, readsNotes: true, notes: [] });
  });
});

describe('what a reply asks of them', () => {
  const asked = (id: string, args: ActionArgs) => settleAsked([{ id, args, wanted: true }], ['You work days now, no more nights.'])![0].args!;

  it('forgets the note as it was, not the one that takes its place', () => {
    const [{ id: old }] = rememberNotes(['You work nights.'], 1);
    const args = asked('memory.forget', { text: 'You work nights.' });
    rememberNotes(['You work days now, no more nights.'], 2);
    expect(args.note).toBe(old);
    run('memory.forget', args);
    expect(texts()).toEqual(['You work days now, no more nights.']);
  });

  it('keeps what was said once remembering is on, and undo takes both back', () => {
    setRemembering(false);
    const outcome = run('memory.keep', asked('memory.keep', { on: true }));
    expect(outcome.detail).toContain('You work days now');
    expect(texts()).toHaveLength(1);
    run(outcome.undo!.id, outcome.undo!.args);
    expect(companionMemory()).toEqual({ on: false, readsNotes: true, notes: [] });
  });

  it('makes room for a note that comes back', () => {
    rememberNotes(Array.from({ length: 60 }, (_, index) => `Note ${index}.`), 5);
    restoreNote({ id: 'old', text: 'You sing.', at: 1 });
    expect(texts()).toHaveLength(60);
    expect(texts()[0]).toBe('You sing.');
  });
});

describe('the look at their highlights and notes', () => {
  it('switches off and back on, and leaves what is remembered alone', () => {
    rememberNotes(['You sing.'], 1);
    const outcome = run('memory.notes', { on: false });
    expect(companionMemory()).toMatchObject({ on: true, readsNotes: false });
    expect(outcome.text).toContain('your journal unless it’s locked');
    expect(texts()).toEqual(['You sing.']);
    setRemembering(false);
    expect(companionMemory()).toMatchObject({ on: false, readsNotes: false });
    run(outcome.undo!.id, outcome.undo!.args);
    expect(companionMemory().readsNotes).toBe(true);
  });

  it('promises the notebook only once the journal is open', () => {
    useJournalLock.setState({ enabled: true, opened: false });
    expect(run('memory.notes', { on: true }).text).toContain('your notebook once you open your journal');
    useJournalLock.setState({ opened: true });
    expect(run('memory.notes', { on: true }).text).toBe('You can ask me about anything you’ve marked or written.');
    useJournalLock.setState({ enabled: false, opened: false });
  });

  it.each([[true, {}], [false, {}], [true, { on: 'false' }], [false, { on: 'true' }]])('opens its page and changes nothing where nobody said which way: %s, %p', (was, args) => {
    run('memory.notes', { on: was });
    expect(run('memory.notes', args)).toMatchObject({ state: 'opened', open: { href: { pathname: '/companion-memory' } } });
    expect(companionMemory().readsNotes).toBe(was);
  });
});

describe('asking about them in the chat', () => {
  it('forgets the one that is meant, and puts it back in its place', () => {
    rememberNotes(['Your daughter is Ellie.'], 1);
    rememberNotes(['You work nights.'], 2);
    const outcome = run('memory.forget', { text: 'my daughter is Ellie' });
    expect(outcome).toMatchObject({ state: 'done', detail: 'Your daughter is Ellie.' });
    expect(texts()).toEqual(['You work nights.']);
    run(outcome.undo!.id, outcome.undo!.args);
    expect(texts()).toEqual(['Your daughter is Ellie.', 'You work nights.']);
  });

  it('asks which one when it is not sure, and forgets the one that is picked', () => {
    rememberNotes(['Your son is Max.', 'Your son plays piano.']);
    const outcome = run('memory.forget', { text: 'my son' });
    expect(outcome.options?.map(({ label }) => label)).toEqual(['Your son is Max.', 'Your son plays piano.']);
    run('memory.forget', outcome.options![0].call.args);
    expect(texts()).toEqual(['Your son plays piano.']);
  });

  it('asks before it forgets a note that only half fits', () => {
    rememberNotes(['Your daughter is Ellie.', 'You work nights.']);
    const outcome = run('memory.forget', { text: 'my daughter is sick' });
    expect(outcome).toMatchObject({ state: 'offered', options: [{ label: 'Your daughter is Ellie.' }] });
    expect(texts()).toHaveLength(2);
  });

  it('asks which one when a subject has several notes, however they are written', () => {
    rememberNotes(['Your son, Max, is nine.', 'Your son is in hospital.']);
    expect(run('memory.forget', { text: 'my son' }).options).toHaveLength(2);
    expect(texts()).toHaveLength(2);
  });

  it('asks before it forgets everything', () => {
    rememberNotes(['Your daughter is Ellie.']);
    const outcome = run('memory.forget', { all: true });
    expect(texts()).toHaveLength(1);
    expect(outcome.options![0].destructive).toBe(true);
    run('memory.forget', outcome.options![0].call.args);
    expect(texts()).toEqual([]);
  });

  it('says that remembering is off when it is', () => {
    setRemembering(false);
    expect(run('memory.open').text).toContain('off');
  });

  it.each([
    ['my husband is with her', 'Your husband is Mark.'],
    ['I love him', 'You love to sing.'],
    ['my dad has MS', 'Your dad is Tom.'],
    ['my son is 9', 'Your son is Max.'],
    ['I live with him', 'You live in Oahu.'],
    ['I am', 'You are a nurse.'],
    ['I am sick', 'You look after your sick mom.'],
    ['my husband left me', 'Your husband is Mark, and he left teaching to support you.'],
    ['my dad is dying', 'Your dad is caring for your dying grandmother.'],
    ['my dad is dying', 'You visit your dad, who is dying, on Sundays.'],
    ['I have kids', 'You have no kids.'],
    ['my mom left my dad', 'Your dad left your mom.'],
    ['I love my husband', 'You love your husband’s cooking.'],
    ['my dad is sick', 'Your dad is sick of his job.'],
    ['my son', 'Your son, Max, is nine.'],
    ['I am sick', 'You are sick and tired of your job.'],
  ])('never takes “%s” for “%s”', (text, note) => {
    rememberNotes([note]);
    expect(MEMORY_ACTIONS.find(({ id }) => id === 'memory.forget')!.hears!({ text })).toBe(false);
    expect(settleAsked([{ id: 'memory.forget', args: { text }, wanted: true }])![0].args).toEqual({ text });
    run('memory.forget', { text });
    expect(texts()).toEqual([note]);
  });

  it.each([
    ['mornings are my quiet time', 'Mornings are your quiet time.'],
    ['I’m a nurse', 'You’re a nurse.'],
  ])('takes “%s” for “%s”', (text, note) => {
    rememberNotes([note]);
    run('memory.forget', { text });
    expect(texts()).toEqual([]);
  });

  it('takes words for a request only when a note says just that', () => {
    const { hears } = MEMORY_ACTIONS.find(({ id }) => id === 'memory.forget')!;
    rememberNotes(['Your husband is Mark.']);
    expect(hears!({ text: 'my husband cheated on me' })).toBe(false);
    expect(hears!({ text: 'my husband is Mark' })).toBe(true);
  });

  it('opens the page when there are too many to choose from, and says so when there are none', () => {
    expect(run('memory.forget')).toMatchObject({ state: 'dismissed', wordsMatter: true });
    rememberNotes(['One a.', 'Two b.', 'Three c.', 'Four d.', 'Five e.']);
    expect(run('memory.forget')).toMatchObject({ state: 'opened', open: { href: { pathname: '/companion-memory' } } });
  });

  it('turns off and back on', () => {
    const outcome = run('memory.keep', { on: false });
    expect(companionMemory().on).toBe(false);
    run(outcome.undo!.id, outcome.undo!.args);
    expect(companionMemory().on).toBe(true);
  });

  it.each([
    ['What do you know about me?', 'memory.open', undefined],
    ['What do you remember?', 'memory.open', undefined],
    ['forget everything you know about me', 'memory.forget', { all: true }],
    ['clear your memory', 'memory.forget', { all: true }],
    ['forget what you know about me', 'memory.forget', { all: true }],
    ['show me your memory', 'memory.open', undefined],
    ['turn off your memory', 'memory.keep', { on: false }],
    ['don’t remember anything about me', 'memory.keep', { on: false }],
    ['remember things about me again', 'memory.keep', { on: true }],
    ['forget that my daughter is Ellie', 'memory.forget', { text: 'my daughter is Ellie' }],
    ['open my reminder settings', 'settings.open', { section: 'reminders' }],
    ['open settings', 'settings.open', undefined],
  ])('hears “%s”', (said, id, args) => {
    const heard = hearAction(said);
    expect(heard?.id).toBe(id);
    if (args) expect(heard?.args).toEqual(args);
  });

  it.each(['forget it', 'I can’t forget that my dad left', 'remember me in your prayers', 'do you remember what I said about Ruth?', 'forget that I asked', 'help me forget that my husband cheated on me',
    'I want to forget that my dad left us', 'how do I forget that my mom is gone?', 'forget that I am tired, help me pray', 'forget everything', 'don’t keep anything'])('leaves “%s” to the reply', (said) => {
    expect(hearAction(said)?.id ?? '').not.toMatch(/^memory\./);
  });
});
