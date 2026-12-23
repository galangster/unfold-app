/** @jsxImportSource react */
import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import { ClockIcon, MusicNotesIcon } from '@/components/icons';
import { FontFamily, FontSize } from '@/constants/fonts';
import { useSideRail } from '@/hooks/useSideRail';
import { useTheme } from '@/lib/theme';
import { formatAmbientRemaining, useAmbientAudioState } from '@/lib/ambient-audio-state';
import { useAmbientSoundChrome } from '@/lib/ambient-sound-chrome';
import { AmbientText } from './AmbientText';
import { PressScale } from '@/components/ui/PressScale';
import { IconSize, PressOpacity, Spacing } from '@/constants/spacing';

export function AmbientMusicEntry({ reserveCountdown = true, timerOnlyWhileRunning = false, placement = 'header' }: {
  /** `header` steps aside where the side rail holds the entry. `floating` never does. */
  placement?: 'header' | 'rail' | 'floating';
  /** Hold the countdown's width before a timer runs. A narrow header needs that width for its title. */
  reserveCountdown?: boolean;
  /** Show the clock only with a timer running. The music sheet has the Timer row for starting one. */
  timerOnlyWhileRunning?: boolean;
}) {
  const { colors } = useTheme();
  const sideRail = useSideRail();
  const inRail = placement === 'rail';
  const elsewhere = placement === 'header' && sideRail !== null;
  const focused = useIsFocused();
  const status = useAmbientAudioState((state) => state.status);
  const timerStatus = useAmbientAudioState((state) => state.timerStatus);
  const remainingSeconds = useAmbientAudioState((state) =>
    state.timerStatus === 'running' ? state.remainingSeconds : 0,
  );
  const openSheet = useAmbientSoundChrome((chrome) => chrome.openSheet);
  const registerEntry = useAmbientSoundChrome((chrome) => chrome.registerEntry);
  const musicRef = useRef<View>(null);
  const timerRef = useRef<View>(null);
  const playing = status === 'playing';
  const timerRunning = timerStatus === 'running';
  const showTimer = timerRunning || !timerOnlyWhileRunning;

  useEffect(() => {
    if (!focused || elsewhere) return;
    registerEntry(musicRef);
    return () => {
      if (useAmbientSoundChrome.getState().returnFocusRef === musicRef) registerEntry(null);
    };
  }, [elsewhere, focused, registerEntry]);

  if (elsewhere) return null;

  return (
    <View style={inRail ? styles.railActions : styles.headerActions}>
      <PressScale
        activeOpacity={PressOpacity.default}
        ref={musicRef}
        testID="ambient-sound-open"
        onPress={() => openSheet('sounds', musicRef)}
        accessibilityRole="button"
        accessibilityLabel={playing ? 'Music playing. Change music' : showTimer ? 'Open music' : 'Open music and timer'}
        style={styles.iconButton}
      >
        <MusicNotesIcon
          size={IconSize.xl}
          color={playing ? colors.accent : colors.text}
          weight={playing ? 'fill' : 'light'}
        />
      </PressScale>
      {showTimer ? <PressScale
        activeOpacity={PressOpacity.default}
        ref={timerRef}
        testID="ambient-timer-open"
        onPress={() => openSheet('timer', timerRef)}
        accessibilityRole="button"
        accessibilityLabel={
          timerRunning
            ? `${formatAmbientRemaining(remainingSeconds)} remaining. Change timer`
            : 'Set a timer'
        }
        style={[styles.timerButton, inRail && styles.railTimer]}
      >
        <ClockIcon
          size={IconSize.lg}
          color={timerRunning ? colors.accent : colors.text}
          weight="light"
        />
        {(reserveCountdown && !inRail) || timerRunning ? (
          <View testID="ambient-timer-countdown-slot" style={styles.countdownSlot}>
            <AmbientText
              style={[styles.timerLabel, styles.countdownReserve]}
              importantForAccessibility="no"
              accessibilityElementsHidden
            >
              30:00
            </AmbientText>
            {timerRunning ? (
              <AmbientText style={[styles.timerLabel, styles.countdownValue, { color: colors.accent }]}>
                {formatAmbientRemaining(remainingSeconds)}
              </AmbientText>
            ) : null}
          </View>
        ) : null}
      </PressScale> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  railActions: { alignSelf: 'stretch' },
  railTimer: { flexDirection: 'column', justifyContent: 'center', gap: 0 },
  iconButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing['1.5'],
  },
  timerButton: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: Spacing['1.5'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['1.5'],
  },
  countdownSlot: { justifyContent: 'center' },
  timerLabel: { fontFamily: FontFamily.ui, fontSize: FontSize.xs, fontVariant: ['tabular-nums'] },
  countdownReserve: { color: 'transparent' },
  countdownValue: { position: 'absolute', left: 0, right: 0 },
});
