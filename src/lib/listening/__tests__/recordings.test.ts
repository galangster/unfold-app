const mockFiles = new Map<string, { text: string; at: number }>();
let mockAt = 0;
let mockSound = 'SOUND';
const mockDownload = jest.fn(async (_url: string, file: { uri: string }, _options: unknown) => { mockFiles.set(file.uri, { text: mockSound, at: ++mockAt }); return file; });
jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) { this.uri = parts.map((one) => (typeof one === 'string' ? one : one.uri)).join('/'); }
    get name() { return this.uri.split('/').at(-1)!; }
    get exists() { return mockFiles.has(this.uri); }
    get size() { return mockFiles.get(this.uri)?.text.length ?? 0; }
    get modificationTime() { return mockFiles.get(this.uri)?.at ?? null; }
    textSync() { return mockFiles.get(this.uri)!.text; }
    write(text: string) { mockFiles.set(this.uri, { text, at: ++mockAt }); }
    delete() { mockFiles.delete(this.uri); }
    static downloadFileAsync = (url: string, file: { uri: string }, options: unknown) => mockDownload(url, file, options);
  }
  class Directory extends File {
    get exists() { return true; }
    create() {}
    list() { return [...mockFiles.keys()].map((uri) => new File(uri)); }
    delete() { mockFiles.clear(); }
  }
  return { File, Directory, Paths: { cache: { uri: 'cache:' } } };
});
jest.mock('../source', () => ({ isSameDay: (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other) }));
jest.mock('@/lib/api-config', () => ({ PRIMARY_BACKEND_URL: 'https://example.test', getAuthHeaders: async () => ({ 'X-Device-ID': 'test' }) }));
const mockFetch = jest.fn();
jest.mock('@/lib/device-credential', () => ({ authenticatedFetch: (...args: unknown[]) => mockFetch(...args) }));
const mockOwn = jest.fn(async (): Promise<unknown> => null);
jest.mock('@/lib/bible-api', () => ({ fetchVerseLocal: () => mockOwn(), fetchVerse: async () => null }));

import type { DevotionalDay } from '@/lib/store';
import { forgetRecordings, heardNow, keptRecording, nameOf, recordingOf, useMaking, type WhatToHear } from '../recordings';

const day = { dayNumber: 2, title: 'One', scriptureReference: 'Psalm 23:1', scriptureText: 'The Lord is my shepherd.', bodyText: 'Rest.', quotableLine: '', isRead: false } as DevotionalDay;
const what: WhatToHear = { heard: { devotionalId: 'series', dayNumber: 2 }, day, voice: 'heart', translation: 'BSB' };
const narration = { seconds: 4, loudness: '00', parts: [] };
const says = (status: number, body: unknown = {}) => mockFetch.mockImplementationOnce(async () => ({ status, json: async () => body }));
const made = () => says(200, { id: 'abc', bytes: 5, narration });
const why = (making: Promise<unknown>) => making.then(() => 'made', (error: { why: string }) => error.why);

beforeEach(() => { jest.useFakeTimers(); jest.clearAllMocks(); mockFetch.mockReset(); mockSound = 'SOUND'; forgetRecordings(); });
afterEach(() => jest.useRealTimers());

it('asks until the reading is made, tells how far it is, and keeps it', async () => {
  says(202, { share: 0.4 });
  made();
  const making = recordingOf(what);
  expect(recordingOf(what)).toBe(making);
  await jest.advanceTimersByTimeAsync(10);
  expect(useMaking.getState()[nameOf(what)]).toBe(0.4);
  await jest.advanceTimersByTimeAsync(2000);
  const recording = await making;
  expect(recording).toMatchObject({ id: nameOf(what), title: 'One', voice: 'heart', day: what.heard, narration });
  expect(JSON.parse(mockFetch.mock.calls[0][1].body)).toEqual({
    voice: 'heart',
    parts: [{ kind: 'title', sentences: ['One'] }, { kind: 'reference', sentences: ['Psalm 23:1'] }, { kind: 'verse', sentences: ['The Lord is my shepherd.'] }, { kind: 'paragraph', sentences: ['Rest.'] }],
  });
  expect(mockDownload.mock.calls[0]![0]).toBe('https://example.test/api/listening/sound/abc');
  expect(useMaking.getState()).toEqual({});
  expect(keptRecording(what)).toEqual(recording);
  await recordingOf(what);
  expect(mockFetch).toHaveBeenCalledTimes(2);
});

it('says the passage that the page shows', async () => {
  mockOwn.mockResolvedValueOnce({ text: '¹ x', passage: { verses: [{ verse: 1, text: 'My own Bible.' }, { verse: 2, text: 'Two.' }] } });
  made();
  await recordingOf(what);
  expect(JSON.parse(mockFetch.mock.calls[0][1].body).parts[2]).toEqual({ kind: 'verse', sentences: ['My own Bible.', 'Two.'] });
});

it('has another name for another voice, and for a day written anew', () => {
  const names = [what, { ...what, voice: 'emma' as const }, { ...what, day: { ...day, bodyText: 'Rest!' } }, { ...what, translation: 'KJV' as const }].map(nameOf);
  expect(new Set(names).size).toBe(4);
});

it.each([[429, 'limit', { error: { code: 'LISTENING_LIMIT' } }], [429, 'away', { error: { code: 'RATE_LIMITED', retryAfter: 4000 } }], [413, 'long', {}], [503, 'away', { error: { code: 'LISTENING_UNAVAILABLE' } }], [400, 'away', {}]])('says why it is not there (%i)', async (status, reason, body) => {
  says(status, body);
  expect(await why(recordingOf(what))).toBe(reason);
  made();
  expect(await why(recordingOf(what))).toBe('made');
});

it('takes a cut line for one, and three for being offline', async () => {
  const cut = () => mockFetch.mockImplementationOnce(async () => { throw new TypeError('Network request failed'); });
  cut();
  made();
  const once = why(recordingOf(what));
  await jest.advanceTimersByTimeAsync(2000);
  expect(await once).toBe('made');
  forgetRecordings();
  cut(); cut(); cut();
  const thrice = why(recordingOf(what));
  await jest.advanceTimersByTimeAsync(5000);
  expect(await thrice).toBe('offline');
});

it('gives up on a server that never wakes', async () => {
  mockFetch.mockImplementation(async () => ({ status: 202, json: async () => ({ share: 0, waking: true }) }));
  const making = why(recordingOf(what));
  await jest.advanceTimersByTimeAsync(110_000);
  expect(await making).toBe('away');
});

it('waits in line as long as it takes, and through a long time out of sight', async () => {
  for (let i = 0; i < 60; i++) says(202, { share: 0 });
  mockFetch.mockImplementationOnce(async () => { jest.setSystemTime(Date.now() + 600_000); throw new TypeError('The network connection was lost.'); });
  made();
  const making = why(recordingOf(what));
  await jest.advanceTimersByTimeAsync(100_000);
  expect(await making).toBe('made');
});

it('asks again while the server is replaced, but not for ever', async () => {
  says(202, { share: 0.4 });
  says(502);
  says(503);
  made();
  const making = why(recordingOf(what));
  await jest.advanceTimersByTimeAsync(6000);
  expect(await making).toBe('made');
  forgetRecordings();
  says(502); says(502); says(502);
  const never = why(recordingOf(what));
  await jest.advanceTimersByTimeAsync(6000);
  expect(await never).toBe('away');
});

it.each([['leaves the sound of a newer try alone when an old one ends late', false], ['makes a sound again that an old try cut short', true]])('%s', async (_what, cuts) => {
  let ends = () => {};
  mockDownload.mockImplementationOnce(async (_url, file) => { await new Promise<void>((resolve) => { ends = resolve; }); if (cuts) mockFiles.set(file.uri, { text: 'SOU', at: ++mockAt }); throw new Error('cut'); });
  made();
  const emma = { ...what, voice: 'emma' as const };
  const old = why(recordingOf(emma));
  await jest.advanceTimersByTimeAsync(10);
  made();
  await recordingOf(what);
  made();
  await recordingOf(emma);
  ends();
  await jest.advanceTimersByTimeAsync(10);
  expect(await old).toBe('away');
  expect(keptRecording(emma) === null).toBe(cuts);
  made();
  expect(await why(recordingOf(emma))).toBe('made');
});

it('waits for its turn when it has asked too often', async () => {
  says(429, { error: { code: 'RATE_LIMITED', retryAfter: 20 } });
  made();
  const making = why(recordingOf(what));
  await jest.advanceTimersByTimeAsync(19_000);
  expect(mockFetch).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(2000);
  expect(await making).toBe('made');
});

it('asks for the sound once more, and keeps no half of it', async () => {
  mockSound = 'SOU';
  made();
  made();
  expect(await why(recordingOf(what))).toBe('offline');
  expect(keptRecording(what)).toBeNull();
  expect(mockFiles.size).toBe(0);
  mockDownload.mockImplementationOnce(async () => { throw new Error('cut'); });
  mockSound = 'SOUND';
  made();
  made();
  expect(await why(recordingOf(what))).toBe('made');
});

it('asks for one voice of a day at a time, and for no more than two days', async () => {
  mockFetch.mockImplementation(async () => ({ status: 202, json: async () => ({ share: 0.1 }) }));
  const voices = () => new Set(mockFetch.mock.calls.map(([, { body }]) => `${JSON.parse(body).voice} ${JSON.parse(body).parts[0].sentences[0]}`));
  const [heart, emma] = [why(recordingOf(what)), why(recordingOf({ ...what, voice: 'emma' }))];
  await jest.advanceTimersByTimeAsync(2000);
  expect(await heart).toBe('away');
  mockFetch.mockClear();
  await jest.advanceTimersByTimeAsync(5000);
  expect(voices()).toEqual(new Set(['emma One']));
  for (const dayNumber of [3, 4]) void why(recordingOf({ ...what, heard: { devotionalId: 'series', dayNumber }, day: { ...day, title: `Day ${dayNumber}` } }));
  await jest.advanceTimersByTimeAsync(2000);
  expect(await emma).toBe('away');
  mockFetch.mockClear();
  await jest.advanceTimersByTimeAsync(5000);
  expect(voices()).toEqual(new Set(['heart Day 3', 'heart Day 4']));
});

it('keeps the newest fourteen', async () => {
  const days = Array.from({ length: 16 }, (_, i) => ({ ...what, day: { ...day, title: `Day ${i}` } }));
  for (const one of days) { made(); await recordingOf(one); }
  expect(days.map((one) => keptRecording(one) !== null)).toEqual([false, false, ...Array(14).fill(true)]);
  expect(mockFiles.size).toBe(28);
});

it('keeps the one that is heard, though it was made long ago', async () => {
  const days = Array.from({ length: 15 }, (_, i) => ({ ...what, day: { ...day, title: `Day ${i}` } }));
  for (const one of days.slice(0, 14)) { made(); await recordingOf(one); }
  heardNow(days[0]!);
  made();
  await recordingOf(days[14]!);
  expect(days.slice(0, 3).map((one) => keptRecording(one) !== null)).toEqual([true, false, true]);
});

it('sends nothing more of what was erased', async () => {
  mockFetch.mockImplementation(async () => ({ status: 202, json: async () => ({ share: 0.1 }) }));
  const making = why(recordingOf(what));
  await jest.advanceTimersByTimeAsync(100);
  forgetRecordings();
  mockFetch.mockClear();
  await jest.advanceTimersByTimeAsync(60_000);
  expect(await making).toBe('away');
  expect(mockFetch).not.toHaveBeenCalled();
  expect(useMaking.getState()).toEqual({});
});

it('leaves nothing behind when everything is erased while one is being made', async () => {
  made();
  const making = why(recordingOf(what));
  forgetRecordings();
  expect(await making).toBe('away');
  expect(mockFiles.size).toBe(0);
});
