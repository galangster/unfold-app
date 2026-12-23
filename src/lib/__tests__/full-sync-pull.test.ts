import { rememberDeletedSeries, resetDeletedSeriesForTesting, wasSeriesDeleted } from '../deleted-series';

jest.mock('../api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://example.test',
  getAuthHeaders: jest.fn(async () => ({ 'Content-Type': 'application/json' })),
}));

jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => jest.fn()),
}));

jest.mock('../bug-logger', () => ({
  logBugError: jest.fn(),
}));

jest.mock('../sync-ids', () => ({
  newId: jest.fn(() => `test-id-${Math.random().toString(36).slice(2, 8)}`),
  compositeId: jest.fn((...parts: unknown[]) => parts.join(':')),
}));

jest.mock('../mmkv-storage', () => {
  const store = new Map<string, string>();
  return {
    mmkvStorage: {
      getItem: jest.fn((key: string) => store.get(key) ?? null),
      setItem: jest.fn((key: string, value: string) => store.set(key, value)),
      removeItem: jest.fn((key: string) => store.delete(key)),
    },
    getDeviceId: jest.fn(() => 'test-device-id'),
    getSharedEncryptionKey: jest.fn(() => 'test-key'),
    __clearMockStorage: () => store.clear(),
  };
});

import { useUnfoldStore, type Devotional } from '../store';
import { readReplacedSeries, recordReplacedSeries } from '../series-replacement';
import { applyPulledUserData, LAST_PULLED_AT_KEY, pullAllUserData, resetUserDataPullForTesting, triggerUserDataPull, triggerUserDataPullAfterInFlight } from '../full-sync-pull';
import { persistNoteSnapshot } from '../note-detail-editor';
import { drainSyncOutbox, peekSyncOutbox, replaceSyncOutbox, resetDrainStateForTesting } from '../sync-outbox';
import { flushCompanionChatPersist, useCompanionChatStore } from '../companion-chat-store';
import { readCompanionDraft, writeCompanionDraft } from '../companion-drafts';
import { mmkvStorage } from '../mmkv-storage';
import { beginLocalResetSession, endLocalResetSession, SyncSessionInvalidatedError } from '../sync-session-fence';
import type { SyncPushChange, SyncTable } from '../sync-types';

const mockFetch = jest.fn();
const FIXED_CLOCK = new Date('2026-07-01T12:00:00.000Z');

function clearMockMmkv() {
  const mocked = jest.requireMock('../mmkv-storage') as { __clearMockStorage: () => void };
  mocked.__clearMockStorage();
}

function serveSync(handlers: {
  push?: (changes: SyncPushChange[]) => unknown;
  pull?: (body: { lastPulledAt?: string | null }) => unknown;
}) {
  mockFetch.mockImplementation(async (input: RequestInfo, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) as {
      changes?: SyncPushChange[];
      lastPulledAt?: string | null;
    } : {};
    if (url.endsWith('/api/sync/push')) {
      const push = handlers.push;
      if (!push) throw new Error(`unexpected push ${url}`);
      if (!Array.isArray(body.changes)) throw new Error(`push missing changes ${url}`);
      const changes = body.changes;
      return { ok: true, json: async () => push(changes) };
    }
    if (url.endsWith('/api/sync/pull')) {
      const pull = handlers.pull;
      if (!pull) throw new Error(`unexpected pull ${url}`);
      return { ok: true, json: async () => pull(body) };
    }
    throw new Error(`unexpected request ${url}`);
  });
}

function acceptedLegacyResults(changes: readonly SyncPushChange[]) {
  return changes.map((change) => ({
    table: change.table,
    id: change.id,
    status: 'accepted' as const,
    serverUpdatedAt: change.clientUpdatedAt,
  }));
}

function recordsFromChanges(changes: SyncPushChange[]) {
  return changes.reduce((acc, change) => {
    acc[change.table] ??= [];
    acc[change.table]!.push({
      id: change.id,
      data: {
        id: change.id,
        ...change.data,
        createdAt: change.clientUpdatedAt,
        updatedAt: change.clientUpdatedAt,
        deletedAt: change.deleted ? change.clientUpdatedAt : null,
      },
      updatedAt: change.clientUpdatedAt,
      deleted: change.deleted,
    });
    return acc;
  }, {} as Partial<Record<SyncTable, Array<{ id: string; data: Record<string, unknown>; updatedAt: string; deleted: boolean }>>>);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockFetch.mockReset();
  mockFetch.mockImplementation((input: RequestInfo) => {
    throw new Error(`unexpected request ${String(input)}`);
  });
  global.fetch = mockFetch as unknown as typeof fetch;
  clearMockMmkv();
  resetDrainStateForTesting();
  useUnfoldStore.getState().reset();
  jest.useFakeTimers();
  jest.setSystemTime(FIXED_CLOCK);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('full user-data sync', () => {
  it('sends what a lost library left in the queue before it asks for everything', async () => {
    const at = '2026-07-01T11:00:00.000Z';
    const [row, readAt] = [
      { id: 'series-a', data: { id: 'series-a', title: 'A', totalDays: 7, currentDay: 2, createdAt: '2026-06-30T00:00:00.000Z', clientUpdatedAt: '2026-06-30T00:00:00.000Z' }, updatedAt: '2026-06-30T00:00:00.000Z', deleted: false },
      { table: 'devotionals' as const, id: 'series-a', data: { currentDay: 3 }, clientUpdatedAt: at, deleted: false },
    ];
    replaceSyncOutbox([readAt]);
    const calls: string[] = [];
    let server = row;
    serveSync({
      push: (changes) => {
        calls.push('push');
        server = { ...row, data: { ...row.data, ...changes[0].data, clientUpdatedAt: at }, updatedAt: at };
        return { results: acceptedLegacyResults(changes) };
      },
      pull: () => { calls.push('pull'); return { timestamp: '2026-07-01T12:00:00.000Z', changes: { devotionals: [server] } }; },
    });

    await pullAllUserData();

    expect(calls).toEqual(['push', 'pull']);
    expect(useUnfoldStore.getState().devotionals.map((d) => [d.id, d.currentDay])).toEqual([['series-a', 3]]);
  });

  it('round-trips personal data through push, wipe, and pull restore', async () => {
    const store = useUnfoldStore.getState();
    const folderId = store.addFolder('Sermons', '#C8A55C');
    const noteId = store.addNote({
      title: 'Grace note',
      content: 'A restored note',
      category: 'study',
      tags: ['grace'],
      isFavorite: true,
      scriptureRefs: [],
      folderId,
    });
    store.addJournalEntry({ devotionalId: 'devotional-1', dayNumber: 1, content: 'Journal body', journalMode: 'freewrite' });
    store.addHighlight({
      devotionalId: 'devotional-1',
      devotionalTitle: 'Devotional',
      dayNumber: 1,
      dayTitle: 'Day 1',
      highlightedText: 'Line to keep',
      color: 'yellow',
    });
    store.addBibleHighlight({
      bookId: 43,
      bookName: 'John',
      chapter: 3,
      verseStart: 16,
      verseEnd: 16,
      text: 'For God so loved the world',
      color: 'yellow',
      translation: 'BSB',
    });
    store.addCheckIn({
      devotionalId: 'devotional-1',
      dayNumber: 1,
      mood: 5,
      moodLabel: 'Grateful',
      timeOfDay: 'midday',
      chipAnswer: 'Steady',
    });
    store.addBookmark({
      devotionalId: 'devotional-1',
      devotionalTitle: 'Devotional',
      dayNumber: 1,
      dayTitle: 'Day 1',
      scriptureReference: 'John 3:16',
      scriptureText: 'For God so loved the world',
    });

    const pushedChanges = peekSyncOutbox();
    expect(pushedChanges.map((change) => change.table)).toEqual(expect.arrayContaining([
      'journal_entries',
      'notes',
      'note_folders',
      'highlights',
      'bible_highlights',
      'check_ins',
      'bookmarks',
    ]));

    serveSync({
      push: (changes) => ({ results: acceptedLegacyResults(changes) }),
    });
    // addCheckIn now flushes the outbox at once (spec §6.3, J5). That drain
    // may have consumed the enqueue revision, so clear the min-interval guard
    // before the explicit drain this test controls.
    resetDrainStateForTesting();
    await drainSyncOutbox();
    expect(peekSyncOutbox()).toHaveLength(0);

    useUnfoldStore.getState().reset();
    expect(useUnfoldStore.getState().notes).toHaveLength(0);

    serveSync({
      pull: () => ({
        timestamp: '2026-07-01T12:00:00.000Z',
        changes: recordsFromChanges(pushedChanges),
      }),
    });

    await pullAllUserData({ full: true });

    const restored = useUnfoldStore.getState();
    expect(restored.notes.find((note) => note.id === noteId)).toMatchObject({
      title: 'Grace note',
      content: 'A restored note',
      folderId,
    });
    expect(restored.folders.find((folder) => folder.id === folderId)).toMatchObject({ name: 'Sermons' });
    expect(restored.journalEntries[0]).toMatchObject({ content: 'Journal body' });
    expect(restored.highlights[0]).toMatchObject({ highlightedText: 'Line to keep' });
    expect(restored.bibleHighlights[0]).toMatchObject({ text: 'For God so loved the world' });
    expect(restored.checkIns[0]).toMatchObject({ moodLabel: 'Grateful' });
    expect(restored.bookmarks[0]).toMatchObject({ scriptureReference: 'John 3:16' });
    expect(mmkvStorage.getItem(LAST_PULLED_AT_KEY)).toBe('2026-07-01T12:00:00.000Z');

    useUnfoldStore.getState().deleteNote(noteId);
    const deleteChanges = peekSyncOutbox();
    expect(deleteChanges).toContainEqual(expect.objectContaining({ table: 'notes', id: noteId, deleted: true }));

    serveSync({
      push: (changes) => ({ results: acceptedLegacyResults(changes) }),
    });
    // addCheckIn now flushes the outbox at once (spec §6.3, J5). That drain
    // may have consumed the enqueue revision, so clear the min-interval guard
    // before the explicit drain this test controls.
    resetDrainStateForTesting();
    await drainSyncOutbox();
    expect(peekSyncOutbox()).toHaveLength(0);

    useUnfoldStore.getState().reset();
    serveSync({
      pull: () => ({
        timestamp: '2026-07-01T12:05:00.000Z',
        changes: recordsFromChanges(deleteChanges),
      }),
    });
    await pullAllUserData({ full: true });

    expect(useUnfoldStore.getState().notes.find((note) => note.id === noteId)).toBeUndefined();
  });

  // 2026-10-09 release audit sweep: a delete handed to the full sync joined a
  // pull already out, whose reply could predate the delete.
  it('runs a pull after the one already out when a change must be seen', async () => {
    resetUserDataPullForTesting();
    let pulls = 0;
    serveSync({ pull: () => { pulls += 1; return { timestamp: '2026-07-01T12:00:00.000Z', changes: {} }; } });

    const first = triggerUserDataPull('app-start');
    const joined = triggerUserDataPull('app-start');
    const fresh = triggerUserDataPullAfterInFlight('series-deleted');
    await Promise.all([first, joined, fresh]);

    expect(pulls).toBe(2);
    resetUserDataPullForTesting();
  });

  it('sends the persisted lastPulledAt cursor and advances it after apply', async () => {
    mmkvStorage.setItem(LAST_PULLED_AT_KEY, '2026-07-01T11:00:00.000Z');
    serveSync({
      pull: () => ({ timestamp: '2026-07-01T12:00:00.000Z', changes: {} }),
    });

    await pullAllUserData();

    expect(mockFetch).toHaveBeenCalledWith('https://example.test/api/sync/pull', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lastPulledAt: '2026-07-01T11:00:00.000Z' }),
      signal: expect.any(AbortSignal),
    });
    expect(mmkvStorage.getItem(LAST_PULLED_AT_KEY)).toBe('2026-07-01T12:00:00.000Z');
  });


  it('saves the cursor only after the pulled rows are written to disk', async () => {
    serveSync({
      pull: () => ({
        timestamp: '2026-07-01T12:00:00.000Z',
        changes: recordsFromChanges([{
          table: 'bookmarks',
          id: 'bookmark-from-another-device',
          clientUpdatedAt: '2026-07-01T11:30:00.000Z',
          data: { devotionalId: 'dev-1', dayNumber: 2, createdAt: '2026-07-01T11:30:00.000Z' },
          deleted: false,
        }]),
      }),
    });
    jest.mocked(mmkvStorage.setItem).mockClear();

    await pullAllUserData();

    const keys = jest.mocked(mmkvStorage.setItem).mock.calls.map(([key]) => key);
    const storeWrite = keys.indexOf('unfold-storage');
    expect(storeWrite).toBeGreaterThanOrEqual(0);
    expect(storeWrite).toBeLessThan(keys.indexOf(LAST_PULLED_AT_KEY));
    expect(mmkvStorage.getItem(LAST_PULLED_AT_KEY)).toBe('2026-07-01T12:00:00.000Z');
  });

  // A submission whose reply was lost, then dismissed: the server had it.
  it('replaces the series the reader chose to end when the new one arrives, before the cursor is saved', async () => {
    const replaced = {
      id: 'old-series', title: 'Old', totalDays: 7, currentDay: 1, days: [], createdAt: '2026-06-01T08:00:00.000Z',
      userContext: { name: '', aboutMe: '', currentSituation: '', emotionalState: '' }, generationMode: 'progressive',
    } as unknown as Devotional;
    useUnfoldStore.setState({ devotionals: [replaced], currentDevotionalId: 'old-series' });
    recordReplacedSeries('old-series', '', '2026-07-01T08:00:00.000Z');
    serveSync({
      pull: () => ({
        timestamp: '2026-07-01T12:00:00.000Z',
        changes: recordsFromChanges([{
          table: 'devotionals',
          id: 'new-series',
          clientUpdatedAt: '2026-07-01T08:05:00.000Z',
          data: {
            title: 'New', totalDays: 7, currentDay: 1, generationMode: 'progressive', createdAt: '2026-07-01T08:05:00.000Z',
            seriesStartDate: '2026-07-01T12:00:00.000Z', archivedAt: null, archivedStateAt: null,
          },
          deleted: false,
        }]),
      }),
    });
    jest.mocked(mmkvStorage.setItem).mockClear();

    await pullAllUserData();

    const state = useUnfoldStore.getState();
    expect(state.currentDevotionalId).toBe('new-series');
    expect(state.devotionals.find((d) => d.id === 'old-series')?.archivedAt).toBeTruthy();
    expect(readReplacedSeries()).toBeNull();
    const writes = jest.mocked(mmkvStorage.setItem).mock.calls;
    const saved = writes.findIndex(([key, value]) => key === 'unfold-storage' && String(value).includes('"currentDevotionalId":"new-series"'));
    expect(saved).toBeGreaterThanOrEqual(0);
    expect(saved).toBeLessThan(writes.findIndex(([key]) => key === LAST_PULLED_AT_KEY));
  });

  it('saves the cursor only after pulled Companion rows are written to disk', async () => {
    useCompanionChatStore.setState({
      conversations: [{
        id: 'conv-pulled',
        messages: [{ id: 'msg-pulled', role: 'user', content: 'hi', timestamp: Date.now(), status: 'sent', updatedAt: '2026-06-01T00:00:00.000Z' }],
        createdAt: Date.now(),
        lastMessageAt: Date.now(),
        title: 'Open',
        topicTags: [],
        archived: false,
        updatedAt: '2026-06-01T00:00:00.000Z',
      } as never],
    });
    flushCompanionChatPersist();
    const deletedAt = '2026-07-01T11:30:00.000Z';
    serveSync({
      pull: () => ({
        timestamp: '2026-07-01T12:00:00.000Z',
        changes: {
          companion_messages: [{ id: 'msg-pulled', data: { conversationId: 'conv-pulled', clientUpdatedAt: deletedAt }, updatedAt: deletedAt, deleted: true }],
        },
      }),
    });
    jest.mocked(mmkvStorage.setItem).mockClear();

    await pullAllUserData();

    const keys = jest.mocked(mmkvStorage.setItem).mock.calls.map(([key]) => key);
    const companionWrite = keys.indexOf('unfold-companion-chat');
    expect(companionWrite).toBeGreaterThanOrEqual(0);
    expect(companionWrite).toBeLessThan(keys.indexOf(LAST_PULLED_AT_KEY));
  });

  it('keeps the old cursor when a reset begins while the pulled rows are written', async () => {
    mmkvStorage.setItem(LAST_PULLED_AT_KEY, '2026-07-01T11:00:00.000Z');
    serveSync({ pull: () => ({ timestamp: '2026-07-01T12:00:00.000Z', changes: {} }) });
    const write = jest.mocked(mmkvStorage.setItem).getMockImplementation()!;
    let resetToken: number | undefined;
    jest.mocked(mmkvStorage.setItem).mockImplementation((key: string, value: string) => {
      if (key === 'unfold-storage' && resetToken === undefined) resetToken = beginLocalResetSession();
      return write(key, value);
    });

    await expect(pullAllUserData()).rejects.toBeInstanceOf(SyncSessionInvalidatedError);
    expect(resetToken).toBeDefined();
    expect(mmkvStorage.getItem(LAST_PULLED_AT_KEY)).toBe('2026-07-01T11:00:00.000Z');
    endLocalResetSession(resetToken!);
  });

  it('rejects a pulled tombstone while a fresh local change is still un-pushed (WR-25 guard)', async () => {
    const store = useUnfoldStore.getState();
    const noteId = store.addNote({
      title: 'Mid-edit note',
      content: '<p>Fresh writing</p>',
      category: 'study',
      tags: [],
      isFavorite: false,
      scriptureRefs: [],
    });
    // Outbox NOT drained — the local change is pending push.
    expect(peekSyncOutbox().length).toBeGreaterThan(0);

    applyPulledUserData({
      timestamp: new Date(Date.now() + 60_000).toISOString(),
      changes: {
        notes: [{
          id: noteId,
          data: {},
          updatedAt: new Date(Date.now() + 60_000).toISOString(),
          deleted: true,
        }],
      },
    });

    const note = useUnfoldStore.getState().notes.find((n) => n.id === noteId);
    expect(note).toBeDefined();
    expect(note?.content).toBe('<p>Fresh writing</p>');
    expect(peekSyncOutbox().length).toBeGreaterThan(0);
  });

  it('rejects a pulled devotional tombstone while a local series write is still un-pushed (Greptile A1)', async () => {
    useUnfoldStore.setState({
      devotionals: [{
        id: 'devotional-1',
        title: 'Series',
        days: [{ id: 'day-1', dayNumber: 1, title: 'Day 1', scriptureReference: 'John 1:1', scriptureText: '', reflection: '', prayer: '', isRead: false }],
        createdAt: '2026-06-01T00:00:00.000Z',
        updatedAt: '2026-06-01T00:00:00.000Z',
      } as never],
    });
    const pendingAt = new Date(Date.now() + 120_000).toISOString();
    replaceSyncOutbox([
      { table: 'devotionals', id: 'devotional-1', data: { currentDay: 2 }, clientUpdatedAt: pendingAt, deleted: false },
      { table: 'devotional_days', id: 'day-1', data: { isRead: true }, clientUpdatedAt: pendingAt, deleted: false },
    ]);

    const tombstoneAt = new Date(Date.now() + 60_000).toISOString();
    applyPulledUserData({
      timestamp: tombstoneAt,
      changes: {
        devotionals: [{ id: 'devotional-1', data: { clientUpdatedAt: tombstoneAt }, updatedAt: tombstoneAt, deleted: true }],
        devotional_days: [{ id: 'day-1', data: { devotionalId: 'devotional-1', clientUpdatedAt: tombstoneAt }, updatedAt: tombstoneAt, deleted: true }],
      },
    });

    const kept = useUnfoldStore.getState().devotionals.find((d) => d.id === 'devotional-1');
    expect(kept).toBeDefined();
    expect(kept?.days.map((d) => d.id)).toEqual(['day-1']);
  });

  it('applies a pulled devotional tombstone that is newer than the local row (Greptile A1)', async () => {
    useUnfoldStore.setState({
      devotionals: [{
        id: 'devotional-1',
        title: 'Series',
        days: [],
        createdAt: '2026-06-01T00:00:00.000Z',
        updatedAt: '2026-06-01T00:00:00.000Z',
      } as never],
    });
    const tombstoneAt = new Date(Date.now() + 60_000).toISOString();
    applyPulledUserData({
      timestamp: tombstoneAt,
      changes: {
        devotionals: [{ id: 'devotional-1', data: { clientUpdatedAt: tombstoneAt }, updatedAt: tombstoneAt, deleted: true }],
      },
    });
    expect(useUnfoldStore.getState().devotionals).toHaveLength(0);
  });

  it('rejects a pulled conversation tombstone while a local message is still un-pushed (Greptile A1)', async () => {
    useCompanionChatStore.setState({
      conversations: [{
        id: 'conv-1',
        messages: [{ id: 'msg-1', role: 'user', content: 'unsent', timestamp: Date.now(), status: 'sent', updatedAt: '2026-06-01T00:00:00.000Z' }],
        createdAt: Date.now(),
        lastMessageAt: Date.now(),
        title: null,
        topicTags: [],
        archived: false,
        updatedAt: '2026-06-01T00:00:00.000Z',
      } as never],
    });
    const pendingAt = new Date(Date.now() + 120_000).toISOString();
    replaceSyncOutbox([
      { table: 'companion_conversations', id: 'conv-1', data: { title: 'Renamed' }, clientUpdatedAt: pendingAt, deleted: false },
      { table: 'companion_messages', id: 'msg-1', data: { content: 'unsent' }, clientUpdatedAt: pendingAt, deleted: false },
    ]);

    const tombstoneAt = new Date(Date.now() + 60_000).toISOString();
    applyPulledUserData({
      timestamp: tombstoneAt,
      changes: {
        companion_conversations: [{ id: 'conv-1', data: { clientUpdatedAt: tombstoneAt }, updatedAt: tombstoneAt, deleted: true }],
        companion_messages: [{ id: 'msg-1', data: { conversationId: 'conv-1', clientUpdatedAt: tombstoneAt }, updatedAt: tombstoneAt, deleted: true }],
      },
    });

    const conversation = useCompanionChatStore.getState().conversations.find((c) => c.id === 'conv-1');
    expect(conversation).toBeDefined();
    expect(conversation?.messages.map((m) => m.id)).toEqual(['msg-1']);
  });

  it('clears a stale active conversation id after a pulled delete', () => {
    replaceSyncOutbox([]);
    useCompanionChatStore.setState({
      activeConversationId: 'conv-open',
      conversations: [{
        id: 'conv-open',
        messages: [{ id: 'msg-open', role: 'user', content: 'hi', timestamp: Date.now(), status: 'sent', updatedAt: '2026-06-01T00:00:00.000Z' }],
        createdAt: Date.now(),
        lastMessageAt: Date.now(),
        title: 'Open',
        topicTags: [],
        archived: false,
        updatedAt: '2026-06-01T00:00:00.000Z',
      } as never],
    });
    const tombstoneAt = new Date(Date.now() + 60_000).toISOString();
    applyPulledUserData({
      timestamp: tombstoneAt,
      changes: {
        companion_conversations: [{ id: 'conv-open', data: { clientUpdatedAt: tombstoneAt }, updatedAt: tombstoneAt, deleted: true }],
      },
    });
    expect(useCompanionChatStore.getState().conversations.find((item) => item.id === 'conv-open')).toBeUndefined();
    expect(useCompanionChatStore.getState().activeConversationId).toBeNull();
  });

  it('forgets the unsent draft of a conversation deleted on another device, and keeps it when the delete is rejected', () => {
    const conversation = (id: string) => ({
      id,
      messages: [{ id: `msg-${id}`, role: 'user', content: 'hi', timestamp: Date.now(), status: 'sent', updatedAt: '2026-06-01T00:00:00.000Z' }],
      createdAt: Date.now(),
      lastMessageAt: Date.now(),
      title: 'Open',
      topicTags: [],
      archived: false,
      updatedAt: '2026-06-01T00:00:00.000Z',
    } as never);
    useCompanionChatStore.setState({ activeConversationId: 'conv-kept', conversations: [conversation('conv-gone'), conversation('conv-kept')] });
    writeCompanionDraft('conv-gone', 'Half a thought');
    writeCompanionDraft('conv-kept', 'Still writing');
    // A local rename of conv-kept is newer than its tombstone, so the pull rejects that delete.
    const pendingAt = new Date(Date.now() + 120_000).toISOString();
    replaceSyncOutbox([
      { table: 'companion_conversations', id: 'conv-kept', data: { title: 'Renamed' }, clientUpdatedAt: pendingAt, deleted: false },
    ]);

    const tombstoneAt = new Date(Date.now() + 60_000).toISOString();
    applyPulledUserData({
      timestamp: tombstoneAt,
      changes: {
        companion_conversations: [
          { id: 'conv-gone', data: { clientUpdatedAt: tombstoneAt }, updatedAt: tombstoneAt, deleted: true },
          { id: 'conv-kept', data: { clientUpdatedAt: tombstoneAt }, updatedAt: tombstoneAt, deleted: true },
        ],
      },
    });

    expect(useCompanionChatStore.getState().conversations.map((item) => item.id)).toEqual(['conv-kept']);
    expect(readCompanionDraft('conv-gone')).toBe('');
    expect(readCompanionDraft('conv-kept')).toBe('Still writing');
  });

  // conv-emptied is active with one message. The pull removes that message and keeps the conversation.
  function pullEmptiesActiveConversation() {
    replaceSyncOutbox([]);
    useCompanionChatStore.setState({
      activeConversationId: 'conv-emptied',
      conversations: [{
        id: 'conv-emptied',
        messages: [{ id: 'msg-emptied', role: 'user', content: 'hi', timestamp: Date.now(), status: 'sent', updatedAt: '2026-06-01T00:00:00.000Z' }],
        createdAt: Date.now(),
        lastMessageAt: Date.now(),
        title: 'Open',
        topicTags: [],
        archived: false,
        updatedAt: '2026-06-01T00:00:00.000Z',
      } as never],
    });
    const tombstoneAt = new Date(Date.now() + 60_000).toISOString();
    applyPulledUserData({
      timestamp: tombstoneAt,
      changes: {
        companion_messages: [{ id: 'msg-emptied', data: { conversationId: 'conv-emptied', clientUpdatedAt: tombstoneAt }, updatedAt: tombstoneAt, deleted: true }],
      },
    });
    expect(useCompanionChatStore.getState().conversations.find((item) => item.id === 'conv-emptied')?.messages).toEqual([]);
  }

  it('keeps the draft of a conversation a pull empties, and never moves it into a new chat', () => {
    writeCompanionDraft('conv-emptied', 'Still writing');
    pullEmptiesActiveConversation();
    expect(readCompanionDraft('conv-emptied')).toBe('Still writing');

    // Leaving the emptied conversation drops it; its text must not follow into the new chat.
    useCompanionChatStore.getState().startNewConversation();
    expect(readCompanionDraft('conv-emptied')).toBe('');
    expect(readCompanionDraft(useCompanionChatStore.getState().activeConversationId!)).toBe('');
  });

  it('moves text typed after the pull into the next new chat', () => {
    pullEmptiesActiveConversation();
    // The reader types in the emptied conversation, then starts a new chat.
    writeCompanionDraft('conv-emptied', 'Typed after the pull');

    useCompanionChatStore.getState().startNewConversation();
    expect(readCompanionDraft(useCompanionChatStore.getState().activeConversationId!)).toBe('Typed after the pull');
  });

  it('maps startedAt before createdAt and preserves local pinned when remote omits it', () => {
    useCompanionChatStore.setState({
      conversations: [{
        id: 'conv-1',
        messages: [],
        createdAt: Date.parse('2020-01-01T00:00:00.000Z'),
        lastMessageAt: Date.parse('2026-07-01T12:00:00.000Z'),
        title: 'Pinned locally',
        topicTags: [],
        archived: false,
        pinned: true,
        updatedAt: '2026-06-01T00:00:00.000Z',
      } as never],
    });
    applyPulledUserData({
      timestamp: '2026-07-01T12:00:00.000Z',
      changes: {
        companion_conversations: [{
          id: 'conv-1',
          data: {
            startedAt: '2024-03-01T08:00:00.000Z',
            createdAt: '2026-07-01T12:00:00.000Z',
            lastMessageAt: '2026-07-01T12:00:00.000Z',
            summary: 'Pinned locally',
          },
          updatedAt: '2026-07-01T12:00:00.000Z',
          deleted: false,
        }],
      },
    });
    const conversation = useCompanionChatStore.getState().conversations.find((item) => item.id === 'conv-1');
    expect(conversation?.createdAt).toBe(Date.parse('2024-03-01T08:00:00.000Z'));
    expect(conversation?.pinned).toBe(true);
  });

  it('clears a prior interrupted flag when pull sends explicit false', () => {
    useCompanionChatStore.setState({
      conversations: [{
        id: 'conv-1',
        messages: [{
          id: 'msg-1',
          role: 'companion',
          content: 'Retry worked',
          timestamp: Date.parse('2026-07-01T12:00:00.000Z'),
          status: 'error',
          interrupted: true,
          updatedAt: '2026-06-01T00:00:00.000Z',
        }],
        createdAt: Date.now(),
        lastMessageAt: Date.now(),
        title: null,
        topicTags: [],
        archived: false,
        updatedAt: '2026-06-01T00:00:00.000Z',
      } as never],
    });
    applyPulledUserData({
      timestamp: '2026-07-01T12:00:00.000Z',
      changes: {
        companion_messages: [{
          id: 'msg-1',
          data: {
            conversationId: 'conv-1',
            role: 'companion',
            content: 'Retry worked',
            timestamp: '2026-07-01T12:00:00.000Z',
            status: 'complete',
            interrupted: false,
          },
          updatedAt: '2026-07-01T12:00:00.000Z',
          deleted: false,
        }],
      },
    });
    const message = useCompanionChatStore.getState().conversations[0]?.messages[0];
    expect(message?.status).toBe('complete');
    expect(message?.interrupted).toBe(false);
    expect(message?.errorCopy).toBeUndefined();
  });

  it('clears a stale local interrupt cause when a newer pull sends the empty sentinel', () => {
    useCompanionChatStore.setState({
      conversations: [{
        id: 'conv-1',
        messages: [{
          id: 'msg-1',
          role: 'companion',
          content: 'Partial thought',
          timestamp: Date.parse('2026-07-01T12:00:00.000Z'),
          status: 'error',
          interrupted: true,
          errorCopy: 'Companion is over capacity. Try again in a moment.',
          updatedAt: '2026-07-01T12:00:00.000Z',
        }],
        createdAt: Date.now(),
        lastMessageAt: Date.now(),
        title: null,
        topicTags: [],
        archived: false,
        updatedAt: '2026-07-01T12:00:00.000Z',
      } as never],
    });
    applyPulledUserData({
      timestamp: '2026-07-01T12:01:00.000Z',
      changes: {
        companion_messages: [{
          id: 'msg-1',
          data: {
            conversationId: 'conv-1',
            role: 'companion',
            content: 'A stopped regenerate',
            timestamp: '2026-07-01T12:00:00.000Z',
            status: 'error',
            interrupted: true,
            errorCopy: '',
          },
          updatedAt: '2026-07-01T12:01:00.000Z',
          deleted: false,
        }],
      },
    });
    const message = useCompanionChatStore.getState().conversations[0]?.messages[0];
    expect(message?.interrupted).toBe(true);
    expect(message?.content).toBe('A stopped regenerate');
    expect(message?.errorCopy).toBeUndefined();
  });

  it('keeps a local interrupt cause when a legacy pull omits errorCopy', () => {
    useCompanionChatStore.setState({
      conversations: [{
        id: 'conv-1',
        messages: [{
          id: 'msg-1',
          role: 'companion',
          content: 'Partial thought',
          timestamp: Date.parse('2026-07-01T12:00:00.000Z'),
          status: 'error',
          interrupted: true,
          errorCopy: 'Companion is over capacity. Try again in a moment.',
          updatedAt: '2026-07-01T12:00:00.000Z',
        }],
        createdAt: Date.now(),
        lastMessageAt: Date.now(),
        title: null,
        topicTags: [],
        archived: false,
        updatedAt: '2026-07-01T12:00:00.000Z',
      } as never],
    });
    applyPulledUserData({
      timestamp: '2026-07-01T12:01:00.000Z',
      changes: {
        companion_messages: [{
          id: 'msg-1',
          data: {
            conversationId: 'conv-1',
            role: 'companion',
            content: 'Partial thought',
            timestamp: '2026-07-01T12:00:00.000Z',
            status: 'error',
            interrupted: true,
          },
          updatedAt: '2026-07-01T12:01:00.000Z',
          deleted: false,
        }],
      },
    });
    const message = useCompanionChatStore.getState().conversations[0]?.messages[0];
    expect(message?.errorCopy).toBe('Companion is over capacity. Try again in a moment.');
  });

  it('applies a remote interrupt cause when pull sends errorCopy', () => {
    useCompanionChatStore.setState({
      conversations: [{
        id: 'conv-1',
        messages: [{
          id: 'msg-1',
          role: 'companion',
          content: 'Partial thought',
          timestamp: Date.parse('2026-07-01T12:00:00.000Z'),
          status: 'error',
          interrupted: true,
          updatedAt: '2026-07-01T12:00:00.000Z',
        }],
        createdAt: Date.now(),
        lastMessageAt: Date.now(),
        title: null,
        topicTags: [],
        archived: false,
        updatedAt: '2026-07-01T12:00:00.000Z',
      } as never],
    });
    applyPulledUserData({
      timestamp: '2026-07-01T12:01:00.000Z',
      changes: {
        companion_messages: [{
          id: 'msg-1',
          data: {
            conversationId: 'conv-1',
            role: 'companion',
            content: 'Partial thought',
            timestamp: '2026-07-01T12:00:00.000Z',
            status: 'error',
            interrupted: true,
            errorCopy: 'Companion is over capacity. Try again in a moment.',
          },
          updatedAt: '2026-07-01T12:01:00.000Z',
          deleted: false,
        }],
      },
    });
    const message = useCompanionChatStore.getState().conversations[0]?.messages[0];
    expect(message?.errorCopy).toBe('Companion is over capacity. Try again in a moment.');
  });

  it('resurrects an open note when a pulled tombstone lands before the next save', async () => {
    const store = useUnfoldStore.getState();
    const noteId = store.addNote({
      title: 'Original note',
      content: '<p>Original writing</p>',
      category: 'study',
      tags: [],
      isFavorite: false,
      scriptureRefs: [],
    });

    serveSync({
      push: (changes) => ({ results: acceptedLegacyResults(changes) }),
    });
    // addCheckIn now flushes the outbox at once (spec §6.3, J5). That drain
    // may have consumed the enqueue revision, so clear the min-interval guard
    // before the explicit drain this test controls.
    resetDrainStateForTesting();
    await drainSyncOutbox();
    expect(peekSyncOutbox()).toHaveLength(0);

    // WR-25: deletes are LWW-gated now — the tombstone must be genuinely
    // newer than the local row to apply (a stale delete may not kill newer writing).
    const futureTombstoneAt = new Date(Date.now() + 60_000).toISOString();
    applyPulledUserData({
      timestamp: futureTombstoneAt,
      changes: {
        notes: [{
          id: noteId,
          data: { clientUpdatedAt: futureTombstoneAt },
          updatedAt: futureTombstoneAt,
          deleted: true,
        }],
      },
    });
    expect(useUnfoldStore.getState().notes.find((note) => note.id === noteId)).toBeUndefined();

    const savedId = persistNoteSnapshot({
      noteId,
      input: {
        title: 'Resurrected note',
        html: '<p>New writing after tombstone</p>',
        category: 'prayer',
        scriptureRefs: [],
      },
      addNote: useUnfoldStore.getState().addNote,
      updateNote: useUnfoldStore.getState().updateNote,
    });

    const resurrected = useUnfoldStore.getState().notes.find((note) => note.id === noteId);
    expect(savedId).toBe(noteId);
    expect(resurrected).toMatchObject({
      id: noteId,
      title: 'Resurrected note',
      content: '<p>New writing after tombstone</p>',
      category: 'prayer',
      tags: [],
      isFavorite: false,
      scriptureRefs: [],
    });

    expect(peekSyncOutbox()).toContainEqual(expect.objectContaining({
      table: 'notes',
      id: noteId,
      deleted: false,
      clientUpdatedAt: resurrected?.updatedAt,
      data: expect.objectContaining({
        title: 'Resurrected note',
        content: '<p>New writing after tombstone</p>',
        category: 'prayer',
      }),
    }));
  });

  it('keeps a pending local note when the pulled server row is stale by clientUpdatedAt', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-07-01T12:05:00.000Z'));

    const noteId = useUnfoldStore.getState().addNote({
      title: 'Fresh local note',
      content: '<p>Fresh local writing</p>',
      category: 'study',
      tags: [],
      isFavorite: false,
      scriptureRefs: [],
    });
    const localNote = useUnfoldStore.getState().notes.find((note) => note.id === noteId);
    expect(localNote?.updatedAt).toBe('2026-07-01T12:05:00.000Z');
    expect(peekSyncOutbox()).toContainEqual(expect.objectContaining({
      table: 'notes',
      id: noteId,
      clientUpdatedAt: '2026-07-01T12:05:00.000Z',
    }));

    applyPulledUserData({
      timestamp: '2026-07-01T12:10:00.000Z',
      changes: {
        notes: [{
          id: noteId,
          data: {
            title: 'Stale server note',
            content: '<p>Older server writing</p>',
            category: 'study',
            tags: [],
            isFavorite: false,
            scriptureRefs: [],
            createdAt: '2026-07-01T12:00:00.000Z',
            clientUpdatedAt: '2026-07-01T12:04:00.000Z',
          },
          updatedAt: '2026-07-01T12:10:00.000Z',
          deleted: false,
        }],
      },
    });

    expect(useUnfoldStore.getState().notes.find((note) => note.id === noteId)).toMatchObject({
      title: 'Fresh local note',
      content: '<p>Fresh local writing</p>',
      updatedAt: '2026-07-01T12:05:00.000Z',
    });
  });

  it('applies a pulled note when the remote clientUpdatedAt is genuinely newer', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-07-01T12:05:00.000Z'));

    const noteId = useUnfoldStore.getState().addNote({
      title: 'Older local note',
      content: '<p>Older local writing</p>',
      category: 'study',
      tags: [],
      isFavorite: false,
      scriptureRefs: [],
    });

    applyPulledUserData({
      timestamp: '2026-07-01T12:10:00.000Z',
      changes: {
        notes: [{
          id: noteId,
          data: {
            title: 'Newer remote note',
            content: '<p>Newer remote writing</p>',
            category: 'study',
            tags: ['remote'],
            isFavorite: true,
            scriptureRefs: [],
            createdAt: '2026-07-01T12:00:00.000Z',
            clientUpdatedAt: '2026-07-01T12:06:00.000Z',
          },
          updatedAt: '2026-07-01T12:10:00.000Z',
          deleted: false,
        }],
      },
    });

    expect(useUnfoldStore.getState().notes.find((note) => note.id === noteId)).toMatchObject({
      title: 'Newer remote note',
      content: '<p>Newer remote writing</p>',
      tags: ['remote'],
      isFavorite: true,
      updatedAt: '2026-07-01T12:06:00.000Z',
    });
  });

  it('does not let a legacy pulled note clobber a pending local note without clientUpdatedAt', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-07-01T12:05:00.000Z'));

    const noteId = useUnfoldStore.getState().addNote({
      title: 'Pending legacy-safe note',
      content: '<p>Pending local writing</p>',
      category: 'study',
      tags: [],
      isFavorite: false,
      scriptureRefs: [],
    });

    applyPulledUserData({
      timestamp: '2026-07-01T12:10:00.000Z',
      changes: {
        notes: [{
          id: noteId,
          data: {
            title: 'Legacy server note',
            content: '<p>Legacy server writing</p>',
            category: 'study',
            tags: [],
            isFavorite: false,
            scriptureRefs: [],
            createdAt: '2026-07-01T12:00:00.000Z',
          },
          updatedAt: '2026-07-01T12:10:00.000Z',
          deleted: false,
        }],
      },
    });

    expect(useUnfoldStore.getState().notes.find((note) => note.id === noteId)).toMatchObject({
      title: 'Pending legacy-safe note',
      content: '<p>Pending local writing</p>',
      updatedAt: '2026-07-01T12:05:00.000Z',
    });
  });
});

function seedMappedDevotional() {
  useUnfoldStore.setState({
    devotionals: [{
      id: 'devotional-1',
      title: 'Auto',
      totalDays: 3,
      currentDay: 2,
      days: [],
      createdAt: '2026-07-01T00:00:00.000Z',
      userContext: { name: '', aboutMe: '', currentSituation: '', emotionalState: '' },
      generationMode: 'progressive',
      seriesArc: {
        totalDaysPlanned: 3,
        overarchingTheme: 'theme',
        narrativeShape: 'shape',
        dayHints: [],
        isOpenEnded: false,
        createdAt: '2026-07-01T00:00:00.000Z',
        seriesKind: 'auto_trial',
      },
    }],
  });
}

function pulledDay(content: Record<string, unknown>) {
  return {
    id: 'day-devotional-1-2',
    updatedAt: '2026-07-01T12:00:00.000Z',
    deleted: false,
    data: {
      devotionalId: 'devotional-1',
      dayNumber: 2,
      title: 'Day 2',
      scriptureReference: 'John 1:1',
      scriptureText: 'Text',
      bodyText: 'Body',
      quotableLine: 'Line',
      content,
    },
  };
}

describe('J6 full-sync day mapper', () => {
  it('keeps shapedByCheckIn only for boolean true and drops invalid nextPick', () => {
    seedMappedDevotional();
    applyPulledUserData({
      timestamp: '2026-07-01T12:00:00.000Z',
      changes: { devotional_days: [pulledDay({ shapedByCheckIn: true, nextPick: { theme: 't', themeName: 'n', type: 'x', suggestedLength: 7, line: 'Next' } })] },
    });
    expect(useUnfoldStore.getState().devotionals[0]?.days[0]?.shapedByCheckIn).toBe(true);
    expect(useUnfoldStore.getState().devotionals[0]?.days[0]?.nextPick).toEqual({
      theme: 't',
      themeName: 'n',
      type: 'x',
      suggestedLength: 7,
      line: 'Next',
    });

    applyPulledUserData({
      timestamp: '2026-07-01T12:01:00.000Z',
      changes: { devotional_days: [{
        ...pulledDay({ shapedByCheckIn: 'true', nextPick: { theme: 't', themeName: 'n', type: 'x', suggestedLength: 30, line: 'Next' } }),
        updatedAt: '2026-07-01T12:01:00.000Z',
      }] },
    });
    const malformed = useUnfoldStore.getState().devotionals[0]?.days[0];
    expect(malformed?.shapedByCheckIn).toBeUndefined();
    expect(malformed?.nextPick).toBeUndefined();

    applyPulledUserData({
      timestamp: '2026-07-01T12:02:00.000Z',
      changes: { devotional_days: [{
        ...pulledDay({ shapedByCheckIn: false, nextPick: { theme: 't', themeName: 'n', type: 'x', suggestedLength: 7, line: '' } }),
        updatedAt: '2026-07-01T12:02:00.000Z',
      }] },
    });
    const emptyLine = useUnfoldStore.getState().devotionals[0]?.days[0];
    expect(emptyLine?.shapedByCheckIn).toBeUndefined();
    expect(emptyLine?.nextPick).toBeUndefined();
  });

  it('keeps the local act answer when a newer pulled row replaces a read day', () => {
    seedMappedDevotional();
    const readAt = '2026-07-01T08:00:00.000Z';
    useUnfoldStore.setState((state) => ({
      devotionals: state.devotionals.map((devotional) => ({
        ...devotional,
        days: [{
          id: 'day-devotional-1-2',
          devotionalId: 'devotional-1',
          dayNumber: 2,
          title: 'Day 2',
          scriptureReference: 'John 1:1',
          scriptureText: 'Text',
          bodyText: 'Body',
          quotableLine: 'Line',
          isRead: true,
          readAt,
          actOutcome: 'done' as const,
          updatedAt: '2026-07-01T09:00:00.000Z',
        }],
      })),
    }));

    // The server row changed after the answer (another device read the day,
    // or the read push landed late). It never carries the act answer.
    const row = pulledDay({});
    applyPulledUserData({
      timestamp: '2026-07-01T12:00:00.000Z',
      changes: { devotional_days: [{ ...row, data: { ...row.data, isRead: true, readAt } }] },
    });

    expect(useUnfoldStore.getState().devotionals[0]?.days[0]).toMatchObject({
      isRead: true,
      updatedAt: '2026-07-01T12:00:00.000Z',
      actOutcome: 'done',
    });
  });
});

describe('pulled series lifecycle', () => {
  const LOCAL_ARCHIVE_AT = '2026-09-12T15:00:00.000Z';
  const REMOTE_ARCHIVE_AT = '2026-09-12T16:00:00.000Z';
  const OLDER_AT = '2026-09-12T14:00:00.000Z';

  function localSeries(overrides: Record<string, unknown> = {}) {
    return {
      id: 'series-1',
      title: 'Stillness',
      totalDays: 14,
      currentDay: 4,
      days: [{
        id: 'day-1',
        dayNumber: 1,
        title: 'Day 1',
        scriptureReference: 'John 1:1',
        scriptureText: 'In the beginning',
        bodyText: 'Body',
        quotableLine: 'Line',
        isRead: true,
        readAt: '2026-09-11T12:00:00.000Z',
      }],
      createdAt: '2026-09-01T00:00:00.000Z',
      updatedAt: '2026-09-11T12:00:00.000Z',
      generationMode: 'progressive',
      userContext: { name: '', aboutMe: '', currentSituation: '', emotionalState: '' },
      ...overrides,
    } as never;
  }

  it('keeps a local archive when a newer content pull omits lifecycle fields', () => {
    useUnfoldStore.setState({
      devotionals: [localSeries({ archivedAt: LOCAL_ARCHIVE_AT, archivedStateAt: LOCAL_ARCHIVE_AT })],
      currentDevotionalId: null,
    });

    applyPulledUserData({
      timestamp: '2026-09-12T16:00:00.000Z',
      changes: {
        devotionals: [{
          id: 'series-1',
          updatedAt: '2026-09-12T16:00:00.000Z',
          deleted: false,
          data: {
            title: 'Stillness',
            currentDay: 5,
            clientUpdatedAt: '2026-09-12T16:00:00.000Z',
          },
        }],
      },
    });

    const series = useUnfoldStore.getState().devotionals.find((item) => item.id === 'series-1');
    expect(series).toMatchObject({
      currentDay: 5,
      archivedAt: LOCAL_ARCHIVE_AT,
      archivedStateAt: LOCAL_ARCHIVE_AT,
    });
    expect(series?.days[0]).toMatchObject({ isRead: true, readAt: '2026-09-11T12:00:00.000Z' });
  });

  it('applies a newer remote archive even when a content write is still pending', () => {
    useUnfoldStore.setState({
      devotionals: [localSeries()],
      currentDevotionalId: 'series-1',
    });
    replaceSyncOutbox([{
      table: 'devotionals',
      id: 'series-1',
      data: { currentDay: 5 },
      clientUpdatedAt: '2026-09-12T16:30:00.000Z',
      deleted: false,
    }]);

    applyPulledUserData({
      timestamp: REMOTE_ARCHIVE_AT,
      changes: {
        devotionals: [{
          id: 'series-1',
          updatedAt: REMOTE_ARCHIVE_AT,
          deleted: false,
          data: {
            currentDay: 4,
            archivedAt: REMOTE_ARCHIVE_AT,
            archivedStateAt: REMOTE_ARCHIVE_AT,
            clientUpdatedAt: REMOTE_ARCHIVE_AT,
          },
        }],
      },
    });

    const state = useUnfoldStore.getState();
    expect(state.currentDevotionalId).toBeNull();
    expect(state.devotionals[0]).toMatchObject({
      currentDay: 4,
      archivedAt: REMOTE_ARCHIVE_AT,
      archivedStateAt: REMOTE_ARCHIVE_AT,
    });
    expect(state.devotionals[0]?.days[0]?.isRead).toBe(true);
  });

  it('keeps a newer pending local archive against an older remote unarchive', () => {
    useUnfoldStore.setState({
      devotionals: [localSeries({ archivedAt: LOCAL_ARCHIVE_AT, archivedStateAt: LOCAL_ARCHIVE_AT })],
      currentDevotionalId: null,
    });
    replaceSyncOutbox([{
      table: 'devotionals',
      id: 'series-1',
      data: { archivedAt: LOCAL_ARCHIVE_AT, archivedStateAt: LOCAL_ARCHIVE_AT },
      clientUpdatedAt: LOCAL_ARCHIVE_AT,
      deleted: false,
    }]);

    applyPulledUserData({
      timestamp: OLDER_AT,
      changes: {
        devotionals: [{
          id: 'series-1',
          updatedAt: OLDER_AT,
          deleted: false,
          data: {
            archivedAt: null,
            archivedStateAt: OLDER_AT,
            clientUpdatedAt: OLDER_AT,
          },
        }],
      },
    });

    expect(useUnfoldStore.getState().devotionals[0]).toMatchObject({
      archivedAt: LOCAL_ARCHIVE_AT,
      archivedStateAt: LOCAL_ARCHIVE_AT,
    });
  });

  it('restores Today onto a newer accepted remote resume and keeps reading history', () => {
    useUnfoldStore.setState({
      devotionals: [localSeries({ archivedAt: LOCAL_ARCHIVE_AT, archivedStateAt: LOCAL_ARCHIVE_AT })],
      currentDevotionalId: null,
    });

    applyPulledUserData({
      timestamp: '2026-09-12T17:00:00.000Z',
      changes: {
        devotionals: [{
          id: 'series-1',
          updatedAt: '2026-09-12T17:00:00.000Z',
          deleted: false,
          data: {
            archivedAt: null,
            archivedStateAt: '2026-09-12T17:00:00.000Z',
            clientUpdatedAt: '2026-09-12T17:00:00.000Z',
          },
        }],
      },
    });

    const state = useUnfoldStore.getState();
    expect(state.currentDevotionalId).toBe('series-1');
    expect(state.devotionals[0]).toMatchObject({
      archivedAt: null,
      archivedStateAt: '2026-09-12T17:00:00.000Z',
    });
    expect(state.devotionals[0]?.days[0]).toMatchObject({
      isRead: true,
      readAt: '2026-09-11T12:00:00.000Z',
    });
  });

  // 2026-10-09 release audit round 5: a shell a pull built without series
  // dates carries this phone's guess for its creation, and a full sync ranked
  // that guess above a newer series started on another device. After a full
  // sync that newer series, held here, is the series the server writes.
  it('ranks a held series by the creation time the full sync returned for it', () => {
    useUnfoldStore.setState({
      devotionals: [
        localSeries({ createdAt: '2026-10-09T13:00:00.000Z', archivedAt: LOCAL_ARCHIVE_AT, archivedStateAt: LOCAL_ARCHIVE_AT }),
        localSeries({ id: 'series-2', createdAt: '2026-09-12T18:00:00.000Z', days: [] }),
      ],
      currentDevotionalId: null,
    });

    applyPulledUserData({
      timestamp: '2026-09-12T19:00:00.000Z',
      changes: {
        devotionals: [{
          id: 'series-1',
          updatedAt: '2026-09-12T17:00:00.000Z',
          deleted: false,
          data: {
            createdAt: '2026-09-01T00:00:00.000Z',
            archivedAt: null,
            archivedStateAt: '2026-09-12T17:00:00.000Z',
            clientUpdatedAt: '2026-09-12T17:00:00.000Z',
          },
        }],
      },
    });

    expect(useUnfoldStore.getState().currentDevotionalId).toBe('series-2');
  });

  it('remembers a series another device deleted, so a pull already out cannot restore it', () => {
    resetDeletedSeriesForTesting();
    useUnfoldStore.setState({ devotionals: [localSeries()], currentDevotionalId: 'series-1' });

    applyPulledUserData({
      timestamp: '2026-09-12T19:00:00.000Z',
      changes: {
        devotionals: [{ id: 'series-1', updatedAt: '2026-09-12T18:00:00.000Z', deleted: true, data: {} }],
      },
    });

    expect(useUnfoldStore.getState().devotionals).toEqual([]);
    expect(wasSeriesDeleted('series-1')).toBe(true);
    resetDeletedSeriesForTesting();
  });

  // Round 7 too: once the server acknowledged a delete made here, nothing on
  // this phone said the series was deleted.
  it('remembers a series deleted here after its delete leaves the outbox', () => {
    resetDeletedSeriesForTesting();
    useUnfoldStore.setState({ devotionals: [localSeries()], currentDevotionalId: 'series-1' });

    useUnfoldStore.getState().removeDevotional('series-1');
    replaceSyncOutbox([]);

    expect(wasSeriesDeleted('series-1')).toBe(true);
    expect(wasSeriesDeleted('series-2')).toBe(false);
    resetDeletedSeriesForTesting();
  });

  // Round 7 again: a full sync that was out when the delete applied answered
  // with the older live row, and inserted it.
  it.each([0, 100])('rejects stale rows and accepts newer rows after %i later deletes', (laterDeletes) => {
    resetDeletedSeriesForTesting();
    useUnfoldStore.setState({ devotionals: [localSeries()], currentDevotionalId: 'series-1' });
    useUnfoldStore.getState().removeDevotional('series-1');
    const deletedAtMs = Date.parse(peekSyncOutbox().find((change) => change.deleted && change.id === 'series-1')?.clientUpdatedAt ?? '');
    replaceSyncOutbox([]);
    const at = (offsetMs: number) => new Date(deletedAtMs + offsetMs).toISOString();
    for (let index = 0; index < laterDeletes; index += 1) {
      rememberDeletedSeries(`series-later-${index}`, at(index + 1));
    }
    const liveRow = (updatedAt: string) => ({
      id: 'series-1',
      updatedAt,
      deleted: false,
      data: { title: 'Stillness', totalDays: 14, currentDay: 4, createdAt: '2026-09-01T00:00:00.000Z', generationMode: 'progressive', clientUpdatedAt: updatedAt },
    });

    applyPulledUserData({ timestamp: at(1_000), changes: { devotionals: [liveRow(at(-60_000))] } });
    expect(useUnfoldStore.getState().devotionals.some((row) => row.id === 'series-1')).toBe(false);

    applyPulledUserData({ timestamp: at(120_000), changes: { devotionals: [liveRow(at(60_000))] } });
    expect(useUnfoldStore.getState().devotionals.some((row) => row.id === 'series-1')).toBe(true);
    resetDeletedSeriesForTesting();
  });

  it('does not restore a stale remote resume or steal a different live selection', () => {
    useUnfoldStore.setState({
      devotionals: [
        localSeries({ archivedAt: LOCAL_ARCHIVE_AT, archivedStateAt: LOCAL_ARCHIVE_AT }),
        localSeries({ id: 'series-2', title: 'Other' }),
      ],
      currentDevotionalId: 'series-2',
    });

    applyPulledUserData({
      timestamp: OLDER_AT,
      changes: {
        devotionals: [{
          id: 'series-1',
          updatedAt: OLDER_AT,
          deleted: false,
          data: {
            archivedAt: null,
            archivedStateAt: OLDER_AT,
            clientUpdatedAt: OLDER_AT,
          },
        }],
      },
    });

    const state = useUnfoldStore.getState();
    expect(state.currentDevotionalId).toBe('series-2');
    expect(state.devotionals.find((item) => item.id === 'series-1')).toMatchObject({
      archivedAt: LOCAL_ARCHIVE_AT,
      archivedStateAt: LOCAL_ARCHIVE_AT,
    });
  });

  it('selects the newest accepted remote resume when several arrive', () => {
    useUnfoldStore.setState({
      devotionals: [
        localSeries({ archivedAt: LOCAL_ARCHIVE_AT, archivedStateAt: LOCAL_ARCHIVE_AT }),
        localSeries({
          id: 'series-2',
          title: 'Other',
          archivedAt: LOCAL_ARCHIVE_AT,
          archivedStateAt: LOCAL_ARCHIVE_AT,
        }),
      ],
      currentDevotionalId: null,
    });

    applyPulledUserData({
      timestamp: '2026-09-12T18:00:00.000Z',
      changes: {
        devotionals: [
          {
            id: 'series-1',
            updatedAt: '2026-09-12T17:00:00.000Z',
            deleted: false,
            data: {
              archivedAt: null,
              archivedStateAt: '2026-09-12T17:00:00.000Z',
              clientUpdatedAt: '2026-09-12T17:00:00.000Z',
            },
          },
          {
            id: 'series-2',
            updatedAt: '2026-09-12T18:00:00.000Z',
            deleted: false,
            data: {
              archivedAt: null,
              archivedStateAt: '2026-09-12T18:00:00.000Z',
              clientUpdatedAt: '2026-09-12T18:00:00.000Z',
            },
          },
        ],
      },
    });

    expect(useUnfoldStore.getState().currentDevotionalId).toBe('series-2');
  });

  it('does not archive a sibling series that the user did not end', () => {
    useUnfoldStore.setState({
      devotionals: [
        localSeries({ archivedAt: LOCAL_ARCHIVE_AT, archivedStateAt: LOCAL_ARCHIVE_AT }),
        localSeries({ id: 'series-2', title: 'Other' }),
      ],
      currentDevotionalId: 'series-2',
    });

    applyPulledUserData({
      timestamp: REMOTE_ARCHIVE_AT,
      changes: {
        devotionals: [{
          id: 'series-1',
          updatedAt: REMOTE_ARCHIVE_AT,
          deleted: false,
          data: {
            archivedAt: REMOTE_ARCHIVE_AT,
            archivedStateAt: REMOTE_ARCHIVE_AT,
            clientUpdatedAt: REMOTE_ARCHIVE_AT,
          },
        }],
      },
    });

    const state = useUnfoldStore.getState();
    expect(state.currentDevotionalId).toBe('series-2');
    expect(state.devotionals.find((item) => item.id === 'series-2')?.archivedAt).toBeUndefined();
  });

  // "Continue this series" on another device resumes series-1 at once and
  // pauses series-2 on the same clock through its outbox, which can drain
  // later. One pull carrying both moves Today to series-1. In separate pulls
  // the resume no longer reads as newer once the pause lands, but series-1 is
  // then the series the server writes, and a full sync holds every series.
  it.each([
    ['separate pulls', 'series-1'],
    ['one pull', 'series-1'],
  ] as const)('follows a series resumed elsewhere only when the pause arrives in one pull with it: %s', (order, landsOn) => {
    useUnfoldStore.setState({
      devotionals: [
        localSeries({ archivedAt: LOCAL_ARCHIVE_AT, archivedStateAt: LOCAL_ARCHIVE_AT }),
        localSeries({ id: 'series-2', title: 'Other', createdAt: '2026-09-05T00:00:00.000Z' }),
      ],
      currentDevotionalId: 'series-2',
    });
    const resume = {
      id: 'series-1', updatedAt: REMOTE_ARCHIVE_AT, deleted: false,
      data: { archivedAt: null, archivedStateAt: REMOTE_ARCHIVE_AT, clientUpdatedAt: '2026-09-11T12:00:00.000Z' },
    };
    const pause = {
      id: 'series-2', updatedAt: REMOTE_ARCHIVE_AT, deleted: false,
      data: { archivedAt: REMOTE_ARCHIVE_AT, archivedStateAt: REMOTE_ARCHIVE_AT, clientUpdatedAt: '2026-09-11T12:00:00.000Z' },
    };

    if (order === 'separate pulls') {
      applyPulledUserData({ timestamp: REMOTE_ARCHIVE_AT, changes: { devotionals: [resume] } });
      // The pause has not reached the server yet: series-2 is still live here.
      expect(useUnfoldStore.getState().currentDevotionalId).toBe('series-2');
      applyPulledUserData({ timestamp: '2026-09-12T16:05:00.000Z', changes: { devotionals: [pause] } });
    } else {
      applyPulledUserData({ timestamp: REMOTE_ARCHIVE_AT, changes: { devotionals: [resume, pause] } });
    }

    const state = useUnfoldStore.getState();
    expect(state.currentDevotionalId).toBe(landsOn);
    expect(state.devotionals.find((item) => item.id === 'series-2')).toMatchObject({
      archivedAt: REMOTE_ARCHIVE_AT, archivedStateAt: REMOTE_ARCHIVE_AT, currentDay: 4,
    });
    expect(state.devotionals.find((item) => item.id === 'series-1')?.days[0]).toMatchObject({ isRead: true });
  });
});
