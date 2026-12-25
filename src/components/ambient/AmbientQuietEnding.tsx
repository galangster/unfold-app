import React, { useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Modal,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  CaretDownIcon,
  MoonIcon,
  PauseIcon,
  PlayIcon,
} from '@/components/icons';
import { AmbientText } from './AmbientText';
import { Tracking } from '@/constants/fonts';
import { Type } from '@/constants/typography';
import { useTheme } from '@/lib/theme';
import { useAmbientAudioState } from '@/lib/ambient-audio-state';
import { getAmbientTrack } from '@/lib/ambient-audio-catalog';
import { setAmbientTimer, stopAmbientSound } from '@/lib/ambient-audio';
import { quietEndingCopy } from '@/constants/daily-copy';
import { copyVariationFor } from '@/lib/copy-variation';
import {
  AmbientSoundSheet,
  ambientStatusText,
  useAmbientSoundActions,
} from './AmbientSoundControls';
import { IconSize, Spacing, IconWeight, Stroke, Size, Measure } from '@/constants/spacing';
import { Radius } from '@/constants/radius';
import { Kindled } from '@/components/light/Kindled';
import { MoonGlow } from '@/components/light/MoonGlow';
import { NightSky } from '@/components/light/NightSky';
import { Button } from '@/components/ui/Button';
import { PressFade } from '@/components/ui/PressFade';

/** Where it all is expected before it is measured, as shares of the height. */
const WORDS = { from: 0.24, to: 0.74 };

export function AmbientQuietEnding({
  visible,
  onClose,
  kept,
}: {
  visible: boolean;
  /** Days read in a row: each is one gold star in tonight's sky. */
  kept?: number;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const [quiet, setQuiet] = useState(false);
  // Where the page begins, and its moon, words and buttons on it: no thread runs behind them.
  const [from, setFrom] = useState(0);
  const [column, setColumn] = useState<{ top: number; bottom: number } | null>(null);
  const [settings, setSettings] = useState(false);
  const settingsTrigger = useRef<View>(null);
  const selectedTrackId = useAmbientAudioState((state) => state.selectedTrackId);
  const status = useAmbientAudioState((state) => state.status);
  const pauseReason = useAmbientAudioState((state) => state.pauseReason);
  const volume = useAmbientAudioState((state) => state.volume);
  const toggle = useAmbientSoundActions();
  const track = getAmbientTrack(selectedTrackId);
  const playback = { status, pauseReason, volume };
  // Tonight's heading and lines, drawn again each time the ending opens.
  const [copy, setCopy] = useState(() => quietEndingCopy(copyVariationFor(new Date())));

  useEffect(() => {
    if (visible) {
      setQuiet(false);
      setSettings(false);
      setCopy(quietEndingCopy(copyVariationFor(new Date())));
    }
  }, [visible]);

  const finish = () => {
    stopAmbientSound();
    setAmbientTimer(0);
    onClose();
  };

  const back = () => {
    if (settings) setSettings(false);
    else finish();
  };

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => sub.remove();
  });

  return (
    <Modal
      visible={visible}
      animationType={reducedMotion ? 'none' : 'fade'}
      onRequestClose={back}
      presentationStyle="fullScreen"
    >
      <SafeAreaView onAccessibilityEscape={back} style={{ flex: 1, backgroundColor: colors.background }}>
        <NightSky kept={kept} deep={quiet} words={WORDS} stand={column && { top: from + column.top, bottom: from + column.bottom }} />
        <ScrollView
          onLayout={({ nativeEvent: { layout } }) => setFrom(layout.y)}
          contentContainerStyle={styles.container}
          accessibilityElementsHidden={settings}
          importantForAccessibility={settings ? 'no-hide-descendants' : 'auto'}
        >
          <View style={styles.column} onLayout={({ nativeEvent: { layout } }) => setColumn({ top: layout.y, bottom: layout.y + layout.height })}>
            <View style={styles.symbol}>
              {quiet ? (
                <MoonGlow size={Size.touch}>
                  <MoonIcon size={IconSize['3xl']} color={colors.accent} weight={IconWeight.base} />
                </MoonGlow>
              ) : (
                <Kindled visible size={Size.touch} />
              )}
            </View>
            <AmbientText
              accessibilityRole="header"
              style={[styles.heading, { color: colors.text }]}
            >
              {quiet ? copy.quietHeading : copy.heading}
            </AmbientText>
            {quiet ? (
              <>
                <AmbientText style={[styles.verse, { color: colors.text }]}>
                  “I will both lay me down{'\n'}in peace, and sleep.”
                </AmbientText>
                <AmbientText style={[styles.source, { color: colors.textMuted }]}>
                  PSALM 4:8 · KJV
                </AmbientText>
                <AmbientText style={[styles.body, { color: colors.textMuted }]}>
                  {copy.quietBody}
                </AmbientText>
                <PressFade
                  onPress={() => toggle()}
                  disabled={status === 'loading'}
                  accessibilityRole="button"
                  accessibilityLabel={`${status === 'playing' ? 'Pause' : 'Play'} ${track.title}`}
                  style={[styles.play, { borderColor: colors.borderStrong }]}
                >
                  {status === 'playing' ? (
                    <PauseIcon size={IconSize['3xl']} color={colors.accent} />
                  ) : (
                    <PlayIcon size={IconSize['3xl']} color={colors.accent} />
                  )}
                </PressFade>
                <PressFade
                  ref={settingsTrigger}
                  onPress={() => setSettings(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Change background sound"
                  style={styles.track}
                >
                  <AmbientText style={[styles.label, { color: colors.text }]}>
                    {track.title}
                  </AmbientText>
                  <CaretDownIcon size={IconSize.md} color={colors.textMuted} />
                </PressFade>
                <AmbientText
                  accessibilityLiveRegion="polite"
                  style={[styles.label, { color: colors.textMuted }]}
                >
                  {status === 'off'
                    ? 'Play only if you would like'
                    : ambientStatusText(playback)}
                </AmbientText>
                <PressFade onPress={finish} accessibilityRole="button" style={styles.finish}>
                  <AmbientText style={[styles.label, { color: colors.textMuted }]}>
                    Goodnight
                  </AmbientText>
                </PressFade>
              </>
            ) : (
              <>
                <AmbientText style={[styles.body, { color: colors.textMuted }]}>
                  {copy.body}
                </AmbientText>
                <Button
                  size="lg"
                  haptic={false}
                  label="Stay"
                  onPress={() => setQuiet(true)}
                  style={styles.primary}
                />
                <PressFade onPress={finish} accessibilityRole="button" style={styles.finish}>
                  <AmbientText style={[styles.label, { color: colors.textMuted }]}>
                    Return to Today
                  </AmbientText>
                </PressFade>
              </>
            )}
          </View>
        </ScrollView>
        <AmbientSoundSheet
          visible={settings}
          onClose={() => setSettings(false)}
          contained
          returnFocusRef={settingsTrigger}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing[7],
  },
  column: { alignSelf: 'stretch', alignItems: 'center' },
  symbol: { marginBottom: Spacing[7] },
  heading: {
    ...Type.block.title.display,
    textAlign: 'center',
  },
  verse: {
    ...Type.block.title['2xl'],
    textAlign: 'center',
    marginTop: Spacing[9],
  },
  source: {
    ...Type.line.text.xs,
    marginTop: Spacing[4],
    letterSpacing: Tracking.label,
  },
  body: {
    ...Type.read.text.subhead,
    textAlign: 'center',
    marginTop: Spacing[8],
    marginBottom: Spacing[8],
  },
  play: {
    width: 68,
    height: 68,
    borderRadius: Radius.full,
    borderWidth: Stroke.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    minHeight: Size.large,
    marginTop: Spacing['2.5'],
  },
  label: { ...Type.block.text.sm, textAlign: 'center' },
  finish: { minHeight: Size.large, justifyContent: 'center', marginTop: Spacing[5] },
  primary: { width: '100%', maxWidth: Measure.action },
});
