import { useCallback, useRef, useState } from 'react';
import { showDialog } from '@/lib/dialog';
import { AccessibilityInfo } from 'react-native';
import { useRouter } from 'expo-router';
import type { ExclusiveOfferDismissInfo } from '@/components/ExclusiveOfferSheet';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import type { VerifiedEntitlementExit } from '@/lib/auto-trial-exit';
import { resolveLaterEntryExit } from '@/lib/auto-trial-exit';
import { requestLaterEntryNotifyAsk } from '@/lib/notification-ask';
import {
  getChurnedCreationGateAction,
  shouldEmitPendingFeedback,
} from '@/lib/creation-gate-policy';
import { mmkvStorage } from '@/lib/mmkv-storage';
import { Touch } from '@/lib/haptics';

const EXCLUSIVE_OFFER_SEEN_KEY = '@unfold_exclusive_offer_seen';

export function useCreationGate() {
  const policy = usePremiumAccessPolicy();
  const isPremium = policy === 'granted';

  const [showExclusiveOffer, setShowExclusiveOffer] = useState(false);
  const router = useRouter();
  const lastPendingFeedbackAtRef = useRef(0);

  const notifyPendingSubscriptionCheck = useCallback(() => {
    const now = Date.now();
    if (!shouldEmitPendingFeedback(lastPendingFeedbackAtRef.current, now)) return;
    lastPendingFeedbackAtRef.current = now;
    Touch.warning();
    AccessibilityInfo.announceForAccessibility(
      'Checking your subscription',
    );
    showDialog(
      'One moment',
      "Checking your subscription",
    );
  }, []);

  /** What the gate would do now, without doing it. */
  const decide = useCallback(() => getChurnedCreationGateAction({
    policy,
    hasSeenExclusiveOffer: mmkvStorage.getItem(EXCLUSIVE_OFFER_SEEN_KEY) === 'true',
  }), [policy]);

  const gate = useCallback((): boolean => {
    const action = decide();
    if (action === 'allow') return true;
    if (action === 'blocked') {
      notifyPendingSubscriptionCheck();
      return false;
    }
    if (action === 'exclusive-offer') {
      setShowExclusiveOffer(true);
      return false;
    }

    // NAVIGATE reuses the active paywall route under Expo Router 57.0.16.
    // PUSH would append a new key for every denied Journal text event.
    router.navigate('/paywall');
    return false;
  }, [decide, router, notifyPendingSubscriptionCheck]);

  // Burn the once-ever offer only when the sheet actually put one on screen.
  // Writing the flag unconditionally meant a sheet that failed to load a package
  // — say, after the winback SKU leaves sale — spent the person's single chance
  // the moment they tapped through to the full paywall.
  const dismissOffer = useCallback((info?: ExclusiveOfferDismissInfo) => {
    if (info?.offerShown) {
      mmkvStorage.setItem(EXCLUSIVE_OFFER_SEEN_KEY, 'true');
    }
    setShowExclusiveOffer(false);
  }, []);

  const handleOfferVerifiedExit = useCallback(async (exit: VerifiedEntitlementExit) => {
    dismissOffer({ offerShown: true });
    const decision = await resolveLaterEntryExit(exit, 'churned_sheet');
    if (decision.kind === 'auto') {
      // This hook navigates (never pushes); the presentation contract test pins it.
      router.navigate('/generating');
      return;
    }
    void requestLaterEntryNotifyAsk(exit.customerInfo);
  }, [dismissOffer, router]);

  return {
    policy,
    isPremium,
    decide,
    gate,
    showExclusiveOffer,
    dismissOffer,
    handleOfferVerifiedExit,
  };
}
