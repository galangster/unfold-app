/* eslint-disable @typescript-eslint/no-require-imports, import/first */
/**
 * The reflection box on Today against the real store: the words written there,
 * in the full journal and on another device are one entry.
 */
import React from 'react';

const renderer = require('react-test-renderer');
const { act } = renderer;

const mockDisk = new Map<string, string>();
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1', nativeBuildVersion: '1' }));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()) }));
jest.mock('@/lib/api-config', () => ({ PRIMARY_BACKEND_URL: 'https://example.test', getAuthHeaders: jest.fn(async () => ({})) }));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn(), logBugEvent: jest.fn() }));
jest.mock('@/lib/logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('@/lib/mmkv-storage', () => ({
  mmkvStorage: {
    getItem: (key: string) => mockDisk.get(key) ?? null,
    setItem: (key: string, value: string) => { mockDisk.set(key, value); },
    removeItem: (key: string) => { mockDisk.delete(key); },
  },
  getDeviceId: () => 'test-device-id',
  getSharedEncryptionKey: () => 'test-key',
  isRecoverySession: () => false,
}));
jest.mock('@/components/journal/CrisisHelp', () => ({ CrisisHelp: 'CrisisHelp' }));
jest.mock('@/components/ui', () => ({ alpha: (color: string) => color }));
jest.mock('@/components/ui/GlassSurface', () => ({ GlassSurface: 'GlassSurface' }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: {} }) }));

import { AppState } from 'react-native';
import { InlineReflectComposer } from '../InlineReflectComposer';
import { useCompletedDayReflection } from '../use-completed-day-reflection';
import { applyPulledUserData } from '@/lib/full-sync-pull';
import { canonicalJournalEntryId } from '@/lib/journal-entry-merge';
import { peekSyncOutbox } from '@/lib/sync-outbox';
import { readWritingDrafts } from '@/lib/writing-drafts';
import { useUnfoldStore, type Devotional, type DevotionalDay } from '@/lib/store';

const DAY = { dayNumber: 3, title: 'Day 3' } as DevotionalDay;
const ID = canonicalJournalEntryId('series', 3);
const listeners: ((state: string) => void)[] = [];

/** What Today does with the box: one entry per day, made only for real words. */
function Today({ seriesId = 'series', day = DAY, screenFocused = true }: { seriesId?: string; day?: DevotionalDay; screenFocused?: boolean }) {
  const reflection = useCompletedDayReflection(seriesId, day);
  return (
    <InlineReflectComposer
      key={`${seriesId}:${day.dayNumber}`}
      initialDraft={reflection.freeWriteDraft}
      storedText={reflection.storedText}
      readStoredText={reflection.readStoredText}
      reflectionStatus={reflection.reflectionStatus}
      onSaveDraft={(text) => {
        const store = useUnfoldStore.getState();
        const entry = store.getJournalEntry(seriesId, day.dayNumber);
        if (entry) store.updateJournalEntry(entry.id, text);
        else if (text.trim()) store.addJournalEntry({ devotionalId: seriesId, dayNumber: day.dayNumber, content: text });
      }}
      day={{ devotionalId: seriesId, dayNumber: day.dayNumber }}
      onOpenFull={() => {}}
      screenFocused={screenFocused}
    />
  );
}

let tree: any;
const box = () => tree.root.findByProps({ testID: 'home-reflect-composer' });
const type = (text: string) => act(() => { box().props.onChangeText(text); });
const wait = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });
const entries = () => useUnfoldStore.getState().journalEntries.map((entry) => `${entry.devotionalId}:${entry.dayNumber}:${entry.content}`);
const onDisk = () => [...mockDisk.values()].join('\n');

function pull(content: string) {
  const updatedAt = new Date(Date.now() + 1000).toISOString();
  act(() => {
    applyPulledUserData({
      timestamp: updatedAt,
      changes: { journal_entries: [{
        id: ID, deleted: false, updatedAt,
        data: { devotionalId: 'series', dayNumber: 3, content, createdAt: '2026-07-05T10:00:00.000Z', updatedAt },
      }] },
    } as unknown as Parameters<typeof applyPulledUserData>[0]);
  });
}

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-07-05T18:00:00.000Z') });
  mockDisk.clear();
  listeners.length = 0;
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (state: string) => void) => {
    listeners.push(fn);
    return { remove: () => { listeners.splice(listeners.indexOf(fn), 1); } };
  }) as never);
  const series = (id: string) => ({ id, title: id, totalDays: 7, currentDay: 3, days: [DAY], createdAt: '2026-07-01T18:00:00.000Z' }) as unknown as Devotional;
  useUnfoldStore.setState({ devotionals: [series('series'), series('other')], currentDevotionalId: 'series', journalEntries: [] });
  act(() => { tree = renderer.create(<Today />); });
});

afterEach(() => {
  act(() => { tree.unmount(); });
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('leaving the app mid-sentence', () => {
  it('writes the words to disk and queues them once, with no timer left to run', () => {
    type('Be still.');
    wait(900);
    type('Be still. I needed');
    act(() => { [...listeners].forEach((fn) => fn('inactive')); });
    expect(entries()).toEqual(['series:3:Be still. I needed']);
    expect(onDisk()).toContain('Be still. I needed');
    act(() => { [...listeners].forEach((fn) => fn('background')); });
    wait(5000);
    expect(entries()).toEqual(['series:3:Be still. I needed']);
    const queued = peekSyncOutbox().filter((change) => change.table === 'journal_entries');
    expect(queued.map((change) => [change.id, change.data?.content])).toEqual([[ID, 'Be still. I needed']]);
  });

  it('brings back what a crash caught before any save, once', async () => {
    type('Be still. I nee');
    expect(entries()).toEqual([]);
    await act(async () => { await useUnfoldStore.persist.rehydrate(); });
    expect(entries()).toEqual(['series:3:Be still. I nee']);
    wait(5000);
    expect(entries()).toEqual(['series:3:Be still. I nee']);
    expect(readWritingDrafts()).toEqual({ journal: {}, notes: {} });
  });

  it('saves nothing when nothing was typed', () => {
    act(() => { [...listeners].forEach((fn) => fn('background')); });
    expect(entries()).toEqual([]);
  });
});

it.each([
  ['the day', { day: { ...DAY, dayNumber: 4 } }],
  ['the series', { seriesId: 'other' }],
])('unsaved words stay with the day they were written for when %s changes', (_name, props) => {
  type('For day three');
  act(() => { tree.update(<Today {...props} />); });
  expect(box().props.value).toBe('');
  act(() => { [...listeners].forEach((fn) => fn('background')); });
  wait(5000);
  expect(entries()).toEqual(['series:3:For day three']);
});

it.each([
  ['the field', () => box().props.onBlur()],
  ['the app', () => [...listeners].forEach((fn) => fn('inactive'))],
])('a word corrected in the same moment as leaving %s is saved', (_name, leave) => {
  type('I trust teh');
  wait(900);
  act(() => { box().props.onChangeText('I trust the'); leave(); });
  wait(5000);
  expect(entries()).toEqual(['series:3:I trust the']);
});

describe('words added to the same day elsewhere', () => {
  it('in the full journal are in the box on return, and are kept by the next edit', () => {
    type('Be still.');
    act(() => { tree.update(<Today screenFocused={false} />); });
    act(() => { useUnfoldStore.getState().updateJournalEntry(ID, 'Be still. A long page of prayer.'); });
    act(() => { tree.update(<Today />); });
    expect(box().props.value).toBe('Be still. A long page of prayer.');
    type(`${box().props.value} Amen.`);
    wait(900);
    expect(entries()).toEqual(['series:3:Be still. A long page of prayer. Amen.']);
  });

  it('on another device are kept while the reader is typing', () => {
    type('Be still.');
    wait(900);
    act(() => { require('@/lib/sync-outbox').resetDrainStateForTesting?.(); mockDisk.clear(); });
    type('Be still. I needed this.');
    pull('Be still. Written on the iPad.');
    wait(5000);
    expect(entries()).toHaveLength(1);
    expect(entries()[0]).toContain('I needed this.');
    expect(entries()[0]).toContain('Written on the iPad.');
    expect(box().props.value).toBe(useUnfoldStore.getState().journalEntries[0].content);
  });

  it('before anything was saved here are kept too', () => {
    type('Mine');
    pull('Written on the iPad.');
    wait(5000);
    expect(entries()).toEqual(['series:3:Written on the iPad.\n\nMine']);
  });
});
