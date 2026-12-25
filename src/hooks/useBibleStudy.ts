import { useMemo } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { getVersesAt, type BibleTranslation } from '@/lib/bible-db';
import { failEmptyReadWithoutDb } from '@/lib/bible-db-read';
import { verseId, versePieces, versePlace, type PassageSpan, type VerseId, type VersePiece } from '@/lib/bible-study';
import { mendedText } from '@/lib/bible-text-repairs';
import { getOriginalWord, getVerseStudy, getWordMeanings, getWordSpans } from '@/lib/bible-study-db';

/** The data is part of the app: what was read once stays right, and reading it needs no connection. */
const KEPT = { staleTime: Infinity, gcTime: 10 * 60 * 1000, networkMode: 'always' } as const;
/** A linked passage shows this many verses at most. The rest is a tap away. */
const MOST_VERSES = 4;
const VERSES_AT_ONCE = 30;
/** "The", and the Hebrew mark before an object. They say nothing about the verse. */
const SAYS_NOTHING = new Set(['G3588', 'H853']);

/** Linked passages and translators' notes for these verses. */
export function useVerseStudy(ids: readonly VerseId[]) {
  return useQuery({ queryKey: ['bible-study', 'verses', ids], queryFn: () => getVerseStudy(ids), enabled: ids.length > 0, ...KEPT });
}

export const passageKey = ({ start, end }: PassageSpan) => `${start}-${end}`;

/** The words of each passage, by its `passageKey`. */
export function usePassageWords(passages: readonly PassageSpan[], translation: BibleTranslation) {
  return useQuery({
    queryKey: ['bible-study', 'passages', translation, passages.map(passageKey)],
    queryFn: async () => {
      const versesOf = ({ start, end }: PassageSpan) => {
        const count = Math.min(MOST_VERSES, end - start + 1);
        return Array.from({ length: count }, (_, index) => start + index);
      };
      const ids = [...new Set(passages.flatMap(versesOf))];
      const verses = failEmptyReadWithoutDb(await getVersesAt(ids.map(versePlace), translation));
      const textOf = new Map(verses.map((verse) => [verseId(verse), verse.text]));
      return new Map(passages.map((passage) => [passageKey(passage), versesOf(passage).flatMap((id) => textOf.get(id) ?? []).join(' ').replace(/\s+/g, ' ')]));
    },
    enabled: passages.length > 0,
    ...KEPT,
  });
}

export interface VerseWithWords {
  id: VerseId;
  pieces: VersePiece[];
}

async function readVerses(ids: readonly VerseId[], isWanted: (strong: string) => boolean): Promise<VerseWithWords[]> {
  const [verses, spans] = await Promise.all([getVersesAt(ids.map(versePlace), 'BSB'), getWordSpans(ids)]);
  return failEmptyReadWithoutDb(verses).map((verse) => {
    const id = verseId(verse);
    return { id, pieces: versePieces(mendedText(verse), (spans.get(id) ?? []).filter((span) => isWanted(span.strong))) };
  });
}

/** These verses in the Berean Standard Bible, with the Hebrew or Greek word behind each word. */
export function useStudyWords(ids: readonly VerseId[]) {
  return useQuery({
    queryKey: ['bible-study', 'words', ids],
    queryFn: async () => {
      const verses = await readVerses(ids, (strong) => !SAYS_NOTHING.has(strong));
      const strongs = [...new Set(verses.flatMap((verse) => verse.pieces.flatMap((piece) => piece.span?.strong ?? [])))];
      return { verses, meanings: await getWordMeanings(strongs) };
    },
    enabled: ids.length > 0,
    ...KEPT,
  });
}

/** One Hebrew or Greek word, and the verses that have it, a page at a time. */
export function useOriginalWord(strong: string) {
  const { data: word, isError, refetch } = useQuery({ queryKey: ['bible-study', 'word', strong], queryFn: () => getOriginalWord(strong), ...KEPT });
  const pages = useInfiniteQuery({
    queryKey: ['bible-study', 'word-verses', strong],
    queryFn: ({ pageParam }) => readVerses(word?.verses.slice(pageParam, pageParam + VERSES_AT_ONCE) ?? [], (other) => other === strong),
    initialPageParam: 0,
    getNextPageParam: (_last, _all, from) => (word && from + VERSES_AT_ONCE < word.verses.length ? from + VERSES_AT_ONCE : undefined),
    enabled: Boolean(word),
    ...KEPT,
  });
  const verses = useMemo(() => pages.data?.pages.flat() ?? [], [pages.data]);
  return {
    word,
    isError: isError || word === null || pages.isLoadingError,
    verses,
    readMore: () => { if (pages.hasNextPage && !pages.isFetchingNextPage) void pages.fetchNextPage(); },
    /** The first verses are here, the next ones didn't come. */
    isCut: pages.isFetchNextPageError,
    retry: () => { void (word ? pages.refetch() : refetch()); },
  };
}
