/**
 * Widget Data Bridge
 * Pushes app state (streak, devotional progress, etc.) to iOS widgets
 * and manages Live Activity lifecycle for reading sessions.
 *
 * Widgets run in a separate process and can't access Zustand directly.
 * Data flows: App → Widget.updateTimeline([now, midnight]) → WidgetKit renders
 */
import { logger } from '@/lib/logger';
import UnfoldStreakWidget from '@/widgets/ios/UnfoldStreak';
import UnfoldTodayWidget from '@/widgets/ios/UnfoldToday';
import UnfoldDashboardWidget from '@/widgets/ios/UnfoldDashboard';
import UnfoldVerseWidget from '@/widgets/ios/UnfoldVerse';
import UnfoldReadingSessionActivity from '@/widgets/ios/UnfoldReadingSession';
import { useUnfoldStore } from '@/lib/store';
import type { LiveActivity } from 'expo-widgets';
import { getWidgetSeriesTotalDays } from '@/lib/devotional-series-boundary';
import type { BibleTranslation } from '@/lib/bible-db';
import { loadDayWords } from '@/lib/load-day-words';
import { buildWidgetTimelineEntries, getWidgetSeriesFields, widgetPassages } from '@/lib/widget-timeline';
import { hasReadTodayGlobal } from './home-devotional-state';

// Track active reading session
let activeReadingSession: LiveActivity<{
  devotionalTitle: string;
  dayTitle: string;
  dayNumber: number;
  totalDays: number;
  elapsedMinutes: number;
  totalMinutes: number;
  isListening: boolean;
  streakCount: number;
}> | null = null;

// ---------------------------------------------------------------------------
// Fingerprint guard (RS10-1)
//
// syncWidgets() is called on every Today useFocusEffect. Pushing new timeline
// entries to WidgetKit has a measurable IPC cost, so we skip the native call
// when nothing material has changed. The fingerprint captures the shared-prop
// dimensions that affect widget rendering:
//   1. streakCurrent — badge count + streak display
//   2. streakLastReadDate — determines hasReadToday (self-expires at midnight)
//   3. current day id — the series and the day it is on
//   4. the series fields (getWidgetSeriesFields), built as the timeline
//      builds them and shared with Today's sync key: the reading of BOTH
//      entries, the day total, the M-Su "read" dots, and the Lock Screen
//      fields. One exception: the midnight line counts only as shown or not
//      (readyLineShows), and its text and the dayTitle that carries it stay
//      out, so a day that stays off the device does not push each morning
//   5. readingMinutes — the reader's reading length
//
// The fingerprint is a JSON-stringified plain object of these values. It is
// intentionally NOT a hash — the string compare is cheap and human-readable
// in debugger output.
// ---------------------------------------------------------------------------

let lastWidgetSyncFingerprint: string | null = null;

/**
 * The single native push shared by syncWidgets() and clearWidgets()
 * (RT-WIDGETS-5: every widget receives the same multi-entry timeline; vault
 * rule deterministic-twin-paths-must-share-one-helper).
 */
function pushTimelineToAllWidgets(entries: ReturnType<typeof buildWidgetTimelineEntries>): void {
  UnfoldStreakWidget.updateTimeline(entries);
  UnfoldTodayWidget.updateTimeline(entries);
  UnfoldDashboardWidget.updateTimeline(entries);
  UnfoldVerseWidget.updateTimeline(entries);
}

/** Build the fingerprint string for the current store state. */
function buildSyncFingerprint(now: Date): string {
  const state = useUnfoldStore.getState();
  const devotional = state.getCurrentDevotional();

  const hasReadToday = hasReadTodayGlobal({ streakLastReadDate: state.streakLastReadDate, now });

  return JSON.stringify({
    streakCurrent: state.streakCurrent,
    streakLastReadDate: state.streakLastReadDate,
    hasReadToday,
    dayId: devotional ? `${devotional.id}:${devotional.currentDay}` : null,
    ...getWidgetSeriesFields(devotional, state.devotionals ?? [], now),
    // FAP-LIB-4: readingDuration is rendered by widgets (totalMinutes field) but was
    // omitted from the fingerprint, so changing reading duration in settings never
    // triggered a widget sync.
    readingMinutes: state.user?.readingDuration ?? 5,
  });
}

/**
 * Reset the last-sync fingerprint. Exported for test isolation only —
 * production code must never call this.
 */
export function resetWidgetSyncFingerprintForTesting(): void {
  lastWidgetSyncFingerprint = null;
}

/**
 * Push current app state to all widgets as a two-entry timeline
 * (now + next midnight) so the "read today" state self-expires at 00:00.
 * Call this whenever streak, devotional, or reading state changes.
 * Skips the native push when the material widget inputs are unchanged
 * since the last successful sync (RS10-1).
 */
export function syncWidgets(): void {
  pushIfChanged();
  void pushBibleWords();
}

/** The Bible's own words take a lookup, so they follow in a push of their own. */
async function pushBibleWords(): Promise<void> {
  try {
    const state = useUnfoldStore.getState();
    const passages = widgetPassages(state.getCurrentDevotional(), new Date());
    if (await loadDayWords(passages, state.bibleReaderSettings.translation as BibleTranslation)) pushIfChanged();
  } catch (error) {
    logger.log('[Widgets] passage error (non-fatal):', error);
  }
}

function pushIfChanged(): void {
  try {
    const now = new Date();
    const fingerprint = buildSyncFingerprint(now);
    if (fingerprint === lastWidgetSyncFingerprint) return;

    const state = useUnfoldStore.getState();

    const entries = buildWidgetTimelineEntries(
      {
        streakCurrent: state.streakCurrent,
        streakLongest: state.streakLongest,
        streakLastReadDate: state.streakLastReadDate,
        readingDuration: state.user?.readingDuration ?? 5,
        currentDevotional: state.getCurrentDevotional(),
        allDevotionals: state.devotionals ?? [],
      },
      now
    );

    pushTimelineToAllWidgets(entries);

    lastWidgetSyncFingerprint = fingerprint;
  } catch (error) {
    // Widgets may not be configured yet — fail silently
    logger.log('[Widgets] sync error (non-fatal):', error);
  }
}

/**
 * Push an EMPTY timeline to every widget (full reset). The App Group data
 * otherwise keeps showing the old devotional until the next syncWidgets().
 * Bypasses the fingerprint guard and resets it so the next real sync is
 * never skipped. Non-fatal on any error, like syncWidgets().
 */
export function clearWidgets(): void {
  try {
    const entries = buildWidgetTimelineEntries(
      {
        streakCurrent: 0,
        streakLongest: 0,
        streakLastReadDate: null,
        readingDuration: 5,
        currentDevotional: null,
        allDevotionals: [],
      },
      new Date(),
    );

    pushTimelineToAllWidgets(entries);

    lastWidgetSyncFingerprint = null;
    logger.log('[Widgets] Cleared widget timelines');
  } catch (error) {
    logger.log('[Widgets] clearWidgets error (non-fatal):', error);
  }
}

/**
 * Whether Live Activities are available.
 * Disabled on simulator (hangs indefinitely) and after runtime errors.
 */
let liveActivityDisabled = false;

// Detect simulator — Live Activity .start() is a sync JSI call that hangs on simulator
try {
  // expo-constants or NativeModules can tell us, but the simplest check:
  // __DEV__ + no hardware support is a reasonable proxy
  const { Platform } = require('react-native');
  // Platform.constants.isTesting is set on simulator
  if (__DEV__ && Platform.OS === 'ios') {
    // Check for simulator via model name — simulators have "x86_64" or "arm64" arch
    // but the safest check is whether we're in Expo dev client
    const Constants = require('expo-constants').default;
    if (Constants?.executionEnvironment === 'storeClient' ? false : !Constants?.isDevice) {
      liveActivityDisabled = true;
      logger.log('[Widgets] Live Activities disabled (simulator detected)');
    }
  }
} catch {
  // If detection fails, leave enabled — will catch errors at runtime
}

/**
 * Start a Live Activity for an active reading/listening session.
 */
export function startReadingSession(params: {
  devotionalTitle: string;
  dayTitle: string;
  dayNumber: number;
  totalDays: number;
  totalMinutes: number;
  isListening: boolean;
}): void {
  // Skip on simulator or after previous failures — prevents app freeze
  if (liveActivityDisabled) return;

  // Defer to next tick so UI can update first
  setTimeout(() => {
    try {
      // End existing session if any
      if (activeReadingSession) {
        activeReadingSession.end('immediate').catch(() => {});
        activeReadingSession = null;
      }

      const state = useUnfoldStore.getState();

      activeReadingSession = UnfoldReadingSessionActivity.start({
        ...params,
        elapsedMinutes: 0,
        streakCount: state.streakCurrent,
      });
      logger.log('[Widgets] Live Activity started');
    } catch (error) {
      logger.log('[Widgets] startReadingSession error — disabling:', error);
      liveActivityDisabled = true;
    }
  }, 0);
}

/**
 * Update the reading session Live Activity with new elapsed time.
 */
export function updateReadingSession(elapsedMinutes: number, isListening?: boolean): void {
  if (!activeReadingSession) return;

  try {
    const state = useUnfoldStore.getState();
    const devotional = state.getCurrentDevotional();
    const currentDay = devotional?.days?.find(
      (d) => d.dayNumber === devotional?.currentDay
    );

    activeReadingSession.update({
      devotionalTitle: devotional?.title ?? 'Unfold',
      dayTitle: currentDay?.title ?? 'Reading...',
      dayNumber: devotional?.currentDay ?? 1,
      totalDays: getWidgetSeriesTotalDays(devotional),
      elapsedMinutes,
      totalMinutes: state.user?.readingDuration ?? 5,
      isListening: isListening ?? false,
      streakCount: state.streakCurrent,
    });
  } catch (error) {
    logger.log('[Widgets] updateReadingSession error:', error);
  }
}

/**
 * End the reading session Live Activity.
 */
export function endReadingSession(): void {
  if (!activeReadingSession) return;

  try {
    activeReadingSession.end('default').catch(() => {});
    activeReadingSession = null;

    // Also sync widgets to reflect the completed reading
    syncWidgets();
  } catch (error) {
    logger.log('[Widgets] endReadingSession error:', error);
  }
}

/**
 * End any Live Activities left over from a previous app run (NAT-5).
 *
 * `activeReadingSession` is a JS-only ref: if the app is killed or crashes
 * mid-session, the ref is lost but the system-side Live Activity keeps
 * showing on the lock screen / Dynamic Island indefinitely. Call this once
 * at cold start — before any new session starts — to sweep those orphans
 * via the factory's getInstances().
 */
export function endOrphanedReadingSessions(): void {
  if (liveActivityDisabled) return;
  // Never sweep while a session started in this JS lifetime is live.
  if (activeReadingSession) return;

  try {
    const orphans = UnfoldReadingSessionActivity.getInstances();
    if (orphans.length === 0) return;
    for (const activity of orphans) {
      activity.end('immediate').catch(() => {});
    }
    logger.log(`[Widgets] Ended ${orphans.length} orphaned Live Activity(ies)`);
  } catch (error) {
    logger.log('[Widgets] endOrphanedReadingSessions error (non-fatal):', error);
  }
}

/**
 * Check if a reading session Live Activity is currently active.
 */
export function isReadingSessionActive(): boolean {
  return activeReadingSession !== null;
}
