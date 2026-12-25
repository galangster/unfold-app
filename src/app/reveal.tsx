import { useEffect, useCallback, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, useWindowDimensions, AccessibilityInfo } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SkImage } from '@shopify/react-native-skia';
import { useTheme } from '@/lib/theme';
import { flushUnfoldStorePersistAsync, updateSyncedDevotionals, useUnfoldStore } from '@/lib/store';
import { logger } from '@/lib/logger';
import { useUIState } from '@/lib/ui-state';
import { buildReadingRouteFromRevealParams } from '@/lib/push-notification-helpers';
import {
  canRevealActivateSeries,
  missingRevealSeriesId,
  resolveRevealOutcome,
  REVEAL_SERIES_PULL_TIMEOUT_MS,
} from '@/lib/reveal-params';
import { commitDevotionalPullCursor, pullDevotionalContent } from '@/lib/devotional-sync-pull';
import { applyPulledDevotionalContent } from '@/lib/devotional-pulled-content';
import { wasSeriesDeleted } from '@/lib/deleted-series';
import { captureSyncSession, isSyncSessionCurrent } from '@/lib/sync-session-fence';
import { peekSyncOutbox } from '@/lib/sync-outbox';
import type { ActiveSeriesCandidate } from '@/lib/devotional-active-selection';
import { selectRenderableDevotionalDay } from '@/lib/devotional-canonical-days';
import { mergeDevotionalLifecycle } from '@/lib/devotional-lifecycle';
import { reportReadyPushForLockedDay } from '@/lib/day-unlock-telemetry';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { PlainWords, RevealOpening } from '@/components/reveal/RevealOpening';
import { beginRevealHandoff } from '@/lib/reveal-handoff';
import { revealFor } from '@/lib/reveal-variant';
import { Touch } from '@/lib/haptics';

/**
 * Pull the series a ready push names onto this device. A failure leaves the
 * store as it was, and the reveal then sends the reader to Today. Returns the
 * series rows the pull saw, which can include series this device lacks.
 */
async function pullRevealSeries(
  devotionalId: string,
  updateDevotionalDays: Parameters<typeof applyPulledDevotionalContent>[0]['updateDevotionalDays'],
): Promise<readonly ActiveSeriesCandidate[] | null> {
  // A deleted series is not pulled back. A delete made here can reach the
  // server while the pull is out, and the answer would still hold it.
  if (wasSeriesDeleted(devotionalId)) return null;
  const session = captureSyncSession();
  let pulledSeries: readonly ActiveSeriesCandidate[] | null = null;
  try {
    const pulled = await pullDevotionalContent(devotionalId, { timeoutMs: REVEAL_SERIES_PULL_TIMEOUT_MS });
    if (!isSyncSessionCurrent(session)) return null;
    // Kept even if the save below fails: the series is in the store by then,
    // and the winner check still needs every row the pull saw.
    pulledSeries = pulled.canonicalSeries ?? [];
    applyPulledDevotionalContent({
      devotionalId,
      pulled,
      updateDevotionalDays,
      updateDevotionals: updateSyncedDevotionals,
    });
    // The cursor moves only once the rows are on disk, as on Today.
    await flushUnfoldStorePersistAsync();
    if (!isSyncSessionCurrent(session)) return null;
    commitDevotionalPullCursor(pulled);
  } catch (err) {
    logger.warn('[Reveal] could not pull the series a ready push names:', err instanceof Error ? err.message : err);
  }
  return pulledSeries;
}

/**
 * The pushed series as the winner check should see it. A pulled row gives the
 * server's mode and creation time: the shell built from a pull is always
 * marked progressive, and a row without a mode is one the server does not
 * select. Pause and resume come from whichever copy is newer, as a sync
 * merges them: a sync can land a newer one after the reveal's pull.
 */
/** Series this device archived whose archive is still in the outbox, so the server has not seen it. */
function seriesWithQueuedArchive(): Set<string> {
  return new Set(peekSyncOutbox()
    .filter((change) => change.table === 'devotionals' && !change.deleted && change.data.archivedAt != null)
    .map((change) => change.id));
}

function revealTargetCandidate(
  local: ActiveSeriesCandidate | undefined,
  pulled: ActiveSeriesCandidate | undefined,
  archiveQueued: boolean,
): ActiveSeriesCandidate | undefined {
  if (!local || !pulled) return pulled ?? local;
  // The server still writes days for its live copy until the queued archive
  // lands, so that copy keeps blocking.
  if (archiveQueued && !pulled.archivedAt) return pulled;
  return {
    id: local.id,
    createdAt: pulled.createdAt ?? local.createdAt,
    generationMode: pulled.generationMode,
    ...mergeDevotionalLifecycle({ local, incoming: pulled }),
  };
}

/**
 * Reveal screen: a new day, shown once when its reading is ready. One of six
 * scenes stands over the page, and a touch of its own opens it into the
 * reading (`RevealOpening`). This file decides which day that is and what the
 * app remembers of it.
 */
export default function RevealScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const { width, height, fontScale } = useWindowDimensions();
  const fontSize = useUnfoldStore((s) => s.user?.fontSize ?? 'medium');

  const { devotionalId, dayNumber, seriesTitle, dayTitle, totalDays } =
    useLocalSearchParams<{
      devotionalId: string;
      dayNumber: string;
      seriesTitle: string;
      dayTitle: string;
      totalDays: string;
    }>();

  const markDayAsRevealed = useUnfoldStore((s) => s.markDayAsRevealed);
  const setCurrentDevotional = useUnfoldStore((s) => s.setCurrentDevotional);
  const setResumeContext = useUnfoldStore((s) => s.setResumeContext);
  const updateDevotionalDays = useUnfoldStore((s) => s.updateDevotionalDays);
  const devotionals = useUnfoldStore((s) => s.devotionals);

  // P3-4: params are only trusted once they resolve to a devotional that
  // exists locally and a day inside its range. Everything the store learns
  // from this screen comes from `revealTarget`, never from the raw params.
  const revealOutcome = useMemo(
    () => resolveRevealOutcome({ devotionalId, dayNumber }, devotionals),
    [devotionalId, dayNumber, devotionals],
  );
  const revealTarget = revealOutcome.kind === 'open' ? revealOutcome.target : null;
  const missingSeriesId = missingRevealSeriesId({ devotionalId, dayNumber }, devotionals);
  // The series being pulled, if any. Nothing opens until the pull settles.
  const [pullingSeriesId, setPullingSeriesId] = useState<string | null>(null);
  const seriesPullAttemptsRef = useRef(new Set<string>());
  const pulledSeriesRef = useRef<readonly ActiveSeriesCandidate[]>([]);

  const revealedSeries = devotionals.find((row) => row.id === revealTarget?.devotionalId);
  const revealedDay = revealedSeries?.days?.find((day) => day.dayNumber === revealTarget?.dayNumber);
  // Only a day the reader can show has a page to come up in the scene.
  const readableDay = revealTarget ? selectRenderableDevotionalDay(revealedSeries, revealTarget.dayNumber) : null;
  const hasNavigated = useRef(false);
  const transitionResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (transitionResetTimerRef.current) {
        clearTimeout(transitionResetTimerRef.current);
      }
    };
  }, []);

  // Bail to Today when the params don't resolve (unknown devotional, day out
  // of range, junk) — nothing is written to the store on that path.
  // `devotionals` is a dependency so a late hydration re-evaluates the guard.
  // A series this device does not hold is pulled once first: the push can
  // arrive before the series does.
  useEffect(() => {
    if (revealOutcome.kind === 'open' || hasNavigated.current) return;
    if (!useUnfoldStore.persist.hasHydrated()) return;
    if (pullingSeriesId) return;
    if (missingSeriesId && !seriesPullAttemptsRef.current.has(missingSeriesId)) {
      seriesPullAttemptsRef.current.add(missingSeriesId);
      setPullingSeriesId(missingSeriesId);
      void pullRevealSeries(missingSeriesId, updateDevotionalDays)
        .then((pulledSeries) => {
          if (pulledSeries) pulledSeriesRef.current = pulledSeries;
        })
        .finally(() => setPullingSeriesId(null));
      return;
    }
    hasNavigated.current = true;
    if (revealOutcome.kind === 'locked') {
      // The push named a day the pacing lock keeps closed until the next local
      // day. The reader still lands on Today, which says Tomorrow; this records
      // that the server and the app disagreed.
      reportReadyPushForLockedDay(revealOutcome.dayNumber);
      logger.warn('[Reveal] ready push names a locked day — redirecting to Today');
    } else {
      logger.warn('[Reveal] params do not resolve to a local devotional day — redirecting to Today');
    }
    router.replace('/(tabs)/(today)');
  }, [revealOutcome, devotionals, router, missingSeriesId, pullingSeriesId, updateDevotionalDays]);

  /** `openingId` names the picture of the reading held over the window, if there is one. */
  const navigateToReading = useCallback((openingId?: string) => {
    if (hasNavigated.current) {
      return;
    }
    if (!revealTarget) {
      // Guard (P3-4): no store writes for params that don't resolve locally.
      logger.warn('[Reveal] refusing store writes for unresolved params — redirecting to Today');
      hasNavigated.current = true;
      router.replace('/(tabs)/(today)');
      return;
    }
    hasNavigated.current = true;
    Touch.success();
    // Mark this day as revealed — teaser card won't show again
    markDayAsRevealed(revealTarget.devotionalId, revealTarget.dayNumber);
    const { currentDevotionalId, devotionals: latestDevotionals } = useUnfoldStore.getState();
    // A pull can show a newer series this device does not hold yet, or a
    // newer lifecycle of one it holds (applied later, by the full sync). Each
    // series counts once, its local and pulled copies merged by the newer
    // lifecycle, so only the series the server would pick becomes current:
    // a sibling resumed elsewhere blocks it, and one archived elsewhere but
    // still live here does not. One archived here still blocks while its
    // archive waits in the outbox.
    const pulledRows = pulledSeriesRef.current;
    const seriesIds = [...new Set([...latestDevotionals, ...pulledRows].map((row) => row.id))];
    const queuedArchives = seriesWithQueuedArchive();
    const candidates = seriesIds
      .map((id) => revealTargetCandidate(
        latestDevotionals.find((row) => row.id === id),
        pulledRows.find((row) => row.id === id),
        queuedArchives.has(id),
      ))
      .filter((row): row is ActiveSeriesCandidate => row !== undefined);
    const activatesSeries = canRevealActivateSeries(revealTarget.devotionalId, currentDevotionalId, candidates);
    if (activatesSeries) {
      setCurrentDevotional(revealTarget.devotionalId);
      setResumeContext({
        route: 'reading',
        devotionalId: revealTarget.devotionalId,
        dayNumber: revealTarget.dayNumber,
        devotionalTitle: revealTarget.seriesTitle,
        // Only what resolved against the local devotional: the raw param is
        // attacker-controlled (bounded to 200 chars by the native allowlist,
        // unbounded on web, which has no native-intent hook) and this value is
        // persisted and rendered on the Today resume card. null when the day
        // has no locally generated title yet — the card omits it.
        dayTitle: revealTarget.dayTitle,
        touchedAt: new Date().toISOString(),
      });
    }
    // Flag the transition so the home screen renders blank during the brief
    // moment React Navigation renders the tab index before the reading screen.
    useUIState.getState().setRevealTransitioning(true);
    // Safety valve: if the transition is interrupted before Reading mounts,
    // don't leave Home permanently blank.
    transitionResetTimerRef.current = setTimeout(() => {
      const { revealTransitioning, setRevealTransitioning } = useUIState.getState();
      if (revealTransitioning) {
        logger.warn('[Reveal] fallback clear revealTransitioning after interrupted navigation');
        setRevealTransitioning(false);
      }
    }, 2000);
    // Replace the top-level reveal screen with the nested Today reading route.
    // `dismissTo` can briefly pop through the tab index on this root-stack →
    // nested-tab handoff, which is exactly the blank/stranded path the reveal
    // transition guard is trying to avoid.
    const readingRoute = buildReadingRouteFromRevealParams({
      devotionalId: revealTarget.devotionalId,
      dayNumber: String(revealTarget.dayNumber),
    });
    router.replace({
      ...readingRoute,
      params: {
        ...readingRoute.params,
        ...(openingId ? { bookOpening: openingId } : null),
        // A series the reveal may not activate opens paused, like the library.
        ...(activatesSeries ? null : { readOnly: '1' }),
      },
    });
  }, [revealTarget, router, markDayAsRevealed, setCurrentDevotional, setResumeContext]);

  const isPullingSeries = pullingSeriesId !== null;
  const announceOpening = useCallback(() => {
    AccessibilityInfo.announceForAccessibility('Revealing today’s reading');
  }, []);
  // The scene has become a picture of the reading. It is held over the window
  // while the screens change, and the reader takes its place.
  const showReading = useCallback((picture: SkImage | null) => {
    if (!picture) {
      navigateToReading();
      return;
    }
    const id = beginRevealHandoff(picture, () => navigateToReading(id));
  }, [navigateToReading]);

  // ─── Render ────────────────────────────────────────────────────

  const dayNum = revealTarget?.dayNumber ?? (dayNumber ? parseInt(dayNumber, 10) : 1);
  const total = revealTarget?.totalDays ?? (totalDays ? parseInt(totalDays, 10) : 1);
  const words = {
    series: seriesTitle ?? 'Your series',
    title: revealedDay?.title ?? dayTitle ?? "Today's reading",
    fontSize,
  };
  const dayLabel = `Day ${dayNum} of ${total}`;
  const label = `New devotional ready: ${words.series}, ${words.title}. ${dayLabel}.`;

  if (!revealTarget || isPullingSeries) {
    // The series is still on its way to this device.
    return (
      <View
        style={[styles.container, { backgroundColor: colors.background }]}
        accessible
        accessibilityRole="header"
        accessibilityLabel={label}
        accessibilityState={{ busy: true }}
      >
        <PlainWords {...words} day={dayLabel} top={insets.top} left={insets.left} right={insets.right} />
      </View>
    );
  }
  return (
    <RevealOpening
      // The picture of the page only fits the window, the text size and the colors it was taken in.
      key={`${revealTarget.devotionalId}:${revealTarget.dayNumber}:${width}x${height}:${fontScale}:${isDark}:${reducedMotion}`}
      {...words}
      name={revealFor(revealTarget.devotionalId, revealTarget.dayNumber)}
      dayLabel={dayLabel}
      day={readableDay?.status === 'ready' ? readableDay.day : undefined}
      devotionalId={revealTarget.devotionalId}
      label={label}
      still={reducedMotion}
      onOpen={announceOpening}
      onOpened={showReading}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
