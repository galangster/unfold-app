import { BIBLE_VERSE_LAYOUT } from '@/constants/bible-verse-layout';
import { BIBLE_BOOKS, spanOf, verseRuns } from '@/lib/bible-constants';

/** Where a shared verse opens for someone without the app. With it, the phone opens the link here (`associatedDomains`). */
const PAGE = 'https://unfoldapp.co/v';
/** More than this is a passage to read, not a verse to hand to someone. */
export const MOST_VERSES = 8;
/** And more words than this don't fit above the light. */
const MOST_WORDS = 80;
/** Set when the reader leaves their name out. */
export const UNNAMED_KEY = 'unfold.pass-light.unnamed.v1';
/** A name that comes in a link was written by anyone, so it stays short. */
const LONGEST_NAME = 24;

export interface PassedVerses {
  bookId: number;
  chapter: number;
  verses: readonly number[];
  /** The sender's first name, when they left it in. */
  from?: string;
}

/** Whether these verses can go out as a light. A longer passage goes out as a picture. */
export const canPass = (verses: ReadonlySet<number>, text: string) => verses.size <= MOST_VERSES && text.split(/\s+/).length <= MOST_WORDS;

const slugOf = (name: string) => name.toLowerCase().replace(/ /g, '-');
const BOOKS = new Map(BIBLE_BOOKS.map((book) => [slugOf(book.name), book]));

function readVerses(written: string): number[] | null {
  const verses = new Set<number>();
  for (const run of written.split(',')) {
    const [, first, last = first] = /^(\d{1,3})(?:-(\d{1,3}))?$/.exec(run) ?? [];
    const from = Number(first);
    const to = Number(last);
    if (!(from >= 1 && to >= from && to - from < MOST_VERSES)) return null;
    for (let verse = from; verse <= to; verse += 1) verses.add(verse);
  }
  return verses.size > MOST_VERSES ? null : verseRuns(verses).flat();
}

/** The first word of a name, without anything that is not part of one. */
export function firstName(name: string | null | undefined): string {
  const first = (name ?? '').trim().split(/\s+/)[0] ?? '';
  return Array.from(first.replace(/[^\p{L}\p{M}'’.-]/gu, '')).slice(0, LONGEST_NAME).join('');
}

/**
 * The link that carries a verse to someone. The verse and the name stand after
 * the `#`, which a browser keeps to itself. The page asks the website for the
 * text of the whole book, so the book is all it learns.
 */
export function lightLink({ bookId, chapter, verses, from }: PassedVerses): string {
  const book = BIBLE_BOOKS[bookId - 1];
  const name = firstName(from);
  return `${PAGE}#${slugOf(book.name)}-${chapter}.${verseRuns(verses).map(spanOf).join()}${name ? `&from=${encodeURIComponent(name)}` : ''}`;
}

/** Undoes the `%2C` a messenger may put in a link. What can't be read is left out. */
function decoded(written: string): string {
  try {
    return decodeURIComponent(written);
  } catch {
    return '';
  }
}

/** Reads such a link, or null when it is anything else. Whatever other apps add to it on the way is passed over. */
export function readLightLink(url: string): PassedVerses | null {
  const [, place = '', more = ''] = /^https:\/\/unfoldapp\.co\/v\/?(?:\?[^#]*)?#([^&]+)(.*)$/.exec(url) ?? [];
  const [, slug, chapterText, versesText] = /^([a-z0-9-]+)-(\d{1,3})\.([\d,-]+)$/.exec(decoded(place)) ?? [];
  const book = BOOKS.get(slug ?? '');
  const chapter = Number(chapterText);
  const verses = versesText ? readVerses(versesText) : null;
  if (!book || !verses || chapter < 1 || chapter > book.chapterCount) return null;
  if (verses[verses.length - 1] > BIBLE_VERSE_LAYOUT.BSB.lastVerses[book.id - 1][chapter - 1]) return null;
  const name = firstName(decoded(/&from=([^&]*)/.exec(more)?.[1] ?? ''));
  return { bookId: book.id, chapter, verses, ...(name ? { from: name } : {}) };
}
