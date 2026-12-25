import { useCallback, useEffect, useMemo } from 'react';

import { readAutoTrialIntent } from '@/lib/auto-trial-intent';
import { settleAnnouncementsForNewReader } from '@/lib/feature-announcements';
import { triggerUserDataPull } from '@/lib/full-sync-pull';
import { areFirstDaysPending, hasFirstDays } from '@/lib/first-days-record';
import { useFirstDaysRecord } from '@/hooks/useFirstDays';
import { logger } from '@/lib/logger';
import { readNotificationPermissionState } from '@/lib/notification-ask';
import { clearOnboardingDraft } from '@/lib/onboarding-draft-store';
import { clearOnboardingSampleJob } from '@/lib/onboarding-sample-job-store';
import { forgetPulledProfile, readPulledProfile } from '@/lib/reader-profile-restore';
import { getCustomerInfo, isRevenueCatEnabled } from '@/lib/revenuecatClient';
import { findReturningSeries, type ReturningSeries } from '@/lib/returning-reader';
import { flushUnfoldStorePersistAsync, useUnfoldStore } from '@/lib/store';
import { useUIState } from '@/lib/ui-state';

export type ReturningReader = {
  name: string;
  series: ReturningSeries;
  /** Puts the reader back where they were. The caller then opens Today. */
  carryOn: () => Promise<void>;
};

let askedForWholeLibrary = false;

/**
 * The store account answered at launch, but with no reader here to write it to.
 * Until it answers again access is unknown, not refused, so a subscriber is
 * never shown a locked series.
 */
function askForSubscriptionAgain(): void {
  const ui = useUIState.getState();
  if (!isRevenueCatEnabled() || !ui.revenueCatResolved) return;
  ui.clearRevenueCatResolved();
  void getCustomerInfo().then((result) => {
    if (!result.ok) return;
    useUnfoldStore.getState().updateUser({
      isPremium: Boolean(result.data.entitlements.active?.['Unfold Premium']),
    });
    useUIState.getState().setRevenueCatResolved();
  }).catch(() => {
    // Coming back to the app asks again.
  });
}

/**
 * Offers the synced series to a reader with no profile on this phone. It only
 * reads what a sync already brought, so nothing waits for one: a new reader
 * sees the usual welcome, and the offer appears once the series and the
 * profile are both here. Until then this returns null.
 */
export function useReturningReader(): ReturningReader | null {
  const hasFinishedOnboarding = useUnfoldStore((state) => state.user?.hasCompletedOnboarding === true);
  const devotionals = useUnfoldStore((state) => state.devotionals);

  const firstDays = useFirstDaysRecord();

  const series = useMemo(() => {
    if (hasFinishedOnboarding) return null;
    const found = findReturningSeries(devotionals);
    // A trial bought during these questions starts its own series, and the
    // first reading goes on as one: neither is a return.
    return found && !readAutoTrialIntent() && !hasFirstDays(firstDays) && !areFirstDaysPending(firstDays) ? found : null;
  }, [devotionals, firstDays, hasFinishedOnboarding]);
  // The pull saves the profile before the library, so it is here by now.
  const profile = useMemo(() => (series ? readPulledProfile() : null), [series]);

  // A library synced by an earlier version came without its profile, and a
  // later sync only brings changes. Ask once for everything.
  const needsProfile = series !== null && profile === null;
  useEffect(() => {
    if (!needsProfile || askedForWholeLibrary) return;
    askedForWholeLibrary = true;
    void triggerUserDataPull('returning-reader').then(() => (
      readPulledProfile() ? undefined : triggerUserDataPull('returning-reader', { full: true })
    ));
  }, [needsProfile]);

  const seriesId = series?.id;
  const carryOn = useCallback(async () => {
    const restored = readPulledProfile();
    if (!restored || !seriesId) return;
    // The profile keeps its own date, so it never outranks the server's copy.
    useUnfoldStore.setState({
      user: restored.user,
      userUpdatedAt: restored.updatedAt,
      companionName: restored.user.companionName ?? null,
      hasEverCreatedDevotional: true,
      // They know their way around, so no tour or news covers Today.
      hasSeenHomeTooltips: true,
      hasSeenFeatureOnboarding: true,
      hasSeenCompanionIntro: true,
    });
    useUnfoldStore.getState().setCurrentDevotional(seriesId);
    settleAnnouncementsForNewReader();
    askForSubscriptionAgain();
    clearOnboardingSampleJob();
    clearOnboardingDraft();
    try {
      await flushUnfoldStorePersistAsync();
      forgetPulledProfile();
      // A reinstall drops the notification permission with the app.
      if (restored.user.dailyReminderEnabled && await readNotificationPermissionState() === 'undetermined') {
        useUIState.getState().setLaterEntryNotifyAskPending(true);
      }
    } catch (error) {
      logger.warn('[returning-reader] Could not finish the restore', error);
    }
  }, [seriesId]);

  return series && profile ? { name: profile.user.name, series, carryOn } : null;
}
