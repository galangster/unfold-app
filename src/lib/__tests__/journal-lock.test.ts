import { AppState, Platform } from 'react-native';
import { isJournalLocked, JOURNAL_LOCK_KEY, openJournal, setJournalLock, unlocksWith, useJournalLock } from '@/lib/journal-lock';
import { mmkvStorage } from '@/lib/mmkv-storage';

const mockAuth = {
  SecurityLevel: { NONE: 0, SECRET: 1, BIOMETRIC_WEAK: 2, BIOMETRIC_STRONG: 3 },
  AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2, IRIS: 3 },
  getEnrolledLevelAsync: jest.fn(),
  supportedAuthenticationTypesAsync: jest.fn(),
  authenticateAsync: jest.fn(),
};
jest.mock('expo-local-authentication', () => new Proxy({}, {
  get: (_, name) => {
    if (name === '__esModule') return true;
    return mockAuth[name as keyof typeof mockAuth];
  },
}));
let mockHasModule = true;
jest.mock('expo', () => ({ requireOptionalNativeModule: () => (mockHasModule ? {} : null) }));
jest.mock('react-native', () => {
  const listeners: ((state: string) => void)[] = [];
  return { AppState: { currentState: 'active', addEventListener: (_: string, listener: (state: string) => void) => { listeners.push(listener); return { remove: () => {} }; }, tell: (state: string) => listeners.forEach((listener) => listener(state)) }, Platform: { OS: 'ios' } };
});

const phone = (state: string) => (AppState as unknown as { tell: (state: string) => void }).tell(state);
const locked = () => isJournalLocked(useJournalLock.getState());

beforeEach(() => {
  mockHasModule = true;
  Platform.OS = 'ios';
  mockAuth.getEnrolledLevelAsync.mockResolvedValue(3);
  mockAuth.supportedAuthenticationTypesAsync.mockResolvedValue([2]);
  mockAuth.authenticateAsync.mockReset().mockResolvedValue({ success: true });
  mmkvStorage.removeItem(JOURNAL_LOCK_KEY);
  useJournalLock.setState({ enabled: false, opened: false, timesLeft: 0 });
});

describe('the lock on the journal', () => {
  it.each([[null, false], ['false', false], ['true', true], ['', true], ['tr', true]])('starts from what the phone kept: %p', (kept, shut) => {
    jest.isolateModules(() => {
      const { mmkvStorage: storage } = require('@/lib/mmkv-storage') as typeof import('@/lib/mmkv-storage');
      if (kept === null) storage.removeItem(JOURNAL_LOCK_KEY);
      else storage.setItem(JOURNAL_LOCK_KEY, kept);
      const { isLockedNow } = require('@/lib/journal-lock') as typeof import('@/lib/journal-lock');
      expect(isLockedNow()).toBe(shut);
    });
  });

  it('is turned on only by the reader, and does not shut the page they are on', async () => {
    mockAuth.authenticateAsync.mockResolvedValueOnce({ success: false, error: 'user_cancel' });
    expect(await setJournalLock(true)).toBe(false);
    expect(useJournalLock.getState().enabled).toBe(false);

    expect(await setJournalLock(true)).toBe(true);
    expect(mmkvStorage.getItem(JOURNAL_LOCK_KEY)).toBe('true');
    expect(locked()).toBe(false);
  });

  it('is not turned off by someone else holding an open phone', async () => {
    await setJournalLock(true);
    mockAuth.authenticateAsync.mockResolvedValueOnce({ success: false, error: 'user_cancel' });
    expect(await setJournalLock(false)).toBe(false);
    expect(useJournalLock.getState().enabled).toBe(true);
  });

  it('locks when the app is left, but not for a prompt or the app switcher', async () => {
    await setJournalLock(true);
    phone('inactive');
    phone('active');
    expect(locked()).toBe(false);
    phone('background');
    phone('active');
    expect(locked()).toBe(true);
    await openJournal();
    expect(locked()).toBe(false);
  });

  it('asks once for several pages, and stays shut after a no', async () => {
    useJournalLock.setState({ enabled: true });
    mockAuth.authenticateAsync.mockResolvedValueOnce({ success: false, error: 'user_cancel' });
    await Promise.all([openJournal(), openJournal()]);
    expect(mockAuth.authenticateAsync).toHaveBeenCalledTimes(1);
    expect(locked()).toBe(true);
  });

  it('does not open on a yes that comes after the app was left', async () => {
    useJournalLock.setState({ enabled: true });
    mockAuth.authenticateAsync.mockImplementationOnce(async () => { phone('background'); return { success: true }; });
    await openJournal();
    expect(locked()).toBe(true);
  });

  it('stays shut when the phone fails to ask', async () => {
    useJournalLock.setState({ enabled: true });
    mockAuth.getEnrolledLevelAsync.mockRejectedValueOnce(new Error('busy'));
    mockAuth.authenticateAsync.mockRejectedValueOnce(new Error('busy'));
    await openJournal();
    expect(locked()).toBe(true);
  });

  it('never keeps a reader out of a phone that has no passcode', async () => {
    useJournalLock.setState({ enabled: true });
    mockAuth.getEnrolledLevelAsync.mockResolvedValue(0);
    await openJournal();
    expect(mockAuth.authenticateAsync).not.toHaveBeenCalled();
    expect(useJournalLock.getState().enabled).toBe(false);
  });

  it('can be turned off once the phone has no passcode, and not turned on', async () => {
    useJournalLock.setState({ enabled: true });
    mockAuth.getEnrolledLevelAsync.mockResolvedValue(0);
    expect(await setJournalLock(false)).toBe(true);
    expect(useJournalLock.getState().enabled).toBe(false);
    expect(await setJournalLock(true)).toBe(false);
    expect(mockAuth.authenticateAsync).not.toHaveBeenCalled();
  });

  it('opens in a build from before the lock', async () => {
    useJournalLock.setState({ enabled: true });
    mockHasModule = false;
    expect(await unlocksWith()).toBe('nothing');
    await openJournal();
    expect(locked()).toBe(false);
  });

  it('asks afresh on return, even when the phone never answered the first time', async () => {
    useJournalLock.setState({ enabled: true });
    mockAuth.authenticateAsync.mockImplementationOnce(() => new Promise(() => {}));
    void openJournal();
    await Promise.resolve();
    phone('background');
    await openJournal();
    expect(locked()).toBe(false);
  });

  it('opens on an Android phone that asks on a page of its own', async () => {
    Platform.OS = 'android';
    useJournalLock.setState({ enabled: true });
    mockAuth.authenticateAsync.mockImplementationOnce(async () => { phone('background'); return { success: true }; });
    await openJournal();
    expect(locked()).toBe(false);
    phone('background');
    expect(locked()).toBe(true);
  });

  it('names what the phone opens with', async () => {
    expect(await unlocksWith()).toBe('Face ID');
    mockAuth.supportedAuthenticationTypesAsync.mockResolvedValueOnce([1]);
    expect(await unlocksWith()).toBe('Touch ID');
    mockAuth.getEnrolledLevelAsync.mockResolvedValueOnce(1);
    expect(await unlocksWith()).toBe('your passcode');
    Platform.OS = 'android';
    expect(await unlocksWith()).toBe('your face');
    mockAuth.supportedAuthenticationTypesAsync.mockResolvedValueOnce([1, 2]);
    expect(await unlocksWith()).toBe('your fingerprint');
  });

  it('says screen lock on an Android phone', () => {
    Platform.OS = 'android';
    jest.isolateModules(() => expect(require('@/lib/journal-lock').PASSCODE).toBe('screen lock'));
  });
});
