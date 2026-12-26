/**
 * Widget Data Bridge
 * Pushes app state (today's reading, the series, the place in the Bible) to iOS widgets.
 *
 * Widgets run in a separate process and can't access Zustand directly.
 * Data flows: App → Widget.updateTimeline([now, midnight]) → WidgetKit renders
 */
import { logger } from '@/lib/logger';
import UnfoldStreakWidget from '@/widgets/ios/UnfoldStreak';
import UnfoldTodayWidget from '@/widgets/ios/UnfoldToday';
import UnfoldDashboardWidget from '@/widgets/ios/UnfoldDashboard';
import UnfoldVerseWidget from '@/widgets/ios/UnfoldVerse';
import UnfoldPrayersWidget from '@/widgets/ios/UnfoldPrayers';
import { useJournalLock } from '@/lib/journal-lock';
import { forgetPrayed, markPrayed, prayedOn } from '@/lib/prayed-today';
import { gatherPrayers } from '@/lib/prayers';
import { useUnfoldStore } from '@/lib/store';
import type { BibleTranslation } from '@/lib/bible-db';
import { loadDayWords } from '@/lib/load-day-words';
import { heartProps } from '@/lib/widget-heart';
import { hourVerses } from '@/lib/widget-hours';
import { lampProps } from '@/lib/widget-lamp';
import { dayKey, prayersProps, type PrayersProps } from '@/lib/widget-prayers';
import { widgetSky, type WidgetSky } from '@/lib/widget-sky';
import { buildWidgetTimelineEntries, getWidgetSeriesFields, widgetPassages, type WidgetStateSlice } from '@/lib/widget-timeline';

// ---------------------------------------------------------------------------
// Fingerprint guard (RS10-1)
//
// syncWidgets() is called on every Today useFocusEffect. Pushing new timeline
// entries to WidgetKit has a measurable IPC cost, so we skip the native call
// when nothing material has changed. The fingerprint captures the shared-prop
// dimensions that affect widget rendering:
//   1. current day id — the series and the day it is on
//   2. the series fields (getWidgetSeriesFields), built as the timeline
//      builds them and shared with Today's sync key: the reading of BOTH
//      entries, the day total, and whether a day of the series was read today.
//      One exception: the midnight line counts only as shown or not
//      (readyLineShows), and its text and the dayTitle that carries it stay
//      out, so a day that stays off the device does not push each morning
//   3. readingMinutes — the reader's reading length
//   4. translation — the verses of The hours come in the reader's own
//   5. sky — the stars and pictures of Your sky
//
// The fingerprint is a JSON-stringified plain object of these values. It is
// intentionally NOT a hash — the string compare is cheap and human-readable
// in debugger output.
// ---------------------------------------------------------------------------

let lastWidgetSyncFingerprint: string | null = null;

/**
 * The single native push shared by syncWidgets() and clearWidgets()
 * (RT-WIDGETS-5: these widgets receive the same multi-entry timeline; vault
 * rule deterministic-twin-paths-must-share-one-helper). UnfoldVerse, "The
 * hours", also gets its week of verses in the translation the reader reads, and
 * UnfoldToday, "Your sky", the picture the series draws. UnfoldStreak, "The
 * lamp", UnfoldDashboard, "By heart", and UnfoldPrayers, "Prayer lights", have a
 * push of their own.
 */
function pushTimelineToWidgets(entries: ReturnType<typeof buildWidgetTimelineEntries>, sky: WidgetSky | null): void {
  // iOS stores the props as a property list, which has no null, so without a sky there is no key.
  UnfoldTodayWidget.updateTimeline(entries.map(({ date, props }) => ({ date, props: sky ? { ...props, sky } : props })));
  const hours = hourVerses(readerTranslation());
  UnfoldVerseWidget.updateTimeline(entries.map(({ date, props }) => ({ date, props: { ...props, hours } })));
}

/**
 * "By heart" keeps the reader's place itself, so it is only sent the verses
 * when they differ from the ones it has, together with the place it had.
 */
async function pushHeart(): Promise<void> {
  try {
    const [stored] = await UnfoldDashboardWidget.getTimeline();
    const before = stored?.props;
    const props = heartProps(readerTranslation(), before);
    if (JSON.stringify(before?.verses) === JSON.stringify(props.verses)) return;
    UnfoldDashboardWidget.updateTimeline([{ date: new Date(), props }]);
  } catch (error) {
    logger.log('[Widgets] by heart error (non-fatal):', error);
  }
}

/** What of it can be seen, in an order of its own, since iOS gives the keys back in any. */
const seenIn = ({ canOpen, lights = [], prayed = [], prayedOn: day = '' }: Partial<PrayersProps>) =>
  JSON.stringify([canOpen, lights.map(({ id, words, day: written, isAnswered = false }) => [id, words, written, isAnswered]), day, [...prayed].sort()]);

/**
 * "Prayer lights" goes both ways: lamps touched on the widget count as prayed
 * for in the app, and the widget gets the prayers and those the app knows were
 * prayed for today. While the journal has a lock, no words of it leave the app.
 */
export async function syncPrayerLights(): Promise<void> {
  try {
    const isPrivate = () => useJournalLock.getState().enabled;
    const [stored] = await UnfoldPrayersWidget.getTimeline().catch((error: unknown) => {
      // Without what was touched there, a push would lose it. Words behind a lock still have to go.
      if (!isPrivate()) throw error;
      return [];
    });
    const before = stored?.props;
    const tapped = before?.prayedOn;
    if (tapped) for (const id of before.prayed ?? []) markPrayed(id, tapped);
    const today = dayKey(new Date());
    const state = useUnfoldStore.getState();
    const props = prayersProps(gatherPrayers(state.journalEntries ?? []), {
      isPrivate: isPrivate(),
      canOpen: state.user?.hasCompletedOnboarding === true,
      today,
      prayed: prayedOn(today),
    });
    if (before && seenIn(before) === seenIn(props)) return;
    UnfoldPrayersWidget.updateTimeline([{ date: new Date(), props }]);
  } catch (error) {
    logger.log('[Widgets] prayer lights error (non-fatal):', error);
  }
}

let lastLamp: string | null = null;

/**
 * "The lamp" also shows where the reader stopped in the Bible. That changes far
 * more often than the rest, so it goes without the other widgets.
 */
function pushLamp(): void {
  try {
    const now = new Date();
    const state = useUnfoldStore.getState();
    const devotional = state.getCurrentDevotional();
    const context = { devotional, position: state.getLastBiblePosition(), canOpen: state.user?.hasCompletedOnboarding === true };
    const entries = buildWidgetTimelineEntries(currentSlice(), now).map(({ date, props }) => ({ date, props: lampProps(props, context) }));
    const lamp = JSON.stringify([now.toDateString(), entries.map(({ props }) => props)]);
    if (lamp === lastLamp) return;
    UnfoldStreakWidget.updateTimeline(entries);
    lastLamp = lamp;
  } catch (error) {
    logger.log('[Widgets] the lamp error (non-fatal):', error);
  }
}

function currentSlice(): WidgetStateSlice {
  const state = useUnfoldStore.getState();
  return { readingDuration: state.user?.readingDuration ?? 5, currentDevotional: state.getCurrentDevotional() };
}

/** What the reader's days have drawn. */
function readerSky(): WidgetSky | null {
  const state = useUnfoldStore.getState();
  return widgetSky(state.devotionals ?? [], state.getCurrentDevotional()?.id);
}

function readerTranslation(): BibleTranslation {
  return useUnfoldStore.getState().bibleReaderSettings.translation as BibleTranslation;
}

/** Build the fingerprint string for the current store state. */
function buildSyncFingerprint(now: Date, sky: WidgetSky | null): string {
  const state = useUnfoldStore.getState();
  const devotional = state.getCurrentDevotional();

  return JSON.stringify({
    dayId: devotional ? `${devotional.id}:${devotional.currentDay}` : null,
    ...getWidgetSeriesFields(devotional, now),
    // FAP-LIB-4: readingDuration is rendered by widgets (totalMinutes field) but was
    // omitted from the fingerprint, so changing reading duration in settings never
    // triggered a widget sync.
    readingMinutes: state.user?.readingDuration ?? 5,
    translation: readerTranslation(),
    sky,
  });
}

/**
 * Reset the last-sync fingerprint. Exported for test isolation only —
 * production code must never call this.
 */
export function resetWidgetSyncFingerprintForTesting(): void {
  lastWidgetSyncFingerprint = null;
  lastLamp = null;
}

/**
 * Push current app state to all widgets as a two-entry timeline
 * (now + next midnight) so the "read today" state self-expires at 00:00.
 * Call this whenever the devotional, reading or Bible state changes.
 * Skips the native push when the material widget inputs are unchanged
 * since the last successful sync (RS10-1).
 */
export function syncWidgets(): void {
  pushIfChanged();
  pushLamp();
  void pushBibleWords();
  void pushHeart();
  void syncPrayerLights();
}

/** The Bible's own words take a lookup, so they follow in a push of their own. */
async function pushBibleWords(): Promise<void> {
  try {
    const state = useUnfoldStore.getState();
    const passages = widgetPassages(state.getCurrentDevotional(), new Date());
    if (await loadDayWords(passages, readerTranslation())) pushIfChanged();
  } catch (error) {
    logger.log('[Widgets] passage error (non-fatal):', error);
  }
}

function pushIfChanged(): void {
  try {
    const now = new Date();
    const sky = readerSky();
    const fingerprint = buildSyncFingerprint(now, sky);
    if (fingerprint === lastWidgetSyncFingerprint) return;

    const entries = buildWidgetTimelineEntries(currentSlice(), now);

    pushTimelineToWidgets(entries, sky);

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
  const entries = buildWidgetTimelineEntries({ readingDuration: 5, currentDevotional: null }, new Date());
  // A sync on the way here may have taken over what was touched on the widget.
  forgetPrayed();
  try {
    // These two go first, each by itself, so that nothing keeps the last reader's prayers or place.
    UnfoldPrayersWidget.updateTimeline([{ date: new Date(), props: { lights: [], canOpen: false } }]);
  } catch (error) {
    logger.log('[Widgets] clearing prayer lights error (non-fatal):', error);
  }
  try {
    const context = { devotional: null, position: null, canOpen: false };
    UnfoldStreakWidget.updateTimeline(entries.map(({ date, props }) => ({ date, props: lampProps(props, context) })));
    lastLamp = null;
  } catch (error) {
    logger.log('[Widgets] clearing the lamp error (non-fatal):', error);
  }
  try {
    pushTimelineToWidgets(entries, null);
    UnfoldDashboardWidget.updateTimeline([{ date: new Date(), props: heartProps(readerTranslation(), undefined) }]);

    lastWidgetSyncFingerprint = null;
    logger.log('[Widgets] Cleared widget timelines');
  } catch (error) {
    logger.log('[Widgets] clearWidgets error (non-fatal):', error);
  }
}
