import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';

import {
  createDailyGenerationRecovery,
  dailyGenerationRevision,
  hasDailyGenerationReadOnlyVerdict,
  subscribeDailyGenerationAccess,
  type DailyGenerationRecoveryController,
  type DailyGenerationRecoveryState,
} from '@/lib/daily-generation-recovery';
import { captureSyncSession } from '@/lib/generation-session';
import type { DevotionalDay } from '@/lib/store';

const READ_ONLY = { status: 'blocked', reason: 'series-read-only' } as const;
const READ_ONLY_ABSENT = { ...READ_ONLY, discovered: true } as const;
const AUTOMATIC_DISCOVERY_COOLDOWN_MS = 10_000;
const automaticDiscoveryAtByKey = new Map<string, number>();

export function resetGeneratedDayWatchDiscoveryThrottleForTests(): void {
  automaticDiscoveryAtByKey.clear();
}

export type GeneratedDayWatchResult = {
  state: DailyGenerationRecoveryState;
  checkAgain: () => Promise<void>;
  retry: () => Promise<void>;
};

/**
 * Reconciles one missing progressive day with the server's authoritative job.
 * Each enabled mount or focus discovers an existing job before submission.
 * Foreground and network recovery run the same discovery path. Active jobs
 * keep polling until the server returns a terminal state or the scope changes.
 */
export function useGeneratedDayWatch({
  devotionalId,
  dayNumber,
  enabled,
  canMutate,
  onDay,
}: {
  devotionalId: string | null | undefined;
  dayNumber: number | null | undefined;
  enabled: boolean;
  canMutate: boolean;
  onDay: (devotionalId: string, day: DevotionalDay) => void;
}): GeneratedDayWatchResult {
  // A resume retires every controller in this series. Keep the originating
  // session pinned when only the revision changes, even if a reset intervenes.
  const watch = useMemo(() => {
    if (!enabled || !devotionalId || !dayNumber) return null;
    const session = captureSyncSession();
    return { session, devotionalId, dayNumber, initial: dailyGenerationRevision(session, devotionalId) };
  }, [enabled, devotionalId, dayNumber]);
  const getRevision = () => watch && dailyGenerationRevision(watch.session, watch.devotionalId);
  const revision = useSyncExternalStore(subscribeDailyGenerationAccess, getRevision, getRevision);
  // A late refusal changes the offered action, not the running controller.
  const getRefused = () => !!watch && hasDailyGenerationReadOnlyVerdict(watch.session, watch.devotionalId);
  const refused = useSyncExternalStore(subscribeDailyGenerationAccess, getRefused, getRefused);
  const recoveryKey = watch && revision ? `${watch.session}:${watch.devotionalId}:${revision.id}:${watch.dayNumber}` : null;
  // “Open active reading” renews observation only, even across entitlement
  // changes. A new enabled scope (e.g. Today gaining focus) uses its own gates.
  const mayPrepare = canMutate && (!revision?.observeOnly || watch?.initial === revision);
  const [snapshot, setSnapshot] = useState<{ key: string | null; state: DailyGenerationRecoveryState }>({
    key: null,
    state: { status: 'idle' },
  });
  const controllerRef = useRef<DailyGenerationRecoveryController | null>(null);
  const onDayRef = useRef(onDay);
  onDayRef.current = onDay;

  useEffect(() => {
    // An acknowledgment can also land between render and this effect.
    if (!watch || !revision || !recoveryKey || dailyGenerationRevision(watch.session, watch.devotionalId) !== revision) {
      controllerRef.current?.cancel();
      controllerRef.current = null;
      return;
    }

    let disposed = false;
    const controller = createDailyGenerationRecovery({
      devotionalId: watch.devotionalId,
      dayNumber: watch.dayNumber,
      session: watch.session,
      canMutate: mayPrepare,
      onDay: (resolvedDevotionalId, day) => onDayRef.current(resolvedDevotionalId, day),
      onState: (nextState) => {
        if (!disposed) setSnapshot({ key: recoveryKey, state: nextState });
      },
    });
    controllerRef.current = controller;

    // Repeated foreground events re-check at most once per cooldown. The first
    // start always discovers, so a recreated watch never goes idle.
    const runForegroundDiscovery = (): void => {
      const now = Date.now();
      const lastDiscoveryAt = automaticDiscoveryAtByKey.get(recoveryKey);
      if (lastDiscoveryAt !== undefined && now - lastDiscoveryAt < AUTOMATIC_DISCOVERY_COOLDOWN_MS) return;
      automaticDiscoveryAtByKey.set(recoveryKey, now);
      void controller.checkAgain();
    };

    const applyNetworkState = (network: { isConnected: boolean | null; isInternetReachable: boolean | null }) => (
      controller.setOnline(Boolean(network.isConnected && network.isInternetReachable !== false))
    );
    let networkInitialized = false;
    const unsubscribeNetwork = NetInfo.addEventListener((network) => {
      if (networkInitialized) void applyNetworkState(network);
    });
    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') return;
      runForegroundDiscovery();
    });

    void NetInfo.fetch()
      .then(async (network) => {
        networkInitialized = true;
        await applyNetworkState(network);
        if (network.isConnected && network.isInternetReachable !== false) {
          await controller.start();
        }
      })
      .catch(() => {
        networkInitialized = true;
        return controller.start();
      });

    return () => {
      disposed = true;
      controller.cancel();
      unsubscribeNetwork();
      appStateSubscription.remove();
      if (controllerRef.current === controller) controllerRef.current = null;
    };
  }, [watch, revision, recoveryKey, mayPrepare]);

  const checkAgain = useCallback(
    () => controllerRef.current?.checkAgain() ?? Promise.resolve(),
    [],
  );
  const retry = useCallback(
    () => controllerRef.current?.retry() ?? Promise.resolve(),
    [],
  );

  const state: DailyGenerationRecoveryState = recoveryKey && snapshot.key === recoveryKey ? snapshot.state : { status: 'idle' };
  if (refused && state.status !== 'complete' && !(state.status === 'blocked' && state.reason === 'series-read-only')) {
    // Only a completed empty lookup may offer continuation of a paused series.
    return { state: state.status === 'idle' && state.discovered ? READ_ONLY_ABSENT : READ_ONLY, checkAgain, retry };
  }
  return { state, checkAgain, retry };
}
