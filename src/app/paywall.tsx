import { Arrive } from '@/lib/arrive';
import { CloseButton } from '@/components/ui/CloseButton';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWindowDimensions, View, Linking, ScrollView, Platform } from 'react-native';
import { ADAPTIVE_READABLE_MEASURE, onIPad, resolveAdaptiveLayout, resolveAdaptivePanes } from '@/lib/adaptive-layout';
import { AppText as Text } from '@/components/ui/AppText';
import { Image as ExpoImage } from 'expo-image';
import { LEGAL_LINKS } from '@/lib/push-notification-helpers';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { useFocusEffect, useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { InfinityIcon, CircleNotchIcon, CheckIcon, XCircleIcon, BellIcon, CreditCardIcon, SunHorizonIcon, BookOpenTextIcon } from '@/components/icons';
import MaskedView from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/lib/theme';
import { alpha } from '@/components/ui';
import { SheetHandle } from '@/components/ui/SheetHandle';
import { ALL_METHOD_IDS } from '@/constants/bible-study-methods';
import { FontFamily } from '@/constants/fonts';
import { Corner, Radius } from '@/constants/radius';
import { Page, Spacing, IconSize, PressOpacity, IconWeight, Size, Stroke, Layer, Reach } from '@/constants/spacing';
import { Delay, Duration, Ease, beat, stagger } from '@/constants/animations';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getOfferings,
  isRevenueCatEnabled,
  POST_PURCHASE_ENTITLEMENT_WAIT_MS,
  purchasePackage,
  restorePurchases,
  subscribeRevenueCatIdentityEpoch,
  waitForUnfoldPremiumEntitlement,
} from '@/lib/revenuecatClient';
import { syncTrialEndingNotification } from '@/lib/trial-notification';
import {
  finishVerifiedPaywallFlow,
  hasUnfoldPremiumEntitlement,
  isPaywallLifecycleCurrent,
  PAYWALL_ENTITLEMENT_PENDING_CUE,
  resolveEntitlementWaitCompletion,
  resolveOnboardingPurchaseAdvance,
  resolvePaywallCompletionNavigation,
  resolveRestoreExitSource,
  resolveRestoreOutcome,
  type PaywallLifecycleSession,
} from '@/lib/paywall-guardrails';
import { resolveLaterEntryExit, type VerifiedEntitlementExit, type VerifiedExitDecision } from '@/lib/auto-trial-exit';
import { requestLaterEntryNotifyAsk } from '@/lib/notification-ask';
import { refreshRemoteConfig } from '@/lib/remote-config';
import { paywallSeriesLengthRow } from '@/lib/series-length-copy';
import { FREE_COMPANION_DAILY_LIMIT } from '@/lib/premium-gating';
import { useChapteredSeriesEnabled } from '@/hooks/useChapteredSeriesEnabled';
import { getTrialPaywallTimeline, trialLabelToDays } from '@/lib/trial-reminder-copy';
import { MIDDAY_FALLBACK } from '@/lib/notifications';
import { usePendingPaywallGrantOnUnmount } from '@/hooks/usePendingPaywallGrantOnUnmount';
import type { PurchasesPackage } from 'react-native-purchases';
import Purchases from 'react-native-purchases';
import { useUnfoldStore } from '@/lib/store';
import { logger } from '@/lib/logger';
import {
  isPaywallDiagnosticsEnabled,
  recordPaywallDiagnosticLazy,
  summarizeCustomerInfo,
  summarizeDiagnosticIdentifier,
  summarizeOfferings,
  summarizePackage,
  summarizeRevenueCatError,
} from '@/lib/paywall-diagnostics';
import { ExclusiveOfferSheet } from '@/components/ExclusiveOfferSheet';
import { mmkvStorage } from '@/lib/mmkv-storage';
import { getPerMonthEquivalent } from '@/lib/paywall-pricing';
import { getPaywallRenewalDisclosure } from '@/lib/paywall-disclosure';
import { Fixed } from '@/constants/colors';
import { Button } from '@/components/ui/Button';
import { selectedAccentSurface } from '@/constants/contrast';
import { PressScale } from '@/components/ui/PressScale';
import { Touch } from '@/lib/haptics';
import { Tint } from '@/constants/tint';
import { Glowing } from '@/constants/light';
import { Type, Typography, TextCap } from '@/constants/typography';
import { Breathing } from '@/components/light/Breathing';
import { LightPool } from '@/components/light/LightPool';
import { PageLight } from '@/components/light/PageLight';
import { useLight } from '@/components/light/useLight';
import { GesturePressFade } from '@/components/ui/GesturePressFade';
import { Spinner } from '@/components/ui/Spinner';

type PlanChoice = 'yearly' | 'monthly';

// Shared SAVE-badge dim level — the badge is full strength while the yearly
// plan is selected and dims to this opacity when the user focuses monthly.
// ThreeStepPaywall.tsx hardcodes the same value; keep them in lockstep so the
// SAVE badge behaves identically across both paywall surfaces.

const HERO_MARK = 56;
const HERO_LIGHT = 240;
/** Room for "Yearly", its saving and its price at the usual text size. */
const PLAN_MIN_WIDTH = 136;

// Wide enough to keep the Companion limit on two lines.
const FREE_COLUMN_WIDTH = 72;

// Height of the soft fade band at each scroll boundary, as a fraction of the
// scroll viewport. Content fades over the top ~6% and bottom ~6% so rows never
// hard-clip mid-glyph where the scroll region meets the drag handle / footer.
const PAYWALL_FADE_BAND = 0.06;

/** Get human-readable trial duration from a package */
function getTrialDuration(pkg: PurchasesPackage | undefined | null): string | null {
  if (!pkg) return null;
  const intro = pkg.product.introPrice;
  if (!intro || intro.price !== 0) return null;

  const count = intro.periodNumberOfUnits;
  const unit = intro.periodUnit.toLowerCase();

  if (unit === 'day') return `${count}-day`;
  if (unit === 'week') return `${count * 7}-day`;
  if (unit === 'month') return `${count}-month`;
  if (unit === 'year') return `${count}-year`;
  return `${count}-${unit}`;
}

export default function PaywallScreen() {
  const reducedMotion = useReducedMotion();
  const router = useRouter();
  const guardedBack = useGuardedBack();
  const { source } = useLocalSearchParams<{ source?: string }>();
  const isFromOnboarding = source === 'onboarding' || source === 'onboarding_early';
  const isEarlyOnboarding = source === 'onboarding_early';
  const queryClient = useQueryClient();
  const { colors } = useTheme();
  const { light, mode } = useLight();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight, fontScale } = useWindowDimensions();
  // A sheet can be narrower than the window behind it, so the page measures itself.
  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null);
  const page = measured ?? { width: windowWidth, height: windowHeight };
  // A wide page tells what Premium is on the left and compares and offers it on the right.
  const panes = resolveAdaptivePanes(resolveAdaptiveLayout({ ...page, fontScale, insetLeft: insets.left, insetRight: insets.right, insetTop: insets.top, insetBottom: insets.bottom }));
  // Otherwise the offer is one centered column.
  const columnGutter = Spacing['7'] + Math.max(0, (page.width - insets.left - insets.right - ADAPTIVE_READABLE_MEASURE) / 2);
  // Two pages keep a margin where the window leaves none beside them.
  const paneMargin = panes ? Math.max(0, Page.gutter - panes.lead) : 0;
  const heroEdges = { paddingLeft: panes ? paneMargin : columnGutter + insets.left, paddingRight: panes ? 0 : columnGutter + insets.right };
  const offerEdges = { paddingLeft: panes ? 0 : heroEdges.paddingLeft, paddingRight: panes ? paneMargin : heroEdges.paddingRight };
  const [selectedPlan, setSelectedPlan] = useState<PlanChoice>('yearly');
  const chapteredSeriesEnabled = useChapteredSeriesEnabled();
  const [showExclusiveOffer, setShowExclusiveOffer] = useState(false);
  const updateUser = useUnfoldStore((s) => s.updateUser);
  const currentDevotionalId = useUnfoldStore((s) => s.currentDevotionalId);

  const completePaywallFlow = (autoTrialIntentId: string | null = null) => {
    const navigation = resolvePaywallCompletionNavigation({
      isEarlyOnboarding,
      isFromOnboarding,
      currentDevotionalId,
      autoTrialIntentId,
    });

    if (navigation.action === 'back') {
      guardedBack();
      return;
    }

    router.replace(navigation.href);
  };

  const completePaywallFlowRef = useRef(completePaywallFlow);
  completePaywallFlowRef.current = completePaywallFlow;
  const lifecycleSessionRef = useRef<PaywallLifecycleSession>({
    mounted: true,
    generation: 0,
  });
  const advancedRef = useRef(false);
  const lateGrantArmedRef = useRef(false);
  const waitAbortRef = useRef<AbortController | null>(null);
  const [entitlementPendingMessage, setEntitlementPendingMessage] = useState<string | null>(null);
  const [subscribeError, setSubscribeError] = useState('');
  const [isRetryingOfferings, setIsRetryingOfferings] = useState(false);

  const clearStaleWaitUi = useCallback(() => {
    setEntitlementPendingMessage(null);
    setSubscribeError('');
    setIsRetryingOfferings(false);
  }, []);

  usePendingPaywallGrantOnUnmount({
    surface: 'paywall_route',
    entry: 'later',
    armedRef: lateGrantArmedRef,
    advancedRef,
  });

  useEffect(() => {
    const session = lifecycleSessionRef.current;
    session.mounted = true;
    const unsubscribeIdentity = subscribeRevenueCatIdentityEpoch((_epoch) => {
      session.generation += 1;
      advancedRef.current = false;
      waitAbortRef.current?.abort();
      if (session.mounted) {
        clearStaleWaitUi();
      }
    });
    return () => {
      session.mounted = false;
      waitAbortRef.current?.abort();
      unsubscribeIdentity();
    };
  }, [clearStaleWaitUi]);

  useEffect(() => {
    void refreshRemoteConfig();
  }, []);

  const advanceOnce = useCallback(async (
    generation: number,
    exit: VerifiedEntitlementExit,
  ) => {
    const session = lifecycleSessionRef.current;
    if (!session.mounted) return false;
    if (advancedRef.current) return false;
    if (!isPaywallLifecycleCurrent(session, generation)) return false;
    advancedRef.current = true;
    setEntitlementPendingMessage(null);
    updateUser({ isPremium: true });
    let intentId: string | null = null;
    if (!isFromOnboarding) {
      // resolveLaterEntryExit is fail-closed, but a throw here must never
      // strand a paying user on the paywall (F6), so guard the call.
      let decision: VerifiedExitDecision = { kind: 'fallback', reason: 'internal_error' };
      try {
        decision = await resolveLaterEntryExit(exit, 'paywall_route');
      } catch {
        // fall through to the setup flow
      }
      if (decision.kind === 'auto') {
        intentId = decision.intent.intentId;
      } else {
        void requestLaterEntryNotifyAsk(exit.customerInfo);
      }
    }
    finishVerifiedPaywallFlow({
      complete: () => {
        Touch.amen();
        void recordPaywallDiagnosticLazy(`paywall.${exit.source}.entitlement_active`, () => ({
          customerInfo: summarizeCustomerInfo(exit.customerInfo),
        }));
        queryClient.invalidateQueries({ queryKey: ['revenuecat'] });
        completePaywallFlowRef.current(intentId);
      },
      syncOptionalWork: () => syncTrialEndingNotification(exit.customerInfo),
      onOptionalWorkError: (error) => {
        logger.log('[Paywall] trial notification sync failed after verified payment:', error);
      },
    });
    return true;
  }, [isFromOnboarding, updateUser, queryClient]);

  useEffect(() => {
    if (entitlementPendingMessage === null) return;
    const session = lifecycleSessionRef.current;
    const generation = session.generation;
    const controller = new AbortController();
    waitAbortRef.current = controller;
    void waitForUnfoldPremiumEntitlement(POST_PURCHASE_ENTITLEMENT_WAIT_MS, {
      signal: controller.signal,
    }).then((customerInfo) => {
      if (!session.mounted || advancedRef.current) return;
      const decision = resolveEntitlementWaitCompletion({
        granted: Boolean(customerInfo && hasUnfoldPremiumEntitlement(customerInfo)),
        aborted: controller.signal.aborted,
        hasAdvanced: advancedRef.current,
        sessionCurrent: isPaywallLifecycleCurrent(session, generation),
      });
      if (decision === 'ignore') return;
      if (decision === 'advance' && customerInfo) {
        void advanceOnce(generation, { source: 'lateGrant', customerInfo });
        return;
      }
      setEntitlementPendingMessage(null);
      setSubscribeError(entitlementPendingMessage);
      Touch.warning();
    });
    return () => {
      controller.abort();
      if (waitAbortRef.current === controller) {
        waitAbortRef.current = null;
      }
    };
  }, [entitlementPendingMessage, advanceOnce]);

  // Pull user's onboarding data for personalization
  const userName = useUnfoldStore((s) => s.user?.name);
  const firstName = userName?.split(' ')[0];

  const { data: offeringsResult, isLoading: isLoadingOfferings, isRefetching: isRefetchingOfferings, refetch: refetchOfferings } = useQuery({
    queryKey: ['revenuecat', 'offerings'],
    queryFn: getOfferings,
    enabled: isRevenueCatEnabled(),
    retry: 3,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
    staleTime: 1000 * 60 * 10, // 10 min — offerings rarely change
  });

  const offerings = offeringsResult?.ok ? offeringsResult.data : null;
  const monthlyPackage = offerings?.current?.availablePackages.find(
    (pkg) => pkg.identifier === '$rc_monthly'
  );
  const yearlyPackage = offerings?.current?.availablePackages.find(
    (pkg) => pkg.identifier === '$rc_annual'
  );
  // Both store-verified prices must be present before we render any price text,
  // the renewal disclosure, or enable the subscribe CTA (PRICE-1).
  const offeringsReady = Boolean(yearlyPackage && monthlyPackage);
  const isReloadingPlans = isRefetchingOfferings && !offeringsReady;
  const offeringsResultOk = offeringsResult?.ok ?? null;
  const offeringsResultReason = offeringsResult && !offeringsResult.ok ? offeringsResult.reason : null;
  const currentOfferingIdentifier = offerings?.current?.identifier ?? null;
  const monthlyPackageIdentifier = monthlyPackage?.identifier ?? null;
  const monthlyProductIdentifier = monthlyPackage?.product.identifier ?? null;
  const yearlyPackageIdentifier = yearlyPackage?.identifier ?? null;
  const yearlyProductIdentifier = yearlyPackage?.product.identifier ?? null;
  const diagnosticOfferingsSummary = useMemo(
    () => (isPaywallDiagnosticsEnabled() ? summarizeOfferings(offerings) : null),
    [offerings],
  );
  const diagnosticMonthlyPackageSummary = useMemo(
    () => (isPaywallDiagnosticsEnabled() ? summarizePackage(monthlyPackage) : null),
    [monthlyPackage],
  );
  const diagnosticYearlyPackageSummary = useMemo(
    () => (isPaywallDiagnosticsEnabled() ? summarizePackage(yearlyPackage) : null),
    [yearlyPackage],
  );

  useEffect(() => {
    if (!isPaywallDiagnosticsEnabled()) return;

    void (async () => {
      let currentAppUserID: string | null = null;
      let storefrontCountryCode: string | null = null;
      let canMakePayments: boolean | null = null;
      let capabilityError: unknown = null;

      try {
        if (isRevenueCatEnabled()) {
          currentAppUserID = await Purchases.getAppUserID();
          canMakePayments = await Purchases.canMakePayments();
          if (Platform.OS === 'ios') {
            const storefront = await Purchases.getStorefront();
            storefrontCountryCode = storefront?.countryCode ?? null;
          }
        }
      } catch (error) {
        capabilityError = summarizeRevenueCatError(error);
      }

      void recordPaywallDiagnosticLazy('paywall.environment_snapshot', () => ({
        source,
        isFromOnboarding,
        isEarlyOnboarding,
        revenueCatEnabled: isRevenueCatEnabled(),
        currentAppUserID: summarizeDiagnosticIdentifier(currentAppUserID),
        canMakePayments,
        storefrontCountryCode,
        capabilityError,
        app: {
          nativeApplicationVersion: Application.nativeApplicationVersion,
          nativeBuildVersion: Application.nativeBuildVersion,
          appOwnership: Constants.appOwnership,
        },
        platform: {
          os: Platform.OS,
          version: String(Platform.Version),
        },
      }));
    })();
  }, [source, isFromOnboarding, isEarlyOnboarding]);

  useEffect(() => {
    if (!isPaywallDiagnosticsEnabled()) return;

    void recordPaywallDiagnosticLazy('paywall.offerings_state', () => ({
      source,
      selectedPlan,
      isFromOnboarding,
      isEarlyOnboarding,
      revenueCatEnabled: isRevenueCatEnabled(),
      isLoadingOfferings,
      offeringsResultOk,
      offeringsResultReason,
      offerings: diagnosticOfferingsSummary,
      monthlyPackage: diagnosticMonthlyPackageSummary,
      yearlyPackage: diagnosticYearlyPackageSummary,
    }));
  }, [
    source,
    selectedPlan,
    isFromOnboarding,
    isEarlyOnboarding,
    isLoadingOfferings,
    offeringsResultOk,
    offeringsResultReason,
    currentOfferingIdentifier,
    monthlyPackageIdentifier,
    monthlyProductIdentifier,
    yearlyPackageIdentifier,
    yearlyProductIdentifier,
    diagnosticOfferingsSummary,
    diagnosticMonthlyPackageSummary,
    diagnosticYearlyPackageSummary,
  ]);

  const isRevenueCatDisabled = !isRevenueCatEnabled();

  // Check trial eligibility via RevenueCat SDK
  const { data: trialEligibility } = useQuery({
    queryKey: ['revenuecat', 'trialEligibility'],
    queryFn: async () => {
      try {
        const productIds = [
          monthlyPackage?.product.identifier,
          yearlyPackage?.product.identifier,
        ].filter(Boolean) as string[];
        if (productIds.length === 0) return null;
        const result = await Purchases.checkTrialOrIntroductoryPriceEligibility(productIds);
        return result;
      } catch {
        return null;
      }
    },
    enabled: isRevenueCatEnabled() && !!(monthlyPackage || yearlyPackage),
  });

  // Determine trial eligibility — default false until RevenueCat confirms.
  // Never fall back to SKU config (packageHasFreeTrial) because that doesn't
  // know whether THIS user already used their trial (churned users, etc.).
  const isTrialEligible = useMemo(() => {
    const selectedPkg = selectedPlan === 'yearly' ? yearlyPackage : monthlyPackage;
    if (!selectedPkg || !trialEligibility) return false;

    const eligibility = trialEligibility[selectedPkg.product.identifier];
    return eligibility?.status === 2;
  }, [selectedPlan, yearlyPackage, monthlyPackage, trialEligibility]);

  // Trial duration strings
  const yearlyTrialDuration = getTrialDuration(yearlyPackage) ?? '3-day';
  const monthlyTrialDuration = getTrialDuration(monthlyPackage) ?? '3-day';
  const selectedTrialDuration = selectedPlan === 'yearly' ? yearlyTrialDuration : monthlyTrialDuration;

  const purchaseMutation = useMutation({
    mutationFn: ({ pkg }: { pkg: PurchasesPackage; generation: number }) =>
      purchasePackage(pkg),
    onSuccess: async (result, variables) => {
      const session = lifecycleSessionRef.current;
      if (!session.mounted || advancedRef.current) return;
      if (!isPaywallLifecycleCurrent(session, variables.generation)) return;

      void recordPaywallDiagnosticLazy('paywall.purchase.mutation_success', () => (result.ok
        ? {
            ok: true,
            customerInfo: summarizeCustomerInfo(result.data),
          }
        : {
            ok: false,
            reason: result.reason,
            error: summarizeRevenueCatError(result.error),
          }));

      const decision = resolveOnboardingPurchaseAdvance({
        result,
        hasAdvanced: advancedRef.current,
      });
      switch (decision.action) {
        case 'advance':
          if (result.ok) {
            const activeEntitlements = result.data.entitlements.active;
            logger.log(
              '[Paywall] Purchase succeeded. Active entitlements:',
              JSON.stringify(Object.keys(activeEntitlements ?? {})),
              'hasPremium: true',
            );
            void advanceOnce(variables.generation, { source: 'purchase', customerInfo: result.data });
          }
          return;
        case 'noop':
          return;
        case 'cancelled': {
          void recordPaywallDiagnosticLazy('paywall.purchase.user_cancelled', () => ({}), 'warn');
          const hasSeenOnboardingOffer = mmkvStorage.getItem('@unfold_onboarding_offer_seen') === 'true';
          if (!hasSeenOnboardingOffer) {
            setShowExclusiveOffer(true);
          }
          return;
        }
        case 'wait_for_entitlement':
          lateGrantArmedRef.current = true;
          logger.log('[Paywall] Purchase completed without active Premium; waiting for entitlement');
          void recordPaywallDiagnosticLazy('paywall.purchase.wait_for_entitlement', () => ({
            message: decision.message,
            result: result.ok
              ? { ok: true, customerInfo: summarizeCustomerInfo(result.data) }
              : { ok: false, reason: result.reason, error: summarizeRevenueCatError(result.error) },
          }), 'warn');
          setSubscribeError('');
          setEntitlementPendingMessage(decision.message);
          return;
        case 'error':
          logger.log('[Paywall] Purchase did not complete:', JSON.stringify(result));
          void recordPaywallDiagnosticLazy('paywall.purchase.sdk_error', () => ({
            reason: result.ok ? 'missing_entitlement' : result.reason,
            error: result.ok ? undefined : summarizeRevenueCatError(result.error),
          }), 'error');
          setSubscribeError(decision.message);
          Touch.error();
          return;
      }
    },
    onError: (error, variables) => {
      const session = lifecycleSessionRef.current;
      if (!session.mounted) return;
      if (!isPaywallLifecycleCurrent(session, variables.generation)) return;
      logger.log('[Paywall] Purchase error:', error);
      void recordPaywallDiagnosticLazy('paywall.purchase.mutation_error', () => ({
        error: summarizeRevenueCatError(error),
      }), 'error');
      setSubscribeError('Something went wrong. Please try again.');
      Touch.error();
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (_variables: { generation: number }) => restorePurchases(),
    onSuccess: async (result, variables) => {
      const session = lifecycleSessionRef.current;
      if (!session.mounted || advancedRef.current) return;
      if (!isPaywallLifecycleCurrent(session, variables.generation)) return;

      void recordPaywallDiagnosticLazy('paywall.restore.mutation_success', () => (result.ok
        ? {
            ok: true,
            customerInfo: summarizeCustomerInfo(result.data),
          }
        : {
            ok: false,
            reason: result.reason,
            error: summarizeRevenueCatError(result.error),
          }));

      const outcome = resolveRestoreOutcome(result);
      if (outcome.kind === 'success' && result.ok) {
        void advanceOnce(variables.generation, {
          source: resolveRestoreExitSource(lateGrantArmedRef.current),
          customerInfo: result.data,
        });
        return;
      }

      if (!result.ok && result.reason === 'timeout') {
        logger.log('[Paywall] Restore timed out');
      }
      const restoreErrorMessage = outcome.kind === 'error'
        ? outcome.message
        : 'Could not restore purchases. Please try again.';
      void recordPaywallDiagnosticLazy('paywall.restore.not_active', () => ({
        restoreErrorMessage,
        result: result.ok
          ? { ok: true, customerInfo: summarizeCustomerInfo(result.data) }
          : { ok: false, reason: result.reason, error: summarizeRevenueCatError(result.error) },
      }), result.ok ? 'warn' : 'error');
      setSubscribeError(restoreErrorMessage);
      if (result.ok) Touch.warning();
      else Touch.error();
    },
    onError: (error, variables) => {
      const session = lifecycleSessionRef.current;
      if (!session.mounted) return;
      if (!isPaywallLifecycleCurrent(session, variables.generation)) return;
      logger.log('[Paywall] Restore error:', error);
      void recordPaywallDiagnosticLazy('paywall.restore.mutation_error', () => ({
        error: summarizeRevenueCatError(error),
      }), 'error');
      setSubscribeError('Could not restore purchases. Please try again.');
      Touch.error();
    },
  });

  const isPurchasing = purchaseMutation.isPending || restoreMutation.isPending || isRetryingOfferings;
  const exitDisabled = isPurchasing || entitlementPendingMessage !== null;

  const handleClose = () => {
    if (exitDisabled) return;

    const session = lifecycleSessionRef.current;
    waitAbortRef.current?.abort();
    session.generation += 1;
    clearStaleWaitUi();
    Touch.tap();
    completePaywallFlow();
  };

  const handleSubscribe = async () => {
    const generation = lifecycleSessionRef.current.generation;
    if (!isPaywallLifecycleCurrent(lifecycleSessionRef.current, generation)) {
      return;
    }
    if (exitDisabled) {
      void recordPaywallDiagnosticLazy('paywall.subscribe_tap_ignored', () => ({
        selectedPlan,
        reason: isPurchasing ? 'already_purchasing' : 'waiting_for_entitlement',
      }), 'warn');
      return;
    }
    setSubscribeError('');

    let pkg = selectedPlan === 'yearly' ? yearlyPackage : monthlyPackage;
    void recordPaywallDiagnosticLazy('paywall.subscribe_tap', () => ({
      selectedPlan,
      source,
      initialPackage: summarizePackage(pkg),
      revenueCatEnabled: isRevenueCatEnabled(),
    }));

    // If packages aren't available yet, attempt one more fetch before giving up
    if (!pkg) {
      logger.log('[Paywall] No package available for plan:', selectedPlan, '. Attempting refetch...');
      setIsRetryingOfferings(true);
      try {
        const freshResult = await refetchOfferings();
        const freshOfferings = freshResult.data?.ok ? freshResult.data.data : null;
        pkg = selectedPlan === 'yearly'
          ? freshOfferings?.current?.availablePackages.find((p) => p.identifier === '$rc_annual')
          : freshOfferings?.current?.availablePackages.find((p) => p.identifier === '$rc_monthly');
        void recordPaywallDiagnosticLazy('paywall.subscribe_refetch_result', () => ({
          selectedPlan,
          resultOk: freshResult.data?.ok ?? null,
          resultReason: freshResult.data && !freshResult.data.ok ? freshResult.data.reason : null,
          offerings: summarizeOfferings(freshOfferings),
          selectedPackageAfterRefetch: summarizePackage(pkg),
        }));
      } catch (e) {
        logger.log('[Paywall] Refetch failed:', e);
        void recordPaywallDiagnosticLazy('paywall.subscribe_refetch_error', () => ({
          selectedPlan,
          error: summarizeRevenueCatError(e),
        }), 'error');
      } finally {
        if (isPaywallLifecycleCurrent(lifecycleSessionRef.current, generation)) {
          setIsRetryingOfferings(false);
        }
      }
    }

    if (!lifecycleSessionRef.current.mounted) return;
    if (!isPaywallLifecycleCurrent(lifecycleSessionRef.current, generation)) {
      return;
    }

    if (!pkg) {
      logger.log(
        '[Paywall] Still no package after refetch. plan:',
        selectedPlan,
        'enabled:', isRevenueCatEnabled(),
        'offerings:', JSON.stringify(offerings?.current?.availablePackages?.map(p => p.identifier)),
        'result ok:', offeringsResult?.ok,
        'result reason:', offeringsResult && !offeringsResult.ok ? offeringsResult.reason : 'n/a',
      );
      void recordPaywallDiagnosticLazy('paywall.subscribe_no_package', () => ({
        selectedPlan,
        revenueCatEnabled: isRevenueCatEnabled(),
        offeringsResultOk: offeringsResult?.ok ?? null,
        offeringsResultReason: offeringsResult && !offeringsResult.ok ? offeringsResult.reason : null,
        offerings: summarizeOfferings(offerings),
      }), 'error');

      if (isRevenueCatDisabled) {
        setSubscribeError('Subscriptions are being set up. Please try again later.');
      } else if (offeringsResult && !offeringsResult.ok) {
        setSubscribeError('Could not connect to the store. Check your connection and try again.');
      } else {
        // Offerings loaded OK but no packages — likely a RevenueCat dashboard config issue
        setSubscribeError('Subscription plans are being configured. Please try again shortly.');
      }
      Touch.error();
      return;
    }

    logger.log('[Paywall] Initiating purchase:', pkg.identifier, pkg.product.identifier, pkg.product.priceString);
    void recordPaywallDiagnosticLazy('paywall.purchase_mutate_start', () => ({
      selectedPlan,
      package: summarizePackage(pkg),
    }));
    Touch.press();
    purchaseMutation.mutate({ pkg, generation });
  };

  const handleRestore = () => {
    const session = lifecycleSessionRef.current;
    const generation = session.generation;
    if (!session.mounted) return;
    if (!isPaywallLifecycleCurrent(session, generation)) return;
    void recordPaywallDiagnosticLazy('paywall.restore_tap', () => ({
      source,
      selectedPlan,
      revenueCatEnabled: isRevenueCatEnabled(),
    }));
    Touch.tap();
    restoreMutation.mutate({ generation });
  };

  const isWaitingForEntitlement = entitlementPendingMessage !== null;
  // Settled without plans: say so and offer the retry as the one main action.
  const plansFailed = !offeringsReady && !isLoadingOfferings && !isReloadingPlans && !isRetryingOfferings;
  const isSubscribeDisabled = isPurchasing || !offeringsReady || isWaitingForEntitlement;

  // Never render stale fallback prices (PRICE-1): wait for RevenueCat packages.
  // Prices are the empty string until both offerings resolve — the CTA is
  // disabled and the renewal disclosure is suppressed while offerings load.
  const monthlyPrice = monthlyPackage?.product.priceString ?? '';
  const yearlyPrice = yearlyPackage?.product.priceString ?? '';
  const monthlyRaw = monthlyPackage?.product.price ?? 0;
  const yearlyRaw = yearlyPackage?.product.price ?? 0;
  // Shared trunc-to-cent formatter — both paywalls must show the same $/mo
  const perMonthFromYearly = getPerMonthEquivalent(yearlyRaw, yearlyPrice);
  const savingsPercent = monthlyRaw > 0 && yearlyRaw > 0 ? Math.round((1 - yearlyRaw / 12 / monthlyRaw) * 100) : 0;

  // Plan chip labels carry the real annual price only after offerings resolve —
  // never announce a stale/empty price to VoiceOver while plans are loading.
  const yearlyPlanAccessibilityLabel = offeringsReady
    ? `Yearly plan, ${yearlyPrice} per year${perMonthFromYearly ? `, equal to ${perMonthFromYearly} per month` : ''}${savingsPercent > 0 ? `, save ${savingsPercent} percent` : ''}`
    : 'Yearly plan loading';

  // Renewal disclosure (App Review 3.1.2) — null until offerings resolve so we
  // never render a price built from empty/stale priceStrings.
  const [timelineNowMs, setTimelineNowMs] = useState(() => Date.now());
  useFocusEffect(useCallback(() => {
    setTimelineNowMs(Date.now());
  }, []));
  const selectedTrialDays = trialLabelToDays(selectedTrialDuration);
  const trialTimeline = useMemo(() => getTrialPaywallTimeline({
    trialDays: selectedTrialDays,
    nowMs: timelineNowMs,
    middaySlot: MIDDAY_FALLBACK,
  }), [selectedTrialDays, timelineNowMs]);

  const disclosureText = getPaywallRenewalDisclosure({
    offeringsReady,
    selectedPlan,
    hasFreeTrial: isTrialEligible, // RC-verified for the SELECTED plan (see isTrialEligible)
    trialDays: selectedTrialDays ?? 0,
    trialLabel: selectedTrialDuration,
    yearlyPrice,
    monthlyPrice,
  });

  // Personalized hero copy
  const heroTitle = isFromOnboarding
    ? firstName
      ? `${firstName}, you\u2019re ready.`
      : 'You\u2019re ready.'
    : firstName
      ? `${firstName}, keep going.`
      : 'Keep going.';

  const heroSubtitle = isFromOnboarding
    ? 'Your story shaped a devotional just for you. Here\u2019s what Premium unlocks.'
    : 'Here\u2019s what you get with Premium.';

  // What a table can't say. Lengths, limits, methods, prompts and themes are in
  // the comparison under these, so none of them is told twice.
  const premiumBenefits = [
    { icon: InfinityIcon, title: 'Unlimited devotionals', desc: 'Create as many series as you want, as long as you want' },
    { icon: CircleNotchIcon, title: 'AI companion', desc: 'Learns your story and shapes tomorrow\u2019s reading' },
    { icon: SunHorizonIcon, title: 'A rhythm, morning to night', desc: 'Check-ins and reflections that adapt your next devotional to your responses' },
    { icon: BookOpenTextIcon, title: 'Rooted in Scripture', desc: 'Every reading starts from a real Bible passage' },
  ];

  // Free vs premium comparison rows
  const comparison = [
    { label: 'Devotional series', free: '1 active', premium: 'Unlimited' },
    { label: 'Series length', free: 'A one-day sample', premium: paywallSeriesLengthRow(chapteredSeriesEnabled) },
    { label: 'AI companion', free: `${FREE_COMPANION_DAILY_LIMIT} messages a day`, premium: 'Unlimited, plus daily check-ins' },
    { label: 'Study methods', free: 'Basic', premium: `${ALL_METHOD_IDS.length} methods` },
    { label: 'Journal prompts', free: false, premium: true },
    { label: 'Themes & fonts', free: '1 theme', premium: '7 themes + fonts' },
  ];

  const comparisonTable = (
    <Animated.View entering={reducedMotion ? undefined : Arrive.rise(Delay.sm)} style={{ marginTop: panes ? 0 : Spacing['8'] }}>
      {/* Column headers */}
      <View style={{ flexDirection: 'row', marginBottom: Spacing['2.5'], paddingLeft: Spacing[1] }}>
        <Text style={{ flex: 1, ...Type.line.text.xs, color: colors.textMuted }}>
        </Text>
        <Text style={{ width: FREE_COLUMN_WIDTH, ...Type.line.medium.micro, color: colors.textMuted, textAlign: 'center' }}>
          Free
        </Text>
        <Text style={{ width: 100, ...Type.line.strong.micro, color: colors.accent, textAlign: 'center' }}>
          Premium
        </Text>
      </View>

      {/* Comparison rows */}
      {comparison.map((row, i) => (
        <View
          key={row.label}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: Spacing['2.5'],
            paddingLeft: Spacing[1],
            borderTopWidth: i === 0 ? Stroke.line : 0,
            borderBottomWidth: Stroke.line,
            borderColor: colors.border,
          }}
        >
          <Text style={{ flex: 1, ...Type.line.text.footnote, color: colors.text }}>
            {row.label}
          </Text>
          <View
            style={{ width: FREE_COLUMN_WIDTH, alignItems: 'center' }}
            accessible={typeof row.free === 'boolean'}
            accessibilityLabel={typeof row.free === 'boolean' ? (row.free ? 'Included in Free' : 'Not included in Free') : undefined}
          >
            {typeof row.free === 'boolean' ? (
              row.free
                ? <CheckIcon size={IconSize.md} color={colors.textMuted} weight={IconWeight.small} />
                : <XCircleIcon size={IconSize.md} color={colors.textSubtle} weight={IconWeight.base} />
            ) : (
              <Text style={{ ...Type.line.text.xs, color: colors.textMuted, textAlign: 'center' }}>
                {row.free}
              </Text>
            )}
          </View>
          <View
            style={{ width: 100, alignItems: 'center' }}
            accessible={typeof row.premium === 'boolean'}
            accessibilityLabel={typeof row.premium === 'boolean' ? 'Included in Premium' : undefined}
          >
            {typeof row.premium === 'boolean' ? (
              <CheckIcon size={IconSize.md} color={colors.accent} weight={IconWeight.small} />
            ) : (
              <Text style={{ ...Type.line.medium.xs, color: colors.accent, textAlign: 'center' }}>
                {row.premium}
              </Text>
            )}
          </View>
        </View>
      ))}
    </Animated.View>
  );

  // A sheet starts below the status bar, so only the full screen of an iPad adds its inset.
  const topInset = onIPad() ? insets.top : 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} onLayout={({ nativeEvent: { layout } }) => setMeasured({ width: layout.width, height: layout.height })}>
      <PageLight at={{ x: 0.5, y: 0.02 }} rises />

      {/* On an iPad the page fills the screen, so there is nothing to pull down. */}
      {onIPad() ? null : (
        <SheetHandle
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: Layer.bar }}
        />
      )}

      {/* Close (X) — sticky at the sheet's true top-right corner, OUTSIDE the
          scroll + fade mask so it never scrolls or fades. */}
      <CloseButton
        on="page"
        onPress={handleClose}
        disabled={exitDisabled}
        accessibilityLabel="Close"
        style={{ position: 'absolute', top: Spacing['3'] + topInset, right: Spacing['5'] + insets.right, zIndex: Layer.onBar }}
      />

      {/* ─── Scrollable content ─── */}
      {/* Fade mask at the scroll boundaries: rows soften into the background at
          the top (under the drag handle) and bottom (into the sticky footer)
          instead of hard-clipping mid-glyph. The mask is a black→transparent
          gradient applied to the alpha of the ScrollView; because the mask only
          uses opacity, it is theme-agnostic and reads identically on the dark
          and light routes (porting the light route's mask to dark). */}
      <View style={{ flex: 1, flexDirection: panes ? 'row' : 'column', paddingLeft: panes ? panes.lead + insets.left : 0 }}>
      <MaskedView
        style={panes ? { width: panes.first } : { flex: 1 }}
        maskElement={
          <LinearGradient
            style={{ flex: 1 }}
            colors={[
              'transparent',
              Fixed.black,
              Fixed.black,
              'transparent',
            ]}
            locations={[0, PAYWALL_FADE_BAND, 1 - PAYWALL_FADE_BAND, 1]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
          />
        }
      >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, justifyContent: panes ? 'center' : undefined, paddingBottom: Spacing['6'], paddingTop: Spacing[5] }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ ...heroEdges, paddingTop: Spacing['6'] }}>
          {/* Hero — the mark with the morning behind it, then the promise */}
          <Animated.View entering={reducedMotion ? undefined : Arrive.tell()} style={{ alignItems: 'center', marginBottom: Spacing['5'] }}>
            <View style={{ width: HERO_MARK, height: HERO_MARK }}>
              <View pointerEvents="none" style={{ position: 'absolute', top: (HERO_MARK - HERO_LIGHT) / 2, left: (HERO_MARK - HERO_LIGHT) / 2 }}>
                <Breathing>
                  <LightPool width={HERO_LIGHT} color={light} strength={Glowing.mark[mode]} />
                </Breathing>
              </View>
              <ExpoImage
                source={require('@/app/icon-paywall-light.png')}
                style={{ width: HERO_MARK, height: HERO_MARK }}
                contentFit="contain"
                tintColor={colors.accent}
                cachePolicy="memory-disk"
              />
            </View>
          </Animated.View>
          <Animated.View entering={reducedMotion ? undefined : Arrive.tell(Delay.md)}>
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={TextCap.body}
              style={{
                ...Typography.displayLg,
                color: colors.text,
                textAlign: 'center',
              }}
            >
              {heroTitle}
            </Text>
            <Text
              maxFontSizeMultiplier={TextCap.control}
              style={{
                ...Type.block.text.subhead,
                color: colors.textMuted,
                marginTop: Spacing['1.5'],
                textAlign: 'center',
              }}
            >
              {heroSubtitle}
            </Text>
          </Animated.View>

          {/* ─── Trial timeline (when eligible) ─── */}
          {isTrialEligible && (
            <Animated.View entering={reducedMotion ? undefined : Arrive.rise(Delay.md)} style={{ marginTop: Spacing['8'] }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: Spacing[2] }}>
                {/* Today */}
                <View style={{ alignItems: 'center', flex: 1 }}>
                  <View style={{ width: Size.small, height: Size.small, borderRadius: Radius.full, backgroundColor: alpha(colors.accent, Tint.firm), justifyContent: 'center', alignItems: 'center', marginBottom: Spacing[2] }}>
                    <CheckIcon size={IconSize.md} color={colors.accent} weight={IconWeight.small} />
                  </View>
                  <Text style={{ ...Type.line.strong.sm, color: colors.text, marginBottom: Spacing['0.5'] }}>Today</Text>
                  <Text style={{ ...Type.line.text.xs, color: colors.textMuted, textAlign: 'center' }}>Full access{'\n'}starts now</Text>
                </View>
                {/* Connector */}
                <View style={{ flex: 0.25, justifyContent: 'flex-start', paddingTop: Spacing[4] }}>
                  <View style={{ height: Stroke.line, backgroundColor: colors.border }} />
                </View>
                {/* Reminder */}
                <View style={{ alignItems: 'center', flex: 1 }}>
                  <View style={{ width: Size.small, height: Size.small, borderRadius: Radius.full, backgroundColor: alpha(colors.accent, Tint.faint), justifyContent: 'center', alignItems: 'center', marginBottom: Spacing[2] }}>
                    <BellIcon size={IconSize.md} color={colors.textMuted} weight={IconWeight.base} />
                  </View>
                  {trialTimeline.reminderDay != null ? (
                    <Text style={{ ...Type.line.strong.sm, color: colors.text, marginBottom: Spacing['0.5'] }}>Day {trialTimeline.reminderDay}</Text>
                  ) : null}
                  <Text style={{ ...Type.line.text.xs, color: colors.textMuted, textAlign: 'center' }}>We’ll remind{'\n'}you</Text>
                </View>
                {/* Connector */}
                <View style={{ flex: 0.25, justifyContent: 'flex-start', paddingTop: Spacing[4] }}>
                  <View style={{ height: Stroke.line, backgroundColor: colors.border }} />
                </View>
                {/* Charge */}
                <View style={{ alignItems: 'center', flex: 1 }}>
                  <View style={{ width: Size.small, height: Size.small, borderRadius: Radius.full, backgroundColor: alpha(colors.accent, Tint.faint), justifyContent: 'center', alignItems: 'center', marginBottom: Spacing[2] }}>
                    <CreditCardIcon size={IconSize.md} color={colors.textMuted} weight={IconWeight.base} />
                  </View>
                  {trialTimeline.chargeDay != null ? (
                    <Text style={{ ...Type.line.strong.sm, color: colors.text, marginBottom: Spacing['0.5'] }}>Day {trialTimeline.chargeDay}</Text>
                  ) : null}
                  <Text style={{ ...Type.line.text.xs, color: colors.textMuted, textAlign: 'center' }}>First charge{'\n'}Cancel anytime</Text>
                </View>
              </View>
            </Animated.View>
          )}

          {/* ─── Feature benefit rows ─── */}
          <View style={{ marginTop: Spacing['8'], gap: Spacing[5] }}>
            {premiumBenefits.map((benefit, index) => {
              const Icon = benefit.icon;
              return (
                <Animated.View
                  key={benefit.title}
                  entering={reducedMotion ? undefined : FadeInDown.duration(Duration.slow).delay(beat(1) + stagger(index, Delay.sm)).easing(Ease.out)}
                  style={{ flexDirection: 'row', alignItems: 'flex-start', gap: Spacing['3.5'] }}
                >
                  <View
                    style={{
                      width: Size.compact,
                      height: Size.compact,
                      borderRadius: Corner.wellSmall,
                      backgroundColor: alpha(colors.accent, Tint.faint),
                      borderWidth: Stroke.line,
                      borderColor: alpha(colors.accent, Tint.soft),
                      justifyContent: 'center',
                      alignItems: 'center',
                      marginTop: Spacing.px,
                    }}
                  >
                    <Icon size={IconSize.lg} color={colors.accent} weight={IconWeight.base} />
                  </View>
                  <View style={{ flex: 1 }}>
                    {/* Benefit copy is write-to-fit: no numberOfLines clamp, so a
                        sentence is never cut on a payment screen. The multiplier
                        caps keep large Dynamic Type bounded without truncating. */}
                    <Text
                      maxFontSizeMultiplier={TextCap.body}
                      style={{
                        ...Type.block.medium.subhead,
                        color: colors.text,
                      }}
                    >
                      {benefit.title}
                    </Text>
                    <Text
                      maxFontSizeMultiplier={TextCap.control}
                      style={{
                        ...Type.block.text.footnote,
                        color: colors.textMuted,
                        marginTop: Spacing['0.5'],
                      }}
                    >
                      {benefit.desc}
                    </Text>
                  </View>
                </Animated.View>
              );
            })}
          </View>

          {panes ? null : comparisonTable}
        </View>
      </ScrollView>
      </MaskedView>

      <View style={panes ? { width: panes.second, marginLeft: panes.gutter, justifyContent: 'center' } : null}>
      {panes ? (
        <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ ...offerEdges, paddingTop: topInset + Size.touch + Spacing['6'], paddingBottom: Spacing['5'] }} showsVerticalScrollIndicator={false}>
          {comparisonTable}
        </ScrollView>
      ) : null}
      {/* ─── Sticky footer: plans + CTA + legal ─── */}
      <View
        style={{
          ...offerEdges,
          paddingTop: Spacing['3.5'],
          paddingBottom: Math.max(insets.bottom, Spacing['4']) + Spacing['1'],
          backgroundColor: panes ? undefined : colors.background,
        }}
      >
        {/* Plan selection — side by side, or stacked once the text is too large */}
        {plansFailed ? null : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing['2.5'], marginBottom: Spacing['3'] }}>
          <PressScale
            activeOpacity={PressOpacity.none}
            onPress={() => {
              Touch.tap();
              setSelectedPlan('yearly');
            }}
            accessibilityLabel={yearlyPlanAccessibilityLabel}
            accessibilityRole="radio"
            accessibilityState={{ selected: selectedPlan === 'yearly', checked: selectedPlan === 'yearly' }}
            style={{
              // Side by side, and one above the other once the text is too large for that.
              flexGrow: 1,
              flexBasis: PLAN_MIN_WIDTH * Math.min(fontScale, 2),
              gap: Spacing['0.5'],
              paddingVertical: Spacing['3'],
              paddingHorizontal: Spacing[4],
              borderRadius: Corner.cardNested,
              backgroundColor: selectedPlan === 'yearly' ? selectedAccentSurface(colors.accent) : 'transparent',
              borderWidth: selectedPlan === 'yearly' ? Stroke.ring : Stroke.strong,
              borderColor: selectedPlan === 'yearly' ? colors.accent : colors.border,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[2] }}>
              <Text
                style={{
                  ...Type.line.text.subhead, fontFamily: selectedPlan === 'yearly' ? FontFamily.uiSemiBold : FontFamily.ui,
                  color: selectedPlan === 'yearly' ? colors.accent : colors.textMuted,
                }}
              >
                Yearly
              </Text>
              {/* Shared SAVE-badge dim rule (must match ThreeStepPaywall): the
                  badge is full strength while the yearly plan is selected and
                  turns gray when the user focuses monthly
                  so it stops shouting from the de-emphasized card. */}
              {savingsPercent > 0 && (
                <View
                  style={{
                    backgroundColor: selectedPlan === 'yearly' ? colors.accent : colors.buttonBackground,
                    paddingHorizontal: Spacing['1.5'],
                    paddingVertical: Spacing['0.5'],
                    borderRadius: Corner.trackThick,
                  }}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  <Text style={{ ...Type.line.strong.micro, color: selectedPlan === 'yearly' ? colors.background : colors.textMuted }}>
                    Save {savingsPercent}%
                  </Text>
                </View>
              )}
            </View>
            {/* Billed amount is the primary price (3.1.2c); the per-month
                equivalent sits subordinate — smaller and muted — beneath it. */}
            <View>
              {/* No price fragments before offerings resolve: a bare "/yr" or a
                  derived "$0.00/mo" must never appear on a payment screen. */}
              {yearlyPrice ? (
                <Text
                  style={{
                    ...Type.line.text.subhead, fontFamily: selectedPlan === 'yearly' ? FontFamily.uiSemiBold : FontFamily.ui,
                    color: selectedPlan === 'yearly' ? colors.accent : colors.textMuted,
                  }}
                >
                  {yearlyPrice}/yr
                </Text>
              ) : null}
              {perMonthFromYearly ? (
                <Text
                  style={{
                    ...Type.line.text.xs,
                    color: colors.textMuted,
                    marginTop: Spacing.px,
                  }}
                >
                  {perMonthFromYearly}/mo
                </Text>
              ) : null}
            </View>
          </PressScale>

          <PressScale
            activeOpacity={PressOpacity.none}
            onPress={() => {
              Touch.tap();
              setSelectedPlan('monthly');
            }}
            accessibilityLabel={offeringsReady ? `Monthly plan, ${monthlyPrice} per month` : 'Monthly plan loading'}
            accessibilityRole="radio"
            accessibilityState={{ selected: selectedPlan === 'monthly', checked: selectedPlan === 'monthly' }}
            style={{
              // Side by side, and one above the other once the text is too large for that.
              flexGrow: 1,
              flexBasis: PLAN_MIN_WIDTH * Math.min(fontScale, 2),
              gap: Spacing['0.5'],
              paddingVertical: Spacing['3'],
              paddingHorizontal: Spacing[4],
              borderRadius: Corner.cardNested,
              backgroundColor: selectedPlan === 'monthly' ? selectedAccentSurface(colors.accent) : 'transparent',
              borderWidth: selectedPlan === 'monthly' ? Stroke.ring : Stroke.strong,
              borderColor: selectedPlan === 'monthly' ? colors.accent : colors.border,
            }}
          >
            <Text
              style={{
                ...Type.line.text.subhead, fontFamily: selectedPlan === 'monthly' ? FontFamily.uiSemiBold : FontFamily.ui,
                color: selectedPlan === 'monthly' ? colors.accent : colors.textMuted,
              }}
            >
              Monthly
            </Text>
            {monthlyPrice ? (
              <Text
                style={{
                  ...Type.line.text.subhead, fontFamily: selectedPlan === 'monthly' ? FontFamily.uiSemiBold : FontFamily.ui,
                  color: selectedPlan === 'monthly' ? colors.accent : colors.textMuted,
                }}
              >
                {monthlyPrice}/mo
              </Text>
            ) : null}
          </PressScale>
        </View>
        )}

        {/* Billing disclosure — real charge amount and period (App Review 3.1.2).
            yearlyPrice/monthlyPrice are RC priceStrings with honest fallbacks.
            No clamp: the renewal terms must wrap, never truncate mid-sentence on
            a payment screen. Multiplier cap keeps large Dynamic Type bounded. */}
        <Text
          maxFontSizeMultiplier={TextCap.control}
          style={{
            ...Type.line.text.xs,
            color: colors.textMuted,
            textAlign: 'center',
            marginBottom: Spacing[3],
          }}
        >
          {disclosureText}
        </Text>

        {/* No plans, no prices: explain it and make the retry the main button,
            so nobody is left with a dead one. */}
        {plansFailed ? (
          <View style={{ gap: Spacing[3], marginBottom: Spacing[1] }}>
            <View accessibilityLiveRegion="polite" style={{ gap: Spacing[1] }}>
              <Text style={{ ...Type.line.strong.subhead, color: colors.text, textAlign: 'center' }}>
                Subscription plans unavailable
              </Text>
              <Text style={{ ...Type.read.text.footnote, color: colors.textMuted, textAlign: 'center' }}>
                We couldn’t get the prices. Check your connection, then try again.
              </Text>
            </View>
            <Button
              size="hero"
              label="Try again"
              accessibilityLabel="Retry loading subscription plans"
              onPress={() => {
                setSubscribeError('');
                refetchOfferings();
              }}
            />
          </View>
        ) : (
        <Button
          size="hero"
          lit
          haptic={false}
          /* The label carries the billed amount, never the calculated per-month equivalent (3.1.2c). */
          label={!offeringsReady
                ? 'Unlock Premium'
                : isTrialEligible
                  ? `Start my free trial`
                  : selectedPlan === 'yearly'
                    ? `Unlock Premium \u2014 ${yearlyPrice}/yr`
                    : `Unlock Premium \u2014 ${monthlyPrice}/mo`}
          accessibilityLabel={
            isLoadingOfferings || !offeringsReady
              ? 'Loading subscription plans'
              : isTrialEligible
                ? `Start your ${selectedTrialDuration} free trial`
                : 'Unlock Unfold Premium'
          }
          loading={isPurchasing || isLoadingOfferings || isReloadingPlans || isWaitingForEntitlement}
          loadingLabel={isPurchasing ? undefined : isWaitingForEntitlement ? PAYWALL_ENTITLEMENT_PENDING_CUE : 'Loading plans...'}
          disabled={isSubscribeDisabled}
          onPress={handleSubscribe}
          style={{ marginBottom: Spacing[1] }}
        />
        )}

        {entitlementPendingMessage ? (
          <View style={{ alignItems: 'center', marginTop: Spacing['1.5'], gap: Spacing[1] }} accessibilityLiveRegion="polite">
            <Text style={{ ...Type.line.text.footnote, color: colors.text, textAlign: 'center' }}>
              {PAYWALL_ENTITLEMENT_PENDING_CUE}
            </Text>
            <Text style={{ ...Type.block.text.footnote, color: colors.textMuted, textAlign: 'center' }}>
              {entitlementPendingMessage}
            </Text>
          </View>
        ) : null}

        {/* Error */}
        {subscribeError && !entitlementPendingMessage && !plansFailed ? (
          <View style={{ alignItems: 'center', marginTop: Spacing['1.5'], gap: Spacing[1] }}>
            <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ ...Type.line.text.footnote, color: colors.error, textAlign: 'center' }}>
              {subscribeError}
            </Text>
            {/* This loads the prices again. After a failed purchase or restore the
                prices are there, and the button for that action is the way to retry. */}
            {offeringsReady ? null : (
            <Button
              variant="ghost"
              haptic={false}
              label="Try again"
              onPress={() => {
                setSubscribeError('');
                refetchOfferings();
              }}
            />
            )}
          </View>
        ) : null}

        {/* Restore + Skip + Legal row */}
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: Spacing['2.5'], gap: Spacing[2] }}>
          <GesturePressFade
            onPress={handleRestore}
            disabled={isPurchasing}
            accessibilityState={{ disabled: isPurchasing }}
            accessibilityLabel="Restore purchases"
            accessibilityRole="button"
            hitSlop={{ top: Reach.far, bottom: Reach.far, left: Reach.close, right: Reach.close }}
            style={{ padding: Spacing['1.5'] }}
          >
            <Text style={{ ...Type.line.text.xs, color: colors.textMuted }}>
              Restore
            </Text>
          </GesturePressFade>
          <Text style={{ ...Type.line.text.xs, color: colors.textSubtle }}>{'\u00B7'}</Text>
          {isFromOnboarding && (
            <>
              <GesturePressFade
                accessibilityRole="button"
                onPress={handleClose}
                disabled={exitDisabled}
                accessibilityState={{ disabled: exitDisabled }}
                hitSlop={{ top: Reach.far, bottom: Reach.far, left: Reach.close, right: Reach.close }}
                style={{ padding: Spacing['1.5'] }}
              >
                <Text style={{ ...Type.line.text.xs, color: colors.textMuted }}>
                  Maybe later
                </Text>
              </GesturePressFade>
              <Text style={{ ...Type.line.text.xs, color: colors.textSubtle }}>{'\u00B7'}</Text>
            </>
          )}
          <GesturePressFade
            onPress={() => Linking.openURL(LEGAL_LINKS.terms)}
            accessibilityRole="link"
            hitSlop={{ top: Reach.far, bottom: Reach.far, left: Reach.close, right: Reach.close }}
            style={{ padding: Spacing['1.5'] }}
          >
            <Text style={{ ...Type.line.text.xs, color: colors.textMuted }}>
              Terms
            </Text>
          </GesturePressFade>
          <Text style={{ ...Type.line.text.xs, color: colors.textSubtle }}>{'\u00B7'}</Text>
          <GesturePressFade
            onPress={() => Linking.openURL(LEGAL_LINKS.privacy)}
            accessibilityRole="link"
            hitSlop={{ top: Reach.far, bottom: Reach.far, left: Reach.close, right: Reach.close }}
            style={{ padding: Spacing['1.5'] }}
          >
            <Text style={{ ...Type.line.text.xs, color: colors.textMuted }}>
              Privacy
            </Text>
          </GesturePressFade>
        </View>
      </View>
      </View>
      </View>

      {/* Purchase loading overlay */}
      {isPurchasing && (
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: Fixed.scrim,
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <View
            style={{
              backgroundColor: colors.backgroundElevated,
              borderRadius: Corner.cardPanel,
              padding: Spacing[7],
              alignItems: 'center',
            }}
          >
            <Spinner size="large" />
            <Text
              style={{
                ...Type.line.text.subhead,
                color: colors.text,
                marginTop: Spacing[4],
              }}
            >
              {restoreMutation.isPending ? 'Looking for your subscription' : 'Waiting for the App Store'}
            </Text>
          </View>
        </View>
      )}
      <ExclusiveOfferSheet
        visible={showExclusiveOffer}
        onDismiss={() => {
          mmkvStorage.setItem('@unfold_onboarding_offer_seen', 'true');
          setShowExclusiveOffer(false);
        }}
        onPurchaseSuccess={(exit) => {
          mmkvStorage.setItem('@unfold_onboarding_offer_seen', 'true');
          setShowExclusiveOffer(false);
          void advanceOnce(lifecycleSessionRef.current.generation, exit);
        }}
        surface="paywall_route"
        context="onboarding"
      />
    </View>
  );
}
