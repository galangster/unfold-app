/**
 * The lock on the journal. It is kept on this phone and never synced: another
 * phone may have no Face ID or passcode to open it with. The words themselves
 * are stored as before. The lock keeps them from someone holding the phone.
 */
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';
import { logger } from '@/lib/logger';
import { mmkvStorage } from '@/lib/mmkv-storage';

export const JOURNAL_LOCK_KEY = 'journal-lock-enabled';

/** What the phone opens with. */
export type UnlocksWith = 'Face ID' | 'Touch ID' | 'your face' | 'your fingerprint' | 'your passcode' | 'your screen lock' | 'nothing';

/** What this kind of phone calls the code that opens it. */
export const PASSCODE = Platform.OS === 'android' ? 'screen lock' : 'passcode';

interface JournalLockState {
  /** The reader has turned the lock on. */
  enabled: boolean;
  /** Opened since the app was last left. */
  opened: boolean;
  /** How often the app has been left, so that each return can ask once. */
  timesLeft: number;
}

/** Off only when nothing was ever stored, or `false` was. A damaged value keeps the journal shut. */
function storedLock(): boolean {
  const stored = mmkvStorage.getItem(JOURNAL_LOCK_KEY);
  return stored != null && stored !== 'false';
}

export const useJournalLock = create<JournalLockState>(() => ({ enabled: storedLock(), opened: false, timesLeft: 0 }));

export const isJournalLocked = ({ enabled, opened }: JournalLockState) => enabled && !opened;

/** The same, for code that runs outside a component. */
export const isLockedNow = () => isJournalLocked(useJournalLock.getState());

let asking = false;
let opening: Promise<void> | null = null;

// On an iPhone the prompt makes the app inactive, never background. Some Android
// phones ask on a page of their own, and that must not count as leaving.
AppState.addEventListener('change', (state) => {
  if (state !== 'background') return;
  if (asking && Platform.OS === 'android') {
    useJournalLock.setState({ opened: false });
    return;
  }
  opening = null;
  useJournalLock.setState(({ timesLeft }) => ({ opened: false, timesLeft: timesLeft + 1 }));
});

function store(enabled: boolean): void {
  mmkvStorage.setItem(JOURNAL_LOCK_KEY, String(enabled));
  // Whoever just turned it on proved who they are.
  useJournalLock.setState({ enabled, opened: enabled });
}

type LocalAuthentication = typeof import('expo-local-authentication');

/** Null in a build from before the lock, where loading it would stop the app. */
function localAuthentication(): LocalAuthentication | null {
  const { requireOptionalNativeModule } = require('expo') as typeof import('expo');
  if (!requireOptionalNativeModule('ExpoLocalAuthentication')) return null;
  return require('expo-local-authentication') as LocalAuthentication;
}

export async function unlocksWith(): Promise<UnlocksWith> {
  const auth = localAuthentication();
  if (!auth) return 'nothing';
  const level = await auth.getEnrolledLevelAsync();
  if (level === auth.SecurityLevel.NONE) return 'nothing';
  if (level === auth.SecurityLevel.SECRET) return `your ${PASSCODE}`;
  const kinds = await auth.supportedAuthenticationTypesAsync();
  const byFace = kinds.includes(auth.AuthenticationType.FACIAL_RECOGNITION);
  if (Platform.OS === 'ios') return byFace ? 'Face ID' : 'Touch ID';
  // A phone with both chooses for itself, most often the finger.
  return kinds.includes(auth.AuthenticationType.FINGERPRINT) || !byFace ? 'your fingerprint' : 'your face';
}

/** Face ID or Touch ID, and the passcode when neither works. */
async function isReader(promptMessage: string): Promise<boolean> {
  asking = true;
  try {
    const result = await localAuthentication()?.authenticateAsync({ promptMessage });
    return result?.success === true;
  } catch (error) {
    logger.warn('[JournalLock] The phone could not ask', { error: String(error) });
    return false;
  } finally {
    asking = false;
  }
}

/**
 * Without a passcode the phone has no way to ask, and the journal would stay
 * shut for good. Taking the passcode off needs the passcode.
 */
async function cannotAsk(): Promise<boolean> {
  try {
    return await unlocksWith() === 'nothing';
  } catch (error) {
    logger.warn('[JournalLock] The phone did not say how it unlocks', { error: String(error) });
    return false;
  }
}

async function open(): Promise<void> {
  const { timesLeft } = useJournalLock.getState();
  if (await cannotAsk()) {
    store(false);
    return;
  }
  if (!await isReader('Open your journal')) return;
  // An answer from before the app was left opens nothing after it.
  if (useJournalLock.getState().timesLeft === timesLeft) useJournalLock.setState({ opened: true });
}

/** Asks once, however many pages want it at the same time. */
export function openJournal(): Promise<void> {
  if (opening) return opening;
  const mine = open().finally(() => { if (opening === mine) opening = null; });
  opening = mine;
  return mine;
}

/** Turns the lock on or off once the reader has shown who they are. Says whether it did. */
export async function setJournalLock(enabled: boolean): Promise<boolean> {
  if (useJournalLock.getState().enabled === enabled) return true;
  if (await cannotAsk()) {
    if (!enabled) store(false);
    return !enabled;
  }
  if (!await isReader(enabled ? 'Lock your journal' : 'Stop locking your journal')) return false;
  store(enabled);
  return true;
}

/** After everything is erased there is nothing left to lock. */
export function resetJournalLock(): void {
  useJournalLock.setState({ enabled: false, opened: false });
}
