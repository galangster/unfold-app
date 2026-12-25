import { AnimatedText } from '@/components/ui/AnimatedText';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { useRouter, useSegments } from 'expo-router';
import {
  cancelAnimation,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { ReaderText } from '@/components/reading/ReaderText';
import { ReturningReaderActions, ReturningSeriesSummary } from '@/components/onboarding/ReturningReaderOffer';
import { PageLight } from '@/components/light/PageLight';
import { Unfolding, type WordsPlace } from '@/components/light/Unfolding';
import { Move } from '@/constants/animations';
import { Spacing, Size, Page } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useReturningReader } from '@/hooks/useReturningReader';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { adaptiveFrameStyle } from '@/lib/adaptive-layout';
import { rememberFreshStart } from '@/lib/returning-reader';
import { useUnfoldStore } from '@/lib/store';
import { getOnboardingDraft } from '@/lib/onboarding-draft-store';
import { reportAbandonedOnboarding } from '@/lib/onboarding-telemetry';
import { getDeviceId } from '@/lib/mmkv-storage';
import { useTheme } from '@/lib/theme';
import { logger } from '@/lib/logger';
import { hasPendingNotificationNavigation, hasSettledInitialNotificationHydration, initialNotificationHydration } from '@/lib/push-notifications';
import { getCompletedUserRedirectDisposition, HYDRATION_WAIT_MS } from '@/lib/push-notification-helpers';

// The offer can replace the welcome's one button while a thumb is on its way to it.
const SWAP_GUARD_MS = 600;
/** How much of the page their book may take. Two buttons and the place they left off share it. */
const WELCOME_BOOK_SHARE = 0.34;
/** The book and the words around it take a returning reader's page, so nothing moves behind them. */
const AT_THE_FOOT = { x: 0.5, y: 1 };
const TAGLINE = 'The world’s most personal\nBible experience';

// The ink settles into the accent. Words and actions are readable from frame one.
function WelcomeWordmark({ fontScale }: { fontScale: number }) {
  const { colors: { text, accent } } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const tint = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      tint.value = 1;
      return;
    }
    tint.value = withTiming(1, Move.settle);
    return () => cancelAnimation(tint);
  }, [reducedMotion, tint]);

  const ink = useAnimatedStyle(() => ({
    color: reducedMotion ? accent : interpolateColor(tint.value, [0, 1], [text, accent]),
  }));

  return (
    // Remeasure the native text on Dynamic Type changes without restarting the tint.
    <AnimatedText
      key={fontScale}
      accessibilityRole="header"
      adjustsFontSizeToFit
      numberOfLines={1}
      style={[styles.wordmark, ink]}
    >
      Unfold
    </AnimatedText>
  );
}

export default function WelcomeScreen() {
  const router = useRouter();
  // Segments of the focused route, NOT usePathname(): pathname strips route
  // groups, so a deep link into a tab (e.g. /(tabs)/(ask)) also reads as '/'
  // and would still get eaten by the completed-user redirect.
  const segments = useSegments();
  const focusedPath = segments.length ? `/${segments.join('/')}` : '/';
  const user = useUnfoldStore((s) => s.user);
  const { colors, isDark } = useTheme();
  const adaptiveLayout = useAdaptiveLayout();
  const { width, height, fontScale } = useWindowDimensions();
  const bookRoom = useMemo(() => ({ width: Math.min(width * 0.8, 360), height: (height * WELCOME_BOOK_SHARE) / Math.min(Math.max(fontScale, 1), 1.75) }), [fontScale, height, width]);
  const welcomeFrameStyle = adaptiveFrameStyle(adaptiveLayout.clusterMaxWidth);
  // The light stands on the button and opens around the words, wherever the type puts them.
  const insets = useSafeAreaInsets();
  const [tagline, setTagline] = useState<{ width: number; bottom: number } | null>(null);
  const [footerHeight, setFooterHeight] = useState<number | null>(null);
  const words = useMemo((): WordsPlace | null => tagline && { width: tagline.width, bottom: insets.top + tagline.bottom }, [insets.top, tagline]);
  // ONB-RESUME-1: someone mid-onboarding has a null user until the very last
  // step, which used to land them right back on this first-run welcome — name
  // typed again, answers gone. A saved draft means they are returning, not
  // arriving: send them straight back into the flow. Read once via a lazy
  // initializer so getDeviceId() isn't hit on every render.
  const [onboardingDraft] = useState(() => {
    // Only someone mid-onboarding can have a draft. Skipping the read for a
    // completed user keeps a Keychain read, an MMKV read and a JSON.parse off
    // the blocking path of every ordinary cold start.
    if (user?.hasCompletedOnboarding) return null;
    const draft = getOnboardingDraft({ deviceId: getDeviceId() });
    // Keep the two fields this screen uses, not the record: `data` holds every
    // answer the person typed, and there is no reason for a second copy of it
    // to sit in component state for the life of the screen.
    return draft ? { stepId: draft.stepId, savedAt: draft.savedAt } : null;
  });
  const hasOnboardingDraft = !!onboardingDraft;
  // Read from what a sync already brought. A new reader never waits for one.
  const returning = useReturningReader();
  const [carryingOn, setCarryingOn] = useState(false);
  const mountedAt = useRef(Date.now());
  const offerSince = useRef(0);
  const returningId = returning?.series.id;

  useEffect(() => {
    if (!returningId) return;
    offerSince.current = Date.now();
    // Said aloud only when it replaces a welcome that may already be read.
    if (Date.now() - mountedAt.current > SWAP_GUARD_MS) {
      AccessibilityInfo.announceForAccessibility('Welcome back.');
    }
  }, [returningId]);

  // ONB-TELEMETRY-1: a draft still sitting here hours later is someone who
  // started setting themselves up and never came back. Nothing threw, so no
  // crash reporter would ever see it — this launch-time read is the only place
  // the app can notice. Reuses the draft already read above rather than opening
  // MMKV a second time, and reports at most once per draft.
  useEffect(() => {
    if (!onboardingDraft) return;
    reportAbandonedOnboarding(onboardingDraft.stepId, Date.now() - onboardingDraft.savedAt);
  }, [onboardingDraft]);

  // The anchor also mounts underneath cold-start deep links. Re-evaluate the
  // redirect when someone backs out of the link, never while it is focused.
  useEffect(() => {
    if (!user?.hasCompletedOnboarding) return;
    let cancelled = false;
    const startedAt = Date.now();
    let giveUpTimer: ReturnType<typeof setTimeout> | null = null;

    const maybeRedirectCompletedUser = () => {
      if (cancelled) return;
      if (giveUpTimer) clearTimeout(giveUpTimer);

      const disposition = getCompletedUserRedirectDisposition({
        hasPendingNotificationNavigation: hasPendingNotificationNavigation(),
        hasSettledInitialNotificationHydration: hasSettledInitialNotificationHydration(),
        startedAtMs: startedAt,
        nowMs: Date.now(),
        activePathname: focusedPath,
      });

      if (disposition === 'skip') {
        logger.log('[Welcome] pending notification navigation detected after hydration check, skipping completed-user home redirect');
        return;
      }

      // The page is blank until then, so go on at once when it is known.
      if (disposition === 'wait') {
        void initialNotificationHydration.then(maybeRedirectCompletedUser);
        giveUpTimer = setTimeout(maybeRedirectCompletedUser, startedAt + HYDRATION_WAIT_MS - Date.now());
        return;
      }

      router.replace('/(tabs)/(today)');
    };

    maybeRedirectCompletedUser();
    return () => {
      cancelled = true;
      if (giveUpTimer) {
        clearTimeout(giveUpTimer);
      }
    };
  }, [user?.hasCompletedOnboarding, focusedPath, router]);

  useEffect(() => {
    if (user?.hasCompletedOnboarding || !hasOnboardingDraft) return;
    router.replace('/onboarding');
  }, [user?.hasCompletedOnboarding, hasOnboardingDraft, router]);

  const arrivedUnderThumb = () => (
    offerSince.current - mountedAt.current > SWAP_GUARD_MS && Date.now() - offerSince.current < SWAP_GUARD_MS
  );
  const continueSeries = () => {
    if (!returning || arrivedUnderThumb()) return;
    setCarryingOn(true);
    // The finished profile sends this screen to Today.
    void returning.carryOn();
  };
  const startFresh = () => {
    if (arrivedUnderThumb()) return;
    if (returningId) rememberFreshStart(returningId);
    router.replace('/onboarding');
  };

  // No first-run chrome, animation or action while a returning reader redirects.
  if (user?.hasCompletedOnboarding || hasOnboardingDraft) {
    return <View style={[styles.screen, { backgroundColor: colors.background }]} />;
  }

  return (
    <View style={styles.screen}>
      {returning ? <PageLight at={AT_THE_FOOT} rises /> : null}
      {!returning && words && footerHeight !== null ? <Unfolding foot={insets.bottom + footerHeight} words={words} /> : null}
      <SafeAreaView style={styles.screen} edges={['top', 'bottom', 'left', 'right']}>
        <ScrollView style={styles.screen} contentContainerStyle={[styles.content, welcomeFrameStyle]}>
          {returning ? (
            <>
              <ReaderText accessibilityRole="header" style={[styles.welcomeBack, { color: colors.accent }]}>
                {`Welcome back, ${returning.name}.`}
              </ReaderText>
              <ReturningSeriesSummary series={returning.series} room={bookRoom} />
            </>
          ) : (
            <>
              <ExpoImage
                source={require('../../assets/icon-paywall.png')}
                accessible={false}
                style={styles.icon}
                contentFit="contain"
                tintColor={isDark ? null : colors.text}
                cachePolicy="memory-disk"
              />
              <WelcomeWordmark fontScale={adaptiveLayout.fontScale} />
              <ReaderText
                accessibilityLabel={TAGLINE.replace('\n', ' ')}
                style={[styles.tagline, { color: colors.accent }]}
                onLayout={({ nativeEvent: { layout } }) => setTagline({ width: layout.width, bottom: layout.y + layout.height })}
              >
                {TAGLINE}
              </ReaderText>
            </>
          )}
        </ScrollView>

        <View style={[styles.footer, welcomeFrameStyle]} onLayout={({ nativeEvent: { layout } }) => setFooterHeight(layout.height)}>
          {returning ? (
            <>
              <ReturningReaderActions
                freshLabel="New series"
                busy={carryingOn}
                onContinue={continueSeries}
                onFresh={startFresh}
              />
              <ReaderText style={[styles.freshNote, { color: colors.textMuted }]}>
                You keep this series either way.
              </ReaderText>
            </>
          ) : (
            <Button size="hero" fullWidth label="Begin" onPress={() => router.replace('/onboarding')} />
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing[8],
    paddingVertical: Spacing[6],
  },
  icon: {
    width: Size.action,
    height: Size.action,
    marginBottom: Spacing[7],
  },
  wordmark: {
    ...Typography.wordmark,
    alignSelf: 'stretch',
    textAlign: 'center',
    marginBottom: Spacing[5],
  },
  welcomeBack: { ...Typography.displayLg, textAlign: 'center', marginBottom: Spacing[8] },
  freshNote: { ...Type.block.text.sm, textAlign: 'center', marginTop: Spacing[1] },
  tagline: { ...Typography.displayMd, textAlign: 'center' },
  footer: { paddingHorizontal: Page.gutter, paddingBottom: Spacing[4] },
});
