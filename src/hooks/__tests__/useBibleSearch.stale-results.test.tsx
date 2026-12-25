import React from 'react';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mockSearchBible = jest.fn();
const mockCountMatches = jest.fn(async (..._args: unknown[]) => [{ bookId: 19, count: 60 }, { bookId: 43, count: 40 }]);

let mockStatus = 'ready';

jest.mock('@/lib/bible-db', () => ({
  searchBible: (...args: unknown[]) => mockSearchBible(...args),
  countMatches: (...args: unknown[]) => mockCountMatches(...args),
  getBibleDbStatus: () => ({ status: mockStatus }),
}));
jest.mock('@/hooks/useBibleDb', () => ({ useBibleDb: () => ({ isReady: true }) }));
jest.mock('@/lib/logger', () => ({ logger: { log: jest.fn() } }));

import { useBibleSearch } from '../useBibleSearch';

const renderer = jest.requireActual('react-test-renderer');
const { act } = renderer;

let latest: ReturnType<typeof useBibleSearch>;

function Probe({ ready, translation = 'BSB', opensWith }: { ready?: boolean; translation?: 'BSB' | 'KJV'; opensWith?: string }) {
  latest = useBibleSearch({ translation, opensWith, debounceMs: 10, databaseReady: ready });
  return null;
}

it('clears settled results as soon as the query changes', async () => {
  jest.useFakeTimers();
  mockSearchBible.mockResolvedValueOnce([{
    id: 1,
    bookId: 43,
    chapter: 3,
    verse: 16,
    text: 'For God so loved the world.',
    translation: 'BSB',
    marked: 'For God so loved the world.',
  }]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let tree: { unmount: () => void };

  act(() => {
    tree = renderer.create(<QueryClientProvider client={client}><Probe /></QueryClientProvider>);
  });
  act(() => latest.setQuery('love'));
  await act(async () => { await jest.runAllTimersAsync(); });
  await act(async () => { await jest.runAllTimersAsync(); });
  expect(latest.results).toHaveLength(1);

  act(() => latest.setQuery('hope'));
  expect(latest.results).toEqual([]);
  expect(latest.isSearching).toBe(true);

  act(() => tree.unmount());
  client.clear();
  jest.useRealTimers();
});

it('searches again after a download when the first search found no database', async () => {
  jest.useFakeTimers();
  mockSearchBible.mockReset();
  mockSearchBible.mockResolvedValueOnce([]);
  mockCountMatches.mockResolvedValueOnce([]);
  mockStatus = 'not_downloaded';
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let tree: { update: (node: React.ReactNode) => void; unmount: () => void };
  act(() => {
    tree = renderer.create(<QueryClientProvider client={client}><Probe ready /></QueryClientProvider>);
  });
  act(() => latest.setQuery('love'));
  await act(async () => { await jest.advanceTimersByTimeAsync(50); });
  await act(async () => { await jest.advanceTimersByTimeAsync(50); });
  expect(mockSearchBible).toHaveBeenCalledTimes(1);

  // The screen drops out of ready, the reader downloads, and it comes back.
  act(() => tree.update(<QueryClientProvider client={client}><Probe ready={false} /></QueryClientProvider>));
  mockStatus = 'ready';
  mockSearchBible.mockResolvedValueOnce([{
    id: 1,
    bookId: 43,
    chapter: 3,
    verse: 16,
    text: 'For God so loved the world.',
    translation: 'BSB',
    marked: 'For God so loved the world.',
  }]);
  act(() => tree.update(<QueryClientProvider client={client}><Probe ready /></QueryClientProvider>));
  await act(async () => { await jest.advanceTimersByTimeAsync(50); });
  await act(async () => { await jest.advanceTimersByTimeAsync(50); });
  expect(latest.results).toHaveLength(1);
  expect(latest.total).toBe(100);

  act(() => tree.unmount());
  client.clear();
  jest.useRealTimers();
});

it('starts searching when the caller finishes downloading without remounting', async () => {
  jest.useFakeTimers();
  mockSearchBible.mockReset();
  mockSearchBible.mockResolvedValue([]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let tree: { update: (node: React.ReactNode) => void; unmount: () => void };
  act(() => {
    tree = renderer.create(<QueryClientProvider client={client}><Probe ready={false} /></QueryClientProvider>);
  });
  act(() => latest.setQuery('micah 6:8'));
  await act(async () => { await jest.runAllTimersAsync(); });
  expect(mockSearchBible).not.toHaveBeenCalled();
  act(() => tree.update(<QueryClientProvider client={client}><Probe ready /></QueryClientProvider>));
  await act(async () => { await jest.runAllTimersAsync(); });
  expect(mockSearchBible).toHaveBeenCalledWith('micah 6:8', 'BSB', 50, { place: 'all', order: 'best', offset: 0 });
  act(() => tree.unmount());
  client.clear();
  jest.useRealTimers();
});

const verses = (from: number, count: number, bookId = 19) => Array.from({ length: count }, (_, index) => ({
  id: from + index, bookId, chapter: 1, verse: 1 + index, text: 'love', translation: 'BSB', marked: '\u0002love\u0003',
}));

afterEach(() => onlineManager.setOnline(true));

async function opened(words: string, opensWith?: string) {
  jest.useFakeTimers();
  mockSearchBible.mockReset().mockResolvedValue([]);
  mockCountMatches.mockClear();
  mockStatus = 'ready';
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let tree!: { update: (node: React.ReactNode) => void; unmount: () => void };
  const page = (translation?: 'KJV') => <QueryClientProvider client={client}><Probe translation={translation} opensWith={opensWith} /></QueryClientProvider>;
  act(() => { tree = renderer.create(page()); });
  const settle = () => act(async () => { await jest.advanceTimersByTimeAsync(60); });
  const type = async (typed: string) => { act(() => latest.setQuery(typed)); await settle(); await settle(); };
  if (opensWith === undefined) await type(words);
  const readKjv = async () => { act(() => tree.update(page('KJV'))); await settle(); };
  return { settle, type, readKjv, close: () => { act(() => tree.unmount()); client.clear(); jest.useRealTimers(); } };
}

it('counts every match, reads on past the first fifty and stops at the end', async () => {
  const page = await opened('');
  mockSearchBible.mockResolvedValueOnce(verses(1, 50)).mockResolvedValueOnce(verses(51, 50)).mockResolvedValueOnce([]);
  await page.type('love');
  expect(latest.total).toBe(100);
  expect(latest.results).toHaveLength(50);
  expect(latest.results[0].runs).toEqual([{ text: 'love', isLit: true }]);
  act(() => latest.readMore());
  await page.settle();
  expect(mockSearchBible).toHaveBeenLastCalledWith('love', 'BSB', 50, { place: 'all', order: 'best', offset: 50 });
  expect(latest.results).toHaveLength(100);
  act(() => latest.readMore());
  await page.settle();
  act(() => latest.readMore());
  await page.settle();
  expect(mockSearchBible).toHaveBeenCalledTimes(3);
  page.close();
});

it('keeps the verses while another place loads, and gives up the place with the words', async () => {
  const page = await opened('');
  mockSearchBible.mockResolvedValueOnce(verses(1, 50));
  await page.type('love');
  let answer!: (rows: unknown[]) => void;
  mockSearchBible.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
  act(() => latest.setPlace('new'));
  await page.settle();
  expect(latest.total).toBe(40);
  expect(latest.results).toHaveLength(50);
  await act(async () => { answer(verses(200, 40, 43)); });
  await page.settle();
  expect(latest.results).toHaveLength(40);

  mockSearchBible.mockResolvedValueOnce([]);
  await page.type('hope');
  expect(latest.place).toBe('all');
  expect(latest.results).toEqual([]);
  page.close();
});

it('names the place or the books that are meant while they are typed', async () => {
  const page = await opened('');
  mockSearchBible.mockResolvedValue([]);
  await page.type('jo');
  expect(latest.books.map((book) => book.name)).toEqual(['Joshua', 'Job', 'Joel', 'Jonah', 'John']);
  await page.type('jn');
  expect(latest.books.map((book) => book.name)).toEqual(['John']);
  mockCountMatches.mockClear();
  await page.type('john 3:16');
  expect(latest.reference).toEqual({ bookId: 43, chapter: 3, verse: 16 });
  expect(mockCountMatches).not.toHaveBeenCalled();
  expect(latest.counts).toEqual([]);
  page.close();
});

it('opens with the words it was given, also offline', async () => {
  onlineManager.setOnline(false);
  const page = await opened('', 'grace');
  await page.settle();
  expect(latest.query).toBe('grace');
  expect(mockSearchBible).toHaveBeenCalledWith('grace', 'BSB', 50, { place: 'all', order: 'best', offset: 0 });
  expect(latest.total).toBe(100);
  page.close();
});

it('gives up a chosen place with the translation it was chosen in', async () => {
  const page = await opened('');
  mockSearchBible.mockResolvedValue(verses(1, 2));
  await page.type('fowl');
  act(() => latest.setPlace(1));
  await page.settle();
  expect(latest.place).toBe(1);
  await page.readKjv();
  expect(latest.place).toBe('all');
  page.close();
});

it('tries the verses and the count again after both failed', async () => {
  const page = await opened('');
  mockSearchBible.mockRejectedValueOnce(new Error('disk'));
  mockCountMatches.mockRejectedValueOnce(new Error('disk'));
  await page.type('love');
  expect(latest.isError).toBe(true);
  expect(latest.isIncomplete).toBe(false);
  mockSearchBible.mockResolvedValueOnce(verses(1, 50));
  act(() => latest.retry());
  await page.settle();
  expect(latest.results).toHaveLength(50);
  expect(latest.total).toBe(100);
  expect(latest.isError).toBe(false);
  page.close();
});

it('says when the count or the next verses are missing, and reads only those again', async () => {
  const page = await opened('');
  mockSearchBible.mockResolvedValueOnce(verses(1, 50));
  mockCountMatches.mockRejectedValueOnce(new Error('disk'));
  await page.type('love');
  expect(latest.isIncomplete).toBe(true);
  act(() => latest.retry());
  await page.settle();
  expect(latest.isIncomplete).toBe(false);
  expect(latest.total).toBe(100);
  expect(mockSearchBible).toHaveBeenCalledTimes(1);

  mockSearchBible.mockRejectedValueOnce(new Error('disk'));
  act(() => latest.readMore());
  await page.settle();
  expect(latest.results).toHaveLength(50);
  expect(latest.isIncomplete).toBe(true);
  mockSearchBible.mockResolvedValueOnce(verses(51, 10));
  act(() => latest.retry());
  await page.settle();
  expect(mockSearchBible).toHaveBeenLastCalledWith('love', 'BSB', 50, { place: 'all', order: 'best', offset: 50 });
  expect(latest.results).toHaveLength(60);
  expect(latest.isIncomplete).toBe(false);
  page.close();
});

it('takes a loosely typed reference for a place, and counts no words for it', async () => {
  jest.useFakeTimers();
  mockSearchBible.mockReset();
  mockSearchBible.mockResolvedValue([]);
  mockCountMatches.mockClear();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let tree: { unmount: () => void };
  act(() => {
    tree = renderer.create(<QueryClientProvider client={client}><Probe ready /></QueryClientProvider>);
  });
  act(() => latest.setQuery('John 3 16'));
  await act(async () => { await jest.runAllTimersAsync(); });
  expect(latest.reference).toEqual({ bookId: 43, chapter: 3, verse: 16 });
  expect(mockSearchBible).toHaveBeenCalled();
  expect(mockCountMatches).not.toHaveBeenCalled();

  act(() => tree.unmount());
  client.clear();
  jest.useRealTimers();
});
