import { useCallback, useEffect, useMemo, useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { countMatches, searchBible, type BibleSearchResult, type BibleTranslation } from '@/lib/bible-db';
import { failEmptyReadWithoutDb } from '@/lib/bible-db-read';
import { BIBLE_BOOKS, BOOK_BY_ID, formatScriptureReference, referenceToRoute, resolveBookName, type BibleBookInfo, type ParsedReference } from '@/lib/bible-constants';
import { countIn, litRuns, type BookCount, type SearchOrder, type SearchPlace, type TextRun } from '@/lib/bible-search';
import { useBibleDb } from './useBibleDb';

const PAGE = 50;
const SHORTEST = 2;
const MOST_BOOKS = 5;
/** The Bible is on the phone, so being offline must not hold a search back. */
const KEPT = { networkMode: 'always', staleTime: 5 * 60 * 1000, gcTime: 10 * 60 * 1000 } as const;
const NO_COUNTS: BookCount[] = [];

export interface FoundVerse extends BibleSearchResult {
  /** "John 3:16" */
  reference: string;
  /** The verse, cut at the words that were looked for. */
  runs: TextRun[];
}

interface UseBibleSearchOptions {
  translation: BibleTranslation;
  /** What the search opens with. */
  opensWith?: string;
  /** Share readiness with a caller that manages the Bible download. */
  databaseReady?: boolean;
  /** How long typing has to rest, in milliseconds. */
  debounceMs?: number;
}

export interface BibleSearch {
  /** The Bible is on the phone. Without it nothing is looked for. */
  isReady: boolean;
  /** What is in the field. */
  query: string;
  setQuery: (query: string) => void;
  /** What the results are for: the field, once typing rests. */
  searched: string;
  results: FoundVerse[];
  /** The place in the Bible that the field names, such as "John 3". */
  reference: ParsedReference | null;
  /** Books whose name starts with what is in the field. */
  books: BibleBookInfo[];
  /** Verses with these words, book by book. Empty for a reference. */
  counts: BookCount[];
  /** Verses with these words in the chosen place. */
  total: number;
  place: SearchPlace;
  setPlace: (place: SearchPlace) => void;
  order: SearchOrder;
  setOrder: (order: SearchOrder) => void;
  readMore: () => void;
  isSearching: boolean;
  /** Nothing could be read. */
  isError: boolean;
  /** The verses so far are there, but the count or the next verses failed. */
  isIncomplete: boolean;
  /** Reads again what failed. */
  retry: () => void;
}

/** "Jo" is Joshua, Job, Joel, Jonah and John, and "Jn" is John. */
function booksNamed(typed: string): BibleBookInfo[] {
  const start = typed.trim().toLowerCase();
  if (!start) return [];
  const known = resolveBookName(start);
  return BIBLE_BOOKS.filter((book) => book.id === known || book.name.toLowerCase().startsWith(start)).slice(0, MOST_BOOKS);
}

function useRested(value: string, delayMs: number): string {
  const [rested, setRested] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setRested(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return rested;
}

/** Looks for words or a reference in the Bible on the phone, while someone types. */
export function useBibleSearch({ translation, opensWith = '', databaseReady, debounceMs = 300 }: UseBibleSearchOptions): BibleSearch {
  const { isReady: localReady } = useBibleDb();
  const [query, setQuery] = useState(opensWith);
  const searched = useRested(query.trim(), debounceMs);
  const isSettled = query.trim() === searched;
  const isReady = databaseReady ?? localReady;
  const enabled = isReady && searched.length >= SHORTEST;

  // A place belongs to the words and translation it was chosen for. Others start with the whole Bible.
  const looksFor = `${translation} ${searched}`;
  const [chosen, setChosen] = useState<{ looksFor: string; place: SearchPlace }>({ looksFor: '', place: 'all' });
  const place = chosen.looksFor === looksFor ? chosen.place : 'all';
  const [order, setOrder] = useState<SearchOrder>('best');
  const isReference = referenceToRoute(searched) !== null;

  const found = useInfiniteQuery({
    ...KEPT,
    queryKey: ['bible-search', searched, translation, place, order],
    queryFn: async ({ pageParam }) => {
      const verses = await searchBible(searched, translation, PAGE, { place, order, offset: pageParam });
      return pageParam === 0 ? failEmptyReadWithoutDb(verses) : verses;
    },
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (isReference || last.length < PAGE ? undefined : pages.length * PAGE),
    // Another place or order for the same words: the verses stay until the new ones are there.
    placeholderData: (before, query) => (query?.queryKey[1] === searched && query.queryKey[2] === translation ? before : undefined),
    enabled,
  });
  const counted = useQuery({
    ...KEPT,
    queryKey: ['bible-search-counts', searched, translation],
    queryFn: async () => failEmptyReadWithoutDb(await countMatches(searched, translation)),
    enabled: enabled && !isReference,
  });

  const results = useMemo<FoundVerse[]>(() => {
    if (!isSettled) return [];
    return (found.data?.pages ?? []).flat().map((verse) => ({
      ...verse,
      reference: formatScriptureReference(BOOK_BY_ID[verse.bookId]?.name ?? `Book ${verse.bookId}`, verse.chapter, verse.verse),
      runs: litRuns(verse.marked),
    }));
  }, [found.data, isSettled]);

  const counts = isSettled && !isReference ? counted.data ?? NO_COUNTS : NO_COUNTS;
  const reference = useMemo(() => referenceToRoute(query), [query]);
  const books = useMemo(() => booksNamed(query), [query]);
  const { fetchNextPage, hasNextPage, isFetchingNextPage } = found;

  return {
    isReady,
    query,
    setQuery,
    searched,
    results,
    reference,
    books,
    counts,
    total: countIn(counts, place),
    place,
    setPlace: useCallback((next: SearchPlace) => setChosen({ looksFor, place: next }), [looksFor]),
    order,
    setOrder,
    readMore: useCallback(() => {
      if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
    }, [fetchNextPage, hasNextPage, isFetchingNextPage]),
    isSearching: !isSettled || found.isLoading,
    isError: found.isError && results.length === 0,
    isIncomplete: results.length > 0 && (found.isError || counted.isError),
    retry: () => {
      if (found.isFetchNextPageError) void fetchNextPage();
      else if (found.isError) void found.refetch();
      if (counted.isError) void counted.refetch();
    },
  };
}
