/**
 * usePremiumNudge — Determines which premium nudge (if any) to show.
 *
 * Checks all nudge conditions against priority rules, frequency caps,
 * and cooldowns, then returns the highest-priority eligible nudge or null.
 */

import { useMemo, useCallback } from 'react';
import { useUnfoldStore } from '@/lib/store';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import {
  evaluateNudges,
  type NudgeContext,
  type NudgeState,
  type EligibleNudge,
} from '@/lib/nudges';

interface UsePremiumNudgeResult {
  nudge: EligibleNudge | null;
  onAction: () => void;
  onDismiss: () => void;
}


export function usePremiumNudge(): UsePremiumNudgeResult {
  // Store selectors — all primitives or stable references
  const premiumPolicy = usePremiumAccessPolicy();
  // Premium nudges are upsells. Suppress them not only for granted access,
  // but also while entitlement resolution is still unknown so paid users don't
  // see a brief churn/upgrade card during RevenueCat cold-start windows.
  const shouldSuppressPremiumNudges = premiumPolicy !== 'denied';
  const justCompletedSeriesTitle = useUnfoldStore((s) => s.justCompletedSeriesTitle);
  const nudgeShownThisSession = useUnfoldStore((s) => s.nudgeShownThisSession);

  // Nudge state — select as a computed object (acceptable because it's used in a memo)
  const nudgeImpressions = useUnfoldStore((s) => s.nudgeImpressions);
  const nudgeDismissals = useUnfoldStore((s) => s.nudgeDismissals);

  // Build context and evaluate
  const nudge = useMemo(() => {
    const ctx: NudgeContext = {
      isPremium: shouldSuppressPremiumNudges,
      seriesJustCompleted: justCompletedSeriesTitle,
    };

    const state: NudgeState = {
      nudgeImpressions,
      nudgeShownThisSession,
      nudgeDismissals,
    };

    return evaluateNudges(ctx, state);
  }, [
    shouldSuppressPremiumNudges,
    justCompletedSeriesTitle,
    nudgeImpressions,
    nudgeShownThisSession,
    nudgeDismissals,
  ]);

  const onAction = useCallback(() => {
    if (!nudge) return;
    const store = useUnfoldStore.getState();
    store.recordNudgeImpression(nudge.type);
    // Journey completion nudge: clear the flag after action
    if (nudge.type === 'journey_completion') {
      store.clearJustCompletedSeriesTitle();
    }
  }, [nudge]);

  const onDismiss = useCallback(() => {
    if (!nudge) return;
    const store = useUnfoldStore.getState();
    store.recordNudgeDismissal(nudge.type);
    store.recordNudgeImpression(nudge.type); // counts as an impression too
    // Journey completion nudge: clear the flag after dismiss
    if (nudge.type === 'journey_completion') {
      store.clearJustCompletedSeriesTitle();
    }
  }, [nudge]);

  return { nudge, onAction, onDismiss };
}
