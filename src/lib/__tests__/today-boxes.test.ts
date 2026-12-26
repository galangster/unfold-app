/** What stands under the reading on Today, and how it changes from day to day. */
import { displayVerses, FEELINGS } from '@/constants/feelings';
import type { Conversation } from '../companion-chat-store';
import type { Devotional, DevotionalDay } from '../store';
import {
  everything, leftOpen, NEEDS, needsFor, newestChat, partsFor, thingsToDo, thingsToTry, verseFor, waysDeeper,
  type LeftOpen, type ThingsKnown,
} from '../today-boxes';

jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined }, getDeviceId: () => 'install-a' }));

const NOW = Date.UTC(2026, 11, 26, 12);
const DAY = 86_400_000;
const ago = (days: number) => new Date(NOW - days * DAY).toISOString();
const on = (dayIndex: number) => ({ seed: 'install-a', dayIndex });
const WEEK = Array.from({ length: 7 }, (_, at) => on(20_000 + at));

const known = (over: Partial<ThingsKnown> = {}): ThingsKnown => ({
  hasRead: true,
  lastRead: { devotionalId: 'a', dayNumber: 3, reference: 'Psalm 46:10' },
  usedBible: true, usedChat: true, usedJournal: true, usedPrayers: true, usedSaved: true,
  year: 'Christmastide', isFeast: false, hasEvening: true, canGift: true, verse: verseFor(on(1)),
  ...over,
});

const open = (over: Partial<LeftOpen> = {}): LeftOpen => ({ now: NOW, variation: on(1), bible: [], prayers: [], chat: null, devotionals: [], currentDevotionalId: 'now', ...over });
const place = (days: number, over = {}) => ({ id: 'p', bookId: 8, bookName: 'Ruth', chapter: 2, verse: 5, translation: 'BSB', lastReadAt: ago(days), ...over }) as LeftOpen['bible'][number];
const chat = (days: number, over = {}) => ({ id: 'c', title: 'Psalm 88', messages: [{ id: 'm', role: 'user', content: 'Why?', timestamp: 0 }], createdAt: 0, lastMessageAt: NOW - days * DAY, topicTags: [], archived: false, ...over }) as unknown as Conversation;
const series = (id: string, read: number, made: number, total: number) => ({
  id, title: `Series ${id}`, totalDays: total,
  days: Array.from({ length: made }, (_, at) => ({ dayNumber: at + 1, isRead: at < read, readAt: at < read ? ago(9) : undefined })),
}) as unknown as Devotional;
const prayer = (id: string, isAnswered = false) => ({ id, text: `Prayer ${id}`, isAnswered }) as unknown as LeftOpen['prayers'][number];

const reading = (over: Partial<DevotionalDay> = {}) => ({
  dayNumber: 3, title: 'Be still', scriptureReference: 'Psalm 46:10', scriptureText: 'Be still, and know that I am God.', isRead: true,
  contextNote: 'The city drank from one spring. It ran under the wall.',
  wordStudy: { term: 'be still', original: 'raphah', meaning: 'Let your hands drop.' },
  crossReferences: [{ reference: 'John 7:38', text: 'Streams of living water will flow from within him.' }],
  reflectionQuestions: ['What are you ready to put down?'],
  ...over,
}) as unknown as DevotionalDay;

describe('the order of the page', () => {
  it('is another one on the next day before the reading, and always holds everything', () => {
    const orders = WEEK.map(({ dayIndex }) => partsFor('before', dayIndex).join());
    expect(new Set(orders).size).toBe(3);
    expect(orders.every((order, at) => at === 0 || order !== orders[at - 1])).toBe(true);
    expect(orders.every((order) => order.endsWith('everything'))).toBe(true);
  });

  it('goes further into the reading once it is done, and hands the day over in the evening', () => {
    expect(partsFor('after', 1)[0]).toBe('deeper');
    expect(partsFor('evening', 1)[0]).toBe('tonight');
  });
});

describe('where they left off', () => {
  it('is empty for someone who has nothing open', () => {
    expect(leftOpen(open())).toEqual([]);
  });

  it('puts the open page first, then the newest, and stops at four', () => {
    const boxes = leftOpen(open({
      resume: { title: 'Day 3', line: 'Your reading', journal: false },
      bible: [place(2)], chat: newestChat([chat(0.5)]), prayers: [prayer('a')],
      devotionals: [series('old', 2, 3, 7)], remembered: { quote: 'He is near', source: 'Psalm 34' },
    }));
    expect(boxes.map(({ id }) => id)).toEqual(['resume', 'chat', 'prayer', 'bible']);
  });

  it('keeps a page of a finished day, but no longer in front', () => {
    const resume = { title: 'Day 3', line: 'Add to day 3', journal: true, isDone: true };
    expect(leftOpen(open({ resume, bible: [place(2)] })).map(({ id }) => id)).toEqual(['bible', 'resume']);
  });

  it('leaves out what was put down more than a month ago, an archived talk and an answered prayer', () => {
    expect(leftOpen(open({ bible: [place(31)], chat: newestChat([chat(31), chat(1, { archived: true })]), prayers: [prayer('a', true)] }))).toEqual([]);
  });

  it('opens the Bible at the verse, and says no number of how far along it is', () => {
    const [box] = leftOpen(open({ bible: [place(1)] }));
    expect(box).toMatchObject({ title: 'Ruth 2, at verse 5', along: 0.5, way: { to: { params: { bookId: '8', chapter: '2', verse: '5' } } } });
    expect(box.line).not.toMatch(/\d/);
  });

  it('offers another series only while a day of it is ready and unread', () => {
    const ids = (...devotionals: Devotional[]) => leftOpen(open({ devotionals })).map(({ title }) => title);
    expect(ids(series('open', 2, 3, 7))).toEqual(['Series open']);
    expect(ids(series('now', 2, 3, 7), series('done', 7, 7, 7), series('unwritten', 2, 2, 7), series('new', 0, 3, 7))).toEqual([]);
  });

  it('lets another series go after a month, like the rest', () => {
    const old = series('old', 2, 3, 7);
    old.days[0].readAt = old.days[1].readAt = ago(40);
    expect(leftOpen(open({ devotionals: [old] }))).toEqual([]);
  });

  it('says Psalm 23 and not Psalms 23', () => {
    expect(leftOpen(open({ bible: [place(1, { bookId: 19, bookName: 'Psalms', chapter: 23, verse: undefined })] }))[0].title).toBe('Psalm 23');
  });

  it('lights another lamp each day', () => {
    const prayers = ['a', 'b', 'c'].map((id) => prayer(id));
    const titles = [0, 1, 2].map((at) => leftOpen(open({ variation: on(19_998 + at), prayers }))[0].title);
    expect(new Set(titles).size).toBe(3);
  });
});

describe('ways deeper', () => {
  it('are made of what came with the reading', () => {
    const boxes = waysDeeper(reading(), 'a', on(1));
    expect(boxes.map(({ id }) => id)).toEqual(['context', 'word', 'crossing', 'question']);
    expect(boxes[0].title).toBe('The city drank from one spring.');
    expect(boxes[2]).toMatchObject({ line: 'John 7:38', way: { to: { params: { bookId: '43', chapter: '7', verse: '38' } } } });
  });

  it('still leads somewhere when nothing came with it', () => {
    const plain = reading({ contextNote: undefined, wordStudy: undefined, crossReferences: undefined, reflectionQuestions: [] });
    expect(waysDeeper(plain, 'a', on(1)).map(({ id }) => id)).toEqual(['stay', 'ask']);
  });

  it('wait until the day is read', () => {
    expect(waysDeeper(reading({ isRead: false }), 'a', on(1))).toEqual([]);
    expect(waysDeeper(null, undefined, on(1))).toEqual([]);
  });

  it('open the journal on the very question, by its place among all of them', () => {
    const box = waysDeeper(reading({ reflectionQuestions: [' ', 'What are you ready to put down?'] }), 'a', on(1)).find(({ id }) => id === 'question');
    expect(box).toMatchObject({ title: 'What are you ready to put down?', way: { to: { params: { dayNumber: '3', focusQuestion: '1' } } } });
  });

  it.each([
    ['Around 586 B.C. Jerusalem fell to Babylon. The city burned.', 'Around 586 B.C. Jerusalem fell to Babylon.'],
    ['St. Paul wrote this from prison in Rome. He was old.', 'St. Paul wrote this from prison in Rome.'],
    ['Paul wrote around A.D. 55 from Ephesus! He was tired.', 'Paul wrote around A.D. 55 from Ephesus!'],
  ])('read “%s” to the end of its first sentence', (contextNote, title) => {
    expect(waysDeeper(reading({ contextNote }), 'a', on(1))[0].title).toBe(title);
  });

  it('never cut a sentence of the reading in half', () => {
    const [box] = waysDeeper(reading({ contextNote: `${'The city was old and '.repeat(9)}large.` }), 'a', on(1));
    expect(box.title).toBe('See it the way they saw it');
  });
});

describe('things to do', () => {
  it('have ids of their own, and words for each', () => {
    const things = thingsToDo(known());
    expect(new Set(things.map(({ id }) => id)).size).toBe(things.length);
    expect(things.every(({ name, title, line, about }) => name && title && line && about)).toBe(true);
  });

  it('leave out what isn’t there for this reader', () => {
    const ids = thingsToDo(known({ hasRead: false, lastRead: null, hasEvening: false, canGift: false, year: null })).map(({ id }) => id);
    for (const id of ['evening', 'gift', 'year', 'stay', 'sky', 'story']) expect(ids).not.toContain(id);
  });

  it('offer first what they have never used', () => {
    for (const variation of WEEK) {
      const [first, second, third] = thingsToTry(thingsToDo(known({ usedPrayers: false, usedChat: false })), 'before', variation);
      expect([first.id, second.id].sort()).toEqual(['chat', 'prayers']);
      expect(third.used).not.toBe(false);
    }
  });

  it('offer another one each day, and never the evening in the evening', () => {
    const things = thingsToDo(known());
    const firsts = WEEK.map((variation) => thingsToTry(things, 'before', variation)[0].id);
    expect(new Set(firsts).size).toBe(7);
    expect(thingsToTry(things, 'evening', on(1)).map(({ id }) => id)).not.toContain('evening');
  });

  it('put a feast before anything else, and the year at the head of the list', () => {
    const feast = thingsToDo(known({ year: 'Christmas Day', isFeast: true, usedChat: false }));
    for (const variation of WEEK) {
      expect(thingsToTry(feast, 'before', variation)[0]).toMatchObject({ id: 'year', title: 'Christmas Day' });
      expect(everything(feast, variation)[0]).toMatchObject({ id: 'year', line: 'Christmas Day' });
    }
  });

  it('keep every thing in the list, whatever the day', () => {
    const things = thingsToDo(known());
    for (const variation of WEEK) expect(everything(things, variation).map(({ id }) => id).sort()).toEqual(things.map(({ id }) => id).sort());
  });
});

describe('needs and verses', () => {
  it('lead each need to a feeling that has passages', () => {
    const feelings = FEELINGS.map(({ id }) => id as string);
    expect(NEEDS.every(({ feeling }) => feelings.includes(feeling))).toBe(true);
    expect(new Set(WEEK.map((variation) => needsFor(variation)[0].word)).size).toBeGreaterThan(5);
  });

  it('bring round every verse before one comes back', () => {
    const all = FEELINGS.flatMap(({ passages }) => passages).length;
    const start = Math.floor(20_000 / all) * all;
    const seen = Array.from({ length: all }, (_, at) => verseFor(on(start + at)));
    expect(new Set(seen).size).toBe(all);
  });

  it('hand on the verse the page shows', () => {
    const verse = verseFor(on(1));
    const pass = thingsToDo(known({ verse })).find(({ id }) => id === 'pass');
    expect(pass?.way).toMatchObject({ to: { pathname: '/pass-light', params: { text: displayVerses(verse).map(({ text }) => text).join(' ') } } });
  });
});
