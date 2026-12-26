import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { FloatingBar } from '@/components/ui/FloatingBar';
import { PressFade } from '@/components/ui/PressFade';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FontFamily } from '@/constants/fonts';
import { Ease, Narrative } from '@/constants/animations';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAmbientSoundVisibility } from '@/hooks/useAmbientSoundVisibility';
import {
  initializeAmbientAudio,
  interruptAmbientSound,
  letAmbientSoundSleep,
  setAmbientPlaybackGuard,
  setAmbientTimer,
  stopAmbientSound,
} from '@/lib/ambient-audio';
import {
  canStartAmbientPlayback,
  isAmbientVoiceActive,
  registerAmbientLifecycle,
  subscribeAmbientVoiceActivity,
} from '@/lib/ambient-audio-coordination';
import { isAmbientAudioEnabled } from '@/lib/ambient-audio-feature';
import { useAmbientAudioState } from '@/lib/ambient-audio-state';
import { useAmbientSoundChrome } from '@/lib/ambient-sound-chrome';
import {
  canAnnounceFeatures,
  listPendingAnnouncementPages,
  type FeatureAnnouncementPage,
} from '@/lib/feature-announcements';
import { isWelcomeWaiting } from '@/lib/whats-new';
import { isQaToolsEnabled } from '@/lib/qa-tools';
import { useUnfoldStore } from '@/lib/store';
import { useTodayTour } from '@/lib/today-tour';
import { useTheme } from '@/lib/theme';
import { AmbientMusicEntry, AmbientSoundSheet } from './AmbientSoundControls';
import { AmbientSoundPlayer } from './AmbientSoundPlayer';
import { AmbientText } from './AmbientText';
import { FeatureAnnouncement } from './FeatureAnnouncement';
import { Spacing } from '@/constants/spacing';
import { Corner } from '@/constants/radius';
import { Type } from '@/constants/typography';
import { useFloatingPlace } from '@/hooks/useFloatingPlace';

function EndedTimerNotice({
  onDismiss,
  onHeight,
}: {
  onDismiss: () => void;
  onHeight: (height: number) => void;
}) {
  const { colors } = useTheme();
  return (
    <FloatingBar
      placed
      testID="ambient-ended-timer-notice"
      accessibilityLiveRegion="polite"
      onLayout={(event) => onHeight(event.nativeEvent.layout.height)}
      onClose={onDismiss}
      closeLabel="Dismiss timer notice"
      style={styles.notice}
    >
      <AmbientText style={[styles.noticeText, { color: colors.text }]}>Your time is up.</AmbientText>
    </FloatingBar>
  );
}

function EnabledAmbientSoundOverlay() {
  const insets = useSafeAreaInsets();
  const dock = useFloatingPlace({ over: 'page' });
  const pathname = usePathname();
  const router = useRouter();
  const { colors } = useTheme();
  const {
    headerVisible,
    playerVisible,
    todayHome,
    inTabs,
    keyboardVisible,
    appActive,
  } = useAmbientSoundVisibility();
  const status = useAmbientAudioState((state) => state.status);
  const timerStatus = useAmbientAudioState((state) => state.timerStatus);
  const sheet = useAmbientSoundChrome((chrome) => chrome.sheet);
  const closeSheet = useAmbientSoundChrome((chrome) => chrome.closeSheet);
  const openSheet = useAmbientSoundChrome((chrome) => chrome.openSheet);
  const returnFocusRef = useAmbientSoundChrome((chrome) => chrome.returnFocusRef);
  const todayReadingAvailable = useAmbientSoundChrome((chrome) => chrome.todayReadingAvailable);
  const asleep = useAmbientSoundChrome((chrome) => chrome.asleep);
  const { reducedMotion } = useAccessibleAnimation();
  // It keeps its place, so the page under it doesn't move as it goes.
  const dockStyle = useAnimatedStyle(() => ({
    opacity: withTiming(asleep ? 0 : 1, { duration: reducedMotion ? 0 : Narrative.sweep, easing: Ease.loop }),
  }), [asleep, reducedMotion]);
  const setPlayerDockHeight = useAmbientSoundChrome((chrome) => chrome.setPlayerDockHeight);
  // It counts as seen from the moment the reader is done, while its light still goes out over the page.
  const touring = useTodayTour((tour) => tour.running);
  const hasSeenTodayTour = useUnfoldStore((state) => state.hasSeenHomeTooltips) && !touring;
  const audioEnabled = isAmbientAudioEnabled();
  const [announcementOpen, setAnnouncementOpen] = useState(false);
  const [announcementPages, setAnnouncementPages] = useState<FeatureAnnouncementPage[]>([]);
  const announcedThisVisit = useRef(new Set<string>());
  const welcomed = useRef(false);
  const [voiceActive, setVoiceActive] = useState(isAmbientVoiceActive);
  const [playerDismissing, setPlayerDismissing] = useState(false);
  const previousTimerStatus = useRef(timerStatus);
  const noticeHeightRef = useRef(0);
  const playerHeightRef = useRef(0);

  const commitDockHeight = useCallback(() => {
    const notice = noticeHeightRef.current;
    const player = playerHeightRef.current;
    const gap = notice > 0 && player > 0 ? Spacing[2] : 0;
    setPlayerDockHeight(notice + player + gap);
  }, [setPlayerDockHeight]);

  const focusMusicEntry = useCallback(() => {
    const handle = findNodeHandle(returnFocusRef?.current ?? null);
    if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
  }, [returnFocusRef]);

  useEffect(() => {
    if (!audioEnabled) return;
    setAmbientPlaybackGuard(canStartAmbientPlayback);
    const unregister = registerAmbientLifecycle({
      interrupt: interruptAmbientSound,
      stop: stopAmbientSound,
      finish: interruptAmbientSound,
      sleep: letAmbientSoundSleep,
    });
    const cleanup = initializeAmbientAudio();
    return () => {
      unregister();
      cleanup();
    };
  }, [audioEnabled]);

  useEffect(() => subscribeAmbientVoiceActivity(setVoiceActive), []);

  useEffect(() => {
    if (
      Platform.OS === 'ios'
      && timerStatus === 'ended'
      && previousTimerStatus.current !== 'ended'
    ) {
      AccessibilityInfo.announceForAccessibility('Your time is up.');
    }
    previousTimerStatus.current = timerStatus;
  }, [timerStatus]);

  useEffect(() => {
    closeSheet();
  }, [closeSheet, pathname]);

  useEffect(() => {
    if (timerStatus === 'ended') return;
    if (noticeHeightRef.current === 0) return;
    noticeHeightRef.current = 0;
    commitDockHeight();
  }, [commitDockHeight, timerStatus]);

  useEffect(() => {
    if (playerVisible || playerDismissing) return;
    if (playerHeightRef.current === 0) return;
    playerHeightRef.current = 0;
    commitDockHeight();
  }, [commitDockHeight, playerDismissing, playerVisible]);

  useEffect(() => () => setPlayerDockHeight(0), [setPlayerDockHeight]);

  useEffect(() => {
    if (announcementOpen || sheet !== null) return;
    const gate = {
      hasSeenTodayTour,
      isTodayHome: todayHome,
      soundOff: !audioEnabled || status === 'off',
      timerIdle: timerStatus === 'idle',
      voiceActive,
      keyboardVisible,
      appActive,
    };
    // The welcome comes before any page of the pop-up, and also to someone who has no reading today.
    if (isWelcomeWaiting()) {
      if (!welcomed.current && canAnnounceFeatures({ ...gate, todayReadingAvailable: true, pendingCount: 1 })) {
        welcomed.current = true;
        router.push('/whats-new');
      }
      return;
    }
    const pending = listPendingAnnouncementPages().filter((page) => !announcedThisVisit.current.has(page.id));
    if (
      canAnnounceFeatures({ ...gate, todayReadingAvailable, pendingCount: pending.length })
    ) {
      pending.forEach((page) => announcedThisVisit.current.add(page.id));
      setAnnouncementPages(pending);
      setAnnouncementOpen(true);
    }
  }, [
    announcementOpen,
    appActive,
    audioEnabled,
    keyboardVisible,
    hasSeenTodayTour,
    router,
    sheet,
    status,
    timerStatus,
    todayHome,
    todayReadingAvailable,
    voiceActive,
  ]);

  const showSoundQa = audioEnabled && isQaToolsEnabled() && pathname === '/' && !inTabs;
  const timerEnded = audioEnabled && timerStatus === 'ended';
  const showDock = audioEnabled && (timerEnded || playerVisible || playerDismissing);

  return (
    <>
      {showSoundQa ? (
        <PressFade
          accessibilityRole="button"
          accessibilityLabel="Open sound QA"
          onPress={() => router.push('/qa-ambient-sound')}
          style={{
            position: 'absolute',
            top: insets.top + 8,
            left: 16 + insets.left,
            padding: Spacing['3.5'],
            backgroundColor: colors.backgroundElevated,
            borderRadius: Corner.card,
          }}
        >
          <AmbientText style={{ fontFamily: FontFamily.ui, color: colors.accent }}>
            Sound QA
          </AmbientText>
        </PressFade>
      ) : null}
      {audioEnabled && headerVisible ? (
        <View
          pointerEvents="box-none"
          style={{ position: 'absolute', top: insets.top + 4, right: 12 + insets.right }}
        >
          <AmbientMusicEntry placement="floating" />
        </View>
      ) : null}
      {showDock ? (
        <Animated.View
          testID="ambient-bottom-dock"
          pointerEvents={asleep ? 'none' : 'box-none'}
          accessibilityElementsHidden={asleep}
          importantForAccessibility={asleep ? 'no-hide-descendants' : 'auto'}
          style={[{
            position: 'absolute',
            left: dock.left,
            bottom: dock.bottom,
            width: dock.width,
            gap: Spacing[2],
          }, dockStyle]}
        >
          {timerEnded ? (
            <EndedTimerNotice
              onDismiss={() => setAmbientTimer(0)}
              onHeight={(height) => {
                noticeHeightRef.current = height;
                commitDockHeight();
              }}
            />
          ) : null}
          {playerVisible || playerDismissing ? (
            <View
              onLayout={(event) => {
                playerHeightRef.current = event.nativeEvent.layout.height;
                commitDockHeight();
              }}
            >
              <AmbientSoundPlayer
                onOpen={() => openSheet('sounds')}
                onDismissStart={() => {
                  setPlayerDismissing(true);
                  stopAmbientSound();
                }}
                onDismissEnd={() => setPlayerDismissing(false)}
                onFocusReturn={focusMusicEntry}
              />
            </View>
          ) : null}
        </Animated.View>
      ) : null}
      {audioEnabled ? (
        <AmbientSoundSheet
          visible={sheet != null}
          initialPanel={sheet ?? 'sounds'}
          onClose={closeSheet}
          returnFocusRef={returnFocusRef ?? undefined}
        />
      ) : null}
      <FeatureAnnouncement
        key={announcementPages.map((page) => page.id).join('|') || 'closed'}
        visible={announcementOpen}
        pages={announcementPages}
        onClose={() => {
          setAnnouncementOpen(false);
          setAnnouncementPages([]);
        }}
      />
    </>
  );
}

export function AmbientSoundOverlay() {
  return <EnabledAmbientSoundOverlay />;
}

const styles = StyleSheet.create({
  notice: { paddingLeft: Spacing[5], paddingVertical: Spacing[1] },
  noticeText: { ...Type.block.text.sm },
});
