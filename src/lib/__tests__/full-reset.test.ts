/* eslint-disable import/first */
const mockStore = new Map<string, string>();
let mockDeviceId = 'old-device-id';
/** Top-level entries of the cache directory as readDirectoryAsync reports them. */
const mockCacheEntries: string[] = [];
const mockVoiceFileDelete = jest.fn();
const mockVoiceDirectoryDelete = jest.fn();
const mockClearDeviceCredential = jest.fn(async () => undefined);

jest.mock('../feature-announcements', () => ({ FEATURE_ANNOUNCEMENTS_KEY: 'feature-announcements' }));
jest.mock('../ambient-audio', () => ({ disposeAmbientAudio: jest.fn() }));
jest.mock('../ambient-audio-state', () => ({
  AMBIENT_AUDIO_PERSIST_NAME: 'ambient-audio-state',
  AMBIENT_AUDIO_INITIAL_STATE: { status: 'off' },
  useAmbientAudioState: { getState: () => ({ patch: jest.fn() }) },
}));

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA256' },
  digest: jest.fn(),
  randomUUID: jest.fn(),
}));
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('expo-file-system', () => {
  class MockFile {
    exists = true;
    uri: string;
    constructor(...parts: (string | { uri?: string })[]) {
      this.uri = parts.map((part) => typeof part === 'string' ? part : part.uri ?? '').join('/');
    }
    delete() { mockVoiceFileDelete(this.uri); }
  }
  return {
    File: MockFile,
    Directory: class {
      exists = true;
      uri = 'file:///documents/voice-check-ins';
      create = jest.fn();
      delete() { mockVoiceDirectoryDelete(); }
    },
    Paths: { document: { uri: 'file:///documents' } },
  };
});

jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///documents/',
  cacheDirectory: 'file:///cache/',
  deleteAsync: jest.fn(async () => undefined),
  readDirectoryAsync: jest.fn(async () => [...mockCacheEntries]),
}));

jest.mock('../device-credential', () => ({
  ensureDeviceCredential: jest.fn(async () => null),
  clearDeviceCredential: () => mockClearDeviceCredential(),
  getCachedDeviceCredential: () => null,
  authenticatedFetch: (url: string, init?: RequestInit) => fetch(url, init),
}));

jest.mock('../gift-storage', () => ({
  clearGiftSession: jest.fn(async () => undefined),
  clearPendingGiftPurchase: jest.fn(async () => undefined),
}));

const mockResetJournalLock = jest.fn();
jest.mock('../journal-lock', () => ({ JOURNAL_LOCK_KEY: 'journal-lock-enabled', resetJournalLock: () => mockResetJournalLock() }));

const mockForgetPrayed = jest.fn();
jest.mock('../prayed-today', () => ({ forgetPrayed: () => mockForgetPrayed() }));
const mockForgetReturn = jest.fn();
jest.mock('../welcome-back', () => ({ WELCOME_BACK_KEY: 'welcome-back', forgetReturn: () => mockForgetReturn() }));

jest.mock('../mmkv-storage', () => ({
  mmkvStorage: {
    getItem: jest.fn((key: string) => mockStore.get(key) ?? null),
    setItem: jest.fn((key: string, value: string) => mockStore.set(key, value)),
    removeItem: jest.fn((key: string) => mockStore.delete(key)),
  },
  getMmkvKeys: jest.fn(() => Array.from(mockStore.keys())),
  getDeviceId: jest.fn(() => mockDeviceId),
  rotateDeviceId: jest.fn(() => 'new-id'),
  getSharedEncryptionKey: jest.fn(() => 'test-key'),
  purgeRealStoreForRecoveryReset: jest.fn(),
}));

jest.mock('../notifications', () => ({
  cancelAllScheduledNotifications: jest.fn(() => Promise.resolve()),
}));

jest.mock('../companion-chat-store', () => ({
  useCompanionChatStore: {
    getState: jest.fn(() => ({
      clearAllConversations: jest.fn(),
    })),
  },
}));

jest.mock('../store', () => ({
  useUnfoldStore: {
    getState: jest.fn(() => ({
      reset: jest.fn(),
    })),
  },
}));

jest.mock('../bridge-service', () => ({
  clearBridgeCache: jest.fn(),
}));

jest.mock('../examen-service', () => ({
  clearExamenCache: jest.fn(),
}));

jest.mock('../scripture-explain-api', () => ({
  clearScriptureExplainCache: jest.fn(),
}));

jest.mock('../listening/recordings', () => ({ forgetRecordings: jest.fn() }));
jest.mock('../bible-api', () => ({
  clearVerseCache: jest.fn(),
}));

jest.mock('../trial-notification', () => ({
  clearTrialNotificationMirror: jest.fn(),
}));

jest.mock('../bug-logger', () => ({
  clearBugLogEntries: jest.fn(() => Promise.resolve()),
}));

jest.mock('../review-prompt', () => ({
  clearReviewPromptState: jest.fn(() => Promise.resolve()),
}));

jest.mock('../paywall-diagnostics', () => ({
  clearPaywallDiagnosticsFile: jest.fn(() => Promise.resolve()),
}));

jest.mock('../widget-bridge', () => ({
  clearWidgets: jest.fn(),
}));

jest.mock('../revenuecatClient', () => ({
  logoutUser: jest.fn(() => Promise.resolve({ ok: true, data: undefined })),
  invalidateRevenueCatIdentityReadiness: jest.fn(),
  establishRevenueCatIdentityForCurrentDevice: jest.fn(() => Promise.resolve(true)),
}));

jest.mock('../ui-state', () => {
  const clearRevenueCatResolved = jest.fn();
  return {
    useUIState: {
      getState: jest.fn(() => ({ clearRevenueCatResolved })),
    },
  };
});

// full-sync-pull drags NetInfo + the sync graph in; only its key is needed here.
jest.mock('../full-sync-pull', () => ({
  LAST_PULLED_AT_KEY: 'unfold-last-pulled-at',
}));

jest.mock('../logger', () => ({
  logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import {
  performFullLocalReset,
  FULL_RESET_MMKV_KEYS,
  FULL_RESET_MMKV_KEY_PREFIXES,
} from '../full-reset';
import {
  isLocalResetInProgress,
  resetSyncSessionFenceForTesting,
} from '../sync-session-fence';
import { USER_PROFILE_CONFLICT_KEY } from '../user-profile-sync';
import { COPY_MEMORY_KEY_PREFIX, rememberCarriedCues, takeCompletionOrdinal } from '../copy-variation';
import { DELETED_SERIES_KEY, rememberDeletedSeries } from '../deleted-series';
import { LISTENING_DEFAULTS, LISTENING_STORAGE_KEY, useListeningChoices } from '../listening/choices';
import { useListening } from '../listening/player';
import { forgetRecordings } from '../listening/recordings';
import {
  mmkvStorage,
  rotateDeviceId,
  purgeRealStoreForRecoveryReset,
} from '../mmkv-storage';
import * as haptics from '../haptics';
import { cancelAllScheduledNotifications } from '../notifications';
import { useUnfoldStore } from '../store';
import { clearBridgeCache } from '../bridge-service';
import {
  claimNewChatDraft,
  companionDraftKey,
  companionRecordingSlot,
  markCompanionDraftEmptied,
  readCompanionDraft,
  releaseCompanionDraft,
  startCompanionRecording,
  writeCompanionDraft,
} from '../companion-drafts';
import { usePersonalContextEdit } from '../personal-context-edit';
import { clearExamenCache } from '../examen-service';
import { clearScriptureExplainCache } from '../scripture-explain-api';
import { clearVerseCache } from '../bible-api';
import { clearTrialNotificationMirror } from '../trial-notification';
import { clearBugLogEntries } from '../bug-logger';
import { clearReviewPromptState } from '../review-prompt';
import { clearPaywallDiagnosticsFile } from '../paywall-diagnostics';
import { clearWidgets } from '../widget-bridge';
import { clearGiftSession, clearPendingGiftPurchase } from '../gift-storage';
import {
  establishRevenueCatIdentityForCurrentDevice,
  invalidateRevenueCatIdentityReadiness,
  logoutUser,
} from '../revenuecatClient';
import { useUIState } from '../ui-state';
import { PRIMARY_BACKEND_URL } from '../api-config';
import { deleteAsync, readDirectoryAsync } from 'expo-file-system/legacy';

const mockFetch = jest.fn();

function okResponse(body: unknown = { deleted: true }, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

function deletedPaths(): string[] {
  return (deleteAsync as jest.Mock).mock.calls.map(([path]: [string]) => path);
}

beforeEach(() => {
  mockStore.clear();
  mockCacheEntries.length = 0;
  mockDeviceId = 'old-device-id';
  resetSyncSessionFenceForTesting();
  jest.clearAllMocks();
  mockClearDeviceCredential.mockReset();
  mockClearDeviceCredential.mockImplementation(async () => undefined);
  mockFetch.mockReset();
  mockFetch.mockResolvedValue(okResponse());
  global.fetch = mockFetch as unknown as typeof fetch;
});

describe('performFullLocalReset', () => {
  it('removes every enumerated MMKV key', async () => {
    // Seed all listed keys plus a survivor
    for (const key of FULL_RESET_MMKV_KEYS) {
      mockStore.set(key, 'some-value');
    }
    const survivorKey = 'unfold-bible-meta-not-in-list';
    mockStore.set(survivorKey, 'survivor');

    await performFullLocalReset();

    for (const key of FULL_RESET_MMKV_KEYS) {
      expect(mmkvStorage.removeItem).toHaveBeenCalledWith(key);
    }
    // Survivor key should NOT have been removed
    expect(mmkvStorage.removeItem).not.toHaveBeenCalledWith(survivorKey);
    expect(mockStore.has(survivorKey)).toBe(true);
  });

  it('covers the QA reset key set plus the sync/generation bookkeeping keys', () => {
    const required = [
      'unfold-storage',
      'unfold-companion-chat',
      '@unfold_companion_daily',
      '@unfold_exclusive_offer_seen',
      '@unfold_onboarding_offer_seen',
      'inflight-generation-job',
      'initial-generation-request-id',
      'unfold-sync-outbox-v1',
      // A wiped store must never keep a delta cursor for the Today-tab pull.
      'unfold-devotional-pull-cursor',
      // P3-4 item 3: previously survived a reset.
      'unfold-last-pulled-at',
      'generation-migration-v1-complete',
      'generation-arc-reconciliation-v2',
      'onboarding-sample-job-v1',
      'active-dynamic-example',
      '@unfold_voice_check_in_draft_v1',
    ];
    for (const key of required) {
      expect(FULL_RESET_MMKV_KEYS).toContain(key);
    }
    // MMKV INSTANCE ids are not mmkvStorage keys — they must not masquerade
    // in this list (REVM-8); the trial instance is cleared via
    // clearTrialNotificationMirror() in step 5.
    expect(FULL_RESET_MMKV_KEYS).not.toContain('unfold-trial-notification');
  });

  it('forgets the series a new series would replace', () => {
    expect(FULL_RESET_MMKV_KEYS).toContain('replaced-series-v1');
  });

  it('forgets a series switch still waiting for its answer', () => {
    expect(FULL_RESET_MMKV_KEYS).toContain('confirmed-series-resume-v1');
  });

  it('forgets the series deleted on this phone', () => {
    expect(FULL_RESET_MMKV_KEYS).toContain('deleted-series-v1');
  });

  // The delete clocks are also held in memory. A delete after the reset must
  // not write the clocks of the reset account back to storage.
  it('drops the delete clocks held in memory, so a later delete stores only its own', async () => {
    const oldAt = '2026-10-01T00:00:00.000Z';
    const newAt = '2026-10-09T00:00:00.000Z';
    rememberDeletedSeries('series-old', oldAt);
    for (let index = 0; index < 100; index += 1) {
      rememberDeletedSeries(`series-later-${index}`, newAt);
    }
    expect(mockStore.has(DELETED_SERIES_KEY)).toBe(true);

    await performFullLocalReset();
    expect(mockStore.has(DELETED_SERIES_KEY)).toBe(false);

    rememberDeletedSeries('series-new', newAt);
    expect(JSON.parse(mockStore.get(DELETED_SERIES_KEY) ?? 'null')).toEqual({ 'series-new': Date.parse(newAt) });
  });

  it('D13 includes the auto-trial intent key and the completion marker', () => {
    expect(FULL_RESET_MMKV_KEYS).toContain('auto-trial-series-intent-v1');
    expect(FULL_RESET_MMKV_KEYS).toContain('onboarding-completed-reported-v1');
    expect(FULL_RESET_MMKV_KEYS).toContain('sound-effects-enabled');
    expect(FULL_RESET_MMKV_KEYS).toContain('touch-enabled');
    expect(FULL_RESET_MMKV_KEYS).toContain('church-year-choice');
    expect(FULL_RESET_MMKV_KEYS).toContain('success-cue-ledger');
    expect(FULL_RESET_MMKV_KEYS).toContain('@unfold_bible_recent_searches');
  });

  it('takes the lock off a journal that is gone', async () => {
    expect(FULL_RESET_MMKV_KEYS).toContain('journal-lock-enabled');
    await performFullLocalReset();
    expect(mockResetJournalLock).toHaveBeenCalled();
  });

  it('forgets when the reader was last here', async () => {
    expect(FULL_RESET_MMKV_KEYS).toContain('welcome-back');
    await performFullLocalReset();
    expect(mockForgetReturn).toHaveBeenCalled();
    expect(mockForgetPrayed).toHaveBeenCalled();
  });

  it('forgets the profile snapshot the server refused as older', () => {
    expect(USER_PROFILE_CONFLICT_KEY).toEqual(expect.any(String));
    expect(FULL_RESET_MMKV_KEYS).toContain(USER_PROFILE_CONFLICT_KEY);
  });

  it('forgets how someone listened to a reading, and stops one that is being heard', async () => {
    useListeningChoices.setState({ way: 'flame', pace: 0.85, music: false });
    useListening.setState({ status: 'paused' });
    await performFullLocalReset();
    expect(useListeningChoices.getState()).toEqual(LISTENING_DEFAULTS);
    expect(useListening.getState().status).toBe('idle');
    expect(FULL_RESET_MMKV_KEYS).toContain(LISTENING_STORAGE_KEY);
  });

  it('sweeps every rate-limit key by prefix through the live key list and leaves other keys', async () => {
    expect(FULL_RESET_MMKV_KEY_PREFIXES).toContain('@unfold_rate_limits_');
    mockStore.set('@unfold_rate_limits_companion', '{"count":3}');
    mockStore.set('@unfold_rate_limits_tts', '{"count":1}');
    mockStore.set('@unfold_rate_limits_some-future-endpoint', '{"count":9}');
    mockStore.set('unfold-bible-meta-not-in-list', 'survivor');

    await performFullLocalReset();

    expect(mockStore.has('@unfold_rate_limits_companion')).toBe(false);
    expect(mockStore.has('@unfold_rate_limits_tts')).toBe(false);
    expect(mockStore.has('@unfold_rate_limits_some-future-endpoint')).toBe(false);
    expect(mockStore.has('unfold-bible-meta-not-in-list')).toBe(true);
  });

  it('forgets the copy memory: the completion order, each finished day’s order, and the check-in cues', async () => {
    takeCompletionOrdinal(3, { devotionalId: 'series', dayNumber: 1 });
    rememberCarriedCues('midday', {}, [{ dayIndex: 100, cue: 'Tap to check in.' }]);
    const written = Array.from(mockStore.keys()).filter((key) => key.startsWith(COPY_MEMORY_KEY_PREFIX));
    expect(written).toHaveLength(3);
    mockStore.set('unfold-bible-meta-not-in-list', 'survivor');

    await performFullLocalReset();

    expect(Array.from(mockStore.keys()).filter((key) => key.startsWith(COPY_MEMORY_KEY_PREFIX))).toEqual([]);
    expect(mockStore.has('unfold-bible-meta-not-in-list')).toBe(true);
  });

  it('removes orphaned conversation shards even when the chat manifest is absent', async () => {
    mockStore.set('unfold-companion-chat:conversation:orphaned', '{"messages":[{"content":"private draft"}]}');
    mockStore.set('unfold-companion-chat:conversation:interrupted-migration', '{}');
    mockStore.set('unfold-bible-meta-not-in-list', 'survivor');

    await performFullLocalReset();

    expect(mockStore.has('unfold-companion-chat:conversation:orphaned')).toBe(false);
    expect(mockStore.has('unfold-companion-chat:conversation:interrupted-migration')).toBe(false);
    expect(mockStore.has('unfold-bible-meta-not-in-list')).toBe(true);
  });

  it('purges the real store files for recovery sessions (FAP-LIB-2/FAP-X-2)', async () => {
    // During a recovery session every mmkvStorage.removeItem above hits the
    // throwaway namespace, so the reset must ALSO delete the real (encrypted,
    // unopenable) store files on disk. The helper no-ops on normal sessions,
    // so it is safe to call unconditionally.
    await performFullLocalReset();

    expect(purgeRealStoreForRecoveryReset).toHaveBeenCalledTimes(1);
  });

  it('lets the phone vibrate again at once for whoever comes next', async () => {
    mockStore.set('touch-enabled', 'false');
    const allow = jest.spyOn(haptics, 'allowTouch');

    await performFullLocalReset();

    expect(allow).toHaveBeenCalledTimes(1);
    expect(allow).toHaveBeenCalledWith(true);
    allow.mockRestore();
  });

  it('forgets unsent companion drafts, pull marks, and the recording in progress', async () => {
    writeCompanionDraft('conversation-a', 'Half a thought');
    markCompanionDraftEmptied('conversation-b');
    const recording = startCompanionRecording('conversation-a');

    await performFullLocalReset();

    expect(readCompanionDraft('conversation-a')).toBe('');
    expect(companionRecordingSlot(recording)).toBeNull();
    // A pull mark that outlived the reset would delete this text instead of keeping it for the next new chat.
    writeCompanionDraft(companionDraftKey(null), 'For the next new chat');
    claimNewChatDraft('conversation-b');
    releaseCompanionDraft('conversation-b');
    expect(readCompanionDraft(companionDraftKey(null))).toBe('For the next new chat');
  });

  it('forgets what was typed about the reader and not saved', async () => {
    usePersonalContextEdit.setState({ typed: { aboutMe: 'Half a thought' } });
    await performFullLocalReset();
    expect(usePersonalContextEdit.getState().typed).toBeNull();
  });

  it('clears caches, bug log, trial mirror, review marker, diagnostics, widgets, RevenueCat, and rotates identity', async () => {
    await performFullLocalReset();

    expect(clearBridgeCache).toHaveBeenCalledTimes(1);
    expect(clearExamenCache).toHaveBeenCalledTimes(1);
    expect(clearScriptureExplainCache).toHaveBeenCalledTimes(1);
    expect(clearVerseCache).toHaveBeenCalledTimes(1);
    expect(clearTrialNotificationMirror).toHaveBeenCalledTimes(1);
    expect(clearBugLogEntries).toHaveBeenCalledTimes(1);
    expect(clearReviewPromptState).toHaveBeenCalledTimes(1);
    expect(clearPaywallDiagnosticsFile).toHaveBeenCalledTimes(1);
    expect(clearWidgets).toHaveBeenCalledTimes(1);
    expect(clearGiftSession).toHaveBeenCalledTimes(1);
    expect(clearPendingGiftPurchase).toHaveBeenCalledTimes(1);
    expect(invalidateRevenueCatIdentityReadiness).toHaveBeenCalledTimes(1);
    expect(logoutUser).toHaveBeenCalledTimes(1);
    expect(rotateDeviceId).toHaveBeenCalledTimes(1);
    expect(establishRevenueCatIdentityForCurrentDevice).toHaveBeenCalledTimes(1);
    expect(useUIState.getState().clearRevenueCatResolved).toHaveBeenCalled();
  });

  it('invalidates RevenueCat readiness and entitlement resolution before the first await', async () => {
    const order: string[] = [];
    (invalidateRevenueCatIdentityReadiness as jest.Mock).mockImplementationOnce(() => {
      order.push('invalidate');
    });
    (useUIState.getState().clearRevenueCatResolved as jest.Mock).mockImplementationOnce(() => {
      order.push('clear-resolved');
    });
    mockFetch.mockImplementationOnce(async () => {
      order.push('server-erase');
      return okResponse();
    });

    const pending = performFullLocalReset();
    expect(order).toEqual(['invalidate', 'clear-resolved']);
    expect(isLocalResetInProgress()).toBe(true);

    await pending;

    expect(order.indexOf('server-erase')).toBeGreaterThan(order.indexOf('clear-resolved'));
    expect(invalidateRevenueCatIdentityReadiness).toHaveBeenCalledTimes(1);
    expect(useUIState.getState().clearRevenueCatResolved).toHaveBeenCalled();
  });

  it('full reset clears the record', async () => {
    const order: string[] = [];
    mockClearDeviceCredential.mockImplementation(async () => {
      order.push('clear-credential');
    });
    (rotateDeviceId as jest.Mock).mockImplementationOnce(() => {
      order.push('rotate');
      return 'new-id';
    });

    await performFullLocalReset();

    expect(mockClearDeviceCredential).toHaveBeenCalled();
    expect(order.filter((step) => step === 'clear-credential' || step === 'rotate')).toEqual([
      'clear-credential',
      'rotate',
    ]);
  });

  it('invalidates RevenueCat readiness before logout and establishes the new identity after rotation', async () => {
    const order: string[] = [];
    (invalidateRevenueCatIdentityReadiness as jest.Mock).mockImplementationOnce(() => {
      order.push('invalidate');
    });
    (logoutUser as jest.Mock).mockImplementationOnce(async () => {
      order.push('logout');
      return { ok: true, data: undefined };
    });
    (rotateDeviceId as jest.Mock).mockImplementationOnce(() => {
      order.push('rotate');
      return 'new-id';
    });
    (establishRevenueCatIdentityForCurrentDevice as jest.Mock).mockImplementationOnce(async () => {
      order.push('establish');
      return true;
    });

    await performFullLocalReset();

    expect(order).toEqual(['invalidate', 'logout', 'rotate', 'establish']);
  });

  it('cancels every scheduled OS notification before the store reset', async () => {
    const order: string[] = [];
    (cancelAllScheduledNotifications as jest.Mock).mockImplementationOnce(async () => {
      order.push('cancelAll');
    });
    (useUnfoldStore.getState as jest.Mock).mockImplementationOnce(() => ({
      reset: jest.fn(() => order.push('reset')),
    }));

    await performFullLocalReset();

    expect(order.indexOf('cancelAll')).toBeGreaterThanOrEqual(0);
    expect(order.indexOf('reset')).toBeGreaterThan(order.indexOf('cancelAll'));
  });

  it('raises the sync session fence before the first asynchronous reset step and releases it after', async () => {
    let fenceDuringFirstAwait = false;
    mockFetch.mockImplementationOnce(async () => {
      fenceDuringFirstAwait = isLocalResetInProgress();
      return okResponse();
    });

    await performFullLocalReset();

    expect(fenceDuringFirstAwait).toBe(true);
    expect(isLocalResetInProgress()).toBe(false);
  });

  it('leaves no reading behind that was read aloud', async () => {
    await performFullLocalReset();
    expect(forgetRecordings).toHaveBeenCalled();
  });

  it('deletes the persisted voice draft audio during a full reset', async () => {
    mockStore.set('@unfold_voice_check_in_draft_v1', JSON.stringify({
      version: 1,
      idempotencyKey: 'draft-1',
      audioUri: 'file:///documents/draft.m4a',
      durationMs: 5_014,
      capturedAt: '2026-09-08T12:00:00.000Z',
      status: 'failed',
    }));

    await performFullLocalReset();

    expect(mockVoiceFileDelete).toHaveBeenCalledWith('file:///documents/draft.m4a');
    expect(mockVoiceDirectoryDelete).toHaveBeenCalledTimes(1);
    expect(mockStore.has('@unfold_voice_check_in_draft_v1')).toBe(false);
  });

  it('asks the server to erase this device under the OLD identity, before rotating it', async () => {
    const order: string[] = [];
    mockFetch.mockImplementationOnce(async () => {
      order.push('serverErase');
      return okResponse();
    });
    (rotateDeviceId as jest.Mock).mockImplementationOnce(() => {
      order.push('rotate');
      return 'new-id';
    });

    const result = await performFullLocalReset();

    expect(result.serverErase).toEqual({ ok: true });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${PRIMARY_BACKEND_URL}/api/users/me`);
    expect(init.method).toBe('DELETE');
    expect((init.headers as Record<string, string>)['X-Device-ID']).toBe('old-device-id');
    expect(init.signal).toBeDefined();
    expect(order).toEqual(['serverErase', 'rotate']);
  });

  it('a failing server erase never throws and never blocks the local reset', async () => {
    mockFetch.mockRejectedValue(new Error('offline'));

    const result = await performFullLocalReset();

    expect(result.serverErase).toEqual({ ok: false, reason: 'network' });
    expect(useUnfoldStore.getState).toHaveBeenCalled();
    expect(mmkvStorage.removeItem).toHaveBeenCalledWith('unfold-storage');
    expect(clearBugLogEntries).toHaveBeenCalledTimes(1);
    expect(clearWidgets).toHaveBeenCalledTimes(1);
    expect(rotateDeviceId).toHaveBeenCalledTimes(1);
  });

  it('reports a failed or undefined server reply as not confirmed', async () => {
    mockFetch.mockResolvedValueOnce(okResponse({ error: 'nope' }, 500));
    expect((await performFullLocalReset()).serverErase).toEqual({ ok: false, reason: 'http-error', status: 500 });

    // 202 Accepted: queued, not deleted.
    mockFetch.mockResolvedValueOnce(okResponse({}, 202));
    expect((await performFullLocalReset()).serverErase).toEqual({
      ok: false,
      reason: 'unexpected-response',
      status: 202,
    });
    expect(rotateDeviceId).toHaveBeenCalledTimes(2);
  });

  it('accepts a 204 No Content erase as confirmed', async () => {
    mockFetch.mockResolvedValueOnce(okResponse(null, 204));

    expect((await performFullLocalReset()).serverErase).toEqual({ ok: true });
    expect(rotateDeviceId).toHaveBeenCalledTimes(1);
  });

  it('a slow server erase times out and the local reset still completes', async () => {
    mockFetch.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })),
          );
        }),
    );

    const result = await performFullLocalReset({ serverEraseTimeoutMs: 20 });

    expect(result.serverErase).toEqual({ ok: false, reason: 'timeout' });
    expect(rotateDeviceId).toHaveBeenCalledTimes(1);
  });

  it('skips the server erase under an ephemeral recovery identity and reports it', async () => {
    mockDeviceId = 'ephemeral-3f2a';

    const result = await performFullLocalReset();

    expect(mockFetch).not.toHaveBeenCalled();
    expect(result.serverErase).toEqual({ ok: false, reason: 'identity-unavailable' });
    expect(rotateDeviceId).toHaveBeenCalledTimes(1);
  });

  it('a hung RevenueCat logout cannot block the reset', async () => {
    // *Once: jest.clearAllMocks() resets calls, not implementations — a
    // persistent hang here would leak into the next test.
    (logoutUser as jest.Mock).mockImplementationOnce(() => new Promise(() => {}));

    await performFullLocalReset({ revenueCatLogoutTimeoutMs: 20 });

    expect(logoutUser).toHaveBeenCalledTimes(1);
    expect(rotateDeviceId).toHaveBeenCalledTimes(1);
    expect(establishRevenueCatIdentityForCurrentDevice).toHaveBeenCalledTimes(1);
  });

  it('keeps the reset fence closed while the new RevenueCat identity is established', async () => {
    let releaseIdentity!: (value: boolean) => void;
    (establishRevenueCatIdentityForCurrentDevice as jest.Mock).mockImplementationOnce(
      () => new Promise<boolean>((resolve) => {
        releaseIdentity = resolve;
      }),
    );

    const pending = performFullLocalReset();
    await new Promise<void>((resolve) => setImmediate(resolve));
    for (let i = 0; i < 50 && !releaseIdentity; i += 1) {
      await new Promise<void>((resolve) => setImmediate(resolve));
    }

    expect(rotateDeviceId).toHaveBeenCalledTimes(1);
    expect(isLocalResetInProgress()).toBe(true);

    releaseIdentity(true);
    await pending;

    expect(isLocalResetInProgress()).toBe(false);
  });

  it('deletes the profile photo, reading its file name before the store reset wipes it', async () => {
    // A mutable state object: reset() nulls the user the way the real reset
    // does, so a capture that ran after it would find nothing to delete.
    const state = {
      user: { profilePicture: 'profile-avatar-1700000000000.jpg' } as { profilePicture: string | null } | null,
      reset: jest.fn(() => {
        state.user = null;
      }),
    };
    (useUnfoldStore.getState as jest.Mock).mockImplementationOnce(() => state);

    await performFullLocalReset();

    expect(state.reset).toHaveBeenCalledTimes(1);
    expect(deleteAsync).toHaveBeenCalledWith('file:///documents/profile-avatar-1700000000000.jpg', {
      idempotent: true,
    });
  });

  it('resolves a legacy full-URI profile picture to the current document directory', async () => {
    (useUnfoldStore.getState as jest.Mock).mockImplementationOnce(() => ({
      user: { profilePicture: 'file:///var/mobile/old-container/Documents/profile-avatar-5.jpg' },
      reset: jest.fn(),
    }));

    await performFullLocalReset();

    expect(deleteAsync).toHaveBeenCalledWith('file:///documents/profile-avatar-5.jpg', { idempotent: true });
  });

  it('deletes nothing from the document directory when there is no profile photo', async () => {
    (useUnfoldStore.getState as jest.Mock).mockImplementationOnce(() => ({
      user: { profilePicture: null },
      reset: jest.fn(),
    }));

    await performFullLocalReset();

    expect(deletedPaths().some((path) => path.startsWith('file:///documents/'))).toBe(false);
  });

  it('sweeps share cards, exported workbook PDFs and days once read aloud from the cache directory and leaves everything else', async () => {
    mockCacheEntries.push(
      'share-card-1700000000000.png',
      'My Devotional.pdf',
      'Unfold journal 2026-12-25.md',
      'Devotional.PDF',
      'tts_abc123.mp3',
      'tts_cache_meta.json',
      // Survivors: bug-report export, expo-print's scratch directory, unrelated files.
      'unfold-bug-report-2026-09-02.json',
      'Print',
      'some-image.jpg',
      'SQLite',
    );

    await performFullLocalReset();

    expect(readDirectoryAsync).toHaveBeenCalledWith('file:///cache/');
    const deleted = deletedPaths();
    expect(deleted).toContain('file:///cache/share-card-1700000000000.png');
    expect(deleted).toContain('file:///cache/My Devotional.pdf');
    expect(deleted).toContain('file:///cache/Unfold journal 2026-12-25.md');
    expect(deleted).toContain('file:///cache/Devotional.PDF');
    expect(deleted).toContain('file:///cache/tts_abc123.mp3');
    expect(deleted).toContain('file:///cache/tts_cache_meta.json');
    for (const survivor of ['unfold-bug-report-2026-09-02.json', 'Print', 'some-image.jpg', 'SQLite']) {
      expect(deleted).not.toContain(`file:///cache/${survivor}`);
    }
    expect(deleteAsync).toHaveBeenCalledWith(expect.any(String), { idempotent: true });
  });

  it('never touches the Bible SQLite directory', async () => {
    (useUnfoldStore.getState as jest.Mock).mockImplementationOnce(() => ({
      user: { profilePicture: 'profile-avatar-1.jpg' },
      reset: jest.fn(),
    }));
    mockCacheEntries.push('share-card-1.png', 'Series.pdf');

    await performFullLocalReset();

    expect(deletedPaths().length).toBeGreaterThan(0);
    expect(deletedPaths().some((path) => path.includes('SQLite'))).toBe(false);
  });

  it('a failing profile-photo delete or cache listing never aborts the reset', async () => {
    (useUnfoldStore.getState as jest.Mock).mockImplementationOnce(() => ({
      user: { profilePicture: 'profile-avatar-1.jpg' },
      reset: jest.fn(),
    }));
    (deleteAsync as jest.Mock).mockRejectedValueOnce(new Error('EACCES'));
    (readDirectoryAsync as jest.Mock).mockRejectedValueOnce(new Error('no cache dir'));

    await expect(performFullLocalReset()).resolves.toMatchObject({ serverErase: { ok: true } });
    expect(mmkvStorage.removeItem).toHaveBeenCalledWith('unfold-storage');
    expect(rotateDeviceId).toHaveBeenCalledTimes(1);
  });

  it('shares one in-flight reset so a second caller cannot rotate identity twice', async () => {
    let releaseLogout!: () => void;
    (logoutUser as jest.Mock).mockImplementationOnce(
      () => new Promise<void>((resolve) => {
        releaseLogout = resolve;
      }),
    );

    const first = performFullLocalReset();
    const second = performFullLocalReset();
    await new Promise<void>((resolve) => setImmediate(resolve));
    for (let i = 0; i < 50 && !releaseLogout; i += 1) {
      await new Promise<void>((resolve) => setImmediate(resolve));
    }

    expect(first).toBe(second);
    expect(rotateDeviceId).toHaveBeenCalledTimes(0);
    expect(isLocalResetInProgress()).toBe(true);

    releaseLogout();
    await Promise.all([second, first]);

    expect(rotateDeviceId).toHaveBeenCalledTimes(1);
    expect(isLocalResetInProgress()).toBe(false);
  });

  it('a throwing best-effort step (notifications, widgets) never aborts the reset', async () => {
    (cancelAllScheduledNotifications as jest.Mock).mockRejectedValueOnce(new Error('no notification module'));
    (clearWidgets as jest.Mock).mockImplementationOnce(() => {
      throw new Error('no widgets');
    });

    await expect(performFullLocalReset()).resolves.toMatchObject({ serverErase: { ok: true } });
    expect(mmkvStorage.removeItem).toHaveBeenCalledWith('unfold-storage');
    expect(rotateDeviceId).toHaveBeenCalledTimes(1);
  });
});
