import { initializeAudioInterruptionHandling } from '@/lib/audio-interruption-events';
import { Touch } from '@/lib/haptics';
import { applyTouchSetting } from '@/lib/touch-setting';
import { DialogHost } from '@/components/ui/DialogHost';
import { RevealHandoffOverlay } from '@/components/reveal/RevealHandoffOverlay';
import { ThemeProvider as NavigationThemeProvider } from 'expo-router/react-navigation';
import { Stack, useNavigationContainerRef, usePathname, useRootNavigationState } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider, onlineManager, focusManager } from '@tanstack/react-query';
import NetInfo from '@react-native-community/netinfo';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { useFonts } from 'expo-font';

import { Colors, Fixed, DarkColors } from '@/constants/colors';
import { shouldLoadBundledFontsAtRuntime } from '@/constants/fonts';
import { ScreenChange } from '@/constants/animations';
import { LaterEntryNotifySheet } from '@/components/onboarding/LaterEntryNotifySheet';
import { onNotificationPermissionMaybeChanged } from '@/lib/notification-ask';
import { ensureDeviceCredential } from '@/lib/device-credential';
import { refreshRemoteConfig } from '@/lib/remote-config';
import * as SecureStore from 'expo-secure-store';
import { RecoveryScreen } from '@/components/RecoveryScreen';
import { isRecoverySession } from '@/lib/mmkv-storage';
import { ThemeProvider, useTheme } from '@/lib/theme';
import { useRevenueCatSync } from '@/hooks/useRevenueCatSync';
import { useCheckInNotifications } from '@/hooks/useCheckInNotifications';
import { registerCheckInBackgroundTopup } from '@/lib/check-in-background-task';
import { useDailyReminderSync } from '@/hooks/useDailyReminderSync';
import { useWidgetSync } from '@/hooks/useWidgetSync';
import { useActReminderSync } from '@/hooks/useActReminderSync';
import { useStreakReconcile } from '@/hooks/useStreakReconcile';
import { useUserProfileSync } from '@/hooks/useUserProfileSync';
import { useFullSyncPull } from '@/hooks/useFullSyncPull';
import { useSyncOutboxDrain } from '@/hooks/useSyncOutboxDrain';
import { logger } from '@/lib/logger';
import { useUnfoldStore } from '@/lib/store';
import { loadReadingFont } from '@/lib/reading-fonts-loader';
import { registerPushToken, setNotificationNavigationReady, setupNotificationListeners, syncNotificationPreferences } from '@/lib/push-notifications';
import { shouldMarkNotificationNavigationReady } from '@/lib/push-notification-helpers';
import { migrateGenerationDataToServer } from '@/lib/generation-migration';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { flushLastFatalBreadcrumb, installGlobalErrorHandler } from '@/lib/global-error-handler';
import { initSentry, registerNavigationContainer, wrapRootComponent } from '@/lib/sentry';
import { armHealthyBootTimer } from '@/lib/crash-marker';
import { createSplashGate } from '@/lib/splash-gate';
import { AmbientSoundOverlay } from '@/components/ambient/AmbientSoundOverlay';
import { PrivacyShield } from '@/components/PrivacyShield';
import { onIPad } from '@/lib/adaptive-layout';
import { isAlwaysDarkPath } from '@/lib/always-dark-paths';

export const unstable_settings = {
  initialRouteName: 'index',
};

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

// Crash/error reporting comes up FIRST so Sentry is already listening when the
// global handler below installs itself and starts routing fatals into it. A
// no-op until EXPO_PUBLIC_SENTRY_DSN exists, and never under Jest.
initSentry();
// Fatal JS errors never reach the error boundary. Record them (bug log + boot
// crash-loop marker) before RN's own handler runs; no-op on web/jest where
// ErrorUtils is absent. A launch that stays up for the healthy window without
// crashing clears the boot crash count.
installGlobalErrorHandler();
// A fatal from the previous launch left a synchronous breadcrumb behind (its
// own bug-log write died with the process); turn it into a bug-log entry now.
flushLastFatalBreadcrumb();
armHealthyBootTimer();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      retry: 2,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: false,
    },
  },
});

// NET-7: Wire TanStack Query's onlineManager and focusManager for React Native.
// Without this, react-query has no visibility into network state changes, so
// stale queries (RC offerings, user profile, etc.) never refetch on reconnect.
// refetchOnWindowFocus stays false — this primarily enables refetch-on-reconnect.
onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((state) =>
    setOnline(Boolean(state.isConnected && state.isInternetReachable !== false))));
applyTouchSetting();
AppState.addEventListener('change', (status) => {
  if (Platform.OS !== 'web') focusManager.setFocused(status === 'active');
  // What the hand feels belongs to the screen it is looking at.
  if (status !== 'active') Touch.still();
});

/**
 * What has to know the route on every change of screen. It stays out of
 * RootLayoutNav, which would otherwise draw the whole stack again each time.
 */
function FollowRoute() {
  const { isDark } = useTheme();
  const pathname = usePathname();
  const rootNavigationState = useRootNavigationState();

  useEffect(() => {
    // Cold-start notification routing needs both a concrete pathname AND a
    // mounted root navigation state. Pathname alone can become truthy before
    // the native stack is ready to honor a replace(), causing the queued route
    // to be lost and the app to settle on Home.
    const ready = shouldMarkNotificationNavigationReady({
      pathname,
      rootNavigationKey: rootNavigationState?.key,
    });
    logger.log('[push] notification navigation readiness', {
      pathname,
      rootNavigationKey: rootNavigationState?.key,
      ready,
    });
    setNotificationNavigationReady(ready);
  }, [pathname, rootNavigationState?.key]);

  return <StatusBar style={isDark || isAlwaysDarkPath(pathname) ? 'light' : 'dark'} />;
}

function RouteDialogHost() {
  return <DialogHost dark={isAlwaysDarkPath(usePathname())} />;
}

function RootLayoutNav() {
  useEffect(initializeAudioInterruptionHandling, []);
  const { colors, navigationTheme } = useTheme();
  const reminderTime = useUnfoldStore((s) => s.user?.reminderTime ?? '');
  const readingFontId = useUnfoldStore((s) => s.user?.readingFont);

  // PERF (cold start): non-default reading families are not in the
  // splash-blocking useFonts call. The persisted store hydrates synchronously
  // (MMKV reads are sync), so the user's choice is already known on the first
  // render here — but this effect also covers async rehydration and every
  // in-app switch site (Settings picker, reader's ReadingSettingsSheet),
  // because it keys off the store value rather than the switching component.
  // Non-blocking: text renders in Source Serif until the family arrives.
  useEffect(() => {
    void loadReadingFont(readingFontId);
  }, [readingFontId]);

  // Sync RevenueCat subscription status with Zustand store
  useRevenueCatSync();

  // Schedule/cancel midday check-in and evening wind-down notifications
  useCheckInNotifications();

  // Ask iOS to wake the same write via BGAppRefresh so the 14-day horizon
  // refills without an open. defineTask lives in index.ts; this only registers.
  useEffect(() => {
    void registerCheckInBackgroundTopup();
  }, []);

  // Keep the 8am daily reminder payload fresh as devotional state changes.
  // Without this, the iOS/Android recurring trigger fires stale copy forever.
  useDailyReminderSync();

  // Widgets show where the reader stopped, so they are brought up to date when they leave.
  useWidgetSync();

  // One-shot reminder for the day's act at the moment the act names.
  useActReminderSync();

  // Reconcile streak state on hydration + foreground so stale persisted values
  // don't survive missed days until the next reading completion.
  useStreakReconcile();

  // Keep backend sync_users profile/preferences current so Day 2+ generation
  // uses Settings edits such as writing style and faith background.
  useUserProfileSync();

  // Pull all user-owned sync tables incrementally on app start/reconnect.
  useFullSyncPull();

  // Drain the sync outbox on mount and on reconnect so offline completions
  // reach the server when connectivity returns.
  useSyncOutboxDrain();

  // Warm the device credential so registration starts before the first
  // authenticated request; getAuthHeaders also registers on a cache miss, so
  // no caller can run ahead of it. Registration never blocks first render.
  // Also re-attempts on foreground so the POST succeeds after any earlier
  // failure (network down at cold start, permission granted during session).
  useEffect(() => {
    void ensureDeviceCredential();
    void refreshRemoteConfig();
    void onNotificationPermissionMaybeChanged();
    registerPushToken();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        void ensureDeviceCredential();
        void refreshRemoteConfig();
        void onNotificationPermissionMaybeChanged();
        void registerPushToken();
      }
    });
    return () => sub.remove();
  }, []);

  // Keep backend-side devotional-ready push timing aligned with the user's
  // current reminder preference, not just the initial token-registration time.
  useEffect(() => {
    if (!reminderTime) return;
    syncNotificationPreferences();
  }, [reminderTime]);

  useEffect(() => {
    const cleanup = setupNotificationListeners();
    return cleanup;
  }, []);

  // One-time migration of local generation data to server
  useEffect(() => {
    migrateGenerationDataToServer().catch(() => {});
  }, []);

  return (
    <NavigationThemeProvider value={navigationTheme}>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
            animation: 'fade',
          }}
        >
        <Stack.Screen name="index" options={{ animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }} />
        <Stack.Screen name="how-it-works" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="onboarding" options={{ ...ScreenChange.fade, gestureEnabled: false }} />
        <Stack.Screen name="life-update" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        {/* Full screen with its own Close: a swipe-down dismiss would compete
            with "All feelings", which steps back inside the screen. */}
        <Stack.Screen name="feelings" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
        {/* One land goes on through these two, so nothing moves between them. */}
        <Stack.Screen name="new-series" options={{ animation: 'fade', gestureEnabled: false, contentStyle: { backgroundColor: DarkColors.background } }} />
        <Stack.Screen name="doors" options={{ animation: 'fade', gestureEnabled: false, contentStyle: { backgroundColor: DarkColors.background } }} />
        <Stack.Screen name="generating" options={{ animation: 'fade', gestureEnabled: false, contentStyle: { backgroundColor: DarkColors.background } }} />
        <Stack.Screen name="whats-new" options={{ ...ScreenChange.fade, gestureEnabled: false, contentStyle: { backgroundColor: DarkColors.background } }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: 'none', gestureEnabled: false, contentStyle: { backgroundColor: 'transparent' } }} />
        <Stack.Screen
          name="share-card"
          options={{
            presentation: 'modal',
            headerShown: false,
            contentStyle: { backgroundColor: Fixed.black },
          }}
        />
        <Stack.Screen name="pass-light" options={{ presentation: 'fullScreenModal', animation: 'fade', contentStyle: { backgroundColor: DarkColors.background } }} />
        <Stack.Screen
          name="paywall"
          options={{
            // An iPad opens a sheet as a narrow card in the middle, so there it takes the screen.
            presentation: onIPad() ? 'fullScreenModal' : 'modal',
            animation: 'slide_from_bottom',
            // Opaque modal surface (like share-card) so the paywall can never
            // bleed through the transparent (tabs) background if it lingers on
            // the nav stack.
            contentStyle: { backgroundColor: DarkColors.background },
          }}
        />
        <Stack.Screen
          name="reveal"
          options={{
            animation: 'fade',
            gestureEnabled: false,
          }}
        />
        <Stack.Screen
          name="unfolded"
          options={{
            presentation: 'fullScreenModal',
            animation: 'slide_from_bottom',
            contentStyle: { backgroundColor: DarkColors.background },
          }}
        />
        <Stack.Screen
          name="stay"
          options={{
            presentation: 'fullScreenModal',
            animation: 'fade',
          }}
        />
        <Stack.Screen
          name="year"
          options={{
            presentation: 'fullScreenModal',
            animation: 'fade',
            // A sideways drag turns the ring.
            gestureEnabled: false,
          }}
        />
        <Stack.Screen
          name="method"
          options={{
            presentation: 'fullScreenModal',
            animation: 'fade',
          }}
        />
        <Stack.Screen
          name="listen"
          options={{
            presentation: 'fullScreenModal',
            animation: 'fade',
          }}
        />
        <Stack.Screen
          name="streak-settings"
          options={{
            animation: 'slide_from_right',
            gestureEnabled: true,
          }}
        />
        <Stack.Screen
          name="companion-memory"
          options={{
            animation: 'slide_from_right',
            gestureEnabled: true,
          }}
        />
        <Stack.Screen
          name="qa-ambient-sound"
          options={{
            animation: 'slide_from_right',
            gestureEnabled: false,
          }}
        />
        </Stack>
        <AmbientSoundOverlay />
        <LaterEntryNotifySheet />
        <RevealHandoffOverlay />
        <RouteDialogHost />
        <PrivacyShield />
      </View>
      <FollowRoute />
    </NavigationThemeProvider>
  );
}

/**
 * "Go to Today" from the error boundary. The boundary remounts its subtree
 * under a fresh key; the root Stack unmounted with the crashed subtree, which
 * cleared the navigation container's state, so the remount mounts a fresh
 * navigator at '/' and index routes a completed user to the Today tab. What
 * is cleared here is the app state that would steer that fresh navigator
 * straight back into the crash.
 */
function recoverToHome(): void {
  // A fresh resume context makes Today auto-open the reading screen.
  useUnfoldStore.getState().clearResumeContext();
}

/**
 * STORAGE-LOCKED-1. When the Keychain was unreadable at launch (the phone was
 * locked while iOS started the process), the store opens on a throwaway
 * namespace and hydrates EMPTY. Every hook below RootLayoutNav would then read
 * a blank store and act on it: check-in and reminder schedules get cancelled,
 * a profile sync pushes nothing, and RevenueCat would alias the real customer
 * to a one-session identity. Worst of all, a fully onboarded person is shown
 * the first-run welcome and asked to set themselves up again.
 *
 * So the gate sits ABOVE the whole tree rather than in each hook. Nothing that
 * touches user state ever mounts in such a session.
 *
 * The open plan is resolved once at module init, so no in-process retry can
 * repair this session and the app carries no reload API (expo-updates is not a
 * dependency). Relaunching is the only real fix, which is what the screen asks
 * for. "Try again" therefore re-probes the Keychain and, once it reads clean,
 * confirms that reopening will work rather than pretending to recover here.
 */
function StorageLockedGate() {
  const [keychainReadable, setKeychainReadable] = useState(false);

  const probeKeychain = useCallback(() => {
    try {
      // The value is irrelevant; a throw is what marks the Keychain unreadable.
      SecureStore.getItem('unfold-mmkv-encryption-key');
      setKeychainReadable(true);
    } catch {
      setKeychainReadable(false);
    }
  }, []);

  return (
    <RecoveryScreen
      colors={Colors}
      variant={keychainReadable ? 'ready' : 'locked'}
      onRetry={probeKeychain}
    />
  );
}

function RootLayout() {
  const splashGateRef = useRef<ReturnType<typeof createSplashGate> | null>(null);
  if (splashGateRef.current === null) {
    splashGateRef.current = createSplashGate({
      hideAsync: () => SplashScreen.hideAsync(),
    });
  }

  const [fontsLoaded, fontError] = useFonts(shouldLoadBundledFontsAtRuntime ? {
    'PPEditorialNew-Light': require('../../assets/fonts/PPEditorialNew-Light.otf'),
    'SourceSerifPro_400Regular': require('../../assets/fonts/SourceSerifPro_400Regular.ttf'),
    'SourceSerifPro_400Regular_Italic': require('../../assets/fonts/SourceSerifPro_400Regular_Italic.ttf'),
    'SourceSerifPro_600SemiBold': require('../../assets/fonts/SourceSerifPro_600SemiBold.ttf'),
    'SourceSerifPro_700Bold': require('../../assets/fonts/SourceSerifPro_700Bold.ttf'),
    'Inter_400Regular': require('../../assets/fonts/Inter_400Regular.ttf'),
    'Inter_400Regular_Italic': require('../../assets/fonts/Inter_400Regular_Italic.ttf'),
    'Inter_500Medium': require('../../assets/fonts/Inter_500Medium.ttf'),
    'Inter_600SemiBold': require('../../assets/fonts/Inter_600SemiBold.ttf'),
    'Inter_700Bold': require('../../assets/fonts/Inter_700Bold.ttf'),
    // NOTE (PERF, cold start): the eager set is UI/display faces (PP Editorial New,
    // Inter) plus the DEFAULT reading family (Source Serif) only — 2.6 MB
    // instead of the 9.7 MB that blocked the splash when all six reading
    // families were listed here. Garamond / Lora / Crimson / Merriweather
    // (7.1 MB) load on demand via `@/lib/reading-fonts-loader`: from the
    // reading-font effect in RootLayoutNav and when the Settings font
    // picker opens. An unloaded family renders in the system fallback rather
    // than crashing, and `useReadingFont()` keeps serving Source Serif until
    // the requested family is registered, so there is no fallback-face flash
    // that never resolves.
  } : {});

  // Route changes become navigation spans and breadcrumbs, and the native
  // app-start measurement attaches to the first of them. A no-op while crash
  // reporting is off.
  const navigationContainerRef = useNavigationContainerRef();
  useEffect(() => {
    registerNavigationContainer(navigationContainerRef);
  }, [navigationContainerRef]);

  useEffect(() => {
    const gate = splashGateRef.current;
    if (!gate) return;
    gate.startFailsafe();
    const subscription = AppState.addEventListener('change', gate.onAppStateChange);
    return () => {
      gate.dispose();
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      // Wait one frame for the first render to paint before hiding splash
      // This prevents a white flash between splash dismissal and first JS frame
      splashGateRef.current?.onFontsSettled();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return (
      <View style={{ flex: 1, backgroundColor: Colors.background }} />
    );
  }

  // Nothing that reads user state may mount in a storage-locked session.
  if (isRecoverySession()) {
    return <StorageLockedGate />;
  }

  return (
    <ErrorBoundary onNavigateHome={recoverToHome}>
      <QueryClientProvider client={queryClient}>
        <GestureHandlerRootView style={{ flex: 1, backgroundColor: Colors.background }}>
          <KeyboardProvider>
            <ThemeProvider>
              <RootLayoutNav />
            </ThemeProvider>
          </KeyboardProvider>
        </GestureHandlerRootView>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

// Touch breadcrumbs and the first-render marker for the app-start span; the
// bare component when reporting is off.
export default wrapRootComponent(RootLayout);
