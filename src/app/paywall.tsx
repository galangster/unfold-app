import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, ActivityIndicator, Linking, ScrollView, Platform, Pressable } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Image as ExpoImage } from 'expo-image';
import { LEGAL_LINKS } from '@/lib/push-notification-helpers';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { useFocusEffect, useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { XIcon, PaletteIcon, BookOpenTextIcon, InfinityIcon, PencilLineIcon, CircleNotchIcon, CheckIcon, XCircleIcon, BellIcon, CreditCardIcon, SunHorizonIcon, BooksIcon, ChatCircleDotsIcon } from '@/components/icons';
import MaskedView from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/lib/theme';
import { EmberSystem } from '@/components/EmberSystem';
import type { ExclusionZone } from '@/lib/ember-system';
import { alpha } from '@/components/ui';
import { SheetHandle } from '@/components/ui/SheetHandle';
import { ALL_METHOD_IDS } from '@/constants/bible-study-methods';
import { FontFamily, FontSize, Tracking, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, IconSize, PressOpacity } from '@/constants/spacing';
import { Duration, Ease, beat } from '@/constants/animations';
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
import type { CustomerInfo, PurchasesPackage } from 'react-native-purchases';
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

type PlanChoice = 'yearly' | 'monthly';

// Shared SAVE-badge dim level — the badge is full strength while the yearly
// plan is selected and dims to this opacity when the user focuses monthly.
// ThreeStepPaywall.tsx hardcodes the same value; keep them in lockstep so the
// SAVE badge behaves identically across both paywall surfaces.
const SAVE_BADGE_DIMMED_OPACITY = 0.45;

// Wide enough to keep the Companion limit on two lines.
const FREE_COLUMN_WIDTH = 72;

// Hard exclusion over the pricing cards, CTA, and renewal disclosure — falling
// embers must never collide with payment copy (normalized screen rect).
const PAYWALL_TEXT_EXCLUSION: ReadonlyArray<ExclusionZone> = [
  { x: 0, y: 0.52, width: 1, height: 0.48 },
];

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
  const insets = useSafeAreaInsets();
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
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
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
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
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

  const { data: offeringsResult, isLoading: isLoadingOfferings, refetch: refetchOfferings } = useQuery({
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
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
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
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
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
      Haptics.notificationAsync(
        result.ok
          ? Haptics.NotificationFeedbackType.Warning
          : Haptics.NotificationFeedbackType.Error,
      );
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
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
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
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }

    logger.log('[Paywall] Initiating purchase:', pkg.identifier, pkg.product.identifier, pkg.product.priceString);
    void recordPaywallDiagnosticLazy('paywall.purchase_mutate_start', () => ({
      selectedPlan,
      package: summarizePackage(pkg),
    }));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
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
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    restoreMutation.mutate({ generation });
  };

  const isWaitingForEntitlement = entitlementPendingMessage !== null;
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
  const savingsPercent = monthlyRaw > 0 ? Math.round((1 - yearlyRaw / 12 / monthlyRaw) * 100) : 0;

  // Plan chip labels carry the real annual price only after offerings resolve —
  // never announce a stale/empty price to VoiceOver while plans are loading.
  const yearlyPlanAccessibilityLabel = offeringsReady
    ? `Yearly plan, ${yearlyPrice} per year, equal to ${perMonthFromYearly} per month${savingsPercent > 0 ? `, save ${savingsPercent} percent` : ''}`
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
    ? 'Your story shaped a devotional just for you. Here\u2019s what premium unlocks.'
    : 'Here\u2019s what you get with premium.';

  // Concrete premium benefits — title + description, not vague labels
  const premiumBenefits = [
    { icon: InfinityIcon, title: 'Unlimited devotionals', desc: 'Create as many series as you want, as long as you want' },
    { icon: CircleNotchIcon, title: 'AI companion', desc: 'Learns your story and shapes tomorrow\u2019s reading' },
    { icon: SunHorizonIcon, title: 'A rhythm, morning to night', desc: 'Check-ins and reflections that adapt your next devotional to your responses' },
    { icon: BooksIcon, title: 'Thousands of resources', desc: 'Stories, commentaries, and encyclopedias curated for you' },
    { icon: BookOpenTextIcon, title: `${ALL_METHOD_IDS.length} study methods`, desc: 'Lectio Divina, SOAP, verse mapping + guided prompts' },
    { icon: PencilLineIcon, title: 'Longer, deeper content', desc: 'Extended devotionals and longer series' },
    { icon: ChatCircleDotsIcon, title: 'Guided journal prompts', desc: 'Reflection questions shaped by your story and today\u2019s reading' },
    { icon: PaletteIcon, title: 'Themes, fonts & colors', desc: 'Make the app feel like yours' },
  ];

  // Free vs premium comparison rows
  const comparison = [
    { label: 'Devotional series', free: '1 active', premium: 'Unlimited' },
    { label: 'Series length', free: 'A one-day sample', premium: paywallSeriesLengthRow(chapteredSeriesEnabled) },
    { label: 'AI Companion', free: `${FREE_COMPANION_DAILY_LIMIT} messages a day`, premium: 'Unlimited, plus daily check-ins' },
    { label: 'Study methods', free: 'Basic', premium: `${ALL_METHOD_IDS.length} methods` },
    { label: 'Journal prompts', free: false, premium: true },
    { label: 'Themes & fonts', free: '1 theme', premium: '7 themes + fonts' },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Falling embers — native down-drift, quiet near the price/disclosure copy */}
      <EmberSystem
        variant="ambient"
        direction="down"
        count={14}
        intensity={0.6}
        exclusionZones={PAYWALL_TEXT_EXCLUSION}
      />

      <SheetHandle
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10 }}
      />

      {/* Close (X) — sticky at the sheet's true top-right corner, OUTSIDE the
          scroll + fade mask so it never scrolls, fades, or sits below the
          status-bar inset. Previously it lived inside the scroll header padded
          by insets.top, which floated it ~80pt below the sheet's top edge. */}
      <Pressable
        onPress={handleClose}
        disabled={exitDisabled}
        accessibilityLabel="Close"
        accessibilityRole="button"
        accessibilityState={{ disabled: exitDisabled }}
        hitSlop={8}
        style={{
          position: 'absolute',
          top: 12,
          right: Spacing['5'],
          zIndex: 11,
          width: 44,
          height: 44,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: isPurchasing ? 0.5 : 1,
        }}
      >
        <XIcon size={IconSize['2xl']} color={colors.textMuted} weight="light" />
      </Pressable>

      {/* ─── Scrollable content ─── */}
      {/* Fade mask at the scroll boundaries: rows soften into the background at
          the top (under the drag handle) and bottom (into the sticky footer)
          instead of hard-clipping mid-glyph. The mask is a black→transparent
          gradient applied to the alpha of the ScrollView; because the mask only
          uses opacity, it is theme-agnostic and reads identically on the dark
          and light routes (porting the light route's mask to dark). */}
      <MaskedView
        style={{ flex: 1 }}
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
        contentContainerStyle={{ paddingBottom: Spacing['6'], paddingTop: Spacing[5] }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ paddingHorizontal: Spacing['7'], paddingTop: Spacing['6'] }}>
          {/* Unfold icon row (close button is now sticky at the sheet corner) */}
          <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: Spacing['6'] }}>
            <ExpoImage
              source={require('@/app/icon-paywall-light.png')}
              style={{ width: 28, height: 28, opacity: 0.8 }}
              contentFit="contain"
              tintColor={colors.accent}
              cachePolicy="memory-disk"
            />
          </Animated.View>

          {/* Hero — title + subtitle */}
          <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}>
            <Text
              style={{
                fontFamily: FontFamily.display,
                fontSize: FontSize['3xl'],
                color: colors.text,
                letterSpacing: Tracking.snug,
                lineHeight: Leading[36],
              }}
            >
              {heroTitle}
            </Text>
            <Text
              style={{
                fontFamily: FontFamily.body,
                fontSize: FontSize.subhead,
                color: colors.textMuted,
                marginTop: Spacing['1.5'],
                lineHeight: Leading[22],
              }}
            >
              {heroSubtitle}
            </Text>
          </Animated.View>

          {/* ─── Feature benefit rows ─── */}
          <View style={{ marginTop: Spacing['6'], gap: Spacing[5] }}>
            {premiumBenefits.map((benefit, index) => {
              const Icon = benefit.icon;
              return (
                <Animated.View
                  key={benefit.title}
                  entering={reducedMotion ? undefined : FadeInDown.duration(Duration.slow).delay(150 + index * 70).easing(Ease.out)}
                  style={{ flexDirection: 'row', alignItems: 'flex-start', gap: Spacing['3.5'] }}
                >
                  <View
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: Radius.chip,
                      backgroundColor: alpha(colors.accent, 0.07),
                      borderWidth: 1,
                      borderColor: alpha(colors.accent, 0.09),
                      justifyContent: 'center',
                      alignItems: 'center',
                      marginTop: Spacing.px,
                    }}
                  >
                    <Icon size={IconSize.lg} color={colors.accent} weight="light" />
                  </View>
                  <View style={{ flex: 1 }}>
                    {/* Benefit copy is write-to-fit: no numberOfLines clamp, so a
                        sentence is never cut on a payment screen. The multiplier
                        caps keep large Dynamic Type bounded without truncating. */}
                    <Text
                      maxFontSizeMultiplier={1.3}
                      style={{
                        fontFamily: FontFamily.uiMedium,
                        fontSize: FontSize.subhead,
                        color: colors.text,
                        lineHeight: Leading[20],
                      }}
                    >
                      {benefit.title}
                    </Text>
                    <Text
                      maxFontSizeMultiplier={1.4}
                      style={{
                        fontFamily: FontFamily.ui,
                        fontSize: FontSize.footnote,
                        color: colors.textMuted,
                        lineHeight: Leading[18],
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

          {/* ─── Free vs Premium comparison ─── */}
          <Animated.View entering={reducedMotion ? undefined : FadeInDown.duration(Duration.normal).delay(beat(3)).easing(Ease.out)} style={{ marginTop: Spacing['7'] }}>
            {/* Column headers */}
            <View style={{ flexDirection: 'row', marginBottom: Spacing['2.5'], paddingLeft: Spacing[1] }}>
              <Text style={{ flex: 1, fontFamily: FontFamily.ui, fontSize: FontSize.xs, color: colors.textMuted }}>
              </Text>
              <Text style={{ width: FREE_COLUMN_WIDTH, fontFamily: FontFamily.uiMedium, fontSize: FontSize.micro, color: colors.textMuted, textAlign: 'center' }}>
                Free
              </Text>
              <Text style={{ width: 100, fontFamily: FontFamily.uiSemiBold, fontSize: FontSize.micro, color: colors.accent, textAlign: 'center' }}>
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
                  borderTopWidth: i === 0 ? 1 : 0,
                  borderBottomWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <Text style={{ flex: 1, fontFamily: FontFamily.ui, fontSize: FontSize.footnote, color: colors.text }}>
                  {row.label}
                </Text>
                <View
                  style={{ width: FREE_COLUMN_WIDTH, alignItems: 'center' }}
                  accessible={typeof row.free === 'boolean'}
                  accessibilityLabel={typeof row.free === 'boolean' ? (row.free ? 'Included in Free' : 'Not included in Free') : undefined}
                >
                  {typeof row.free === 'boolean' ? (
                    row.free
                      ? <CheckIcon size={IconSize.md} color={colors.textMuted} weight="bold" />
                      : <XCircleIcon size={IconSize.md} color={colors.textSubtle} weight="light" />
                  ) : (
                    <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.xs, color: colors.textMuted, textAlign: 'center' }}>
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
                    <CheckIcon size={IconSize.md} color={colors.accent} weight="bold" />
                  ) : (
                    <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.xs, color: colors.accent, textAlign: 'center' }}>
                      {row.premium}
                    </Text>
                  )}
                </View>
              </View>
            ))}
          </Animated.View>

          {/* ─── Trial timeline (when eligible) ─── */}
          {isTrialEligible && (
            <Animated.View entering={reducedMotion ? undefined : FadeInDown.duration(Duration.normal).delay(beat(4)).easing(Ease.out)} style={{ marginTop: Spacing['7'] }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: Spacing[2] }}>
                {/* Today */}
                <View style={{ alignItems: 'center', flex: 1 }}>
                  <View style={{ width: 32, height: 32, borderRadius: Radius.lg, backgroundColor: alpha(colors.accent, 0.13), justifyContent: 'center', alignItems: 'center', marginBottom: Spacing[2] }}>
                    <CheckIcon size={IconSize.md} color={colors.accent} weight="bold" />
                  </View>
                  <Text style={{ fontFamily: FontFamily.uiSemiBold, fontSize: FontSize.micro, color: colors.text, marginBottom: Spacing['0.5'] }}>Today</Text>
                  <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.micro, color: colors.textMuted, textAlign: 'center' }}>Full access{'\n'}starts now</Text>
                </View>
                {/* Connector */}
                <View style={{ flex: 0.5, justifyContent: 'flex-start', paddingTop: Spacing[4] }}>
                  <View style={{ height: 1, backgroundColor: colors.border }} />
                </View>
                {/* Reminder */}
                <View style={{ alignItems: 'center', flex: 1 }}>
                  <View style={{ width: 32, height: 32, borderRadius: Radius.lg, backgroundColor: alpha(colors.accent, 0.07), justifyContent: 'center', alignItems: 'center', marginBottom: Spacing[2] }}>
                    <BellIcon size={IconSize.md} color={colors.textMuted} weight="light" />
                  </View>
                  {trialTimeline.reminderDay != null ? (
                    <Text style={{ fontFamily: FontFamily.uiSemiBold, fontSize: FontSize.micro, color: colors.text, marginBottom: Spacing['0.5'] }}>Day {trialTimeline.reminderDay}</Text>
                  ) : null}
                  <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.micro, color: colors.textMuted, textAlign: 'center' }}>We’ll remind{'\n'}you</Text>
                </View>
                {/* Connector */}
                <View style={{ flex: 0.5, justifyContent: 'flex-start', paddingTop: Spacing[4] }}>
                  <View style={{ height: 1, backgroundColor: colors.border }} />
                </View>
                {/* Charge */}
                <View style={{ alignItems: 'center', flex: 1 }}>
                  <View style={{ width: 32, height: 32, borderRadius: Radius.lg, backgroundColor: alpha(colors.accent, 0.07), justifyContent: 'center', alignItems: 'center', marginBottom: Spacing[2] }}>
                    <CreditCardIcon size={IconSize.md} color={colors.textMuted} weight="light" />
                  </View>
                  {trialTimeline.chargeDay != null ? (
                    <Text style={{ fontFamily: FontFamily.uiSemiBold, fontSize: FontSize.micro, color: colors.text, marginBottom: Spacing['0.5'] }}>Day {trialTimeline.chargeDay}</Text>
                  ) : null}
                  <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.micro, color: colors.textMuted, textAlign: 'center' }}>First charge{'\n'}Cancel anytime</Text>
                </View>
              </View>
            </Animated.View>
          )}
        </View>
      </ScrollView>
      </MaskedView>

      {/* ─── Sticky footer: plans + CTA + legal ─── */}
      <View
        style={{
          paddingHorizontal: Spacing['7'],
          paddingTop: Spacing['3.5'],
          paddingBottom: Math.max(insets.bottom, 16) + 4,
          backgroundColor: colors.background,
        }}
      >
        {/* Plan selection — stacked full-width cards */}
        <View style={{ gap: Spacing['2'], marginBottom: Spacing['2.5'] }}>
          <TouchableOpacity
            activeOpacity={PressOpacity.none}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setSelectedPlan('yearly');
            }}
            accessibilityLabel={yearlyPlanAccessibilityLabel}
            accessibilityRole="radio"
            accessibilityState={{ selected: selectedPlan === 'yearly', checked: selectedPlan === 'yearly' }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingVertical: Spacing['3.5'],
              paddingHorizontal: Spacing[5],
              borderRadius: Radius.md,
              backgroundColor: selectedPlan === 'yearly' ? alpha(colors.accent, 0.16) : 'transparent',
              borderWidth: selectedPlan === 'yearly' ? 2 : 1.5,
              borderColor: selectedPlan === 'yearly' ? colors.accent : colors.border,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[2] }}>
              <Text
                style={{
                  fontFamily: selectedPlan === 'yearly' ? FontFamily.uiSemiBold : FontFamily.ui,
                  fontSize: FontSize.subhead,
                  color: selectedPlan === 'yearly' ? colors.accent : colors.textMuted,
                }}
              >
                Yearly
              </Text>
              {/* Shared SAVE-badge dim rule (must match ThreeStepPaywall): the
                  badge is full strength while the yearly plan is selected and
                  dims to SAVE_BADGE_DIMMED_OPACITY when the user focuses monthly
                  so it stops shouting from the de-emphasized card. */}
              {savingsPercent > 0 && (
                <View
                  style={{
                    backgroundColor: colors.accent,
                    paddingHorizontal: Spacing['1.5'],
                    paddingVertical: Spacing['0.5'],
                    borderRadius: Radius.xs,
                    opacity: selectedPlan === 'yearly' ? 1 : SAVE_BADGE_DIMMED_OPACITY,
                  }}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  <Text style={{ fontFamily: FontFamily.uiSemiBold, fontSize: FontSize.micro, color: colors.background }}>
                    Save {savingsPercent}%
                  </Text>
                </View>
              )}
            </View>
            {/* Billed amount is the primary price (3.1.2c); the per-month
                equivalent sits subordinate — smaller and muted — beneath it. */}
            <View style={{ alignItems: 'flex-end' }}>
              {/* No price fragments before offerings resolve: a bare "/yr" or a
                  derived "$0.00/mo" must never appear on a payment screen. */}
              {yearlyPrice ? (
                <Text
                  style={{
                    fontFamily: selectedPlan === 'yearly' ? FontFamily.uiSemiBold : FontFamily.ui,
                    fontSize: FontSize.subhead,
                    color: selectedPlan === 'yearly' ? colors.accent : colors.textMuted,
                  }}
                >
                  {yearlyPrice}/yr
                </Text>
              ) : null}
              {perMonthFromYearly ? (
                <Text
                  style={{
                    fontFamily: FontFamily.ui,
                    fontSize: FontSize.xs,
                    color: colors.textMuted,
                    marginTop: Spacing.px,
                  }}
                >
                  {perMonthFromYearly}/mo
                </Text>
              ) : null}
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={PressOpacity.none}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setSelectedPlan('monthly');
            }}
            accessibilityLabel={`Monthly plan, ${monthlyPrice} per month`}
            accessibilityRole="radio"
            accessibilityState={{ selected: selectedPlan === 'monthly', checked: selectedPlan === 'monthly' }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingVertical: Spacing['3.5'],
              paddingHorizontal: Spacing[5],
              borderRadius: Radius.md,
              backgroundColor: selectedPlan === 'monthly' ? alpha(colors.accent, 0.16) : 'transparent',
              borderWidth: selectedPlan === 'monthly' ? 2 : 1.5,
              borderColor: selectedPlan === 'monthly' ? colors.accent : colors.border,
            }}
          >
            <Text
              style={{
                fontFamily: selectedPlan === 'monthly' ? FontFamily.uiSemiBold : FontFamily.ui,
                fontSize: FontSize.subhead,
                color: selectedPlan === 'monthly' ? colors.accent : colors.textMuted,
              }}
            >
              Monthly
            </Text>
            {monthlyPrice ? (
              <Text
                style={{
                  fontFamily: selectedPlan === 'monthly' ? FontFamily.uiSemiBold : FontFamily.ui,
                  fontSize: FontSize.subhead,
                  color: selectedPlan === 'monthly' ? colors.accent : colors.textMuted,
                }}
              >
                {monthlyPrice}/mo
              </Text>
            ) : null}
          </TouchableOpacity>
        </View>

        {/* Billing disclosure — real charge amount and period (App Review 3.1.2).
            yearlyPrice/monthlyPrice are RC priceStrings with honest fallbacks.
            No clamp: the renewal terms must wrap, never truncate mid-sentence on
            a payment screen. Multiplier cap keeps large Dynamic Type bounded. */}
        <Text
          maxFontSizeMultiplier={1.4}
          style={{
            fontFamily: FontFamily.ui,
            fontSize: FontSize.xs,
            color: colors.textMuted,
            textAlign: 'center',
            marginBottom: Spacing[3],
          }}
        >
          {disclosureText}
        </Text>

        {/* CTA button. The disabled dim lives on a plain wrapper View: the
            gesture-handler TouchableOpacity seeds its own Animated opacity
            from `style` once at mount and only re-syncs on touch, so an
            `opacity` in its style never tracks `isSubscribeDisabled`. Same
            0.5 as this screen's other disabled affordances (Close, Restore). */}
        <View style={{ opacity: isSubscribeDisabled ? 0.5 : 1 }}>
          <TouchableOpacity
            activeOpacity={PressOpacity.soft}
            onPress={handleSubscribe}
            disabled={isSubscribeDisabled}
            accessibilityLabel={
              isLoadingOfferings || !offeringsReady
                ? 'Loading subscription plans'
                : isTrialEligible
                  ? `Start your ${selectedTrialDuration} free trial`
                  : 'Unlock Unfold Premium'
            }
            accessibilityRole="button"
            accessibilityState={{ disabled: isSubscribeDisabled }}
            style={{
              backgroundColor: colors.accent,
              paddingVertical: Spacing[4],
              paddingHorizontal: Spacing['8'],
              borderRadius: Radius['2xl'],
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: Spacing[1],
            }}
          >
            {(isPurchasing || isLoadingOfferings || isWaitingForEntitlement) ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing['2'] }}>
                <ActivityIndicator color={colors.background} size="small" />
                {isWaitingForEntitlement && !isPurchasing && (
                  <Text
                    style={{
                      fontFamily: FontFamily.ui,
                      fontSize: FontSize.subhead,
                      color: colors.background,
                    }}
                  >
                    {PAYWALL_ENTITLEMENT_PENDING_CUE}
                  </Text>
                )}
                {isLoadingOfferings && !isPurchasing && !isWaitingForEntitlement && (
                  <Text
                    style={{
                      fontFamily: FontFamily.ui,
                      fontSize: FontSize.subhead,
                      color: colors.background,
                    }}
                  >
                    Loading plans...
                  </Text>
                )}
              </View>
            ) : (
              <Text
                style={{
                  fontFamily: FontFamily.uiSemiBold,
                  fontSize: FontSize.body,
                  color: colors.background,
                  textAlign: 'center',
                  letterSpacing: Tracking.wide,
                }}
              >
                {/* CTA carries the billed amount, never the calculated per-month
                    equivalent (3.1.2c). */}
                {!offeringsReady
                  ? 'Unlock Premium'
                  : isTrialEligible
                    ? `Start My Free Trial`
                    : selectedPlan === 'yearly'
                      ? `Unlock Premium \u2014 ${yearlyPrice}/yr`
                      : `Unlock Premium \u2014 ${monthlyPrice}/mo`}
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Offerings failed to load \u2014 disabled CTA above, explicit retry here.
            Shown only when offerings are not loading and still not ready, so the
            user is never stranded with a dead button and no recovery path. */}
        {!offeringsReady && !isLoadingOfferings ? (
          <View style={{ alignItems: 'center', marginTop: Spacing['1.5'], gap: Spacing[1] }}>
            <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.footnote, color: colors.textMuted, textAlign: 'center' }}>
              Subscription plans unavailable
            </Text>
            <TouchableOpacity
              activeOpacity={PressOpacity.default}
              onPress={() => {
                setSubscribeError('');
                refetchOfferings();
              }}
              accessibilityLabel="Retry loading subscription plans"
              accessibilityRole="button"
              hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }}
              style={{ paddingVertical: Spacing[1], paddingHorizontal: Spacing[3] }}
            >
              <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.footnote, color: colors.accent }}>
                Tap to retry
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {entitlementPendingMessage ? (
          <View style={{ alignItems: 'center', marginTop: Spacing['1.5'], gap: Spacing[1] }} accessibilityLiveRegion="polite">
            <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.footnote, color: colors.text, textAlign: 'center' }}>
              {PAYWALL_ENTITLEMENT_PENDING_CUE}
            </Text>
            <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.footnote, color: colors.textMuted, textAlign: 'center' }}>
              {entitlementPendingMessage}
            </Text>
          </View>
        ) : null}

        {/* Error */}
        {subscribeError && !entitlementPendingMessage ? (
          <View style={{ alignItems: 'center', marginTop: Spacing['1.5'], gap: Spacing[1] }}>
            <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.footnote, color: colors.error, textAlign: 'center' }}>
              {subscribeError}
            </Text>
            <TouchableOpacity
              activeOpacity={PressOpacity.default}
              onPress={() => {
                setSubscribeError('');
                refetchOfferings();
              }}
              hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }}
              style={{ paddingVertical: Spacing[1], paddingHorizontal: Spacing[3] }}
            >
              <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.footnote, color: colors.accent }}>
                Tap to retry
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Restore + Skip + Legal row */}
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: Spacing['2.5'], gap: Spacing[2] }}>
          <TouchableOpacity
            activeOpacity={PressOpacity.default}
            onPress={handleRestore}
            disabled={isPurchasing}
            accessibilityLabel="Restore purchases"
            accessibilityRole="button"
            hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
            style={{ padding: Spacing['1.5'], opacity: isPurchasing ? 0.5 : 1 }}
          >
            <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.xs, color: colors.textMuted }}>
              Restore
            </Text>
          </TouchableOpacity>
          <Text style={{ color: colors.textSubtle, fontSize: FontSize.micro }}>{'\u00B7'}</Text>
          {isFromOnboarding && (
            <>
              <TouchableOpacity
                activeOpacity={PressOpacity.default}
                onPress={handleClose}
                disabled={exitDisabled}
                accessibilityState={{ disabled: exitDisabled }}
                hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
                style={{ padding: Spacing['1.5'] }}
              >
                <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.xs, color: colors.textMuted }}>
                  Maybe later
                </Text>
              </TouchableOpacity>
              <Text style={{ color: colors.textSubtle, fontSize: FontSize.micro }}>{'\u00B7'}</Text>
            </>
          )}
          <TouchableOpacity
            activeOpacity={PressOpacity.default}
            onPress={() => Linking.openURL(LEGAL_LINKS.terms)}
            accessibilityRole="link"
            hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
            style={{ padding: Spacing['1.5'] }}
          >
            <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.micro, color: colors.textMuted }}>
              Terms
            </Text>
          </TouchableOpacity>
          <Text style={{ color: colors.textSubtle, fontSize: FontSize.micro }}>{'\u00B7'}</Text>
          <TouchableOpacity
            activeOpacity={PressOpacity.default}
            onPress={() => Linking.openURL(LEGAL_LINKS.privacy)}
            accessibilityRole="link"
            hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
            style={{ padding: Spacing['1.5'] }}
          >
            <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.micro, color: colors.textMuted }}>
              Privacy
            </Text>
          </TouchableOpacity>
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
              borderRadius: Radius.lg,
              padding: Spacing[7],
              alignItems: 'center',
            }}
          >
            <ActivityIndicator size="large" color={colors.accent} />
            <Text
              style={{
                fontFamily: FontFamily.ui,
                fontSize: FontSize.subhead,
                color: colors.text,
                marginTop: Spacing[4],
              }}
            >
              Processing...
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
