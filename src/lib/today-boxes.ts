/**
 * What stands under the reading on Today: the boxes, their words and their
 * order. All of it comes from what the phone already knows, and the day picks
 * among it, so the page is another one each day, works offline and asks nobody.
 * Nothing here counts days, and nothing is ever late.
 */
import type { Href } from 'expo-router';
import { FEELINGS, displayVerses, type Passage } from '@/constants/feelings';
import { BOOK_BY_ID, citationBookName, readerHref, referenceToRoute } from '@/lib/bible-constants';
import type { Conversation } from '@/lib/companion-chat-store';
import { getConversationTitle } from '@/lib/companion-drawer-model';
import { plainWords } from '@/lib/plain-words';
import type { Prayer } from '@/lib/prayers';
import type { BibleReadingPosition, Devotional, DevotionalDay } from '@/lib/store';
import type { TodayPicture } from '@/lib/today-pictures';
import { drawRotation, pickFromBag, type CopyVariation } from '@/lib/variation-bag';
import { isStructuredWordStudy, normalizeWordStudy } from '@/lib/word-study';

/** Where a box leads. `act` is something Today has to do itself first. */
export type BoxWay =
  | { to: Href }
  | { act: 'resume' | 'remembered' | 'evening' | 'saved' | 'library' }
  | { chat: string }
  | { ask: { reference: string; text: string } }
  | { read: { title: string; body: string; reference: string } };

export interface TodayBox {
  id: string;
  picture: TodayPicture;
  title: string;
  line: string;
  way: BoxWay;
  /** How far along it is, from 0 to 1. Drawn as a thread of light, never as a number. */
  along?: number;
}

export interface TodayThing extends TodayBox {
  /** Its name in the list of everything. */
  name: string;
  /** What it is, for the box that invites a reader to try it. */
  about: string;
  /** The phone knows whether they have used it. Without this it can't tell. */
  used?: boolean;
  /** It belongs to this very day, so it is offered first. */
  isToday?: boolean;
}

export type TodayPart = 'tonight' | 'open' | 'try' | 'deeper' | 'doors' | 'need' | 'everything';
export type TodayHour = 'before' | 'after' | 'evening';

const DAY_MS = 86_400_000;
/** A thing left open longer ago than this is no longer where they left off. */
const LATELY = 30;
const OPEN_SHOWN = 4;
const DEEPER_SHOWN = 4;
/** The serif in a box holds about this many letters. */
const TITLE = 96;
/** And this many in one of a row, under a picture that still shows. */
const ROW_TITLE = 72;
/** A stop after one of these ends no sentence: B.C., St. Paul, cf. */
const SENTENCE = /^.+?(?:(?<!\b(?:[A-Z]|[Ee]\.g|[Ii]\.e|St|Mt|Dr|Mr|Mrs|ca?|cf|ch|vv?|vs))\.|[!?])[”’"')]*(?=\s|$)/;

const BEFORE: readonly (readonly TodayPart[])[] = [
  ['open', 'try', 'deeper', 'doors', 'need', 'everything'],
  ['try', 'open', 'doors', 'deeper', 'need', 'everything'],
  ['open', 'deeper', 'try', 'need', 'doors', 'everything'],
];

/** The page changes its order by the day, and by where the reader is in it. */
export function partsFor(hour: TodayHour, dayIndex: number): readonly TodayPart[] {
  if (hour === 'evening') return ['tonight', 'open', 'need', 'try', 'deeper', 'doors', 'everything'];
  if (hour === 'after') return ['deeper', 'try', 'open', 'doors', 'need', 'everything'];
  return BEFORE[((dayIndex % BEFORE.length) + BEFORE.length) % BEFORE.length];
}

/** The first sentence, where it fits a box whole. */
function opening(text: string): string | null {
  const plain = plainWords(text).replace(/\s+/g, ' ').trim();
  const [first] = plain.match(SENTENCE) ?? [plain];
  return first.length > 0 && first.length <= TITLE ? first : null;
}

const cut = (text: string, most = TITLE): string => {
  const plain = text.replace(/\s+/g, ' ').trim();
  if (plain.length <= most) return plain;
  const short = plain.slice(0, most - 1);
  return `${short.slice(0, Math.max(short.lastIndexOf(' '), most / 2)).trimEnd()}…`;
};

// ─── Where you left off ─────────────────────────────────────────

export interface OpenChat {
  id: string;
  title: string;
  at: number;
}

const wasUsed = ({ messages }: Conversation) => messages.some(({ role }) => role === 'user');

export const hasTalked = (chats: readonly Conversation[]): boolean => chats.some(wasUsed);

/** The talk they had last. It stays the same while an answer is being written, so the page needn't be drawn again. */
export function newestChat(chats: readonly Conversation[]): OpenChat | null {
  const [newest] = chats.filter((chat) => !chat.archived && wasUsed(chat)).sort((a, b) => b.lastMessageAt - a.lastMessageAt);
  return newest ? { id: newest.id, title: getConversationTitle(newest), at: newest.lastMessageAt } : null;
}

export interface LeftOpen {
  now: number;
  variation: CopyVariation;
  /** The reading or page of the journal that was being read or written. It comes first until its day is done. */
  resume?: { title: string; line: string; at?: string; journal: boolean; along?: number; isDone?: boolean } | null;
  bible: readonly BibleReadingPosition[];
  /** Empty while the journal is locked. */
  prayers: readonly Prayer[];
  chat: OpenChat | null;
  devotionals: readonly Devotional[];
  currentDevotionalId: string | null;
  remembered?: { quote: string; source: string } | null;
}

const isRecent = (at: number, now: number) => Number.isFinite(at) && now - at < LATELY * DAY_MS;

/** What was begun and is still open, the reading first and then the newest. */
export function leftOpen({ now, variation, resume, bible, prayers, chat, devotionals, currentDevotionalId, remembered }: LeftOpen): TodayBox[] {
  const found: (TodayBox & { at: number })[] = [];
  if (resume) {
    found.push({ id: 'resume', picture: resume.journal ? 'lines' : 'path', title: resume.title, line: resume.line, way: { act: 'resume' }, along: resume.along, at: resume.isDone ? 0 : Infinity });
  }
  const place = [...bible].sort((a, b) => Date.parse(b.lastReadAt) - Date.parse(a.lastReadAt))[0];
  if (place && isRecent(Date.parse(place.lastReadAt), now)) {
    const chapters = BOOK_BY_ID[place.bookId]?.chapterCount ?? 0;
    found.push({
      id: 'bible',
      picture: 'field',
      title: `${citationBookName(place.bookName)} ${place.chapter}${place.verse ? `, at verse ${place.verse}` : ''}`,
      line: 'Read on in your Bible',
      way: { to: readerHref(place) },
      along: chapters > 1 ? place.chapter / chapters : undefined,
      at: Date.parse(place.lastReadAt),
    });
  }
  // Another lamp each day, so none of them is forgotten.
  const waiting = prayers.filter(({ isAnswered }) => !isAnswered);
  if (waiting.length > 0) {
    const [prayer] = drawRotation(waiting, variation, 'today-lamp');
    found.push({ id: 'prayer', picture: 'lamps', title: cut(prayer.text, ROW_TITLE), line: 'Your lamp is still burning', way: { to: '/(tabs)/(today)/prayers' }, at: now - DAY_MS });
  }
  if (chat && isRecent(chat.at, now)) {
    found.push({ id: 'chat', picture: 'falls', title: chat.title, line: 'Pick up where you were talking', way: { chat: chat.id }, at: chat.at });
  }
  const paused = devotionals
    .filter(({ id, days, totalDays }) => id !== currentDevotionalId && days.some(({ isRead }) => isRead) && days.filter(({ isRead }) => isRead).length < totalDays && days.some(({ isRead }) => !isRead))
    .sort((a, b) => lastRead(b) - lastRead(a))[0];
  if (paused && isRecent(lastRead(paused), now)) {
    found.push({
      id: 'series',
      picture: 'hills',
      title: paused.title,
      line: 'Still open where you stopped',
      way: { to: { pathname: '/(tabs)/(today)/series-detail', params: { id: paused.id } } },
      along: paused.days.filter(({ isRead }) => isRead).length / paused.totalDays,
      at: lastRead(paused),
    });
  }
  if (remembered) {
    found.push({ id: 'remembered', picture: 'stars', title: cut(remembered.quote, ROW_TITLE), line: remembered.source ? `You kept this from ${remembered.source}` : 'You kept this', way: { act: 'remembered' }, at: 0 });
  }
  return found.sort((a, b) => b.at - a.at).slice(0, OPEN_SHOWN).map(({ at: _at, ...box }) => box);
}

const lastRead = ({ days }: Devotional) => Math.max(0, ...days.map(({ readAt }) => Date.parse(readAt ?? '') || 0));

// ─── Go deeper ──────────────────────────────────────────────────

/** Ways further into a reading they have done, made of what came with it. */
export function waysDeeper(day: DevotionalDay | null | undefined, devotionalId: string | undefined, variation: CopyVariation): TodayBox[] {
  if (!day || !devotionalId || !day.isRead) return [];
  const reference = day.scriptureReference;
  const page = { devotionalId, dayNumber: String(day.dayNumber) };
  const boxes: TodayBox[] = [];
  if (day.contextNote?.trim()) {
    boxes.push({ id: 'context', picture: 'bethlehem', title: opening(day.contextNote) ?? 'See it the way they saw it', line: 'Life back then', way: { read: { title: 'Life back then', body: day.contextNote.trim(), reference } } });
  }
  const word = normalizeWordStudy(day.wordStudy);
  if (word) {
    const named = isStructuredWordStudy(word);
    const body = named ? word.meaning : word;
    boxes.push({ id: 'word', picture: 'seed', title: named ? cut(`“${word.term}” is ${word.original}`) : opening(word) ?? 'One word can open the whole passage', line: 'A word', way: { read: { title: named ? `${word.term}, ${word.original}` : 'A word', body, reference } } });
  }
  const crossings = (day.crossReferences ?? []).filter((one) => referenceToRoute(one.reference));
  if (crossings.length > 0) {
    const [crossing] = drawRotation(crossings, variation, 'today-crossing');
    const route = referenceToRoute(crossing.reference);
    if (route) {
      boxes.push({
        id: 'crossing',
        picture: 'river',
        title: opening(crossing.text ?? '') ?? crossing.reference,
        line: opening(crossing.text ?? '') ? crossing.reference : 'The same thread, somewhere else',
        way: { to: readerHref(route) },
      });
    }
  }
  // The journal knows a question by its place among all of them.
  const questions = (day.reflectionQuestions ?? []).map((question, at) => ({ question, at })).filter(({ question }) => question.trim());
  if (questions.length > 0) {
    const [{ question, at }] = drawRotation(questions, variation, 'today-question');
    boxes.push({ id: 'question', picture: 'lines', title: cut(question, 140), line: 'Write about it', way: { to: { pathname: '/(tabs)/(today)/journal', params: { ...page, focusQuestion: String(at) } } } });
  }
  const more: TodayBox[] = [
    { id: 'stay', picture: 'lilies', title: 'Read it once more, very slowly', line: `Stay with ${reference}`, way: { to: { pathname: '/stay', params: { ...page, focus: 'passage' } } } },
    { id: 'ask', picture: 'aurora', title: 'What would you ask about it?', line: 'Talk it through', way: { ask: { reference, text: day.scriptureText } } },
  ];
  return [...boxes, ...more].slice(0, DEEPER_SHOWN);
}

// ─── Everything, and one thing to try ───────────────────────────

export interface ThingsKnown {
  hasRead: boolean;
  /** The day that was read last, for staying with its passage. */
  lastRead?: { devotionalId: string; dayNumber: number; reference: string } | null;
  usedBible: boolean;
  usedChat: boolean;
  usedJournal: boolean;
  usedPrayers: boolean;
  usedSaved: boolean;
  /** Today in the church's year, or null for whoever has nothing of it on Today. */
  year: string | null;
  /** Today is a feast of it. */
  isFeast: boolean;
  hasEvening: boolean;
  canGift: boolean;
  /** A verse to hand to somebody. */
  verse: Passage;
}

/** Every place on the page, with the words that invite someone in. */
export function thingsToDo(known: ThingsKnown): TodayThing[] {
  const light = passLight(known.verse);
  const things: (TodayThing | false | null | undefined)[] = [
    { id: 'prayers', picture: 'lamps', name: 'Your prayers', title: 'Light a lamp for someone', line: 'Light a lamp for someone', about: 'Every prayer is a lamp in a wall. When one is answered, it becomes a window onto a morning.', way: { to: '/(tabs)/(today)/prayers' }, used: known.usedPrayers },
    { id: 'chat', picture: 'aurora', name: 'Talk it through', title: 'Ask the thing you never ask', line: 'Ask anything, in any words', about: 'Talk with the companion about what you read, or what happened today. It answers with the Bible open.', way: { to: '/(tabs)/(ask)' }, used: known.usedChat },
    { id: 'journal', picture: 'lines', name: 'Your journal', title: 'Write one line. That is plenty', line: 'One line is plenty', about: 'A quiet page that is yours. Write a little about today, and it is kept beside your readings.', way: { to: '/(tabs)/(journal)' }, used: known.usedJournal },
    { id: 'feeling', picture: 'lake', name: 'How are you?', title: 'Find a verse for how you are', line: 'A verse for how you are', about: 'Pick a word for how today feels, and read a few lines that answer it.', way: { to: '/feelings' } },
    { id: 'bible', picture: 'morning', name: 'The Bible', title: 'Open the Bible anywhere', line: 'Open it anywhere', about: 'Hold the button with your place on it, and slide to any book, chapter and verse.', way: { to: '/(tabs)/(bible)' }, used: known.usedBible },
    { id: 'search', picture: 'seed', name: 'Search the Bible', title: 'Find the verse you half remember', line: 'Find what you half remember', about: 'Type the few words you still know, and see where they stand.', way: { to: '/(tabs)/(bible)/search' } },
    light !== null && { id: 'pass', picture: 'pass', name: 'Pass the light', title: 'Send one verse to one person', line: 'Send someone a verse', about: 'Lift a verse into a light and send it. They touch the light, and the verse opens for them.', way: { to: light } },
    { id: 'doors', picture: 'tomb', name: 'The doors', title: 'See which doors are open to you', line: 'Find your next series', about: 'Behind each door is a series picked for you. Turn the tower, and walk through one.', way: { to: '/doors' } },
    { id: 'life', picture: 'river', name: 'What’s new with you', title: 'Tell Unfold what is happening', line: 'So your readings fit your life', about: 'Say or write what is going on, and the readings that come next can speak to it.', way: { to: '/life-update' } },
    known.hasEvening && { id: 'evening', picture: 'moon', name: 'The evening', title: 'Hand five things over before sleep', line: 'Hand the day over', about: 'Lift five small lights out of your day. Each one becomes a star, and the sky slowly turns.', way: { act: 'evening' } },
    known.lastRead && { id: 'stay', picture: 'lilies', name: 'Stay with a passage', title: 'Read a few lines very slowly', line: known.lastRead.reference, about: `Stay with ${known.lastRead.reference} a little longer, one line at a time.`, way: { to: { pathname: '/stay', params: { devotionalId: known.lastRead.devotionalId, dayNumber: String(known.lastRead.dayNumber), focus: 'passage' } } } },
    known.hasRead && { id: 'sky', picture: 'figure', name: 'Your sky', title: 'See what your readings have drawn', line: 'What your readings have drawn', about: 'Every day you read is a star, and every series you finish becomes a picture in your own sky.', way: { to: '/(tabs)/(today)/your-sky' } },
    known.year !== null && { id: 'year', picture: 'year', name: 'The year', title: known.isFeast ? known.year : 'See the whole year as one circle', line: known.year, about: 'The church’s year, turning from Advent to Advent, with today at the top.', way: { to: '/year' }, isToday: known.isFeast },
    { id: 'library', picture: 'tree', name: 'Your library', title: 'Go back to a reading you loved', line: 'Every series, still open', about: 'All your readings are here, ready to be opened again or kept as a book.', way: { act: 'library' } },
    { id: 'saved', picture: 'stars', name: 'Saved', title: 'Keep the lines that stay with you', line: 'The lines you kept', about: 'Hold a line in a reading or in the Bible to keep it. Everything you keep waits here.', way: { act: 'saved' }, used: known.usedSaved },
    known.hasRead && { id: 'story', picture: 'wings', name: 'Your story', title: 'Look back at the road so far', line: 'Look back at the road so far', about: 'A quiet look at what you have read and what you wrote along the way.', way: { to: '/unfolded' } },
    known.canGift && { id: 'gift', picture: 'cup', name: 'Give Unfold', title: 'Give someone Unfold', line: 'A gift for someone', about: 'Give someone a whole year of Unfold. They open it with a code.', way: { to: '/(tabs)/(you)/gifts' } },
    { id: 'how', picture: 'spring', name: 'How Unfold works', title: 'See how it all fits together', line: 'How it all fits together', about: 'A short look at how your readings are made, and what else is here.', way: { to: '/how-it-works' } },
  ];
  return things.filter((thing): thing is TodayThing => Boolean(thing));
}

/** Not a reason to stop somebody at the top of a page. They stay in the list. */
const ONLY_LISTED: ReadonlySet<string> = new Set(['gift', 'how', 'bible', 'saved', 'library']);

/** What the big box offers today, in the order it offers them: what the phone knows is new to them comes first. */
export function thingsToTry(things: readonly TodayThing[], hour: TodayHour, variation: CopyVariation): TodayThing[] {
  const fit = things.filter(({ id, used }) => (used === false && id !== 'saved') || (!ONLY_LISTED.has(id) && !(id === 'evening' && hour === 'evening')));
  if (fit.length === 0) return [];
  const turned = drawRotation(fit, variation, 'today-try');
  const rank = ({ isToday, used }: TodayThing) => (isToday ? 0 : used === false ? 1 : 2);
  return turned.sort((a, b) => rank(a) - rank(b));
}

/** The list of everything begins somewhere else each day. The year stands first for whoever keeps it, since it says what day this is. */
export const everything = (things: readonly TodayThing[], variation: CopyVariation): TodayThing[] => (
  drawRotation(things, variation, 'today-everything').sort((a, b) => Number(b.id === 'year') - Number(a.id === 'year'))
);

// ─── What do you need today? ────────────────────────────────────

/** What someone may need, and the feeling whose passages answer it. */
export const NEEDS = [
  { word: 'Rest', feeling: 'weary' },
  { word: 'Courage', feeling: 'afraid' },
  { word: 'Company', feeling: 'alone' },
  { word: 'Peace', feeling: 'anxious' },
  { word: 'Comfort', feeling: 'grieving' },
  { word: 'To give thanks', feeling: 'grateful' },
  { word: 'Direction', feeling: 'uncertain' },
  { word: 'Forgiveness', feeling: 'ashamed' },
  { word: 'Patience', feeling: 'angry' },
  { word: 'Stillness', feeling: 'restless' },
] as const;
const NEEDS_SHOWN = 6;

export const needsFor = (variation: CopyVariation) => drawRotation(NEEDS, variation, 'today-needs').slice(0, NEEDS_SHOWN);

// ─── A verse ────────────────────────────────────────────────────

const PASSAGES: readonly Passage[] = FEELINGS.flatMap(({ passages }) => passages);

/** The verse the page ends on. All of them come round before one is back. */
export const verseFor = ({ seed, dayIndex }: CopyVariation): Passage => pickFromBag(PASSAGES, `${seed}|today-verse`, dayIndex) ?? PASSAGES[0];

/** The way to hand a passage to somebody. */
function passLight(passage: Passage): Href | null {
  const route = referenceToRoute(passage.reference);
  if (!route) return null;
  const verses = displayVerses(passage);
  return {
    pathname: '/pass-light',
    params: { bookId: String(route.bookId), chapter: String(route.chapter), verses: verses.map(({ number }) => number).join(), text: verses.map(({ text }) => text).join(' '), translation: 'BSB' },
  };
}

/** Which picture stands behind the evening and behind the last verse. */
export const footPicture = (hour: TodayHour, dayIndex: number): TodayPicture => {
  const pictures: readonly TodayPicture[] = hour === 'evening' ? ['moon', 'stars', 'snow'] : ['morning', 'dunes', 'steps', 'bow', 'reeds'];
  return pictures[((dayIndex % pictures.length) + pictures.length) % pictures.length];
};
