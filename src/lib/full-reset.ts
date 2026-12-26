import { JOURNAL_LOCK_KEY, resetJournalLock } from '@/lib/journal-lock';
import { WELCOME_BACK_KEY, forgetReturn } from '@/lib/welcome-back';
import { disposeAmbientAudio } from './ambient-audio';
import { AMBIENT_AUDIO_PERSIST_NAME, AMBIENT_AUDIO_INITIAL_STATE, useAmbientAudioState } from './ambient-audio-state';
import { FEATURE_ANNOUNCEMENTS_KEY } from './feature-announcements';
import { LISTENING_DEFAULTS, LISTENING_STORAGE_KEY, useListeningChoices } from './listening/choices';
import { forgetRecordings } from './listening/recordings';
import { leaveListening } from './listening/player';
import { leaveMeditation } from './meditation/player';
import { YEAR_CHOICE_DEFAULTS, YEAR_CHOICE_KEY, useYearChoice } from './church-year-choice';
import { MEDITATION_DEFAULTS, MEDITATION_STORAGE_KEY, useMeditationChoices } from './meditation/state';
/**
 * Canonical full data reset.
 *
 * Implements product decision #1 for DAT-6, extended in P3-4 item 3:
 *   - Ask the server to erase this device's data FIRST, under the OLD
 *     identity (best-effort, short timeout — never blocks the local wipe,
 *     but the outcome is returned so Settings can be honest about it)
 *   - Cancel EVERY scheduled OS notification (frozen payloads would keep
 *     firing against content that no longer exists)
 *   - Clear all personal-data stores
 *   - Remove every MMKV key that may hold user-specific state, including
 *     prefixed key families swept from the live key list
 *   - Clear AI caches derived from personal context
 *   - Clear the bug log (plaintext AsyncStorage), the review-prompt marker,
 *     the paywall-diagnostics JSONL
 *   - Delete the profile photo (document directory) and the exported share
 *     cards / devotional workbook PDFs / copies of the journal (cache directory)
 *   - Push an empty timeline to the iOS widgets (App Group data)
 *   - Raise the reset fence, then immediately invalidate RevenueCat readiness
 *     and session entitlement resolution
 *   - Log out best-effort, rotate the device id, then log in to the new
 *     deterministic id. Ordinary RevenueCat use stays blocked until then
 *   - Rotate device identity LAST, then establish the new RevenueCat target
 *
 * Unifies the previously split user path ((you)/index.tsx) and QA path
 * (debug-reset-beginning.tsx) — vault rule deterministic-twin-paths-must-
 * share-one-helper.
 */

import { cancelAllScheduledNotifications } from '@/lib/notifications';
import { useUnfoldStore } from '@/lib/store';
import { useCompanionChatStore } from '@/lib/companion-chat-store';
import { COMPANION_LOOK_STORAGE_KEY, useCompanionLook } from '@/lib/companion-look';
import { COMPANION_CHAT_SHARD_PREFIX } from '@/lib/companion-chat-persist-storage';
import {
  mmkvStorage,
  getMmkvKeys,
  rotateDeviceId,
  purgeRealStoreForRecoveryReset,
} from '@/lib/mmkv-storage';
import { clearBridgeCache } from '@/lib/bridge-service';
import { clearCompanionDrafts } from '@/lib/companion-drafts';
import { clearPersonalContextEdit } from '@/lib/personal-context-edit';
import { clearStreakMilestone } from '@/lib/streak-helpers';
import { clearExamenCache } from '@/lib/examen-service';
import { clearScriptureExplainCache } from '@/lib/scripture-explain-api';
import { clearVerseCache } from '@/lib/bible-api';
import { clearTrialNotificationMirror } from '@/lib/trial-notification';
import { clearBugLogEntries } from '@/lib/bug-logger';
import { clearReviewPromptState } from '@/lib/review-prompt';
import { clearPaywallDiagnosticsFile } from '@/lib/paywall-diagnostics';
import { clearWidgets } from '@/lib/widget-bridge';
import {
  establishRevenueCatIdentityForCurrentDevice,
  invalidateRevenueCatIdentityReadiness,
  logoutUser,
} from '@/lib/revenuecatClient';
import { useUIState } from '@/lib/ui-state';
import {
  requestServerAccountErase,
  SERVER_ERASE_TIMEOUT_MS,
  type ServerEraseResult,
} from '@/lib/account-erase';
import { clearDeviceCredential } from '@/lib/device-credential';
import { clearGiftSession, clearPendingGiftPurchase } from '@/lib/gift-storage';
import { logger } from '@/lib/logger';
import { cacheDirectory, deleteAsync, documentDirectory, readDirectoryAsync } from 'expo-file-system/legacy';
// RS13-1: import the canonical keys — don't repeat the string literals here.
import { OUTBOX_KEY } from '@/lib/sync-outbox';
import { DEVOTIONAL_PULL_CURSOR_KEY } from '@/lib/devotional-pull-cursor';
import { DAMAGED_LIBRARY_KEY } from '@/lib/damaged-library';
import { LAST_PULLED_AT_KEY } from '@/lib/full-sync-pull';
import { USER_PROFILE_CONFLICT_KEY } from '@/lib/user-profile-sync';
import {
  ARC_RECONCILIATION_KEY,
  MIGRATION_KEY as GENERATION_MIGRATION_KEY,
} from '@/lib/generation-migration';
import { STORE_KEY as ONBOARDING_SAMPLE_JOB_KEY } from '@/lib/onboarding-sample-job-store';
import { PULLED_PROFILE_KEY } from '@/lib/reader-profile-restore';
import { FRESH_START_KEY } from '@/lib/returning-reader';
import { STORE_KEY as ONBOARDING_DRAFT_KEY } from '@/lib/onboarding-draft-store';
// A stale marker would silence the next abandonment report on this device.
import {
  ABANDONED_MARKER_KEY as ONBOARDING_ABANDON_MARKER_KEY,
  ONBOARDING_COMPLETED_MARKER_KEY,
} from '@/lib/onboarding-telemetry';
import { AUTO_TRIAL_INTENT_KEY } from '@/lib/auto-trial-intent';
import { DYNAMIC_EXAMPLE_KEY } from '@/lib/generation-api';
import { FIRST_DAYS_KEY } from '@/lib/first-days-record';
import { INITIAL_GENERATION_REQUEST_ID_KEY } from '@/lib/initial-generation-request';
import { REPLACED_SERIES_CHOSEN_AT_KEY, REPLACED_SERIES_KEY, REPLACED_SERIES_STATE_KEY, REPLACEMENT_SERIES_KEY } from '@/lib/series-replacement';
import { CONFIRMED_SERIES_RESUME_KEY } from '@/lib/confirmed-series-resume';
import { clearDeletedSeriesCache, DELETED_SERIES_KEY } from '@/lib/deleted-series';
import { COPY_MEMORY_KEY_PREFIX } from '@/lib/copy-variation';
import { RECENT_SEARCHES_KEY } from '@/lib/bible-recent-searches';
import { RATE_LIMIT_STORAGE_KEY } from '@/lib/rate-limit';
import {
  beginLocalResetSession,
  endLocalResetSession,
  isLocalResetInProgress,
} from '@/lib/sync-session-fence';
import {
  VOICE_CHECK_IN_DRAFT_KEY,
  clearVoiceCheckInLocalData,
} from '@/lib/voice-check-ins';
import { NOTE_ORDER_KEY } from '@/lib/note-order';
import { UNNAMED_KEY } from '@/lib/light-link';
import { applyTouchSetting, TOUCH_ENABLED_KEY } from '@/lib/touch-setting';
import { forgetPrayed } from '@/lib/prayed-today';
import { WRITING_DRAFTS_KEY } from '@/lib/writing-drafts';
import { WRITING_HELD_SINCE_KEY, WRITING_SYNC_BASES_KEY } from '@/lib/writing-sync-base';
import {
  cancelSuccessCuePlayback,
  SOUND_EFFECTS_ENABLED_KEY,
  SUCCESS_CUE_LEDGER_KEY,
} from '@/lib/success-cue-storage';

/**
 * All MMKV keys that hold user-specific data and must be cleared on reset.
 * Do NOT include unfold-bible-meta or the Bible DB path — those hold
 * non-personal downloaded content.
 */
export const FULL_RESET_MMKV_KEYS: readonly string[] = [
  AMBIENT_AUDIO_PERSIST_NAME,
  MEDITATION_STORAGE_KEY,
  YEAR_CHOICE_KEY,
  LISTENING_STORAGE_KEY,
  FEATURE_ANNOUNCEMENTS_KEY,
  'unfold-storage',
  'unfold-companion-chat',
  COMPANION_LOOK_STORAGE_KEY,
  '@unfold_companion_daily',
  '@unfold_exclusive_offer_seen',
  '@unfold_onboarding_offer_seen',
  'inflight-generation-job',
  INITIAL_GENERATION_REQUEST_ID_KEY,
  FIRST_DAYS_KEY,
  REPLACED_SERIES_KEY,
  REPLACED_SERIES_STATE_KEY,
  REPLACED_SERIES_CHOSEN_AT_KEY,
  REPLACEMENT_SERIES_KEY,
  DELETED_SERIES_KEY,
  CONFIRMED_SERIES_RESUME_KEY,
  OUTBOX_KEY,
  NOTE_ORDER_KEY,
  WRITING_DRAFTS_KEY,
  WRITING_SYNC_BASES_KEY,
  WRITING_HELD_SINCE_KEY,
  // Devotional pull cursor is scoped to the device id; rotation below would
  // already invalidate it, but a wiped store must never carry a delta cursor.
  DEVOTIONAL_PULL_CURSOR_KEY,
  // P3-4 item 3 — sync + generation bookkeeping: a wiped install must pull
  // from scratch, re-run the (idempotent) generation migration, never resume
  // a stale onboarding sample job, and drop the cached prompt example.
  LAST_PULLED_AT_KEY,
  DAMAGED_LIBRARY_KEY,
  USER_PROFILE_CONFLICT_KEY,
  GENERATION_MIGRATION_KEY,
  ARC_RECONCILIATION_KEY,
  ONBOARDING_SAMPLE_JOB_KEY,
  // A wiped install must start onboarding cold — never resume the erased
  // user's saved answers.
  ONBOARDING_DRAFT_KEY,
  PULLED_PROFILE_KEY,
  FRESH_START_KEY,
  ONBOARDING_ABANDON_MARKER_KEY,
  ONBOARDING_COMPLETED_MARKER_KEY,
  AUTO_TRIAL_INTENT_KEY,
  DYNAMIC_EXAMPLE_KEY,
  VOICE_CHECK_IN_DRAFT_KEY,
  SOUND_EFFECTS_ENABLED_KEY,
  JOURNAL_LOCK_KEY,
  WELCOME_BACK_KEY,
  SUCCESS_CUE_LEDGER_KEY,
  RECENT_SEARCHES_KEY,
  TOUCH_ENABLED_KEY,
  UNNAMED_KEY,
  // The read-aloud player of older versions kept the last day it played.
  'audio-player-state',
  // NOTE: 'unfold-trial-notification' is an MMKV INSTANCE id, not a key here — cleared via clearTrialNotificationMirror() below (REVM-8).
] as const;

/**
 * Key families identified by prefix (one key per endpoint, e.g.
 * `@unfold_rate_limits_companion`). Swept by enumerating the live key list
 * so a newly rate-limited endpoint can never be missed.
 */
export const FULL_RESET_MMKV_KEY_PREFIXES: readonly string[] = [
  `${RATE_LIMIT_STORAGE_KEY}_`,
  COMPANION_CHAT_SHARD_PREFIX,
  // What the copy last showed on this device: the completion order and the
  // check-in tap cues. A wiped install starts its copy memory fresh.
  COPY_MEMORY_KEY_PREFIX,
] as const;

const REVENUECAT_LOGOUT_TIMEOUT_MS = 5_000;

export interface FullResetOptions {
  /** Test hook — production callers use SERVER_ERASE_TIMEOUT_MS. */
  serverEraseTimeoutMs?: number;
  /** Test hook — production callers use REVENUECAT_LOGOUT_TIMEOUT_MS. */
  revenueCatLogoutTimeoutMs?: number;
}

export interface FullResetResult {
  /** Outcome of the server-side erase; the local wipe always completes. */
  serverErase: ServerEraseResult;
}

/** Run one external-system step; a failure is logged and never aborts the reset. */
async function bestEffort(step: string, run: () => Promise<unknown> | unknown): Promise<void> {
  try {
    await run();
  } catch (error) {
    logger.warn(`[reset] ${step} failed (continuing)`, error);
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * ProfileAvatar saves the photo as `documentDirectory/profile-avatar-<ts>.jpg`
 * and stores only the file name in `user.profilePicture` (older builds stored
 * the full URI); only the PREVIOUS photo was ever deleted, on replacement.
 * Mirrors ProfileAvatar's own file-name resolution: the last path segment,
 * joined onto the current document directory — never an arbitrary URI.
 */
function profileAvatarFileName(value: string | null | undefined): string | null {
  if (!value) return null;
  const segments = value.trim().split('/').filter(Boolean);
  const fileName = segments.length ? segments[segments.length - 1] : null;
  return fileName && fileName !== '.' && fileName !== '..' ? fileName : null;
}

async function deleteProfilePhoto(profilePicture: string | null | undefined): Promise<void> {
  const fileName = profileAvatarFileName(profilePicture);
  if (!fileName || !documentDirectory) return;
  await deleteAsync(`${documentDirectory}${fileName}`, { idempotent: true });
}

/**
 * Files other flows leave in the cache directory that embed personal content:
 * share-card.tsx writes `share-card-<ts>.png`; pdf-export.ts moves the
 * workbook (journal entries, check-ins) to `<Devotional title>.pdf`;
 * journal-export.ts makes `Unfold journal <day>.pdf` and `.md`. Top level
 * only, and never the Bible DB (documentDirectory/SQLite — non-personal
 * downloaded content). Versions that read the day aloud left `tts_…` files.
 */
function isExportedPersonalFile(name: string): boolean {
  return /^share-card-.*\.png$/i.test(name) || /\.(?:pdf|md)$/i.test(name) || /^tts_/.test(name);
}

async function sweepExportedPersonalFiles(): Promise<void> {
  if (!cacheDirectory) return;
  const names = await readDirectoryAsync(cacheDirectory);
  for (const name of names.filter(isExportedPersonalFile)) {
    try {
      await deleteAsync(`${cacheDirectory}${name}`, { idempotent: true });
    } catch (error) {
      logger.warn(`[reset] could not delete exported file ${name} (continuing)`, error);
    }
  }
}

let inFlightReset: Promise<FullResetResult> | null = null;

export function performFullLocalReset(options: FullResetOptions = {}): Promise<FullResetResult> {
  if (inFlightReset && isLocalResetInProgress()) {
    return inFlightReset;
  }

  // Fence first, before any await. Identity still matches in-flight sync
  // until step 12, so identity checks cannot stop those responses.
  // RevenueCat readiness and entitlement resolution drop in the same
  // synchronous turn so ordinary retries and store actions cannot reopen
  // the old target before rotation.
  const resetToken = beginLocalResetSession();
  cancelSuccessCuePlayback();
  disposeAmbientAudio();
  useAmbientAudioState.getState().patch({ ...AMBIENT_AUDIO_INITIAL_STATE });
  leaveMeditation();
  useMeditationChoices.setState(MEDITATION_DEFAULTS);
  useYearChoice.setState(YEAR_CHOICE_DEFAULTS);
  leaveListening();
  try { forgetRecordings(); } catch (error) { logger.warn('[reset] recordings failed (continuing)', error); }
  useListeningChoices.setState(LISTENING_DEFAULTS);
  invalidateRevenueCatIdentityReadiness();
  useUIState.getState().clearRevenueCatResolved();
  let tracked: Promise<FullResetResult>;
  try {
    tracked = runFullLocalReset(options).finally(() => {
      endLocalResetSession(resetToken);
      if (inFlightReset === tracked) {
        inFlightReset = null;
      }
    });
  } catch (error) {
    endLocalResetSession(resetToken);
    inFlightReset = null;
    throw error;
  }
  inFlightReset = tracked;
  return tracked;
}

async function runFullLocalReset(options: FullResetOptions): Promise<FullResetResult> {
  // 0. Server erase under the OLD identity — MUST run before rotateDeviceId()
  //    (step 12): the current X-Device-ID is the only thing the server can
  //    match. Best-effort with a short timeout; never throws.
  const serverErase = await requestServerAccountErase({
    timeoutMs: options.serverEraseTimeoutMs ?? SERVER_ERASE_TIMEOUT_MS,
  });
  if (!serverErase.ok) {
    logger.warn(`[reset] Server data NOT confirmed deleted (${serverErase.reason}); continuing with local reset`);
  }

  // 1. Cancel every scheduled OS notification BEFORE wiping the store —
  //    frozen payloads would otherwise keep firing against content that no
  //    longer exists. The OS-wide cancel covers reminders, uniform + per-day
  //    check-ins, the trial-ending notification, tap tests, and any family
  //    added later, without enumerating ids.
  await bestEffort('cancel scheduled notifications', cancelAllScheduledNotifications);

  // 1b. Profile photo — its file name lives only in `user.profilePicture`,
  //     which the store reset below wipes, so read the store first (one
  //     snapshot serves both steps). Idempotent: a missing file is fine.
  const store = useUnfoldStore.getState();
  await bestEffort('delete profile photo', () => deleteProfilePhoto(store.user?.profilePicture));

  // 2. Zustand store reset
  store.reset();
  useCompanionChatStore.getState().clearAllConversations();
  useCompanionLook.getState().reset();
  clearCompanionDrafts();
  clearPersonalContextEdit();
  resetJournalLock();
  forgetPrayed();
  forgetReturn();

  // Voice audio is stored outside Zustand. It goes before the MMKV sweep, which
  // would forget where it is.
  clearVoiceCheckInLocalData();

  // 3. MMKV key wipe — enumerated keys, then prefixed families from the live key list
  for (const key of FULL_RESET_MMKV_KEYS) {
    mmkvStorage.removeItem(key);
  }
  try {
    for (const key of getMmkvKeys()) {
      if (FULL_RESET_MMKV_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))) {
        mmkvStorage.removeItem(key);
      }
    }
  } catch (error) {
    logger.warn('[reset] MMKV prefix sweep failed (continuing)', error);
  }

  applyTouchSetting();

  // 3b. Recovery sessions (FAP-LIB-2/FAP-X-2): the wipe above only touched
  //     the throwaway recovery namespace — the user's REAL store file is
  //     encrypted and unopenable this session, so without this the reset
  //     silently no-ops and everything resurrects on the next normal boot.
  //     Delete the real store files on disk + clear the mode marker so the
  //     next boot is a true fresh start. Strict no-op on normal sessions.
  purgeRealStoreForRecoveryReset();

  // 4. AI caches derived from personal context
  clearBridgeCache();
  clearExamenCache();
  clearStreakMilestone();
  clearScriptureExplainCache();
  clearVerseCache();
  clearDeletedSeriesCache();

  // 5. Trial-notification mirror (the OS notification itself went in step 1)
  clearTrialNotificationMirror();

  // 6. Bug log (plaintext AsyncStorage)
  await clearBugLogEntries();

  // 7. Review-prompt once-per-version marker (AsyncStorage)
  await bestEffort('clear review-prompt marker', clearReviewPromptState);

  // 8. Paywall diagnostics JSONL (document directory, QA builds only)
  await bestEffort('delete paywall diagnostics file', clearPaywallDiagnosticsFile);

  // 9. Exported personal files left in the cache directory: share cards and
  //     devotional workbook PDFs that embed journal entries, and copies of the journal.
  await bestEffort('sweep exported personal files', sweepExportedPersonalFiles);

  // 10. iOS widgets — App Group data keeps showing the old devotional until
  //     the next syncWidgets(); push an empty timeline now.
  await bestEffort('clear widgets', clearWidgets);

  // 11. RevenueCat — readiness was already dropped at reset start.
  //     logoutUser() does not wait for identity (Cocoa rejects logout when
  //     the SDK is already anonymous). The timeout only stops waiting; the
  //     native logout stays in the client's identity sequence. Configure is
  //     never called again.
  await bestEffort('RevenueCat logout', () =>
    withTimeout(
      logoutUser(),
      options.revenueCatLogoutTimeoutMs ?? REVENUECAT_LOGOUT_TIMEOUT_MS,
      'RevenueCat logout',
    ),
  );

  // 12. Rotate device identity LAST — server data (if the erase above did not
  //     confirm) becomes permanently unreachable from this install. Drop the
  //     credential bound to the old id before the new id is minted.
  await clearDeviceCredential();
  await bestEffort('clear gift session', clearGiftSession);
  await bestEffort('clear pending gift purchase', clearPendingGiftPurchase);
  rotateDeviceId();

  // 13. Log in to the new deterministic id. The timeout only stops waiting;
  //     the native login stays in the client's identity sequence. Ordinary
  //     store actions stay non-ok until that sequence verifies the new target.
  await bestEffort('RevenueCat identity', () =>
    withTimeout(
      establishRevenueCatIdentityForCurrentDevice(),
      options.revenueCatLogoutTimeoutMs ?? REVENUECAT_LOGOUT_TIMEOUT_MS,
      'RevenueCat identity',
    ),
  );

  return { serverErase };
}
