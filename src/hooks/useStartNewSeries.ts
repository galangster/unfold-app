import { useCallback } from 'react';
import { confirmSeriesSwitch } from '@/lib/confirm-series-switch';
import { useRouter } from 'expo-router';

import { abandonPurchasedIntentBeforeNewSeries, readAutoTrialIntent } from '@/lib/auto-trial-intent';
import { isSeriesOver } from '@/lib/series-over';
import { getCurrentDevotional } from '@/lib/home-devotional-state';
import { readInflightGenerationJob } from '@/lib/inflight-generation-job';
import { readInitialGenerationRequestId } from '@/lib/initial-generation-request';
import { useUnfoldStore } from '@/lib/store';
import { isReadableCurrentSeries, resolveCreateNewDuringPendingInitial } from '@/lib/support-clarity';

/**
 * What comes before a new series from a screen outside Today, with the same
 * steps as Today's New Series button (handleCreateNew in
 * src/app/(tabs)/(today)/index.tsx):
 *
 *   1. The creation gate decides on resolved entitlement first.
 *   2. A series that is still being written resumes instead.
 *   3. Ending a current series asks first, then archives it. One that was read
 *      to its end has nothing left to pause, so it is left as it is.
 *   4. `open` opens the questions.
 *
 * A reader who has not finished onboarding goes through onboarding instead,
 * which ends in their first series. Today never needs that step: only a
 * deep link reaches a screen like this before onboarding.
 *
 * Haptics stay at the call site; the shared Button already fires one.
 */
export function useBeforeNewSeries(gate: () => boolean): (open: () => void) => void {
  const router = useRouter();

  return useCallback((open) => {
    const state = useUnfoldStore.getState();
    if (!state.user?.hasCompletedOnboarding) {
      router.replace('/onboarding');
      return;
    }
    if (!gate()) return;

    const pending = {
      inflight: readInflightGenerationJob(),
      requestId: readInitialGenerationRequestId(),
      generationSessionStatus: state.generationSession.status,
      hasReadableCurrentSeries: isReadableCurrentSeries(
        getCurrentDevotional(state.devotionals, state.currentDevotionalId),
      ),
      autoTrialOwnsFlow: readAutoTrialIntent()?.status === 'purchased',
    };
    if (resolveCreateNewDuringPendingInitial(pending) === 'resume-existing') {
      router.replace('/generating');
      return;
    }

    const begin = () => {
      abandonPurchasedIntentBeforeNewSeries({ nowMs: Date.now() });
      open();
    };
    if (!state.currentDevotionalId || isSeriesOver(getCurrentDevotional(state.devotionals, state.currentDevotionalId))) {
      begin();
      return;
    }
    confirmSeriesSwitch(state.currentDevotionalId, begin);
  }, [gate, router]);
}

/**
 * Starts a new series from a screen outside Today (`useBeforeNewSeries`).
 *
 * A new series' answers start blank by design. The one exception is a word the
 * reader has just picked on the feelings page: `feeling` carries its id, and
 * the life question opens on it, theirs to change or skip.
 *
 * Each step replaces the calling screen, so the intake runs on the stack
 * shape it has from Today. Its exits all land on Today.
 */
export function useStartNewSeries(gate: () => boolean, feeling?: string): () => void {
  const router = useRouter();
  const before = useBeforeNewSeries(gate);

  return useCallback(() => {
    before(() => router.replace({ pathname: '/new-series', params: feeling ? { feeling } : {} }));
  }, [before, feeling, router]);
}
