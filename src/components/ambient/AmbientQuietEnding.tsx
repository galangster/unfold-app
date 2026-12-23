import React, { useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Modal,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  CaretDownIcon,
  CheckIcon,
  MoonIcon,
  PauseIcon,
  PlayIcon,
} from '@/components/icons';
import { AmbientText } from './AmbientText';
import { FontFamily, FontSize, Leading, Tracking } from '@/constants/fonts';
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
import { PressOpacity, IconSize, Spacing, IconWeight, Stroke, Size } from '@/constants/spacing';
import { Radius } from '@/constants/radius';
import { Button } from '@/components/ui/Button';

export function AmbientQuietEnding({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const [quiet, setQuiet] = useState(false);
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
        <ScrollView
          contentContainerStyle={styles.container}
          accessibilityElementsHidden={settings}
          importantForAccessibility={settings ? 'no-hide-descendants' : 'auto'}
        >
          <View style={styles.symbol}>
            {quiet ? (
              <MoonIcon size={IconSize['3xl']} color={colors.accent} weight={IconWeight.base} />
            ) : (
              <CheckIcon size={IconSize['3xl']} color={colors.accent} />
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
              <TouchableOpacity
                activeOpacity={PressOpacity.default}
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
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={PressOpacity.default}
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
              </TouchableOpacity>
              <AmbientText
                accessibilityLiveRegion="polite"
                style={[styles.label, { color: colors.textMuted }]}
              >
                {status === 'off'
                  ? 'Play only if you would like'
                  : ambientStatusText(playback)}
              </AmbientText>
              <TouchableOpacity activeOpacity={PressOpacity.default} onPress={finish} accessibilityRole="button" style={styles.finish}>
                <AmbientText style={[styles.label, { color: colors.textMuted }]}>
                  Finish for tonight
                </AmbientText>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <AmbientText style={[styles.body, { color: colors.textMuted }]}>
                {copy.body}
              </AmbientText>
              <Button
                size="lg"
                haptic={false}
                label="Stay a little longer"
                onPress={() => setQuiet(true)}
                style={styles.primary}
              />
              <TouchableOpacity activeOpacity={PressOpacity.default} onPress={finish} accessibilityRole="button" style={styles.finish}>
                <AmbientText style={[styles.label, { color: colors.textMuted }]}>
                  Return to Today
                </AmbientText>
              </TouchableOpacity>
            </>
          )}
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
  symbol: { marginBottom: Spacing[7] },
  heading: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.display,
    lineHeight: Leading[48],
    textAlign: 'center',
  },
  verse: {
    fontFamily: FontFamily.display,
    fontSize: FontSize['2xl'],
    lineHeight: Leading[30],
    textAlign: 'center',
    marginTop: Spacing[9],
  },
  source: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
    marginTop: Spacing[4],
    letterSpacing: Tracking.label,
  },
  body: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.subhead,
    lineHeight: Leading[24],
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
  label: { fontFamily: FontFamily.ui, fontSize: FontSize.sm, lineHeight: Leading[20], textAlign: 'center' },
  finish: { minHeight: Size.large, justifyContent: 'center', marginTop: Spacing[5] },
  primary: { width: '100%', maxWidth: 360 },
});
