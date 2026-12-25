import { Arrive } from '@/lib/arrive';
import { useState, useCallback, useEffect, useMemo, useRef, memo } from 'react';
import {
  AccessibilityInfo,
  View,
  StyleSheet,
  Linking,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import type { LayoutChangeEvent } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { LEGAL_LINKS } from '@/lib/push-notification-helpers';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  runOnJS,
  useAnimatedScrollHandler,
  useReducedMotion,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { LinearGradient } from 'expo-linear-gradient';
import LottieView from 'lottie-react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { CheckIcon } from '@/components/icons';
import { alpha } from '@/components/ui';
import { PressScale } from '@/components/ui/PressScale';
import { FontFamily, Tracking } from '@/constants/fonts';
import { Type, Typography, TextCap } from '@/constants/typography';
import { Spacing, PressOpacity, IconSize, IconWeight, Size, Stroke, Page, Layer, Reach } from '@/constants/spacing';
import { Corner, Radius } from '@/constants/radius';
import { Ease, Spring, Narrative, Move } from '@/constants/animations';
import { useQueryClient } from '@tanstack/react-query';
import {
  POST_PURCHASE_ENTITLEMENT_WAIT_MS,
  purchasePackage,
  restorePurchases,
  getOfferings,
  waitForUnfoldPremiumEntitlement,
} from '@/lib/revenuecatClient';
import { PURCHASE_PLANS_UNAVAILABLE_MESSAGE } from '@/lib/paywall-purchase-readiness';
import { getPaywallRenewalDisclosure } from '@/lib/paywall-disclosure';
import { syncTrialEndingNotification } from '@/lib/trial-notification';
import { askNotificationPermissionInContext, readNotificationPermissionState } from '@/lib/notification-ask';
import { logger } from '@/lib/logger';
import type { PurchasesPackage } from 'react-native-purchases';
import type { ColorTheme } from '@/constants/colors';
import { EmberSystem } from '@/components/EmberSystem';
import type { ExclusionZone } from '@/lib/ember-system';
import { ExclusiveOfferSheet } from '@/components/ExclusiveOfferSheet';
import { mmkvStorage } from '@/lib/mmkv-storage';
import { shouldRenderQaChrome } from '@/lib/qa-tools';
import { QA_TRIAL_LENGTH_OPTIONS, simulateTrialPurchase } from '@/lib/qa-simulated-trial';
import { getTrialPaywallTimeline } from '@/lib/trial-reminder-copy';
import { MIDDAY_FALLBACK } from '@/lib/notifications';
import { useWindowOrigin } from '@/hooks/useWindowOrigin';
import { usePendingPaywallGrantOnUnmount } from '@/hooks/usePendingPaywallGrantOnUnmount';
import type { VerifiedEntitlementExit } from '@/lib/auto-trial-exit';
import { getPerMonthEquivalent } from '@/lib/paywall-pricing';
import {
  computeMockupSize,
  computePaywallDragOffset,
  MOCKUP_MIN_HEIGHT,
  MOCKUP_TOP_PADDING,
} from '@/lib/paywall-mockup-size';
import {
  getThreeStepPaywallPrimaryAction,
  PAYWALL_ENTITLEMENT_PENDING_CUE,
  resolveOnboardingPurchaseAdvance,
  resolveRestoreExitSource,
  resolveRestoreOutcome,
  runGuardedPaywallFlow,
} from '@/lib/paywall-guardrails';
import { DarkColors } from '@/constants/colors';
import { selectedAccentSurface } from '@/constants/contrast';
import { Button } from '@/components/ui/Button';
import { FirstDaysRoad } from '@/components/light/FirstDaysRoad';
import { FirstLight } from '@/components/light/FirstLight';
import { useTouchLight } from '@/components/light/TouchLight';
import { Veil } from '@/constants/tint';
import { Touch } from '@/lib/haptics';
import { PressFade } from '@/components/ui/PressFade';
import { Spinner } from '@/components/ui/Spinner';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ThreeStepPaywallProps {
  colors: ColorTheme;
  isDark: boolean;
  yearlyPackage: PurchasesPackage | undefined;
  monthlyPackage: PurchasesPackage | undefined;
  yearlyPrice: string;
  monthlyPrice: string;
  yearlyRaw: number;
  monthlyRaw: number;
  trialDuration: string;
  trialDays: number | null;
  // When false, the yearly package has no intro/free-trial offer configured in
  // App Store Connect. We must not promise a trial anywhere in the UI — skip
  // the trial-reminder screen and drop trial copy from CTAs + disclosures.
  hasFreeTrial: boolean;
  // True once RC offerings have loaded and both packages are present (PRICE-1).
  // When false, price strings are hidden and the purchase CTA is disabled
  // with a 'Loading plans… / Tap to retry' state.
  offeringsReady: boolean;
  onRetryOfferings: () => void;
  onPurchaseSuccess: (exit: VerifiedEntitlementExit) => void;
  onSkip: () => void;
  // Every-build exit from the paywall. The stack disables the back gesture and
  // there is no close control, so before this the only ways out were a
  // purchase, a restore that found a subscription, or force-quitting the app.
  // Distinct from onSkip, which stays QA-only.
  onDecideLater: () => void;
  /** Another question lies over the plans. The offer is a modal, so it waits until they show again. */
  isCovered: boolean;
  /** The reader's three free days are on their way, and they keep them without Premium. */
  keepsFirstDays: boolean;
  /** Named in what Premium adds. Null for a reader who left it unnamed. */
  companionName: string | null;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const TOTAL_PAGES_WITH_TRIAL = 3;
const TOTAL_PAGES_NO_TRIAL = 2;
/** With three free days in hand, the offer is the plans and nothing before them. */
const TOTAL_PAGES_KEEPING_DAYS = 1;

// No aggregate store rating is shown on this surface. If one is added, read it
// from live App Store data, never a hardcoded constant (Guideline 2.3.1).

// Shared SAVE-badge dim level — the badge is full strength while the yearly
// plan is selected and dims to this opacity when the user focuses monthly.
// paywall.tsx hardcodes the same value; keep them in lockstep so the SAVE
// badge behaves identically across both paywall surfaces.

// Screens 1 and 2 follow the finger through the rubber-band in
// computePaywallDragOffset and spring back with this on release.
const DRAG_RETURN_SPRING = Spring.release;

// Ember exclusion zones (normalized): benefit copy band + the stacked-card
// dot indicators — stray embers next to the dots read as faux pagination.
const PAYWALL_COPY_EXCLUSION: ReadonlyArray<ExclusionZone> = [
  { x: 0.08, y: 0.3, width: 0.84, height: 0.34 },
  { x: 0.25, y: 0.66, width: 0.5, height: 0.06 },
];

// Excerpts from reviews on Unfold's own App Store page (id6760814444), read
// 2026-12-23. Keep the reviewer's displayed name and exact words, and end with
// an ellipsis where the review goes on. Never write one of these ourselves.
const REVIEWS = [
  {
    name: 'slotplayer25..',
    quote: 'I’m closer to my God than I have been in 15+ years.',
  },
  {
    name: 'AJ.22.B',
    quote: 'The personalization is second to none and ministers directly to where I currently am…',
  },
  {
    name: 'beer.troupes',
    quote: 'The personalized devotionals have been surprisingly thoughtful…',
  },
] as const;

/** The one card on top, as VoiceOver reads it. The cards behind it stay silent. */
function spokenReview(index: number): string {
  const { name, quote } = REVIEWS[index];
  return `${name}, App Store review. ${quote}`;
}

const STACK_CARD_HEIGHT = 140;
const STACK_OFFSET_Y = -8;
const STACK_SCALE_STEP = 0.05;
const SWIPE_THRESHOLD = -60;
const CARD_SPRING = Spring.snappy;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** CTA label per screen index. Depends on whether a free trial is offered. */
function ctaLabel(page: number, totalPages: number, hasFreeTrial: boolean): string {
  const isFinal = page === totalPages - 1;
  if (!hasFreeTrial) {
    return isFinal ? 'Unlock Premium' : 'Continue';
  }
  // Page 1 only moves on. Only the page that starts the trial asks for it.
  if (page === 0 && !isFinal) return 'Continue';
  if (page === 1) return 'See your free trial';
  // No dollar figure in the CTA: a zero-dollar price there was the most
  // conspicuous price on the screen, competing with the billed amount (3.1.2c).
  return 'Start my free trial';
}

const PREMIUM_BENEFITS_LINE = 'Unlimited series and companion chats,\nplus daily check-ins.';

const TRIAL_REMINDER_HEADLINE = "We'll remind you before\nyour free trial ends";
const TRIAL_REMINDER_PERMISSION_REASON = 'Allow notifications to get this reminder.';
const KEEPS_FIRST_DAYS_HEADLINE = 'Your three days are yours either way.';

function keepsFirstDaysLine(companionName: string | null): string {
  return `Premium adds every series after this one, unlimited talks with ${companionName ?? 'your companion'}, and check-ins through the day.`;
}

/** The road over the words: its days close together, the sun at the top of the page, and its foot clear of the headline. */
const KEPT_ROAD = { height: Spacing['48'] + Spacing['6'], foot: 62, row: 44, rise: 72, bend: 20 };
/** A shorter road, so a small phone shows the prices without a scroll. */
const KEPT_ROAD_SHORT = { height: Spacing['24'] + Spacing['4'], foot: 34, row: 24, rise: 30, bend: 12 };
const KEPT_ROAD_NEEDS = 740;

const PRICING_HEADLINE = 'The most personal\nBible experience\nin the world';

/** VoiceOver joins words across a hard line break ("tryUnfold"), so each
 * headline also carries a label with normal spaces. */
function spokenHeadline(headline: string): string {
  return headline.replace(/\n/g, ' ');
}

// ---------------------------------------------------------------------------
// Sub-components (inline, single file)
// ---------------------------------------------------------------------------

/** Small dot indicators for the stacked card carousel. */
function StackDots({
  current,
  total,
  accentColor,
  borderColor,
}: {
  current: number;
  total: number;
  accentColor: string;
  borderColor: string;
}) {
  return (
    <View style={styles.stackDotsRow}>
      {Array.from({ length: total }).map((_, i) => (
        <View
          key={i}
          style={[
            styles.stackDot,
            {
              backgroundColor: i === current ? accentColor : borderColor,
            },
          ]}
        />
      ))}
    </View>
  );
}

/** Single animated card in the stack. */
function StackCard({
  review,
  index,
  activeIndex,
  dismissX,
  colors,
  total,
  onHeight,
}: {
  review: (typeof REVIEWS)[number];
  index: number;
  activeIndex: SharedValue<number>;
  dismissX: SharedValue<number>;
  colors: ColorTheme;
  total: number;
  onHeight: (index: number, height: number) => void;
}) {
  const { width: screenWidth } = useWindowDimensions();
  const animStyle = useAnimatedStyle(() => {
    const active = activeIndex.value;
    const relativePos = ((index - active) % total + total) % total;

    const progress = Math.min(Math.abs(dismissX.value) / screenWidth, 1);

    if (relativePos === 0) {
      // Front card -- follows swipe with rotation for natural feel
      const rotate = (dismissX.value / screenWidth) * 12; // tilts up to 12deg
      return {
        zIndex: total,
        opacity: 1 - progress * 0.3,
        transform: [
          { translateX: dismissX.value },
          { translateY: progress * -30 }, // lifts slightly as it swipes
          { rotate: `${rotate}deg` },
          { scale: 1 },
        ],
      };
    }

    if (relativePos === 1) {
      // Second card — scales up as front card leaves
      const scale = (1 - STACK_SCALE_STEP) + STACK_SCALE_STEP * progress;
      const translateY = STACK_OFFSET_Y * (1 - progress);
      return {
        zIndex: total - relativePos,
        opacity: 1,
        transform: [
          { translateX: 0 },
          { translateY },
          { scale },
        ],
      };
    }

    if (relativePos === 2) {
      // Third card — moves up as second card promotes
      const scale = (1 - STACK_SCALE_STEP * 2) + STACK_SCALE_STEP * progress;
      const translateY = STACK_OFFSET_Y * 2 + STACK_OFFSET_Y * -1 * progress;
      return {
        zIndex: total - relativePos,
        opacity: 1,
        transform: [
          { translateX: 0 },
          { translateY },
          { scale },
        ],
      };
    }

    // Hidden
    return {
      zIndex: 0,
      opacity: 0,
      transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 0.85 }],
    };
  });

  return (
    <Animated.View
      testID={`paywall-review-${index}`}
      onLayout={(event) => onHeight(index, event.nativeEvent.layout.height)}
      style={[
        styles.stackCard,
        {
          backgroundColor: colors.backgroundElevated,
          borderWidth: Stroke.line,
          borderColor: colors.border,
        },
        animStyle,
      ]}
    >
      <View>
        <Text
          style={{
            ...Type.line.strong.sm,
            color: colors.text,
          }}
        >
          {review.name}
        </Text>
        <Text
          style={{
            ...Type.line.text.xs,
            color: colors.textMuted,
            marginTop: Spacing['0.5'],
          }}
        >
          App Store review
        </Text>
      </View>
      <Text
        style={{
          ...Type.block.text.sm,
          color: colors.textMuted,
          marginTop: Spacing['2.5'],
        }}
      >
        &ldquo;{review.quote}&rdquo;
      </Text>
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------
// Screen 1: Product in Action
// ---------------------------------------------------------------------------

// Custom Reanimated entering animation for the device mockup. Defined at
// module scope so the same worklet runs on every mount without re-creation.
//
// Option A choreography (cinematic — intentionally longer than Emil's
// "< 350ms for product UI" rule because this is a premium paywall moment,
// not a tap response):
//
//   - opacity:    0    → 1    over 700ms   (Easing.out(quad))
//   - translateY: 140  → 0    over 1600ms  (easeOutExpo bezier)
//   - scale:      0.90 → 1    over 1600ms  (easeOutExpo bezier)
//
// Opacity lands first so the phone visibly "materializes," then the
// transform keeps drifting into place after the fade completes — gives
// that slow-to-a-stop cinematic feel without any bounce/overshoot.
// easeOutExpo (0.16, 1, 0.3, 1) is the classic "decelerate dramatically
// then gently settle" curve. Still no overshoot — final value is reached
// asymptotically, never crossed.
//
// Respects system Reduce Motion via Reanimated's built-in handling of
// `entering` — when Reduce Motion is on, the view appears at its final
// state instantly.
const CINEMATIC_EASE = Ease.out;
function phoneEntering() {
  'worklet';
  const animations = {
    opacity: withTiming(1, { duration: Narrative.linger, easing: Ease.out }),
    transform: [
      { translateY: withTiming(0, { duration: Narrative.hold, easing: CINEMATIC_EASE }) },
      { scale: withTiming(1, { duration: Narrative.hold, easing: CINEMATIC_EASE }) },
    ],
  };
  const initialValues = {
    opacity: 0,
    transform: [{ translateY: 140 }, { scale: 0.9 }],
  };
  return { initialValues, animations };
}

function ScreenProductInAction({
  colors,
  hasFreeTrial,
  player,
  hasMountedVideo,
}: {
  colors: ColorTheme;
  hasFreeTrial: boolean;
  player: ReturnType<typeof useVideoPlayer>;
  hasMountedVideo: boolean;
}) {
  // Walkthrough video player is owned by the parent ThreeStepPaywall so it
  // stays alive across Screen 1 ↔ Screen 2 transitions. This eliminates the
  // Screen 2 → Screen 1 race where a freshly-created AVPlayer would wedge
  // in an error state, AND lets the first frame decode while the user is
  // first arriving (no load gap).

  // Poster layer: a static JPG of the video's first frame sits behind the
  // VideoView and fades out once onFirstFrameRender confirms the video
  // itself is actually rendering. User never sees a black gap.
  const posterOpacity = useSharedValue(1);
  const posterStyle = useAnimatedStyle(() => ({
    opacity: posterOpacity.value,
  }));
  const handleFirstFrame = useCallback(() => {
    posterOpacity.value = withTiming(0, Move.arrive);
  }, [posterOpacity]);

  // Deferred VideoView mount. VideoView is a heavy native view —
  // AVPlayerViewController-backed — and its first mount runs in the same
  // Fabric commit as Screen 1 entering, which stalls the `phoneEntering`
  // worklet for ~1s. `hasMountedVideo` is owned by ThreeStepPaywall so it
  // only pays the cost once per paywall session (not per Screen 1 remount).
  // When reduced motion is on, the parent initializes it to `true` so there
  // is no dead zone at all — the phone doesn't animate either way.

  const dragY = useSharedValue(0);

  const dragGesture = Gesture.Pan()
    .activeOffsetY([-8, 8])
    .failOffsetX([-24, 24])
    .shouldCancelWhenOutside(false)
    .onUpdate((e) => {
      'worklet';
      dragY.value = computePaywallDragOffset(e.translationY);
    })
    .onFinalize(() => {
      'worklet';
      dragY.value = withSpring(0, DRAG_RETURN_SPRING);
    });

  const dragStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: dragY.value }],
  }));

  // The bezel is sized from the space the wrapper actually has between the
  // headline and the CTA block, so the rounded frame bottom stays visible on
  // every iPhone height and at large Dynamic Type. Sizing from the window
  // width alone made the frame ~1.34x the screen width tall — taller than the
  // page area on every supported device — so it was always clipped in a
  // straight line where the CTA block begins. Nothing renders until the
  // first layout so no wrong-size frame is ever painted (the entering
  // animation would hide it, but Reduce Motion skips that animation).
  const [wrapperLayout, setWrapperLayout] = useState<{ width: number; height: number } | null>(
    null,
  );
  const handleWrapperLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setWrapperLayout((prev) =>
      prev && prev.width === width && prev.height === height ? prev : { width, height },
    );
  }, []);
  const mockupSize = wrapperLayout
    ? computeMockupSize({
        availableHeight: wrapperLayout.height,
        availableWidth: wrapperLayout.width,
      })
    : null;
  const headline = hasFreeTrial
    ? `We want you to try\nUnfold for free.`
    : `Unlock everything\nUnfold can do.`;

  return (
    <View style={styles.screen1Root}>
      <GestureDetector gesture={dragGesture}>
        <View style={styles.screen1DragArea} collapsable={false}>
          <Animated.View style={[styles.screen1DraggableContent, dragStyle]}>
            {/* Top section: headline */}
            <View style={styles.screen1TopSection}>
              <Text
                accessibilityLabel={spokenHeadline(headline)}
                style={[
                  styles.headline,
                  {
                    color: colors.text,
                    textAlign: 'center',
                  },
                ]}
                // Tighter than the app's own limit: at AX sizes the headline
                // would otherwise eat the page area the phone mockup needs.
                maxFontSizeMultiplier={TextCap.body}
              >
                {headline}
              </Text>
              {/* The film shows the app but never says what Premium adds. These
                  are the paywall comparison table's own Premium entries. */}
              <Text
                accessibilityLabel={spokenHeadline(PREMIUM_BENEFITS_LINE)}
                style={[styles.screen1Benefits, { color: colors.textMuted }]}
                maxFontSizeMultiplier={TextCap.body}
              >
                {PREMIUM_BENEFITS_LINE}
              </Text>
            </View>

            {/* Device bezel -- sized to fit the wrapper so the rounded frame
                bottom sits MOCKUP_BOTTOM_CLEARANCE above the CTA block, a gap
                that also covers the drag gesture's downward peak. It only
                overflows (and fades) below MOCKUP_MIN_HEIGHT. The entrance is
                `phoneEntering` above. */}
            <Animated.View
              testID="paywall-mockup-wrapper"
              style={styles.screen1DeviceWrapper}
              entering={phoneEntering}
              onLayout={handleWrapperLayout}
            >
              {mockupSize && (
                <View
                  testID="paywall-mockup-bezel"
                  style={[
                    styles.deviceBezel,
                    {
                      width: mockupSize.width,
                      height: mockupSize.height,
                      borderColor: DarkColors.border,
                    },
                  ]}
                >
                  <View style={styles.deviceInner}>
                    {/* Poster: static first frame, visible until the video's
                        first real frame renders. Prevents the black-gap flash
                        while AVPlayerItem initializes. Fades to 0 over 200ms
                        via onFirstFrameRender so the transition is seamless. */}
                    <Animated.View
                      pointerEvents="none"
                      style={[StyleSheet.absoluteFill, posterStyle]}
                    >
                      <ExpoImage
                        source={require('../../../assets/video/paywall-walkthrough-poster.jpg')}
                        style={StyleSheet.absoluteFill}
                        contentFit="cover"
                        cachePolicy="memory-disk"
                      />
                    </Animated.View>
                    {hasMountedVideo && (
                      <VideoView
                        player={player}
                        style={styles.deviceVideo}
                        contentFit="cover"
                        nativeControls={false}
                        onFirstFrameRender={handleFirstFrame}
                        // Content is a silent app walkthrough — no audio to
                        // route and no PiP expected from a paywall background.
                        allowsPictureInPicture={false}
                        fullscreenOptions={{ enable: false }}
                      />
                    )}
                  </View>
                </View>
              )}
            </Animated.View>
          </Animated.View>
        </View>
      </GestureDetector>

      {/* Gradient fade at the bottom -- only when the frame is too tall for
          the page and gets clipped. Stays fixed, doesn't move with drag.
          Built from the theme background so it matches the forced-dark
          onboarding surface (and any future theme) instead of a hardcoded
          grey. */}
      {mockupSize?.overflows && (
        <LinearGradient
          testID="paywall-mockup-fade"
          colors={[alpha(colors.background, 0), alpha(colors.background, Veil.strong), colors.background]}
          style={styles.screen1Gradient}
          pointerEvents="none"
        />
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Screen 2: Trial Reminder
// ---------------------------------------------------------------------------

function ScreenTrialReminder({
  colors,
  trialDays,
  showPermissionReason,
}: {
  colors: ColorTheme;
  trialDays: number | null;
  /** True when the button below will ask for notification permission. */
  showPermissionReason: boolean;
}) {
  const reducedMotion = useReducedMotion();
  const nowMs = useRef(Date.now()).current;
  const lead = useMemo(() => getTrialPaywallTimeline({
    trialDays,
    nowMs,
    middaySlot: MIDDAY_FALLBACK,
  }).reminderLeadLabel, [trialDays, nowMs]);
  const reminderLine = `You'll get a notification${lead ? ` ${lead}` : ''} before your trial ends. No surprises, ever.`;
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.screen2Root}>
          <View style={styles.screen2Content}>
            {/* Lottie bell -- above headline for visual anchor */}
            <View style={styles.bellContainer}>
              <LottieView
                source={require('../../../assets/lottie/bell-notification.json')}
                autoPlay={!reducedMotion}
                loop={!reducedMotion}
                style={styles.bellLottie}
                colorFilters={[
                  { keypath: 'Pre-comp 1', color: colors.accent },
                  { keypath: 'Bell Frame', color: colors.accent },
                  { keypath: 'Bell Bottom', color: colors.accent },
                  { keypath: 'Mask', color: colors.accent },
                ]}
              />
            </View>

            {/* Headline */}
            <Text
              accessibilityLabel={spokenHeadline(TRIAL_REMINDER_HEADLINE)}
              style={[
                styles.headline,
                {
                  color: colors.text,
                  textAlign: 'center',
                  marginTop: Spacing['6'],
                },
              ]}
            >
              {TRIAL_REMINDER_HEADLINE}
            </Text>

            {/* Supporting body text */}
            <Text
              style={{
                ...Typography.bodyMd,
                color: colors.textMuted,
                textAlign: 'center',
                marginTop: Spacing['4'],
                paddingHorizontal: Spacing['4'],
              }}
            >
              {reminderLine}
            </Text>

            {showPermissionReason && (
              <Text
                style={{
                  ...Type.block.text.sm,
                  color: colors.textMuted,
                  textAlign: 'center',
                  marginTop: Spacing['3'],
                }}
              >
                {TRIAL_REMINDER_PERMISSION_REASON}
              </Text>
            )}
          </View>
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------
// The plans
// ---------------------------------------------------------------------------

interface PlanCardsProps {
  colors: ColorTheme;
  yearlyPrice: string;
  monthlyPrice: string;
  yearlyRaw: number;
  monthlyRaw: number;
  selectedPlan: 'yearly' | 'monthly';
  onSelectPlan: (plan: 'yearly' | 'monthly') => void;
}

/** Both plans, on every page that sells them. They share a row when their text fits, then wrap as whole cards. */
function PlanCards({
  colors,
  yearlyPrice,
  monthlyPrice,
  yearlyRaw,
  monthlyRaw,
  selectedPlan,
  onSelectPlan,
}: PlanCardsProps) {
  const { fontScale } = useWindowDimensions();
  const planSizing = { flexBasis: 150 * fontScale, flexGrow: 1, flexShrink: 1, minWidth: 0 };
  const savings = monthlyRaw > 0 ? Math.round((1 - yearlyRaw / 12 / monthlyRaw) * 100) : 0;
  // Guideline 3.1.2(c): the billed amount ({yearlyPrice}/yr) must be the most
  // conspicuous pricing element on the card. The per-month equivalent may only
  // appear subordinate to it — smaller, muted, beneath the billed price.
  // Shared trunc-to-cent formatter — both paywalls must show the same $/mo.
  const yearlyMonthlyEquivalent = yearlyPrice
    ? `${getPerMonthEquivalent(yearlyRaw, yearlyPrice)}/mo`
    : '';

  return (
    <View style={styles.pricingRow}>
      {/* Monthly */}
      <PressScale
        activeOpacity={PressOpacity.none}
        onPress={() => onSelectPlan('monthly')}
        accessibilityLabel={`Monthly plan, ${monthlyPrice} per month`}
        accessibilityRole="radio"
        accessibilityState={{ selected: selectedPlan === 'monthly', checked: selectedPlan === 'monthly' }}
        style={[
          styles.pricingCard,
          planSizing,
          {
            backgroundColor: selectedPlan === 'monthly'
              ? selectedAccentSurface(colors.accent)
              : colors.inputBackground,
            borderColor:
              selectedPlan === 'monthly' ? colors.accent : colors.border,
            borderWidth: selectedPlan === 'monthly' ? Stroke.ring : Stroke.line,
          },
        ]}
      >
        <Text
          style={{
            ...Type.line.text.xs, fontFamily: selectedPlan === 'monthly' ? FontFamily.uiSemiBold : FontFamily.uiMedium,
            color: selectedPlan === 'monthly' ? colors.accent : colors.textMuted,
          }}
        >
          Monthly
        </Text>
        {monthlyPrice ? (
          <>
            <Text
              style={{
                ...Type.line.strong.lg,
                color:
                  selectedPlan === 'monthly' ? colors.accent : colors.text,
                marginTop: Spacing['1.5'],
              }}
            >
              {monthlyPrice}
              <Text
                style={{
                  ...Type.line.text.sm,
                  color: colors.textMuted,
                }}
              >
                /mo
              </Text>
            </Text>
            <Text
              style={{
                ...Type.line.text.xs,
                color: colors.textMuted,
                marginTop: Spacing['0.5'],
              }}
            >
              billed monthly
            </Text>
          </>
        ) : (
          <Spinner color={colors.accent} style={{ marginTop: Spacing['1.5'] }} />
        )}
      </PressScale>

      {/* Yearly -- with SAVE badge on top border */}
      <View style={[styles.yearlyCardWrapper, planSizing]}>
        {/* SAVE badge overlapping top border */}
        {savings > 0 && (
          <View
            style={[
              styles.saveBadge,
              {
                backgroundColor: selectedPlan === 'yearly' ? colors.accent : colors.buttonBackground,
                // Shared SAVE-badge rule (must match paywall.tsx): gold on
                // the selected yearly plan, gray when the user
                // has moved focus to monthly so the badge stops shouting.
              },
            ]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Text
              style={[
                styles.saveBadgeText,
                { color: selectedPlan === 'yearly' ? colors.background : colors.textMuted },
              ]}
            >
              Save {savings}%
            </Text>
          </View>
        )}
        <PressScale
          activeOpacity={PressOpacity.none}
          onPress={() => onSelectPlan('yearly')}
          accessibilityLabel={`Yearly plan, ${yearlyPrice} per year${savings > 0 ? `, save ${savings} percent` : ''}`}
          accessibilityRole="radio"
          accessibilityState={{ selected: selectedPlan === 'yearly', checked: selectedPlan === 'yearly' }}
          style={[
            styles.pricingCard,
            {
              backgroundColor: selectedPlan === 'yearly'
                ? selectedAccentSurface(colors.accent)
                : colors.inputBackground,
              borderColor:
                selectedPlan === 'yearly' ? colors.accent : colors.border,
              borderWidth: selectedPlan === 'yearly' ? Stroke.ring : Stroke.line,
            },
          ]}
        >
          <Text
            style={{
              ...Type.line.text.xs, fontFamily: selectedPlan === 'yearly' ? FontFamily.uiSemiBold : FontFamily.uiMedium,
              color: selectedPlan === 'yearly' ? colors.accent : colors.textMuted,
            }}
          >
            Yearly
          </Text>
          {yearlyPrice ? (
            <>
              {/* Billed amount is the primary price (3.1.2c) */}
              <Text
                style={{
                  ...Type.line.strong.lg,
                  color:
                    selectedPlan === 'yearly' ? colors.accent : colors.text,
                  marginTop: Spacing['1.5'],
                }}
              >
                {yearlyPrice}
                <Text
                  style={{
                    ...Type.line.text.sm,
                    color: colors.textMuted,
                  }}
                >
                  /yr
                </Text>
              </Text>
              <Text
                style={{
                  ...Type.line.text.xs,
                  color: colors.textMuted,
                  marginTop: Spacing['0.5'],
                }}
              >
                {yearlyMonthlyEquivalent} equivalent
              </Text>
            </>
          ) : (
            <Spinner color={colors.accent} style={{ marginTop: Spacing['1.5'] }} />
          )}
        </PressScale>
      </View>
    </View>
  );
}

/**
 * The one page of the offer for a reader whose three free days are on their
 * way. It says first that they keep them, and then what Premium adds.
 */
function ScreenKeepsFirstDays({ still, companionName, ...plans }: PlanCardsProps & { still: boolean; companionName: string | null }) {
  const { colors } = plans;
  const { width, height } = useWindowDimensions();
  const road = height < KEPT_ROAD_NEEDS ? KEPT_ROAD_SHORT : KEPT_ROAD;
  const { ref, origin, onLayout } = useWindowOrigin();
  const scroll = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => { scroll.value = event.contentOffset.y; });

  return (
    <View ref={ref} onLayout={onLayout} style={styles.flex1}>
      <FirstDaysRoad
        days={3}
        today={2}
        place={{
          zero: origin.y + road.height - road.foot,
          row: road.row,
          rise: road.rise,
          mid: width / 2,
          bend: road.bend,
        }}
        origin={origin}
        scroll={scroll}
        still={still}
      />
      <Animated.ScrollView
        testID="paywall-pricing-content"
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={styles.flex1}
        contentContainerStyle={[styles.keptContent, { paddingTop: road.height }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.keptWords}>
          <Text accessibilityRole="header" style={[styles.screen3Headline, { color: colors.text }]}>
            {KEEPS_FIRST_DAYS_HEADLINE}
          </Text>
          <Text style={[styles.keptLine, { color: colors.textMuted }]}>
            {keepsFirstDaysLine(companionName)}
          </Text>
        </View>
        <PlanCards {...plans} />
      </Animated.ScrollView>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Screen 3: Pricing + Social Proof
// ---------------------------------------------------------------------------

function ScreenPricing({
  colors,
  yearlyPrice,
  monthlyPrice,
  yearlyRaw,
  monthlyRaw,
  selectedPlan,
  onSelectPlan,
}: PlanCardsProps) {
  const { width: screenWidth } = useWindowDimensions();

  // --- Stacked card carousel state ---
  const [activeReviewIndex, setActiveReviewIndex] = useState(0);
  const [cardHeights, setCardHeights] = useState(() => REVIEWS.map(() => STACK_CARD_HEIGHT));
  const stackHeight = Math.max(STACK_CARD_HEIGHT, ...cardHeights);
  const activeIndex = useSharedValue(0);
  const dismissX = useSharedValue(0);
  const handleCardHeight = useCallback((index: number, height: number) => {
    if (!Number.isFinite(height) || height <= 0) return;
    const nextHeight = Math.ceil(height);
    setCardHeights((current) => {
      if (current[index] === nextHeight) return current;
      const next = [...current];
      next[index] = nextHeight;
      return next;
    });
  }, []);

  const advanceCard = useCallback(() => {
    setActiveReviewIndex((prev) => (prev + 1) % REVIEWS.length);
  }, []);

  const swipeGesture = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-15, 15])
    .onUpdate((e) => {
      'worklet';
      dismissX.value = e.translationX;
    })
    .onEnd((e) => {
      'worklet';
      if (Math.abs(e.translationX) > Math.abs(SWIPE_THRESHOLD)) {
        // Dismiss: animate card off in the direction of swipe
        const direction = e.translationX < 0 ? -1 : 1;
        dismissX.value = withTiming(direction * screenWidth, Move.arrive, () => {
          activeIndex.value = (activeIndex.value + 1) % REVIEWS.length;
          dismissX.value = 0;
          runOnJS(advanceCard)();
        });
      } else {
        // Snap back
        dismissX.value = withSpring(0, CARD_SPRING);
      }
    });

  const handleCardTap = useCallback(() => {
    Touch.tap();
    AccessibilityInfo.announceForAccessibility(spokenReview((activeReviewIndex + 1) % REVIEWS.length));
    dismissX.value = withTiming(-screenWidth, Move.arrive, () => {
      activeIndex.value = (activeIndex.value + 1) % REVIEWS.length;
      dismissX.value = 0;
      runOnJS(advanceCard)();
    });
  }, [activeIndex, activeReviewIndex, dismissX, advanceCard, screenWidth]);

  return (
    <ScrollView
      testID="paywall-pricing-content"
      style={styles.flex1}
      contentContainerStyle={styles.screen3Content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {/* Logo + headline. Using expo-image (not RN Image) so the bundled
          PNG paints synchronously with its tint applied — native Image
          has a brief async tint processing step on iOS that made the
          logo fade in noticeably later than the headline text. */}
      <View style={styles.screen3Header}>
        <ExpoImage
          source={require('../../../assets/icon-paywall.png')}
          style={{ width: Size.small, height: Size.small, opacity: Veil.dense }}
          contentFit="contain"
          tintColor={colors.accent}
          cachePolicy="memory-disk"
        />
        <Text
          accessibilityLabel={spokenHeadline(PRICING_HEADLINE)}
          style={[styles.screen3Headline, { color: colors.text }]}
        >
          {PRICING_HEADLINE}
        </Text>

        <View style={styles.socialProofCaption}>
          <Text
            style={{
              ...Type.line.text.xs,
              color: colors.textMuted,
            }}
          >
            What readers say on the App Store
          </Text>
        </View>
      </View>

      {/* Stacked card carousel */}
      <View style={styles.stackCarouselWrapper}>
        <GestureDetector gesture={swipeGesture}>
          <PressFade
            accessibilityRole="button"
            accessibilityLabel={spokenReview(activeReviewIndex)}
            accessibilityValue={{ text: `${activeReviewIndex + 1} of ${REVIEWS.length}` }}
            accessibilityHint="Shows the next reader"
            testID="paywall-review-stack"
            activeOpacity={PressOpacity.none}
            onPress={handleCardTap}
            style={[styles.stackContainer, { height: stackHeight }]}
          >
            {REVIEWS.map((review, i) => (
              <StackCard
                key={review.name}
                review={review}
                index={i}
                activeIndex={activeIndex}
                dismissX={dismissX}
                colors={colors}
                total={REVIEWS.length}
                onHeight={handleCardHeight}
              />
            ))}
          </PressFade>
        </GestureDetector>
        <StackDots
          current={activeReviewIndex}
          total={REVIEWS.length}
          accentColor={colors.accent}
          borderColor={colors.border}
        />
      </View>

      <PlanCards
        colors={colors}
        yearlyPrice={yearlyPrice}
        monthlyPrice={monthlyPrice}
        yearlyRaw={yearlyRaw}
        monthlyRaw={monthlyRaw}
        selectedPlan={selectedPlan}
        onSelectPlan={onSelectPlan}
      />
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------
// Shared Bottom CTA Section
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Glowing gold CTA button
// ---------------------------------------------------------------------------
// The gold of `Button` and its sunrise (`FirstLight`), with this page's own
// label and pending states. BottomCTA puts it on all three paywall screens.

function GlowingCTA({
  label,
  colors,
  onPress,
  isLoading,
  disabled = false,
}: {
  label: string;
  colors: ColorTheme;
  onPress: () => void;
  isLoading: boolean;
  /**
   * Inert and dimmed, with no spinner of its own. Set while a completed
   * purchase waits on its Premium grant: the pending block above the button
   * already carries the spinner, and a second purchase would abort that wait.
   */
  disabled?: boolean;
}) {
  const { answers, state, touch } = useTouchLight();

  return (
    <PressScale testID="paywall-primary-cta" accessibilityRole="button" accessibilityState={{ disabled: isLoading || disabled, busy: isLoading }} activeOpacity={answers ? PressOpacity.none : PressOpacity.default} onPress={onPress} onPressIn={touch.onPressIn} onPressOut={touch.onPressOut} disabled={isLoading || disabled}>
      <View
        pointerEvents="none"
        style={[
          styles.ctaButton,
          { backgroundColor: colors.accent },
          // Without a spinner: the pending block above already shows one.
          disabled && { backgroundColor: colors.buttonBackground },
        ]}
      >
        {disabled ? null : <FirstLight lit fill={colors.accent} radius={Corner.buttonCompact} touch={state} />}
        {isLoading ? (
          <Spinner color={colors.background} />
        ) : (
          <Text
            style={{
              ...Type.line.strong.base,
              color: disabled ? colors.textMuted : colors.background,
              letterSpacing: Tracking.wide,
            }}
          >
            {label}
          </Text>
        )}
      </View>
    </PressScale>
  );
}

function BottomCTA({
  colors,
  currentPage,
  totalPages,
  hasFreeTrial,
  trialDays,
  yearlyPrice,
  monthlyPrice,
  yearlyRaw,
  monthlyRaw,
  selectedPlan,
  isLoading,
  purchaseError,
  entitlementPendingMessage,
  offeringsReady,
  onPress,
}: {
  colors: ColorTheme;
  currentPage: number;
  totalPages: number;
  hasFreeTrial: boolean;
  trialDays: number | null;
  yearlyPrice: string;
  monthlyPrice: string;
  yearlyRaw: number;
  monthlyRaw: number;
  selectedPlan: 'yearly' | 'monthly';
  isLoading: boolean;
  purchaseError: string | null;
  /** Set while a completed purchase waits on its Premium grant. Not an error. */
  entitlementPendingMessage: string | null;
  offeringsReady: boolean;
  onPress: () => void;
}) {
  // `hasFreeTrial` reflects yearly-plan eligibility only. Monthly has its own
  // cadence and its own (unverified) intro-offer state, so the moment the user
  // selects monthly on the pricing screen we must stop promising a trial —
  // CTA copy, reassurance row, and disclosure all need to reflect that.
  // Guideline 3.1.2 misrepresentation risk otherwise.
  const effectiveHasTrial = hasFreeTrial && selectedPlan === 'yearly';

  // Renewal disclosure honors the offerings loading state (RV-UI-3): null while
  // offerings are absent (prices are '' until RC resolves — PRICE-1), otherwise
  // RC's locale-aware priceStrings, never '$' around raw numbers (FAP-UI-2).
  const disclosureText = getPaywallRenewalDisclosure({
    offeringsReady,
    selectedPlan,
    hasFreeTrial: effectiveHasTrial, // verified for the SELECTED plan — monthly intro state is unverified here
    trialDays: trialDays ?? 0,
    yearlyPrice,
    monthlyPrice,
  });

  return (
    <View style={styles.ctaContainer}>
      {/* Grant pending: the person has paid, so this is a "finishing up"
          cue in neutral colours, never the error treatment below. */}
      {entitlementPendingMessage && (
        <View style={styles.pendingBlock} accessibilityLiveRegion="polite">
          <View style={styles.pendingRow}>
            <Spinner color={colors.accent} />
            <Text
              style={{
                ...Type.line.medium.sm,
                color: colors.text,
                marginLeft: Spacing['1.5'],
              }}
            >
              {PAYWALL_ENTITLEMENT_PENDING_CUE}
            </Text>
          </View>
          <Text
            style={{
              ...Type.block.text.sm,
              color: colors.textMuted,
              textAlign: 'center',
            }}
          >
            {entitlementPendingMessage}
          </Text>
        </View>
      )}

      {/* Error message */}
      {purchaseError && (
        <Text
          style={{
            ...Type.line.text.sm,
            color: colors.error,
            textAlign: 'center',
            marginBottom: Spacing['2'],
          }}
        >
          {purchaseError}
        </Text>
      )}

      {/* No payment due now — reassurance only valid when there IS a trial.
          If there's no trial, the user IS paying now, so hiding this row
          (and dropping "free" from the CTA/disclosure) keeps us honest. */}
      {effectiveHasTrial && (
        <View style={styles.noPaymentRow}>
          <CheckIcon size={IconSize.sm} color={colors.accent} weight={IconWeight.small} />
          <Text
            style={{
              ...Type.line.medium.sm,
              color: colors.textMuted,
              marginLeft: Spacing['1.5'],
            }}
          >
            No payment due now
          </Text>
        </View>
      )}

      <GlowingCTA
        label={ctaLabel(currentPage, totalPages, effectiveHasTrial)}
        colors={colors}
        onPress={onPress}
        isLoading={isLoading}
        // The person has paid and the grant is on its way. The most prominent
        // control on the screen must not invite a second purchase that would
        // abort the wait; Restore purchases stays live as the fallback.
        disabled={entitlementPendingMessage !== null}
      />

      {/* Renewal disclosure -- reflects selected plan; hidden until offerings
          resolve so we never render price-less text (RV-UI-3). Must NOT clamp:
          this is the App-Review 3.1.2 billing sentence, and a 1-line ellipsis
          under large Dynamic Type would cut the renewal terms mid-sentence on a
          payment screen. Wrap freely; cap the multiplier so it stays bounded. */}
      {disclosureText != null && (
        <Text
          maxFontSizeMultiplier={TextCap.control}
          style={{
            ...Type.line.text.xs,
            color: colors.textMuted,
            textAlign: 'center',
            marginTop: Spacing['2.5'],
          }}
        >
          {disclosureText}
        </Text>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export const ThreeStepPaywall = memo(function ThreeStepPaywall({
  colors,
  isDark,
  yearlyPackage,
  monthlyPackage,
  yearlyPrice,
  monthlyPrice,
  yearlyRaw,
  monthlyRaw,
  trialDuration,
  trialDays,
  hasFreeTrial,
  offeringsReady,
  onRetryOfferings,
  onPurchaseSuccess,
  onSkip,
  onDecideLater,
  isCovered,
  keepsFirstDays,
  companionName,
}: ThreeStepPaywallProps) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const queryClient = useQueryClient();
  const [currentPage, setCurrentPage] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [showExclusiveOffer, setShowExclusiveOffer] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<'yearly' | 'monthly'>(
    'yearly',
  );

  // Latch the initial hasFreeTrial value for the component's lifetime.
  // Offerings + trial eligibility resolve async, so the prop can flip from
  // false -> true after mount. Without latching, totalPages would jump
  // 2 -> 3 while the user is mid-flow, remapping pages and rewriting CTA
  // copy in place. Snapshot once on mount; honor any later updates only if
  // the user is still on the first screen (safe to extend the flow).
  const [stableHasFreeTrial, setStableHasFreeTrial] = useState<boolean>(
    () => hasFreeTrial,
  );
  useEffect(() => {
    if (hasFreeTrial !== stableHasFreeTrial && currentPage === 0) {
      setStableHasFreeTrial(hasFreeTrial);
    }
  }, [hasFreeTrial, stableHasFreeTrial, currentPage]);

  const totalPages = keepsFirstDays
    ? TOTAL_PAGES_KEEPING_DAYS
    : stableHasFreeTrial ? TOTAL_PAGES_WITH_TRIAL : TOTAL_PAGES_NO_TRIAL;

  // -----------------------------------------------------------------------
  // Walkthrough video player (hoisted from ScreenProductInAction)
  //
  // Owned by ThreeStepPaywall so the player's lifecycle spans the entire
  // paywall session — created on paywall open, released on paywall close.
  // Key benefits:
  //   1. First frame decodes in parallel with the rest of the paywall
  //      mounting, so by the time Screen 1's onFirstFrameRender fires the
  //      video is typically already buffered → instant transition from
  //      poster image to live video.
  //   2. Advancing to Screen 2 no longer tears down the player, so the
  //      Screen 2 → Screen 1 back-nav race (AVPlayer wedging on rapid
  //      recreate with the same local asset) is impossible by construction.
  //   3. Video state is preserved across nav — the loop keeps running.
  //
  // The statusChange listener is belt-and-suspenders: if play() races the
  // source load on a cold mount, we retry once the player reports
  // readyToPlay. Listener is scoped to this player instance and released
  // when useVideoPlayer tears down at paywall close.
  const walkthroughPlayer = useVideoPlayer(
    // The one page of a reader who keeps three free days has no film.
    keepsFirstDays ? null : require('../../../assets/video/paywall-walkthrough-optimized.mp4'),
    (p) => {
      if (keepsFirstDays) return;
      p.loop = true;
      p.muted = true;
      // iOS AVPlayer default is `automaticallyWaitsToMinimizeStalling = true`
      // with `preferredForwardBufferDuration = 0` (auto). For a bundled local
      // asset that's safely decodable, that "auto" can introduce a multi-
      // second stall before the first frame renders — AVPlayer waits until
      // it estimates playback won't stall. We want the video to paint
      // instantly, so we opt out of the stall-minimization heuristic and
      // ask for a tiny forward buffer. Local file, no network, no stall
      // risk — safe to start immediately.
      p.bufferOptions = {
        waitsToMinimizeStalling: false,
        preferredForwardBufferDuration: 1,
        // These two are Android-only but setting them is a no-op on iOS:
        minBufferForPlayback: 0,
        maxBufferBytes: 0,
      };
      p.addListener('statusChange', ({ status, error }) => {
        if (status === 'readyToPlay' && !p.playing) {
          p.play();
        } else if (status === 'error') {
          logger.warn('[ThreeStepPaywall] video player error:', error);
        }
      });
      p.play();
    },
  );

  // -----------------------------------------------------------------------
  // Deferred VideoView mount latch
  //
  // VideoView is an expensive native view (AVPlayerViewController-backed).
  // Mounting it in the same initial Fabric commit as Screen 1 `entering`
  // stalls the JS→UI handshake and the phone `phoneEntering` worklet
  // waits ~1s before firing. We defer mounting VideoView for 1700ms so
  // the phone's cinematic entrance has the commit to itself, then flip
  // the latch and let the video pop in behind the already-painted poster.
  //
  // Latch lives on the parent so it is one-shot per paywall session — it
  // survives Screen 1 → Screen 2 → Screen 1 back-nav and does NOT re-arm
  // the 1700ms dead zone on every remount.
  //
  // Under reduced motion, initialize to true: the phone does not animate
  // anyway, so there's no entrance to protect and the video should be
  // live from the first frame.
  const [hasMountedVideo, setHasMountedVideo] = useState(reducedMotion);
  useEffect(() => {
    if (hasMountedVideo) return;
    const id = setTimeout(() => setHasMountedVideo(true), 1700);
    return () => clearTimeout(id);
  }, [hasMountedVideo]);

  // -----------------------------------------------------------------------
  // Navigation — CTA buttons only, no swipe
  // -----------------------------------------------------------------------

  const nextPage = useCallback(() => {
    Touch.tap();
    setCurrentPage((p) => Math.min(p + 1, totalPages - 1));
  }, [totalPages]);

  // The trial-reminder page promises a notification, and onboarding has not
  // asked for permission yet. Its button asks in context and the page says
  // why. A decided answer is never asked again, and every answer moves on.
  const [reminderPermissionUndecided, setReminderPermissionUndecided] = useState(false);
  const askingReminderPermissionRef = useRef(false);
  useEffect(() => {
    if (!stableHasFreeTrial) return;
    let cancelled = false;
    void readNotificationPermissionState().then(
      (state) => {
        if (!cancelled) setReminderPermissionUndecided(state === 'undetermined');
      },
      (error) => logger.log('[ThreeStepPaywall] trial reminder permission read failed:', error),
    );
    return () => {
      cancelled = true;
    };
  }, [stableHasFreeTrial]);

  const leaveTrialReminderPage = useCallback(() => {
    if (askingReminderPermissionRef.current) return;
    askingReminderPermissionRef.current = true;
    void readNotificationPermissionState()
      .then((state) => {
        if (state !== 'undetermined') return;
        return askNotificationPermissionInContext({ trigger: 'trial_reminder', registration: 'background' });
      })
      .catch((error) => logger.log('[ThreeStepPaywall] trial reminder permission ask failed:', error))
      .then(() => {
        askingReminderPermissionRef.current = false;
        setReminderPermissionUndecided(false);
        nextPage();
      });
  }, [nextPage]);

  // -----------------------------------------------------------------------
  // Purchase / Restore
  // -----------------------------------------------------------------------

  // The one exit that advances onboarding. Every path that ends in Premium —
  // purchase, restore, the exclusive offer, a late entitlement — goes through
  // here, so a second callback (a restore racing a purchase, the listener
  // firing after a success) can never advance twice.
  const advancedRef = useRef(false);
  const lateGrantArmedRef = useRef(false);
  // onboarding.tsx hands over an inline arrow, so every parent render is a new
  // onPurchaseSuccess. Read it through a ref: advanceOnce keeps one identity,
  // and the entitlement wait keyed on it is never aborted and restarted by a
  // parent render — a restart would drop the listener mid-grant.
  const onPurchaseSuccessRef = useRef(onPurchaseSuccess);
  onPurchaseSuccessRef.current = onPurchaseSuccess;
  // Copy shown while a completed transaction waits on its Premium grant; null
  // when nothing is pending. Kept apart from purchaseError on purpose: the
  // person has paid, so this state gets neutral styling and no error haptic.
  const [entitlementPendingMessage, setEntitlementPendingMessage] = useState<string | null>(null);

  usePendingPaywallGrantOnUnmount({
    surface: 'onboarding_paywall',
    entry: 'onboarding',
    armedRef: lateGrantArmedRef,
    advancedRef,
  });

  const advanceOnce = useCallback((exit: VerifiedEntitlementExit): boolean => {
    if (advancedRef.current) return false;
    advancedRef.current = true;
    setEntitlementPendingMessage(null);
    Touch.success();
    try {
      onPurchaseSuccessRef.current(exit);
    } catch (error: unknown) {
      logger.log('[ThreeStepPaywall] purchase success handler failed:', error);
    }
    void syncTrialEndingNotification(exit.customerInfo).catch((error: unknown) => {
      logger.log('[ThreeStepPaywall] trial notification sync failed after purchase:', error);
    });
    return true;
  }, []);

  // While a completed transaction waits on its entitlement, one bounded wait
  // (the SDK listener plus a 2 s poll) is the exit: the grant arrives, the
  // paywall advances, and nobody has to find Restore purchases. When the wait
  // gives up, the same copy moves to the error slot so its Restore guidance
  // reads as the next step, and the listener is already gone. Unmount aborts
  // the wait, so no listener outlives this screen. The effect is keyed on the
  // pending copy alone (advanceOnce is identity-stable), so nothing else
  // aborts and restarts it.
  useEffect(() => {
    if (entitlementPendingMessage === null) return;
    const controller = new AbortController();
    void waitForUnfoldPremiumEntitlement(POST_PURCHASE_ENTITLEMENT_WAIT_MS, {
      signal: controller.signal,
    }).then((customerInfo) => {
      if (controller.signal.aborted) return;
      if (customerInfo) {
        advanceOnce({ source: 'lateGrant', customerInfo });
        return;
      }
      setEntitlementPendingMessage(null);
      setPurchaseError(entitlementPendingMessage);
      Touch.warning();
    });
    return () => controller.abort();
  }, [entitlementPendingMessage, advanceOnce]);

  // Both handlers are wrapped in runGuardedPaywallFlow so a rejected
  // purchasePackage / restorePurchases / fetchQuery can never leave isLoading
  // stuck at true (a permanent CTA spinner): loading is ALWAYS cleared and a
  // thrown error surfaces a message. Success/cancel branches are unchanged.
  const handlePurchase = useCallback(() => runGuardedPaywallFlow({
    setLoading: setIsLoading,
    setError: setPurchaseError,
    onError: () => Touch.error(),
    run: async () => {
      let pkg = selectedPlan === 'yearly' ? yearlyPackage : monthlyPackage;
      if (!pkg) {
        setIsLoading(true);
        setPurchaseError(null);
        const fresh = await queryClient.fetchQuery({ queryKey: ['revenuecat', 'offerings'], queryFn: getOfferings, staleTime: 0 });
        const freshOfferings = fresh?.ok ? fresh.data : null;
        pkg = freshOfferings?.current?.availablePackages.find(
          (p) => p.identifier === (selectedPlan === 'yearly' ? '$rc_annual' : '$rc_monthly'),
        );
        if (!pkg) {
          setPurchaseError(PURCHASE_PLANS_UNAVAILABLE_MESSAGE);
          return;
        }
      }
      setIsLoading(true);
      setPurchaseError(null);
      const result = await purchasePackage(pkg);

      const decision = resolveOnboardingPurchaseAdvance({ result, hasAdvanced: advancedRef.current });
      switch (decision.action) {
        case 'advance':
          if (result.ok) {
            advanceOnce({ source: 'purchase', customerInfo: result.data });
          }
          return;
        case 'noop':
          return;
        case 'cancelled': {
          const hasSeenOnboardingOffer = mmkvStorage.getItem('@unfold_onboarding_offer_seen') === 'true';
          if (!hasSeenOnboardingOffer) {
            setShowExclusiveOffer(true);
          }
          return;
        }
        case 'wait_for_entitlement':
          // Not a failure: the store transaction is done and only the grant
          // is late. No error haptic, and the copy renders in the neutral
          // pending slot with a "finishing up" cue, not the error slot.
          lateGrantArmedRef.current = true;
          setEntitlementPendingMessage(decision.message);
          return;
        case 'error':
          setPurchaseError(decision.message);
          Touch.error();
          return;
      }
    },
  }), [selectedPlan, yearlyPackage, monthlyPackage, advanceOnce, queryClient]);

  // The exclusive offer is a real purchase surface, so it needs the same two
  // exits the main CTA has: a dismissal only marks the offer seen, while a
  // completed purchase or restore must advance the onboarding flow. Without
  // the second exit a person who paid inside the sheet stayed on the paywall.
  const dismissExclusiveOffer = useCallback(() => {
    mmkvStorage.setItem('@unfold_onboarding_offer_seen', 'true');
    setShowExclusiveOffer(false);
  }, []);

  const handleDecideLater = useCallback(() => {
    if (entitlementPendingMessage !== null) return;
    Touch.tap();
    onDecideLater();
  }, [entitlementPendingMessage, onDecideLater]);

  const handleExclusiveOfferPurchaseSuccess = useCallback((exit: VerifiedEntitlementExit) => {
    dismissExclusiveOffer();
    advanceOnce(exit);
  }, [dismissExclusiveOffer, advanceOnce]);

  const handleRestore = useCallback(() => runGuardedPaywallFlow({
    setLoading: setIsLoading,
    setError: setPurchaseError,
    errorMessage: 'Could not restore purchases. Please try again.',
    onError: () => Touch.warning(),
    run: async () => {
      setIsLoading(true);
      setPurchaseError(null);
      const result = await restorePurchases();

      const outcome = resolveRestoreOutcome(result);
      if (outcome.kind === 'success' && result.ok) {
        advanceOnce({
          source: resolveRestoreExitSource(lateGrantArmedRef.current),
          customerInfo: result.data,
        });
        return;
      }

      setPurchaseError(outcome.kind === 'error' ? outcome.message : null);
      Touch.warning();
    },
  }), [advanceOnce]);

  // -----------------------------------------------------------------------
  // CTA press: navigate on screens 1-2, purchase on screen 3
  // -----------------------------------------------------------------------

  const handleCTAPress = useCallback(() => {
    const action = getThreeStepPaywallPrimaryAction(
      currentPage,
      totalPages,
      stableHasFreeTrial,
    );

    if (action === 'next') {
      if (stableHasFreeTrial && currentPage === 1) {
        leaveTrialReminderPage();
        return;
      }
      nextPage();
      return;
    }

    // A completed purchase is waiting on its grant. Buying again would abort
    // that wait and re-open the store sheet for a product the person already
    // owns, which is the Restore-only dead end Jordan hit. The button is also
    // disabled; this guard covers any press that reaches the handler anyway.
    if (entitlementPendingMessage !== null) {
      return;
    }

    handlePurchase();
  }, [currentPage, totalPages, stableHasFreeTrial, nextPage, leaveTrialReminderPage, handlePurchase, entitlementPendingMessage]);

  // -----------------------------------------------------------------------
  // Render
  // -----------------------------------------------------------------------

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {/* Persistent ember field — stays mounted across all three screens so
          the embers flow continuously as the user taps Continue rather than
          restarting per screen. Excluded over benefit copy and page dots. */}
      {!keepsFirstDays && (
        <EmberSystem
          variant="ambient"
          direction="both"
          count={14}
          exclusionZones={PAYWALL_COPY_EXCLUSION}
        />
      )}

      {/* Page content — fills space between onboarding header and bottom CTA */}
      <View style={[styles.flex1, !keepsFirstDays && styles.pageClip]}>
        <Animated.View
          key={currentPage}
          entering={reducedMotion ? undefined : Arrive.soft()}
          style={styles.flex1}
        >
          {currentPage === 0 && !keepsFirstDays && (
            <ScreenProductInAction
              colors={colors}
              hasFreeTrial={stableHasFreeTrial}
              player={walkthroughPlayer}
              hasMountedVideo={hasMountedVideo}
            />
          )}
          {stableHasFreeTrial && currentPage === 1 && (
            <ScreenTrialReminder
              colors={colors}
              trialDays={trialDays}
              showPermissionReason={reminderPermissionUndecided}
            />
          )}
          {keepsFirstDays && (
            <ScreenKeepsFirstDays
              still={reducedMotion}
              companionName={companionName}
              colors={colors}
              yearlyPrice={yearlyPrice}
              monthlyPrice={monthlyPrice}
              yearlyRaw={yearlyRaw}
              monthlyRaw={monthlyRaw}
              selectedPlan={selectedPlan}
              onSelectPlan={setSelectedPlan}
            />
          )}
          {currentPage === totalPages - 1 && !keepsFirstDays && (
            <ScreenPricing
              colors={colors}
              yearlyPrice={yearlyPrice}
              monthlyPrice={monthlyPrice}
              yearlyRaw={yearlyRaw}
              monthlyRaw={monthlyRaw}
              selectedPlan={selectedPlan}
              onSelectPlan={setSelectedPlan}
            />
          )}
        </Animated.View>
      </View>

      {/* Bottom section: CTA + restore/legal links */}
      <View
        style={[
          styles.bottomSection,
          { paddingBottom: Math.max(insets.bottom, Spacing['4']) },
        ]}
      >
        {/* When offerings haven't resolved, show a loading / retry state instead of the
            purchase CTA so we never render a non-store-derived price (PRICE-1). */}
        {!offeringsReady && currentPage === totalPages - 1 ? (
          <View style={{ alignItems: 'center', paddingVertical: Spacing['3'], gap: Spacing['2'] }}>
            <Text style={{ ...Type.line.text.sm, color: colors.textMuted }}>
              Loading plans…
            </Text>
            <Button
              variant="ghost"
              haptic={false}
              label="Try again"
              accessibilityLabel="Try loading the plans again"
              onPress={onRetryOfferings}
            />
          </View>
        ) : (
          <BottomCTA
            colors={colors}
            currentPage={currentPage}
            totalPages={totalPages}
            hasFreeTrial={stableHasFreeTrial}
            trialDays={trialDays}
            yearlyPrice={yearlyPrice}
            monthlyPrice={monthlyPrice}
            yearlyRaw={yearlyRaw}
            monthlyRaw={monthlyRaw}
            selectedPlan={selectedPlan}
            isLoading={isLoading}
            purchaseError={purchaseError}
            entitlementPendingMessage={entitlementPendingMessage}
            offeringsReady={offeringsReady}
            onPress={currentPage === totalPages - 1 && !offeringsReady ? () => {} : handleCTAPress}
          />
        )}
        {shouldRenderQaChrome() && currentPage === totalPages - 1 && (
          <>
            <PressFade
              activeOpacity={PressOpacity.none}
              onPress={() => {
                Touch.tap();
                onSkip();
              }}
              hitSlop={{ top: Spacing['4'], bottom: Spacing['4'], left: Reach.far, right: Reach.far }}
              accessibilityRole="button"
              accessibilityLabel="Continue without premium for QA"
              style={styles.qaSkipButton}
            >
              <Text style={[styles.qaSkipText, { color: colors.accent }]}>Continue for QA</Text>
            </PressFade>
            <PressFade
              activeOpacity={PressOpacity.none}
              testID="paywall-qa-simulate-trial"
              onPress={() => {
                Touch.tap();
                simulateTrialPurchase({
                  trialLengthMs: QA_TRIAL_LENGTH_OPTIONS[0].trialLengthMs,
                  handle: (exit) => {
                    advanceOnce(exit);
                  },
                });
              }}
              hitSlop={{ top: Spacing['4'], bottom: Spacing['4'], left: Reach.far, right: Reach.far }}
              accessibilityRole="button"
              accessibilityLabel="Simulate trial purchase"
              style={styles.qaSkipButton}
            >
              <Text style={[styles.qaSkipText, { color: colors.accent }]}>Simulate trial purchase</Text>
            </PressFade>
          </>
        )}
        {/* Dignified exit. Ships in EVERY build — this is not QA-gated and must
            not be folded into the isQaToolsEnabled() block above. It renders on
            the final page whether or not offerings loaded: a person who cannot
            even see a price is the most trapped of all. Quiet text link only —
            no background, no border — so it never competes with the CTA. */}
        {currentPage === totalPages - 1 && (
          <Button
            variant="ghost"
            quiet
            haptic={false}
            label={keepsFirstDays ? 'Start with my three days' : "I'll decide later"}
            onPress={handleDecideLater}
            disabled={entitlementPendingMessage !== null}
            style={styles.decideLaterButton}
          />
        )}
        <View
          style={{
            alignSelf: 'center',
            marginTop: Spacing['2'],
            flexDirection: 'row',
            alignItems: 'center',
            flexWrap: 'wrap',
            justifyContent: 'center',
            columnGap: Spacing['1.5'],
          }}
        >
          <PressFade
            onPress={handleRestore}
            hitSlop={{ top: Spacing['4'], bottom: Spacing['4'], left: Reach.far, right: Reach.far }}
            accessibilityRole="button"
            accessibilityLabel="Restore purchases"
          >
            <Text
              style={{
                ...Type.line.text.xs,
                color: colors.textMuted,
              }}
            >
              Restore purchases
            </Text>
          </PressFade>
          <Text style={{ ...Type.line.text.xs, color: colors.textSubtle }}>
            ·
          </Text>
          <PressFade
            onPress={() => Linking.openURL(LEGAL_LINKS.terms)}
            hitSlop={{ top: Spacing['4'], bottom: Spacing['4'], left: Reach.far, right: Reach.far }}
            accessibilityRole="link"
            accessibilityLabel="Terms"
          >
            <Text
              style={{
                ...Type.line.text.xs,
                color: colors.textMuted,
              }}
            >
              Terms
            </Text>
          </PressFade>
          <Text style={{ ...Type.line.text.xs, color: colors.textSubtle }}>
            ·
          </Text>
          <PressFade
            onPress={() => Linking.openURL(LEGAL_LINKS.privacy)}
            hitSlop={{ top: Spacing['4'], bottom: Spacing['4'], left: Reach.far, right: Reach.far }}
            accessibilityRole="link"
            accessibilityLabel="Privacy"
          >
            <Text
              style={{
                ...Type.line.text.xs,
                color: colors.textMuted,
              }}
            >
              Privacy
            </Text>
          </PressFade>
        </View>
      </View>
      <ExclusiveOfferSheet
        visible={showExclusiveOffer && !isCovered}
        onDismiss={dismissExclusiveOffer}
        onPurchaseSuccess={handleExclusiveOfferPurchaseSuccess}
        surface="onboarding_paywall"
        context="onboarding"
      />
    </View>
  );
});

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  flex1: {
    flex: 1,
  },
  pageClip: {
    overflow: 'hidden',
  },

  // ------- Screen 1 -------
  screen1Root: {
    flex: 1,
    overflow: 'hidden',
  },
  screen1DragArea: {
    flex: 1,
    minHeight: 1,
  },
  screen1DraggableContent: {
    flex: 1,
  },
  screen1TopSection: {
    paddingHorizontal: Spacing['8'],
    paddingTop: Spacing['2'],
  },
  screen1Benefits: {
    ...Typography.bodyMd,
    textAlign: 'center',
    marginTop: Spacing['3'],
  },
  screen1DeviceWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: MOCKUP_TOP_PADDING,
  },
  screen1Gradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    // Covers the floor-height frame that overflows the page, so the fade
    // and the frame it hides stay in lockstep.
    height: MOCKUP_MIN_HEIGHT,
  },

  // ------- Screen 2 -------
  screen2Root: {
    flexGrow: 1,
    paddingVertical: Spacing['6'],
    paddingHorizontal: Page.gutter,
    justifyContent: 'center',
    alignItems: 'center',
  },
  screen2Content: {
    alignItems: 'center',
  },

  // ------- Shared Headlines -------
  headline: {
    ...Type.block.title['2xl'],
    letterSpacing: Tracking.snug,
  },

  // ------- Device bezel (Screen 1) -------
  deviceBezel: {
    alignSelf: 'center',
    borderWidth: Stroke.line,
    // The drawn phone's own corner, not a UI radius.
    // eslint-disable-next-line unfold/design-tokens
    borderRadius: 36,
    overflow: 'hidden',
  },
  deviceInner: {
    // The bezel carries the computed width/height (9:19.5); fill it.
    width: '100%',
    height: '100%',
    backgroundColor: DarkColors.backgroundElevated,
    // overflow:hidden on the parent deviceBezel already clips to the 36px
    // radius, but Android can leak native video surfaces past rounded
    // borders — give the inner its own matching clip as defense in depth.
    overflow: 'hidden',
  },
  deviceVideo: {
    width: '100%',
    height: '100%',
  },

  // ------- Bell (Screen 2) -------
  bellContainer: {
    alignItems: 'center',
  },
  bellLottie: {
    width: 160,
    height: 160,
  },

  // ------- Screen 3 -------
  screen3Content: {
    flexGrow: 1,
    paddingHorizontal: Page.gutter,
    paddingTop: Spacing['3'],
    paddingBottom: Spacing['4'],
    gap: Spacing['5'],
  },
  screen3Header: {
    alignItems: 'center',
    gap: Spacing['2'],
  },
  screen3Headline: {
    ...Type.block.title.hero,
    letterSpacing: Tracking.snug,
    textAlign: 'center',
    marginTop: Spacing['2'],
  },
  keptContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: Page.gutter,
    paddingBottom: Spacing['4'],
    gap: Spacing['4'],
  },
  keptWords: {
    gap: Spacing['3'],
  },
  keptLine: {
    ...Type.block.text.body,
    textAlign: 'center',
  },
  // Social proof caption — sits just above the testimonial card carousel so
  // it reads as a caption attached to the quotes.
  socialProofCaption: {
    alignItems: 'center',
    marginTop: Spacing['4'],
  },

  // ------- Stacked card carousel -------
  stackCarouselWrapper: {
    alignItems: 'center',
  },
  stackContainer: {
    width: '100%',
    height: STACK_CARD_HEIGHT,
    position: 'relative',
  },
  stackCard: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    borderRadius: Corner.card,
    padding: Spacing['4'],
  },
  stackDotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing['1.5'],
    marginTop: Spacing['8'],
  },
  stackDot: {
    width: 5,
    height: 5,
    borderRadius: Radius.full,
  },

  // ------- Pricing -------
  pricingRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: Spacing['3'],
    rowGap: Spacing['5'],
    marginBottom: Spacing['1'],
    alignItems: 'stretch',
  },
  pricingCard: {
    borderRadius: Corner.card,
    paddingHorizontal: Spacing['4'],
    paddingVertical: Spacing['4'],
    justifyContent: 'center',
    minHeight: Size.touch,
    flexShrink: 0,
  },
  yearlyCardWrapper: {
    position: 'relative',
  },
  saveBadge: {
    position: 'absolute',
    top: -10,
    alignSelf: 'center',
    zIndex: Layer.above,
    paddingHorizontal: Spacing['2.5'],
    paddingVertical: Spacing['0.5'],
    borderRadius: Radius.full,
  },
  saveBadgeText: {
    ...Type.line.strong.micro,
  },

  // ------- Bottom CTA -------
  bottomSection: {
    paddingHorizontal: Page.gutter,
    paddingTop: Spacing['2'],
  },
  ctaContainer: {
    gap: 0,
  },
  pendingBlock: {
    alignItems: 'center',
    marginBottom: Spacing['2'],
  },
  pendingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing['1'],
  },
  noPaymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing['3'],
  },
  ctaButton: {
    minHeight: Size.touch,
    paddingVertical: Spacing['3.5'],
    borderRadius: Corner.buttonCompact,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  qaSkipButton: {
    alignSelf: 'center',
    marginTop: Spacing['1'],
  },
  qaSkipText: {
    ...Type.line.medium.xs,
    letterSpacing: Tracking.wide,
  },
  // Quiet text link: no background, no border, no accent. Colour is applied
  // inline from colors.textMuted so it never reads as a second CTA.
  decideLaterButton: {
    alignSelf: 'center',
    marginTop: Spacing['2.5'],
    paddingHorizontal: Spacing['3'],
    paddingVertical: Spacing['1.5'],
  },
});
