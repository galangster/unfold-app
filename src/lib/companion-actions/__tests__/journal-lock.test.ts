jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()) }));
jest.mock('expo-application', () => ({}));
jest.mock('@/lib/notifications', () => ({}));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn(), logBugEvent: jest.fn() }));
jest.mock('expo-crypto', () => ({ CryptoDigestAlgorithm: { SHA256: 'SHA256' }, digest: jest.fn(), randomUUID: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: jest.fn(), Directory: jest.fn(), Paths: { document: { uri: '' } } }));
jest.mock('expo-file-system/legacy', () => ({ documentDirectory: '', cacheDirectory: '' }));

import { SETTING_ACTIONS } from '../settings';
import { WRITING_ACTIONS } from '../writing';
import type { ActionContext } from '../types';
import { useUnfoldStore } from '@/lib/store';
import { openJournal, setJournalLock, unlocksWith, useJournalLock } from '@/lib/journal-lock';

jest.mock('@/lib/journal-lock', () => ({ ...jest.requireActual('@/lib/journal-lock'), setJournalLock: jest.fn(async () => true), openJournal: jest.fn(async () => {}), unlocksWith: jest.fn(async () => 'Face ID') }));

const lock = (args: Record<string, boolean>) => SETTING_ACTIONS.find(({ id }) => id === 'journal.lock')!.run(args, {} as ActionContext);

describe('locking the journal from the chat', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useJournalLock.setState({ enabled: false, opened: false });
  });

  it('locks it, and can take that back', async () => {
    expect(await lock({ on: true })).toMatchObject({
      state: 'done', detail: 'On', undo: { id: 'journal.lock', args: { on: false } },
      text: expect.stringMatching(/^It locks when you leave the app.*I can’t look in your entries, prayers or notebook, only at highlights and Bible notes\./),
    });
    expect(setJournalLock).toHaveBeenCalledWith(true);
  });

  it('unlocks it only when the phone knows the reader', async () => {
    useJournalLock.setState({ enabled: true });
    expect(await lock({ on: false })).toMatchObject({ state: 'done', detail: 'Off' });
    (setJournalLock as jest.Mock).mockResolvedValueOnce(false);
    expect(await lock({ on: false })).toMatchObject({ state: 'dismissed', text: 'It stays locked.' });
  });

  it.each(['note.delete', 'prayer.answered'])('%s says nothing of a locked journal, and goes on once it is open', async (id) => {
    useUnfoldStore.setState({
      notes: [{ id: 'n1', title: '', content: 'Quiet words', createdAt: '2026-12-24', updatedAt: '2026-12-24' }] as never,
      journalEntries: [{ id: 'e1', devotionalId: 'd', dayNumber: 1, content: '', prayerRequests: [{ id: 'p1', text: 'Quiet words', isAnswered: false, createdAt: '2026-12-24' }] }] as never,
    });
    const ask = () => WRITING_ACTIONS.find((action) => action.id === id)!.run({}, {} as ActionContext);
    useJournalLock.setState({ enabled: true });
    const answer = await ask();
    expect(openJournal).toHaveBeenCalledTimes(1);
    expect(answer.state).toBe('dismissed');
    expect(JSON.stringify(answer)).not.toContain('Quiet words');
    (openJournal as jest.Mock).mockImplementationOnce(async () => useJournalLock.setState({ opened: true }));
    expect(JSON.stringify(await ask())).toContain('Quiet words');
  });

  it('says so when the reader said no, or the phone has no passcode', async () => {
    (setJournalLock as jest.Mock).mockResolvedValueOnce(false);
    expect(await lock({ on: true })).toMatchObject({ state: 'dismissed' });
    (unlocksWith as jest.Mock).mockResolvedValueOnce('nothing');
    expect(await lock({ on: true })).toMatchObject({ state: 'failed', text: expect.stringContaining('passcode') });
    expect(setJournalLock).toHaveBeenCalledTimes(1);
  });
});
