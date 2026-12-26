/**
 * The onboarding paywall used to be the one screen a person could not leave:
 * the stack disables the back gesture, there is no close control, and the only
 * exits were a purchase, a lucky restore, or force-quitting the app. These
 * cover the "I'll decide later" exit — final page only, every build, and
 * present even when offerings never loaded.
 */

import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import type { ColorTheme } from '@/constants/colors';
import {
  MOCKUP_BOTTOM_CLEARANCE,
  MOCKUP_TOP_PADDING,
  PAYWALL_DRAG_DOWNWARD_PEAK,
} from '@/lib/paywall-mockup-size';

const renderer = require('react-test-renderer');
const { act } = renderer;

const mockIsQaToolsEnabled = jest.fn(() => false);
const mockShouldRenderQaChrome = jest.fn(() => false);
const mockSimulateTrialPurchase = jest.fn();
const mockSetPendingPaywallGrant = jest.fn();

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chainable = () => {
    const anim: Record<string, unknown> = {};
    for (const method of ['duration', 'delay', 'easing', 'springify', 'build', 'withInitialValues']) {
      anim[method] = () => anim;
    }
    return anim;
  };
  const easingFn = () => 0;
  const Easing = {
    linear: easingFn,
    ease: easingFn,
    quad: easingFn,
    cubic: easingFn,
    sin: easingFn,
    bezier: () => ({ factory: () => easingFn }),
    in: () => easingFn,
    out: () => easingFn,
    inOut: () => easingFn,
  };
  return {
    __esModule: true,
    default: { View, ScrollView: require('react-native').ScrollView, createAnimatedComponent: (c: unknown) => c },
    FadeIn: chainable(),
    Easing,
    runOnJS: (fn: unknown) => fn,
    cancelAnimation: () => undefined,
    useReducedMotion: () => true,
    useSharedValue: (initial: unknown) => ({ value: initial }),
    useAnimatedScrollHandler: () => jest.fn(),
    useAnimatedStyle: (fn: () => unknown) => {
      try {
        return fn();
      } catch {
        return {};
      }
    },
    withSpring: (toValue: unknown) => toValue,
    withTiming: (toValue: unknown) => toValue,
    withRepeat: (animation: unknown) => animation,
  };
});

jest.mock('react-native-gesture-handler', () => {
  const { View } = require('react-native');
  const chainableGesture = () => {
    const gesture: Record<string, unknown> = {};
    for (const method of [
      'activeOffsetY',
      'activeOffsetX',
      'failOffsetX',
      'failOffsetY',
      'shouldCancelWhenOutside',
      'onUpdate',
      'onEnd',
      'onFinalize',
      'onBegin',
      'enabled',
    ]) {
      gesture[method] = () => gesture;
    }
    return gesture;
  };
  return {
    Gesture: { Pan: chainableGesture, Tap: chainableGesture, Simultaneous: chainableGesture },
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
    TouchableOpacity: require('react-native').TouchableOpacity,
    View,
  };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()) }));
jest.mock('@/lib/notifications', () => ({ MIDDAY_FALLBACK: { hour: 12, minute: 30 } }));
jest.mock('expo-image', () => ({ Image: 'ExpoImage' }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('lottie-react-native', () => ({ __esModule: true, default: 'LottieView' }));
jest.mock('expo-video', () => ({
  useVideoPlayer: (_source: unknown, setup?: (player: unknown) => void) => {
    const player = {
      loop: false,
      muted: false,
      bufferOptions: {},
      play: jest.fn(),
      pause: jest.fn(),
      replace: jest.fn(),
      addListener: jest.fn(() => ({ remove: jest.fn() })),
    };
    setup?.(player);
    return player;
  },
  VideoView: 'VideoView',
}));

let offerSheetProps: { visible?: boolean; onPurchaseSuccess?: (exit: { source: string; customerInfo: unknown }) => void } | null = null;
jest.mock('@/components/ExclusiveOfferSheet', () => ({
  ExclusiveOfferSheet: (props: { visible?: boolean; onPurchaseSuccess?: (exit: { source: string; customerInfo: unknown }) => void }) => {
    offerSheetProps = props;
    return null;
  },
}));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors, isDark: true }) }));
jest.mock('@/components/icons', () => ({ CheckIcon: () => null }));

// @/components/ui re-exports Button -> theme -> expo-system-ui (untransformed
// ESM in node_modules). Only alpha() is needed here.
jest.mock('@/components/ui', () => ({
  alpha: (color: string, opacity: number) => `${color}${opacity}`,
}));

jest.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ fetchQuery: jest.fn(), invalidateQueries: jest.fn() }),
}));

const mockPurchasePackage = jest.fn();
const mockRestorePurchases = jest.fn();
const mockWaitForUnfoldPremiumEntitlement = jest.fn();
const mockSyncTrialEndingNotification = jest.fn((..._args: unknown[]) => Promise.resolve());
const mockAskNotificationPermissionInContext = jest.fn((..._args: unknown[]) => Promise.resolve('granted'));
const mockReadNotificationPermissionState = jest.fn((..._args: unknown[]) => Promise.resolve('granted'));

jest.mock('@/lib/revenuecatClient', () => ({
  POST_PURCHASE_ENTITLEMENT_WAIT_MS: 10_000,
  getOfferings: jest.fn(),
  purchasePackage: (...args: unknown[]) => mockPurchasePackage(...args),
  restorePurchases: (...args: unknown[]) => mockRestorePurchases(...args),
  waitForUnfoldPremiumEntitlement: (...args: unknown[]) => mockWaitForUnfoldPremiumEntitlement(...args),
}));

jest.mock('@/lib/trial-notification', () => ({
  syncTrialEndingNotification: (...args: unknown[]) => mockSyncTrialEndingNotification(...args),
}));

jest.mock('@/lib/notification-ask', () => ({
  askNotificationPermissionInContext: (...args: unknown[]) => mockAskNotificationPermissionInContext(...args),
  readNotificationPermissionState: (...args: unknown[]) => mockReadNotificationPermissionState(...args),
}));

jest.mock('@/lib/mmkv-storage', () => ({
  mmkvStorage: { getItem: jest.fn(() => null), setItem: jest.fn(), removeItem: jest.fn() },
}));

jest.mock('@/lib/qa-tools', () => ({
  isQaToolsEnabled: () => mockIsQaToolsEnabled(),
  shouldRenderQaChrome: () => mockShouldRenderQaChrome(),
}));
jest.mock('@/lib/qa-simulated-trial', () => ({
  QA_TRIAL_LENGTH_OPTIONS: [{ label: '3 days', trialLengthMs: 259_200_000 }],
  simulateTrialPurchase: (...args: unknown[]) => mockSimulateTrialPurchase(...args),
}));
jest.mock('@/lib/ui-state', () => ({
  useUIState: {
    getState: () => ({ setPendingPaywallGrant: mockSetPendingPaywallGrant }),
  },
}));

jest.mock('@/lib/push-notification-helpers', () => ({
  LEGAL_LINKS: { terms: 'https://example.test/terms', privacy: 'https://example.test/privacy' },
}));

// eslint-disable-next-line import/first -- component import must run after Jest module mocks are registered.
import { ThreeStepPaywall } from '../onboarding/ThreeStepPaywall';
// eslint-disable-next-line import/first -- same ordering constraint as above.
import {
  PAYWALL_ENTITLEMENT_PENDING_CUE,
  PAYWALL_ENTITLEMENT_PENDING_MESSAGE,
  PAYWALL_GENERIC_ERROR_MESSAGE,
  PAYWALL_PURCHASE_TIMEOUT_MESSAGE,
} from '@/lib/paywall-guardrails';
// eslint-disable-next-line import/first -- same ordering constraint as above.
import * as Haptics from 'expo-haptics';
// eslint-disable-next-line import/first -- same ordering constraint as above.
import { Touch } from '@/lib/haptics';

const mockGetPermissionsAsync = jest.fn(async (..._args: unknown[]) => ({ status: 'granted' }));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: (...args: unknown[]) => mockGetPermissionsAsync(...args),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  setNotificationHandler: jest.fn(),
}));


const colors = {
  accent: '#C8A55C',
  background: '#111111',
  backgroundElevated: '#1A1712',
  text: '#F6EFE3',
  textMuted: '#B8AA96',
  textSubtle: '#8D806D',
  textHint: '#6B5F4E',
  border: '#3A3328',
  borderStrong: '#514635',
  error: '#D9534F',
} as unknown as ColorTheme;

const DECIDE_LATER_LABEL = "I'll decide later";

function baseProps(overrides: Record<string, unknown> = {}) {
  return {
    colors,
    isDark: true,
    yearlyPackage: undefined,
    monthlyPackage: undefined,
    yearlyPrice: '$59.99',
    monthlyPrice: '$9.99',
    yearlyRaw: 59.99,
    monthlyRaw: 9.99,
    trialDuration: '7 days',
    trialDays: 7,
    // hasFreeTrial false keeps the flow at two pages, so one CTA press reaches
    // the final page without depending on the trial-reminder screen.
    hasFreeTrial: false,
    offeringsReady: true,
    onRetryOfferings: jest.fn(),
    onPurchaseSuccess: jest.fn(),
    onSkip: jest.fn(),
    onDecideLater: jest.fn(),
    isCovered: false,
    keepsFirstDays: false,
    companionName: 'Theo',
    ...overrides,
  };
}

async function render(props: Record<string, unknown>) {
  let tree: any;
  await act(async () => {
    tree = renderer.create(<ThreeStepPaywall {...(props as any)} />);
  });
  return tree;
}

// A TouchableOpacity forwards its props down, so one control matches at
// several depths. `deep: false` keeps only the outermost match per control.
function findByLabel(tree: any, label: string) {
  return tree.root.findAll(
    (n: any) => n.props?.accessibilityLabel === label && typeof n.props?.onPress === 'function',
    { deep: false },
  );
}

function primaryCTA(tree: any) {
  const cta = tree.root.findAll(
    (n: any) => n.props?.testID === 'paywall-primary-cta' && typeof n.props?.onPress === 'function',
  )[0];
  if (!cta) throw new Error('primary CTA not found');
  return cta;
}

// Presses through onPress directly, so a `disabled` prop is not honoured
// here; a test that needs the control inert asserts the prop and the handler.
function pressPrimaryCTA(tree: any) {
  const cta = primaryCTA(tree);
  return act(async () => {
    cta.props.onPress();
  });
}

const entitledCustomerInfo = {
  entitlements: { active: { 'Unfold Premium': { identifier: 'Unfold Premium' } } },
};
const unentitledCustomerInfo = { entitlements: { active: {} } };

function findText(tree: any, text: string) {
  return tree.root.findAll((n: any) => n.props?.children === text);
}

/** Style colour of the outermost Text node rendering exactly `text`. */
function textColor(tree: any, text: string): string | undefined {
  const node = findText(tree, text)[0];
  const style = node?.props?.style;
  return Array.isArray(style) ? style.find((s: any) => s?.color)?.color : style?.color;
}

function notificationHaptics(): unknown[] {
  return (Haptics.notificationAsync as jest.Mock).mock.calls.map((call) => call[0]);
}

/** A wait the test settles by hand, standing in for the SDK listener + poll. */
function deferredEntitlementWait() {
  let resolve!: (value: unknown) => void;
  const promise = new Promise<unknown>((r) => {
    resolve = r;
  });
  mockWaitForUnfoldPremiumEntitlement.mockReturnValue(promise);
  return {
    resolve: (value: unknown) => act(async () => {
      resolve(value);
    }),
    signal: (callIndex = 0): AbortSignal =>
      mockWaitForUnfoldPremiumEntitlement.mock.calls[callIndex][1].signal,
  };
}

/**
 * Jordan (App Store 1.1.0): "after accepting the offer for the trial it takes
 * me back to the free trial page" / "I had to tap restore purchases to get
 * through it". The paywall had one exit and every other terminal branch of a
 * completed purchase left the person on it.
 */
describe('ThreeStepPaywall purchase advances exactly once', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsQaToolsEnabled.mockReturnValue(false);
    mockShouldRenderQaChrome.mockReturnValue(false);
    mockWaitForUnfoldPremiumEntitlement.mockReturnValue(new Promise(() => {}));
    mockSyncTrialEndingNotification.mockResolvedValue(undefined);
  });

  // hasFreeTrial false is two pages: one CTA press reaches the final page, the
  // next one purchases. yearlyPackage present keeps the handler off fetchQuery.
  async function renderOnFinalPage(overrides: Record<string, unknown> = {}) {
    const props = baseProps({ yearlyPackage: { identifier: '$rc_annual' }, ...overrides });
    const tree = await render(props);
    await pressPrimaryCTA(tree);
    return { tree, props };
  }

  it('advances once on an entitled result even when the notification sync rejects', async () => {
    mockPurchasePackage.mockResolvedValue({ ok: true, data: entitledCustomerInfo });
    mockSyncTrialEndingNotification.mockRejectedValue(new Error('getCustomerInfo hung'));
    const { tree, props } = await renderOnFinalPage();

    await pressPrimaryCTA(tree);

    expect(props.onPurchaseSuccess).toHaveBeenCalledTimes(1);
    expect(mockSyncTrialEndingNotification).toHaveBeenCalledTimes(1);
    expect(findText(tree, PAYWALL_GENERIC_ERROR_MESSAGE)).toHaveLength(0);
    expect(findText(tree, PAYWALL_ENTITLEMENT_PENDING_MESSAGE)).toHaveLength(0);
  });

  it('navigates before the notification sync starts, never after it', async () => {
    const order: string[] = [];
    mockPurchasePackage.mockResolvedValue({ ok: true, data: entitledCustomerInfo });
    mockSyncTrialEndingNotification.mockImplementation(() => {
      order.push('sync');
      return new Promise(() => {});
    });
    const { tree, props } = await renderOnFinalPage({
      onPurchaseSuccess: jest.fn(() => order.push('advance')),
    });

    await pressPrimaryCTA(tree);

    expect(props.onPurchaseSuccess).toHaveBeenCalledTimes(1);
    expect(order).toEqual(['advance', 'sync']);
  });

  it('advances only once when a restore lands after a successful purchase', async () => {
    mockPurchasePackage.mockResolvedValue({ ok: true, data: entitledCustomerInfo });
    mockRestorePurchases.mockResolvedValue({ ok: true, data: entitledCustomerInfo });
    const { tree, props } = await renderOnFinalPage();

    await pressPrimaryCTA(tree);
    await act(async () => {
      findByLabel(tree, 'Restore purchases')[0].props.onPress();
    });

    expect(props.onPurchaseSuccess).toHaveBeenCalledTimes(1);
  });

  it('shows the timeout copy as a neutral pending state, not the generic error, on a client-side timeout', async () => {
    mockPurchasePackage.mockResolvedValue({ ok: false, reason: 'timeout', error: new Error('timed out') });
    const wait = deferredEntitlementWait();
    const { tree, props } = await renderOnFinalPage();

    await pressPrimaryCTA(tree);

    expect(props.onPurchaseSuccess).not.toHaveBeenCalled();
    expect(findText(tree, PAYWALL_PURCHASE_TIMEOUT_MESSAGE).length).toBeGreaterThan(0);
    expect(textColor(tree, PAYWALL_PURCHASE_TIMEOUT_MESSAGE)).not.toBe(colors.error);
    expect(findText(tree, PAYWALL_ENTITLEMENT_PENDING_CUE).length).toBeGreaterThan(0);
    expect(findText(tree, PAYWALL_GENERIC_ERROR_MESSAGE)).toHaveLength(0);
    expect(notificationHaptics()).not.toContain('error');

    // The wait gave up: the timeout copy becomes the error-slot verdict.
    await wait.resolve(null);
    expect(findText(tree, PAYWALL_ENTITLEMENT_PENDING_CUE)).toHaveLength(0);
    expect(textColor(tree, PAYWALL_PURCHASE_TIMEOUT_MESSAGE)).toBe(colors.error);
    expect(props.onPurchaseSuccess).not.toHaveBeenCalled();
  });

  it('renders the pending grant as "finishing up", not as an error', async () => {
    mockPurchasePackage.mockResolvedValue({ ok: true, data: unentitledCustomerInfo });
    deferredEntitlementWait();
    const { tree, props } = await renderOnFinalPage();

    await pressPrimaryCTA(tree);

    expect(props.onPurchaseSuccess).not.toHaveBeenCalled();
    expect(findText(tree, PAYWALL_ENTITLEMENT_PENDING_CUE).length).toBeGreaterThan(0);
    expect(findText(tree, PAYWALL_ENTITLEMENT_PENDING_MESSAGE).length).toBeGreaterThan(0);
    expect(textColor(tree, PAYWALL_ENTITLEMENT_PENDING_MESSAGE)).toBe(colors.textMuted);
    expect(textColor(tree, PAYWALL_ENTITLEMENT_PENDING_MESSAGE)).not.toBe(colors.error);
    expect(notificationHaptics()).toEqual([]);
    expect(mockWaitForUnfoldPremiumEntitlement).toHaveBeenCalledTimes(1);
    expect(mockWaitForUnfoldPremiumEntitlement.mock.calls[0][0]).toBe(10_000);
  });

  it('advances without Restore when the entitlement arrives late through the bounded wait', async () => {
    mockPurchasePackage.mockResolvedValue({ ok: true, data: unentitledCustomerInfo });
    const amen = jest.spyOn(Touch, 'amen');
    const wait = deferredEntitlementWait();
    const { tree, props } = await renderOnFinalPage();

    await pressPrimaryCTA(tree);
    expect(props.onPurchaseSuccess).not.toHaveBeenCalled();

    await wait.resolve(entitledCustomerInfo);

    expect(props.onPurchaseSuccess).toHaveBeenCalledTimes(1);
    expect(amen).toHaveBeenCalledTimes(1);
    expect(notificationHaptics()).toEqual([]);
    expect(findText(tree, PAYWALL_ENTITLEMENT_PENDING_CUE)).toHaveLength(0);
  });

  it('moves the pending copy to the error slot with its Restore guidance when the wait gives up', async () => {
    mockPurchasePackage.mockResolvedValue({ ok: true, data: unentitledCustomerInfo });
    const wait = deferredEntitlementWait();
    const { tree, props } = await renderOnFinalPage();

    await pressPrimaryCTA(tree);
    await wait.resolve(null);

    expect(props.onPurchaseSuccess).not.toHaveBeenCalled();
    expect(findText(tree, PAYWALL_ENTITLEMENT_PENDING_CUE)).toHaveLength(0);
    expect(findText(tree, PAYWALL_ENTITLEMENT_PENDING_MESSAGE).length).toBeGreaterThan(0);
    expect(PAYWALL_ENTITLEMENT_PENDING_MESSAGE).toContain('tap Restore');
    expect(textColor(tree, PAYWALL_ENTITLEMENT_PENDING_MESSAGE)).toBe(colors.error);
    expect(notificationHaptics()).toEqual(['warning']);
    // One bounded wait only — nothing re-arms a listener after it gave up.
    expect(mockWaitForUnfoldPremiumEntitlement).toHaveBeenCalledTimes(1);
  });

  it('aborts the entitlement wait when the paywall unmounts, so no listener outlives it', async () => {
    mockPurchasePackage.mockResolvedValue({ ok: true, data: unentitledCustomerInfo });
    const wait = deferredEntitlementWait();
    const { tree, props } = await renderOnFinalPage();

    await pressPrimaryCTA(tree);
    expect(wait.signal().aborted).toBe(false);

    await act(async () => {
      tree.unmount();
    });

    expect(wait.signal().aborted).toBe(true);
    // A grant that lands after unmount must not advance a dead screen.
    await wait.resolve(entitledCustomerInfo);
    expect(props.onPurchaseSuccess).not.toHaveBeenCalled();
  });

  it('keeps one entitlement wait through a parent re-render that hands over a new onPurchaseSuccess', async () => {
    mockPurchasePackage.mockResolvedValue({ ok: true, data: unentitledCustomerInfo });
    const wait = deferredEntitlementWait();
    const { tree, props } = await renderOnFinalPage();

    await pressPrimaryCTA(tree);
    expect(mockWaitForUnfoldPremiumEntitlement).toHaveBeenCalledTimes(1);

    // onboarding.tsx passes an inline arrow, so every parent render is a new
    // prop. The wait, and the listener inside it, must survive that.
    const latestOnPurchaseSuccess = jest.fn();
    await act(async () => {
      tree.update(<ThreeStepPaywall {...({ ...props, onPurchaseSuccess: latestOnPurchaseSuccess } as any)} />);
    });

    expect(mockWaitForUnfoldPremiumEntitlement).toHaveBeenCalledTimes(1);
    expect(wait.signal().aborted).toBe(false);

    // The grant advances through the newest callback, not the one it started with.
    await wait.resolve(entitledCustomerInfo);
    expect(latestOnPurchaseSuccess).toHaveBeenCalledTimes(1);
    expect(props.onPurchaseSuccess).not.toHaveBeenCalled();
  });

  it('keeps the primary CTA inert while the grant is pending, so a second tap cannot abort the wait', async () => {
    mockPurchasePackage.mockResolvedValue({ ok: true, data: unentitledCustomerInfo });
    const wait = deferredEntitlementWait();
    const { tree, props } = await renderOnFinalPage();

    await pressPrimaryCTA(tree);
    expect(mockPurchasePackage).toHaveBeenCalledTimes(1);
    expect(primaryCTA(tree).props.disabled).toBe(true);

    // Jordan's dead end: a second purchase aborted the wait and dropped its
    // listener, re-opened the store sheet for a product the person already
    // owned, and left Restore purchases as the only exit.
    await pressPrimaryCTA(tree);

    expect(mockPurchasePackage).toHaveBeenCalledTimes(1);
    expect(wait.signal().aborted).toBe(false);
    expect(findText(tree, PAYWALL_ENTITLEMENT_PENDING_CUE).length).toBeGreaterThan(0);
    expect(findText(tree, PAYWALL_GENERIC_ERROR_MESSAGE)).toHaveLength(0);
    expect(notificationHaptics()).toEqual([]);

    // The one wait still owns the exit.
    await wait.resolve(entitledCustomerInfo);
    expect(props.onPurchaseSuccess).toHaveBeenCalledTimes(1);
  });

  it('re-enables the primary CTA after the wait gives up, and a new attempt gets its own wait', async () => {
    mockPurchasePackage.mockResolvedValue({ ok: true, data: unentitledCustomerInfo });
    const firstWait = deferredEntitlementWait();
    const { tree } = await renderOnFinalPage();

    await pressPrimaryCTA(tree);
    await firstWait.resolve(null);
    expect(primaryCTA(tree).props.disabled).toBe(false);
    expect(textColor(tree, PAYWALL_ENTITLEMENT_PENDING_MESSAGE)).toBe(colors.error);

    const secondWait = deferredEntitlementWait();
    await pressPrimaryCTA(tree);

    expect(mockPurchasePackage).toHaveBeenCalledTimes(2);
    expect(mockWaitForUnfoldPremiumEntitlement).toHaveBeenCalledTimes(2);
    // The given-up wait released its signal when pending cleared; the fresh
    // attempt listens on its own, live signal.
    expect(firstWait.signal(0).aborted).toBe(true);
    expect(secondWait.signal(1).aborted).toBe(false);
    // Back in the neutral pending state: the Restore guidance has left the
    // error slot and the CTA is inert again.
    expect(findText(tree, PAYWALL_ENTITLEMENT_PENDING_CUE).length).toBeGreaterThan(0);
    expect(textColor(tree, PAYWALL_ENTITLEMENT_PENDING_MESSAGE)).toBe(colors.textMuted);
    expect(primaryCTA(tree).props.disabled).toBe(true);
  });

  it('does not advance or wait on a plain SDK error', async () => {
    mockPurchasePackage.mockResolvedValue({ ok: false, reason: 'sdk_error', error: new Error('boom') });
    const { tree, props } = await renderOnFinalPage();

    await pressPrimaryCTA(tree);

    expect(props.onPurchaseSuccess).not.toHaveBeenCalled();
    expect(mockWaitForUnfoldPremiumEntitlement).not.toHaveBeenCalled();
    expect(findText(tree, PAYWALL_ENTITLEMENT_PENDING_CUE)).toHaveLength(0);
    expect(findText(tree, PAYWALL_GENERIC_ERROR_MESSAGE).length).toBeGreaterThan(0);
    expect(textColor(tree, PAYWALL_GENERIC_ERROR_MESSAGE)).toBe(colors.error);
    expect(notificationHaptics()).toEqual(['error']);
  });
});

describe('ThreeStepPaywall decide-later exit', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsQaToolsEnabled.mockReturnValue(false);
  });

  it('does not render the decide-later control on a non-final page', async () => {
    const tree = await render(baseProps());

    expect(findByLabel(tree, DECIDE_LATER_LABEL)).toHaveLength(0);
  });

  it('renders the decide-later control on the final page and calls onDecideLater when pressed', async () => {
    const props = baseProps();
    const tree = await render(props);

    await pressPrimaryCTA(tree);

    const controls = findByLabel(tree, DECIDE_LATER_LABEL);
    expect(controls).toHaveLength(1);
    expect(controls[0].props.accessibilityRole).toBe('button');

    await act(async () => {
      controls[0].props.onPress();
    });

    expect(props.onDecideLater).toHaveBeenCalledTimes(1);
    expect(props.onSkip).not.toHaveBeenCalled();
    expect(props.onPurchaseSuccess).not.toHaveBeenCalled();
  });

  it('renders the decide-later control in a non-QA build, separately from the QA skip button', async () => {
    const tree = await render(baseProps());
    await pressPrimaryCTA(tree);

    expect(findByLabel(tree, DECIDE_LATER_LABEL)).toHaveLength(1);
    expect(findByLabel(tree, 'Continue without premium for QA')).toHaveLength(0);
  });

  it('still renders the decide-later control when offerings failed to load', async () => {
    // The most trapped person of all: no price on screen, no way out.
    const tree = await render(baseProps({ offeringsReady: false }));
    await pressPrimaryCTA(tree);

    expect(findByLabel(tree, 'Try loading the plans again')).toHaveLength(1);
    expect(findByLabel(tree, DECIDE_LATER_LABEL)).toHaveLength(1);
  });

  it('styles the control as a quiet muted text link with no background or border', async () => {
    const tree = await render(baseProps());
    await pressPrimaryCTA(tree);

    const control = findByLabel(tree, DECIDE_LATER_LABEL)[0];
    const style = Object.assign({}, ...[control.props.style].flat(Infinity).filter(Boolean));
    expect(style.backgroundColor ?? 'transparent').toBe('transparent');
    expect(style.borderWidth ?? 0).toBe(0);

    const usesMutedInk = control
      .findAllByType(require('react-native').Text)
      .some((node: any) =>
        [node.props.style]
          .flat(Infinity)
          .filter(Boolean)
          .some((entry: any) => entry.color === require('@/constants/colors').DarkColors.textMuted),
      );
    expect(usesMutedInk).toBe(true);
  });
});

/** The label inside the primary CTA. */
function primaryCTALabel(tree: any): string | undefined {
  return primaryCTA(tree).findAll((n: any) => typeof n.props?.children === 'string')[0]?.props.children;
}

// 1.1.18 release smoke (F02): page 1 said "Start Free Trial" but only moved to
// page 2. The trial starts on the pricing page, so only that page asks for it.
describe('ThreeStepPaywall for a reader with three free days', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsQaToolsEnabled.mockReturnValue(false);
    mockShouldRenderQaChrome.mockReturnValue(false);
  });

  it('is one page that says they keep the days, and goes on to them without a purchase', async () => {
    const props = baseProps({ keepsFirstDays: true });
    const tree = await render(props);

    expect(findText(tree, 'Three days are yours.\nThe rest is waiting.').length).toBeGreaterThan(0);
    expect(findText(tree, 'I\'ll decide later')).toHaveLength(0);
    act(() => findByLabel(tree, 'Start with my three days')[0].props.onPress());
    expect(props.onDecideLater).toHaveBeenCalledTimes(1);
    expect(mockPurchasePackage).not.toHaveBeenCalled();
  });

  it('darkens the field to both edges of the window, and scrolls there so nothing cuts it off', async () => {
    const tree = await render(baseProps({ keepsFirstDays: true }));
    const { width } = Dimensions.get('window');
    const styleOf = (testID: string, prop = 'style') => StyleSheet.flatten(tree.root.findAll((node: { props?: { testID?: string } }) => node.props?.testID === testID)[0].props[prop]);
    expect(styleOf('kept-page-ground')).toMatchObject({ position: 'absolute', left: -width, right: -width });
    expect(styleOf('paywall-pricing-content')).toMatchObject({ marginHorizontal: -width });
    expect(styleOf('paywall-pricing-content', 'contentContainerStyle')).toMatchObject({ paddingHorizontal: width });
  });

  it('starts the free trial from its first page', async () => {
    const tree = await render(baseProps({ keepsFirstDays: true, hasFreeTrial: true }));
    expect(primaryCTALabel(tree)).toBe('Start my free trial');
  });
});

describe('ThreeStepPaywall CTA copy with a free trial', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsQaToolsEnabled.mockReturnValue(false);
    mockShouldRenderQaChrome.mockReturnValue(false);
  });

  it('says Continue on page 1 and asks to start the trial only on the last page', async () => {
    const tree = await render(baseProps({ hasFreeTrial: true }));

    expect(primaryCTALabel(tree)).toBe('Continue');
    expect(findText(tree, 'Start Free Trial')).toHaveLength(0);

    await pressPrimaryCTA(tree);
    expect(primaryCTALabel(tree)).toBe('See your free trial');

    await pressPrimaryCTA(tree);
    expect(primaryCTALabel(tree)).toBe('Start my free trial');
    expect(mockPurchasePackage).not.toHaveBeenCalled();
  });
});

/** Spoken labels of the text nodes that carry one. */
function headlineLabels(tree: any): string[] {
  return tree.root
    .findAll(
      (n: any) => typeof n.props?.accessibilityLabel === 'string' && typeof n.props?.children === 'string',
      { deep: false },
    )
    .map((n: any) => n.props.accessibilityLabel);
}

// 1.1.18 release smoke (F04): VoiceOver joined the words around each hard line
// break ("tryUnfold", "beforeyour", "personalBible experiencein").
describe('ThreeStepPaywall headline labels', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsQaToolsEnabled.mockReturnValue(false);
    mockShouldRenderQaChrome.mockReturnValue(false);
  });

  it('reads every trial-path headline with normal spaces', async () => {
    const tree = await render(baseProps({ hasFreeTrial: true }));
    expect(headlineLabels(tree)).toContain('We want you to try Unfold for free.');

    await pressPrimaryCTA(tree);
    expect(headlineLabels(tree)).toContain("We'll remind you before your free trial ends");

    await pressPrimaryCTA(tree);
    expect(headlineLabels(tree)).toContain('The most personal Bible experience in the world');
  });

  it('reads the no-trial headline with normal spaces', async () => {
    const tree = await render(baseProps({ hasFreeTrial: false }));
    expect(headlineLabels(tree)).toContain('Unlock everything Unfold can do.');
  });

  it.each([true, false])('says what Premium gives on the first page (free trial: %s)', async (hasFreeTrial) => {
    const tree = await render(baseProps({ hasFreeTrial }));
    expect(headlineLabels(tree)).toContain(
      'Unlimited series and companion chats, plus daily check-ins.',
    );
  });
});

const PERMISSION_REASON = 'Allow notifications to get this reminder.';

// 1.1.18 release smoke (F08): page 2 promised a reminder before the trial
// ends, but onboarding never asked for notification permission, so the
// reminder was skipped.
describe('ThreeStepPaywall trial reminder permission', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsQaToolsEnabled.mockReturnValue(false);
    mockShouldRenderQaChrome.mockReturnValue(false);
    mockAskNotificationPermissionInContext.mockResolvedValue('granted');
    mockReadNotificationPermissionState.mockResolvedValue('undetermined');
  });

  async function renderOnReminderPage() {
    const tree = await render(baseProps({ hasFreeTrial: true }));
    await pressPrimaryCTA(tree);
    return tree;
  }

  it('says why it will ask while the permission is undecided', async () => {
    const tree = await renderOnReminderPage();

    expect(findText(tree, PERMISSION_REASON).length).toBeGreaterThan(0);
  });

  it('shows no reason when the permission is already decided', async () => {
    mockReadNotificationPermissionState.mockResolvedValue('granted');
    const tree = await renderOnReminderPage();

    expect(findText(tree, PERMISSION_REASON)).toHaveLength(0);
  });

  it('moves on without asking when the permission is already decided', async () => {
    mockReadNotificationPermissionState.mockResolvedValue('denied');
    const tree = await renderOnReminderPage();

    await pressPrimaryCTA(tree);
    expect(mockAskNotificationPermissionInContext).not.toHaveBeenCalled();
    expect(primaryCTALabel(tree)).toBe('Start my free trial');
  });

  it('asks once from the page 2 button and moves to page 3 after any answer', async () => {
    let answer!: () => void;
    mockAskNotificationPermissionInContext.mockReturnValue(new Promise<string>((resolve) => {
      answer = () => resolve('denied');
    }));
    const tree = await renderOnReminderPage();
    expect(mockAskNotificationPermissionInContext).not.toHaveBeenCalled();

    await pressPrimaryCTA(tree);
    await pressPrimaryCTA(tree);
    expect(mockAskNotificationPermissionInContext).toHaveBeenCalledTimes(1);
    expect(mockAskNotificationPermissionInContext).toHaveBeenCalledWith({ trigger: 'trial_reminder', registration: 'background' });
    expect(primaryCTALabel(tree)).toBe('See your free trial');

    await act(async () => {
      answer();
    });
    expect(primaryCTALabel(tree)).toBe('Start my free trial');
    expect(findText(tree, PERMISSION_REASON)).toHaveLength(0);
  });

  it('opens pricing without a purchase when the permission read fails', async () => {
    mockReadNotificationPermissionState.mockRejectedValue(new Error('permission read failed'));
    const tree = await renderOnReminderPage();
    expect(findText(tree, PERMISSION_REASON)).toHaveLength(0);

    await pressPrimaryCTA(tree);
    expect(mockAskNotificationPermissionInContext).not.toHaveBeenCalled();
    expect(primaryCTALabel(tree)).toBe('Start my free trial');
    expect(mockPurchasePackage).not.toHaveBeenCalled();
  });

  it('opens pricing without a purchase when the permission ask fails', async () => {
    mockAskNotificationPermissionInContext.mockRejectedValue(new Error('permission ask failed'));
    const tree = await renderOnReminderPage();

    await pressPrimaryCTA(tree);
    expect(mockAskNotificationPermissionInContext).toHaveBeenCalledTimes(1);
    expect(primaryCTALabel(tree)).toBe('Start my free trial');
    expect(mockPurchasePackage).not.toHaveBeenCalled();
  });

  it('does not ask on the no-trial path, which has no reminder page', async () => {
    const tree = await render(baseProps({ hasFreeTrial: false }));
    await pressPrimaryCTA(tree);

    expect(mockAskNotificationPermissionInContext).not.toHaveBeenCalled();
    expect(mockReadNotificationPermissionState).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Screen 1 phone mockup sizing. The bezel used to be sized from the window
// width alone (62% wide at 9:19.5), which made it taller than the page area on
// every supported iPhone, so the frame was always clipped in a straight line
// where the CTA block begins (Jordan's "cut at the bottom" report, 2026-09-04).
// ---------------------------------------------------------------------------

function findByTestId(tree: any, testID: string) {
  return tree.root.findAll((n: any) => n.props?.testID === testID, { deep: false });
}

function flatStyle(node: any): Record<string, any> {
  return Object.assign({}, ...[node.props.style].flat(Infinity).filter(Boolean));
}

async function layoutWrapper(tree: any, width: number, height: number) {
  const wrapper = findByTestId(tree, 'paywall-mockup-wrapper')[0];
  if (!wrapper) throw new Error('mockup wrapper not found');
  await act(async () => {
    wrapper.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width, height } } });
  });
}

const MOCKUP_ASPECT = 9 / 19.5;

describe('ThreeStepPaywall Screen 1 phone mockup sizing', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsQaToolsEnabled.mockReturnValue(false);
  });

  it('paints no frame before the wrapper has been measured', async () => {
    const tree = await render(baseProps({ hasFreeTrial: true }));

    expect(findByTestId(tree, 'paywall-mockup-wrapper')).toHaveLength(1);
    expect(findByTestId(tree, 'paywall-mockup-bezel')).toHaveLength(0);
    expect(findByTestId(tree, 'paywall-mockup-fade')).toHaveLength(0);
  });

  it('fits the frame inside the measured wrapper, no fade, when there is room (13 mini page area)', async () => {
    const tree = await render(baseProps({ hasFreeTrial: true }));
    await layoutWrapper(tree, 375, 500);

    const bezel = findByTestId(tree, 'paywall-mockup-bezel');
    expect(bezel).toHaveLength(1);
    const style = flatStyle(bezel[0]);
    // Wrapper paddingTop + the clearance above the CTA block (the clearance
    // also covers the drag gesture's downward peak).
    expect(style.height).toBeLessThanOrEqual(500 - MOCKUP_TOP_PADDING - MOCKUP_BOTTOM_CLEARANCE);
    expect(style.height).toBeGreaterThanOrEqual(260);
    expect(style.width).toBeCloseTo(style.height * MOCKUP_ASPECT, 6);
    expect(style.width).toBeLessThanOrEqual(375 * 0.62);
    expect(findByTestId(tree, 'paywall-mockup-fade')).toHaveLength(0);
  });

  it('floors the frame at the minimum height and fades it into the theme background when the page is too short', async () => {
    const tree = await render(baseProps({ hasFreeTrial: true }));
    await layoutWrapper(tree, 375, 200);

    const style = flatStyle(findByTestId(tree, 'paywall-mockup-bezel')[0]);
    expect(style.height).toBe(260);
    expect(style.width).toBeCloseTo(260 * MOCKUP_ASPECT, 6);

    const fade = findByTestId(tree, 'paywall-mockup-fade');
    expect(fade).toHaveLength(1);
    // The alpha mock stringifies as `${color}${opacity}`: every stop derives
    // from the theme background, none is a hardcoded grey.
    expect(fade[0].props.colors).toEqual([
      `${colors.background}0`,
      `${colors.background}0.85`,
      colors.background,
    ]);
  });

  it('keeps the frame bottom inside the page through a full downward pull (review must-fix 1)', async () => {
    const tree = await render(baseProps({ hasFreeTrial: true }));
    await layoutWrapper(tree, 375, 500);

    const style = flatStyle(findByTestId(tree, 'paywall-mockup-bezel')[0]);
    // screen1Root is overflow: 'hidden'; the frame bottom must not cross the
    // wrapper bottom even at the drag's +peak.
    expect(MOCKUP_TOP_PADDING + style.height + PAYWALL_DRAG_DOWNWARD_PEAK).toBeLessThanOrEqual(500);
  });

  it('re-fits the frame when the wrapper is re-measured (Dynamic Type change)', async () => {
    const tree = await render(baseProps({ hasFreeTrial: true }));
    await layoutWrapper(tree, 375, 500);
    const before = flatStyle(findByTestId(tree, 'paywall-mockup-bezel')[0]).height;

    await layoutWrapper(tree, 375, 420);
    const after = flatStyle(findByTestId(tree, 'paywall-mockup-bezel')[0]).height;

    expect(after).toBeLessThan(before);
    expect(after).toBeLessThanOrEqual(420 - MOCKUP_TOP_PADDING - MOCKUP_BOTTOM_CLEARANCE);
    expect(findByTestId(tree, 'paywall-mockup-fade')).toHaveLength(0);
  });
});

describe('ThreeStepPaywall testimonial layout changes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsQaToolsEnabled.mockReturnValue(false);
  });

  it('reserves the tallest review, then releases space after text becomes smaller without changing the selected plan', async () => {
    const tree = await render(baseProps());
    await pressPrimaryCTA(tree);
    await act(async () => {
      findByLabel(tree, 'Monthly plan, $9.99 per month')[0].props.onPress();
    });

    const reviews = tree.root.findAll(
      (node: any) => /^paywall-review-\d+$/.test(node.props?.testID ?? ''),
      { deep: false },
    );
    const measureReviews = async (heights: number[]) => {
      await act(async () => {
        reviews.forEach((review: any, index: number) => {
          review.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 327, height: heights[index] } } });
        });
      });
    };
    const stackHeight = () => flatStyle(findByTestId(tree, 'paywall-review-stack')[0]).height;

    expect(reviews.length).toBeGreaterThan(1);
    const enlarged = reviews.map((_: unknown, index: number) => 260 + index * 40);
    await measureReviews(enlarged);
    expect(stackHeight()).toBe(Math.max(...enlarged));

    await act(async () => {
      reviews[0].props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 327, height: 180 } } });
    });
    expect(stackHeight()).toBe(Math.max(...enlarged));

    const smaller = reviews.map((_: unknown, index: number) => 150 + index * 10);
    await measureReviews(smaller);
    expect(stackHeight()).toBe(Math.max(...smaller));
    expect(findByLabel(tree, 'Monthly plan, $9.99 per month')[0].props.accessibilityState.checked).toBe(true);
    expect(mockPurchasePackage).not.toHaveBeenCalled();
    await act(async () => tree.unmount());
  });
});

describe('the reader quotes with VoiceOver', () => {
  it('reads one quote at a time and says the next one when it comes forward', async () => {
    const announce = jest
      .spyOn(jest.requireActual('react-native').AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {});
    const tree = await render(baseProps());
    await pressPrimaryCTA(tree);
    const stack = () => findByTestId(tree, 'paywall-review-stack')[0].props;

    expect(stack().accessibilityLabel).toMatch(/^slotplayer25\.\., App Store review\. /);
    expect(stack().accessibilityLabel).not.toContain('AJ.22.B');
    expect(stack().accessibilityValue).toEqual({ text: '1 of 3' });

    await act(async () => { stack().onPress(); });
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce.mock.calls[0][0]).toMatch(/^AJ\.22\.B, App Store review\. /);

    announce.mockRestore();
    await act(async () => tree.unmount());
  });
});

describe('F4 ThreeStepPaywall verified exits', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsQaToolsEnabled.mockReturnValue(false);
    mockShouldRenderQaChrome.mockReturnValue(false);
    mockWaitForUnfoldPremiumEntitlement.mockReturnValue(new Promise(() => {}));
    mockSyncTrialEndingNotification.mockResolvedValue(undefined);
    offerSheetProps = null;
  });

  async function renderOnFinalPage(overrides: Record<string, unknown> = {}) {
    const props = baseProps({ yearlyPackage: { identifier: '$rc_annual' }, ...overrides });
    const tree = await render(props);
    await pressPrimaryCTA(tree);
    return { tree, props };
  }

  it('sends purchase, lateGrant, restore, and offer exits once with the same CustomerInfo', async () => {
    mockPurchasePackage.mockResolvedValue({ ok: true, data: entitledCustomerInfo });
    const { tree, props } = await renderOnFinalPage();
    await pressPrimaryCTA(tree);
    expect(props.onPurchaseSuccess).toHaveBeenCalledTimes(1);
    expect(props.onPurchaseSuccess).toHaveBeenCalledWith({
      source: 'purchase',
      customerInfo: entitledCustomerInfo,
    });
    expect(mockSyncTrialEndingNotification).toHaveBeenCalledWith(entitledCustomerInfo);

    await act(async () => tree.unmount());

    mockPurchasePackage.mockResolvedValue({ ok: true, data: unentitledCustomerInfo });
    const wait = deferredEntitlementWait();
    const late = await renderOnFinalPage();
    await pressPrimaryCTA(late.tree);
    await wait.resolve(entitledCustomerInfo);
    expect(late.props.onPurchaseSuccess).toHaveBeenCalledWith({
      source: 'lateGrant',
      customerInfo: entitledCustomerInfo,
    });
    await act(async () => late.tree.unmount());

    mockRestorePurchases.mockResolvedValue({ ok: true, data: entitledCustomerInfo });
    const restored = await renderOnFinalPage();
    await act(async () => {
      findByLabel(restored.tree, 'Restore purchases')[0].props.onPress();
    });
    expect(restored.props.onPurchaseSuccess).toHaveBeenCalledWith({
      source: 'restore',
      customerInfo: entitledCustomerInfo,
    });
    await act(async () => restored.tree.unmount());

    const offer = await renderOnFinalPage();
    expect(offerSheetProps?.onPurchaseSuccess).toEqual(expect.any(Function));
    await act(async () => {
      offerSheetProps?.onPurchaseSuccess?.({
        source: 'offer',
        customerInfo: entitledCustomerInfo,
      });
    });
    expect(offer.props.onPurchaseSuccess).toHaveBeenCalledWith({
      source: 'offer',
      customerInfo: entitledCustomerInfo,
    });
    await act(async () => offer.tree.unmount());
  });

  it('holds the offer back while another question lies over the plans', async () => {
    mockPurchasePackage.mockResolvedValue({ ok: false, reason: 'user_cancelled' });
    const { tree, props } = await renderOnFinalPage({ isCovered: true });
    await pressPrimaryCTA(tree);
    expect(offerSheetProps?.visible).toBe(false);

    await act(async () => {
      tree.update(<ThreeStepPaywall {...({ ...props, isCovered: false } as any)} />);
    });
    expect(offerSheetProps?.visible).toBe(true);
    await act(async () => tree.unmount());
  });

  it('does not call onPurchaseSuccess a second time', async () => {
    mockPurchasePackage.mockResolvedValue({ ok: true, data: entitledCustomerInfo });
    mockRestorePurchases.mockResolvedValue({ ok: true, data: entitledCustomerInfo });
    const { tree, props } = await renderOnFinalPage();
    await pressPrimaryCTA(tree);
    await act(async () => {
      findByLabel(tree, 'Restore purchases')[0].props.onPress();
    });
    expect(props.onPurchaseSuccess).toHaveBeenCalledTimes(1);
    await act(async () => tree.unmount());
  });

  it('syncs the trial notice with CustomerInfo even when the decision dependency throws', async () => {
    mockPurchasePackage.mockResolvedValue({ ok: true, data: entitledCustomerInfo });
    const { tree } = await renderOnFinalPage({
      onPurchaseSuccess: () => {
        throw new Error('decision dependency failed');
      },
    });
    await pressPrimaryCTA(tree);
    expect(mockSyncTrialEndingNotification).toHaveBeenCalledWith(entitledCustomerInfo);
    await act(async () => tree.unmount());
  });

  it('treats Restore after a pending purchase or a given-up wait as lateGrant', async () => {
    mockPurchasePackage.mockResolvedValue({ ok: true, data: unentitledCustomerInfo });
    mockRestorePurchases.mockResolvedValue({ ok: true, data: entitledCustomerInfo });
    const pending = deferredEntitlementWait();
    const first = await renderOnFinalPage();
    await pressPrimaryCTA(first.tree);
    await act(async () => {
      findByLabel(first.tree, 'Restore purchases')[0].props.onPress();
    });
    expect(first.props.onPurchaseSuccess).toHaveBeenCalledWith({
      source: 'lateGrant',
      customerInfo: entitledCustomerInfo,
    });
    await act(async () => first.tree.unmount());
    void pending;

    const timeoutWait = deferredEntitlementWait();
    const second = await renderOnFinalPage();
    await pressPrimaryCTA(second.tree);
    await timeoutWait.resolve(null);
    await act(async () => {
      findByLabel(second.tree, 'Restore purchases')[0].props.onPress();
    });
    expect(second.props.onPurchaseSuccess).toHaveBeenCalledWith({
      source: 'lateGrant',
      customerInfo: entitledCustomerInfo,
    });
    await act(async () => second.tree.unmount());
  });

  it('disables Decide later while pending and writes pendingPaywallGrant on armed unmount', async () => {
    mockPurchasePackage.mockResolvedValue({ ok: true, data: unentitledCustomerInfo });
    deferredEntitlementWait();
    const { tree, props } = await renderOnFinalPage();
    await pressPrimaryCTA(tree);

    const decide = findByLabel(tree, DECIDE_LATER_LABEL)[0];
    expect(decide.props.disabled).toBe(true);
    expect(decide.props.accessibilityState.disabled).toBe(true);
    await act(async () => {
      decide.props.onPress();
    });
    expect(props.onDecideLater).not.toHaveBeenCalled();

    await act(async () => {
      tree.unmount();
    });
    expect(mockSetPendingPaywallGrant).toHaveBeenCalledWith({
      surface: 'onboarding_paywall',
      entry: 'onboarding',
      setAtMs: expect.any(Number),
    });
  });
});

describe('L4 ThreeStepPaywall QA simulate control (P5)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsQaToolsEnabled.mockReturnValue(false);
    mockShouldRenderQaChrome.mockReturnValue(false);
  });

  it('renders no simulate control with QA off or capture mode on', async () => {
    const tree = await render(baseProps());
    await pressPrimaryCTA(tree);
    expect(findByLabel(tree, 'Simulate trial purchase')).toHaveLength(0);

    mockShouldRenderQaChrome.mockReturnValue(false);
    const capture = await render(baseProps());
    await pressPrimaryCTA(capture);
    expect(findByLabel(capture, 'Simulate trial purchase')).toHaveLength(0);
    await act(async () => {
      tree.unmount();
      capture.unmount();
    });
  });

  it('advances once with source purchase when the simulate control is pressed', async () => {
    mockShouldRenderQaChrome.mockReturnValue(true);
    mockSimulateTrialPurchase.mockImplementation(({ handle }: { handle: (exit: unknown) => void }) => {
      handle({ source: 'purchase', customerInfo: entitledCustomerInfo });
      return { ok: true };
    });
    const props = baseProps({ yearlyPackage: { identifier: '$rc_annual' } });
    const tree = await render(props);
    await pressPrimaryCTA(tree);
    const control = findByLabel(tree, 'Simulate trial purchase')[0];
    expect(control).toBeTruthy();
    await act(async () => {
      control.props.onPress();
    });
    expect(props.onPurchaseSuccess).toHaveBeenCalledTimes(1);
    expect(props.onPurchaseSuccess).toHaveBeenCalledWith({
      source: 'purchase',
      customerInfo: entitledCustomerInfo,
    });
    await act(async () => tree.unmount());
  });
});
