jest.mock('../api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://example.test',
  getAuthHeaders: jest.fn(async () => ({ 'Content-Type': 'application/json' })),
}));

jest.mock('../mmkv-storage', () => {
  const store = new Map<string, string>();
  return {
    mmkvStorage: {
      getItem: jest.fn((key: string) => store.get(key) ?? null),
      setItem: jest.fn((key: string, value: string) => store.set(key, value)),
      removeItem: jest.fn((key: string) => store.delete(key)),
    },
    getDeviceId: jest.fn(() => 'test-device'),
    __clearMockStorage: () => store.clear(),
  };
});

import {
  buildUserProfileSyncChange,
  buildUserProfileSyncData,
  buildUserProfileSyncId,
  syncUserProfileToBackend,
} from '../user-profile-sync';
import { drainSyncOutbox, peekSyncOutbox, resetDrainStateForTesting } from '../sync-outbox';
const {
  beginLocalResetSession,
  endLocalResetSession,
  resetSyncSessionFenceForTesting,
} = jest.requireActual('../sync-session-fence') as typeof import('../sync-session-fence');
import { mmkvStorage } from '../mmkv-storage';
import type { UserProfile } from '../store';

const baseUser: UserProfile = {
  name: 'Nick',
  aboutMe: 'Building Unfold',
  personaTraits: [],
  currentSituation: 'launch week',
  emotionalState: '',
  faithImpact: '',
  spiritualSeeking: 'trusting God with the outcome',
  readingDuration: 15,
  devotionalLength: 7,
  reminderTime: '8:00 AM',
  dailyReminderEnabled: true,
  hasCompletedOnboarding: true,
  hasCompletedStyleOnboarding: true,
  isPremium: true,
  fontSize: 'medium',
  writingStyle: {
    tone: 'poetic',
    depth: 'theological',
    faithBackground: 'mature',
    lifeStage: 'building',
  },
  bibleTranslation: 'BSB',
  themeMode: 'dark',
  accentTheme: 'gold',
  readingFont: 'source-serif',
  preferredVoice: 'arman',
  selectedTheme: 'rest',
  selectedType: 'personal',
  relationshipWithGod: 'ups-and-downs',
  bibleFrequency: 'few-times-week',
  growthGoals: ['prayer', 'scripture'],
  obstacles: ['busy'],
};

beforeEach(() => {
  jest.clearAllMocks();
  (jest.requireMock('../mmkv-storage') as { __clearMockStorage: () => void }).__clearMockStorage();
  resetDrainStateForTesting();
  resetSyncSessionFenceForTesting();
});

describe('user profile sync payloads', () => {
  it('tells the server whether the reader wants news, once they have chosen', () => {
    expect(buildUserProfileSyncData(baseUser).settings).not.toHaveProperty('newsNotifications');
    expect(buildUserProfileSyncData({ ...baseUser, newsNotifications: true }).settings).toMatchObject({ newsNotifications: true });
    expect(buildUserProfileSyncData({ ...baseUser, newsNotifications: false }).settings).toMatchObject({ newsNotifications: false });
  });

  it('keeps Companion personality separate from devotional preferences', () => {
    const data = buildUserProfileSyncData({ ...baseUser, companionPersonality: 'thoughtful' });
    expect(data.settings).toMatchObject({ companionPersonality: 'thoughtful', writingStyle: baseUser.writingStyle });
    expect(data).not.toHaveProperty('companionPersonality');
  });
  it('carries what the companion remembers, so it comes back on a new phone', () => {
    const companionMemory = { on: true, readsNotes: false, notes: [{ id: 'a', text: 'You work nights.', at: 1 }] };
    expect(buildUserProfileSyncData({ ...baseUser, companionMemory }).settings).toMatchObject({ companionMemory });
    expect(buildUserProfileSyncData(baseUser).settings).not.toHaveProperty('companionMemory');
  });
  it('normalizes an invalid Companion personality before sync', () => {
    const data = buildUserProfileSyncData({ ...baseUser, companionPersonality: 'unknown' as never });
    expect(data.settings).toMatchObject({ companionPersonality: 'gentle' });
  });
  it('stores generation-writing preferences under sync_users.settings', () => {
    const data = buildUserProfileSyncData(baseUser);

    expect(data).toMatchObject({
      name: 'Nick',
      aboutMe: 'Building Unfold',
      currentSituation: 'launch week',
      spiritualSeeking: 'trusting God with the outcome',
      relationshipWithGod: 'ups-and-downs',
      bibleFrequency: 'few-times-week',
      growthGoals: ['prayer', 'scripture'],
      obstacles: ['busy'],
      settings: {
        writingStyle: {
          tone: 'poetic',
          depth: 'theological',
          faithBackground: 'mature',
          lifeStage: 'building',
        },
        readingDuration: 15,
        devotionalLength: 7,
        dailyReminderEnabled: true,
        bibleTranslation: 'BSB',
        selectedTheme: 'rest',
        selectedType: 'personal',
      },
    });

    // These are local/server-owned or non-column fields and must not be sent as
    // top-level sync_users columns where the backend would drop or ignore them.
    expect(data).not.toHaveProperty('writingStyle');
    expect(data).not.toHaveProperty('isPremium');
    expect(data).not.toHaveProperty('faithImpact');
  });

  it('uses a stable per-device sync_users id', () => {
    expect(buildUserProfileSyncId('device-123')).toBe('user-profile-device-123');
    expect(buildUserProfileSyncChange(baseUser, '2026-05-06T20:00:00.000Z', 'device-123')).toMatchObject({
      table: 'users',
      id: 'user-profile-device-123',
      clientUpdatedAt: '2026-05-06T20:00:00.000Z',
      deleted: false,
    });
  });

  it('enqueues the profile push when the direct network call fails, then drains it later', async () => {
    const mockFetch = jest
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          results: [{
            table: 'users',
            id: 'user-profile-test-device',
            status: 'accepted',
            serverUpdatedAt: '2026-05-06T20:00:00.000Z',
          }],
        }),
      });
    global.fetch = mockFetch as unknown as typeof fetch;

    await expect(syncUserProfileToBackend(baseUser, '2026-05-06T20:00:00.000Z')).rejects.toThrow('offline');

    expect(peekSyncOutbox()).toHaveLength(1);
    expect(peekSyncOutbox()[0]).toMatchObject({
      table: 'users',
      id: 'user-profile-test-device',
      clientUpdatedAt: '2026-05-06T20:00:00.000Z',
    });

    await drainSyncOutbox();

    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(peekSyncOutbox()).toHaveLength(0);
  });

  describe('a profile the server refuses because it holds a newer row', () => {
    const STALE = '2026-05-06T20:00:00.000Z';
    const SERVER = '2026-05-06T20:00:00.004Z';
    const profileResult = (status: 'accepted' | 'conflict' | 'rejected') => ({
      ok: true,
      json: async () => ({
        results: [{
          table: 'users',
          requestedId: 'user-profile-test-device',
          id: 'user-profile-test-device',
          status,
          serverUpdatedAt: SERVER,
          ...(status === 'conflict'
            ? { serverData: { id: 'user-profile-test-device', clientUpdatedAt: SERVER, updatedAt: SERVER } }
            : {}),
          ...(status === 'rejected' ? { reason: 'internal error' } : {}),
        }],
      }),
    });

    it('settles the conflicted snapshot instead of queueing it for retry', async () => {
      global.fetch = jest.fn().mockResolvedValueOnce(profileResult('conflict')) as unknown as typeof fetch;

      await expect(syncUserProfileToBackend(baseUser, STALE)).resolves.toBeUndefined();

      expect(peekSyncOutbox()).toHaveLength(0);
    });

    it('does not re-send the conflicted snapshot on later app opens', async () => {
      const mockFetch = jest.fn(async () => profileResult('conflict'));
      global.fetch = mockFetch as unknown as typeof fetch;

      // Each open drains the outbox on mount, then the profile hook pushes the
      // persisted profile with its persisted stamp.
      for (let open = 0; open < 3; open += 1) {
        resetDrainStateForTesting();
        await drainSyncOutbox();
        await syncUserProfileToBackend(baseUser, STALE).catch(() => undefined);
      }

      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(peekSyncOutbox()).toHaveLength(0);
    });

    it('still sends a newer edit, and a rejected edit stays queued', async () => {
      const NEWER = '2026-05-07T08:00:00.000Z';
      const NEWEST = '2026-05-07T09:00:00.000Z';
      const mockFetch = jest
        .fn()
        .mockResolvedValueOnce(profileResult('conflict'))
        .mockResolvedValueOnce(profileResult('accepted'))
        .mockResolvedValueOnce(profileResult('rejected'));
      global.fetch = mockFetch as unknown as typeof fetch;

      await syncUserProfileToBackend(baseUser, STALE);
      await syncUserProfileToBackend({ ...baseUser, aboutMe: 'A newer focus' }, NEWER);
      await expect(
        syncUserProfileToBackend({ ...baseUser, aboutMe: 'The newest focus' }, NEWEST),
      ).rejects.toThrow('User profile sync rejected');

      expect(mockFetch).toHaveBeenCalledTimes(3);
      expect(peekSyncOutbox()).toEqual([
        expect.objectContaining({ table: 'users', clientUpdatedAt: NEWEST }),
      ]);
    });

    it('keeps the newest refused stamp when an older conflict reply lands last', async () => {
      const NEWER = '2026-05-06T20:00:00.002Z';
      const replies: Array<(value: unknown) => void> = [];
      const mockFetch = jest.fn((): Promise<unknown> => new Promise((resolve) => replies.push(resolve)));
      global.fetch = mockFetch as unknown as typeof fetch;

      const older = syncUserProfileToBackend(baseUser, STALE);
      const newer = syncUserProfileToBackend({ ...baseUser, aboutMe: 'A newer focus' }, NEWER);
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(replies).toHaveLength(2);

      replies[1](profileResult('conflict'));
      await newer;
      replies[0](profileResult('conflict'));
      await older;

      // The next app open pushes the persisted newer profile again.
      mockFetch.mockImplementation(async () => profileResult('conflict'));
      await syncUserProfileToBackend({ ...baseUser, aboutMe: 'A newer focus' }, NEWER);

      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(peekSyncOutbox()).toHaveLength(0);
    });
  });

  it('does not enqueue a delayed profile failure after the captured session is reset', async () => {
    let rejectPush!: (reason: Error) => void;
    const mockFetch = jest.fn(
      () => new Promise<never>((_resolve, reject) => {
        rejectPush = reject;
      }),
    );
    global.fetch = mockFetch as unknown as typeof fetch;

    const pending = syncUserProfileToBackend(baseUser, '2026-05-06T20:00:00.000Z').catch(() => undefined);
    await new Promise<void>((resolve) => setImmediate(resolve));

    const resetToken = beginLocalResetSession();
    (mmkvStorage as any).__clearMockStorage?.();
    endLocalResetSession(resetToken);
    rejectPush(new Error('offline'));
    await pending;

    expect(peekSyncOutbox()).toHaveLength(0);
  });
});
