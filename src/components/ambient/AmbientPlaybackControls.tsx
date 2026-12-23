/** @jsxImportSource react */
import React, { useRef, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { SkipBackIcon, SkipForwardIcon, PauseIcon, PlayIcon } from '@/components/icons';
import { useTheme } from '@/lib/theme';
import { useAmbientAudioState } from '@/lib/ambient-audio-state';
import { AMBIENT_TRACKS, formatTrackDuration } from '@/lib/ambient-audio-catalog';
import { seekAmbientSound, skipAmbientSound } from '@/lib/ambient-audio';
import { AmbientText } from './AmbientText';
import { PressOpacity, IconSize, Spacing, Size, Stroke } from '@/constants/spacing';
import { FontSize, FontFamily } from '@/constants/fonts';

export function AmbientPlaybackControls({ onToggle }: { onToggle: () => void }) {
  const { colors } = useTheme();
  const status = useAmbientAudioState((state) => state.status);
  const trackId = useAmbientAudioState((state) => state.selectedTrackId);
  const position = useAmbientAudioState((state) => state.currentTime);
  const duration = useAmbientAudioState((state) => state.duration);
  const [draft, setDraft] = useState<number | null>(null);
  const seekGeneration = useRef(0);
  const track = AMBIENT_TRACKS.find((item) => item.id === trackId);
  if (status !== 'playing' && status !== 'paused') return null;
  const time = draft ?? position;
  const disabled = duration <= 0;

  return (
    <View style={[styles.player, { borderBottomColor: colors.border }]}>
      <AmbientText style={[styles.title, { color: colors.text }]}>{track?.title}</AmbientText>
      <Slider
        accessibilityLabel="Song position"
        accessibilityValue={{ min: 0, max: duration, now: time, text: `${formatTrackDuration(time)} of ${formatTrackDuration(duration)}` }}
        minimumValue={0}
        maximumValue={Math.max(1, duration)}
        value={time}
        disabled={disabled}
        onSlidingStart={(value) => { seekGeneration.current += 1; setDraft(value); }}
        onValueChange={setDraft}
        onSlidingComplete={(value) => {
          const generation = ++seekGeneration.current;
          setDraft(value);
          void seekAmbientSound(value).finally(() => {
            if (seekGeneration.current === generation) setDraft(null);
          });
        }}
        minimumTrackTintColor={colors.accent}
        maximumTrackTintColor={colors.borderStrong}
        thumbTintColor={colors.accent}
        style={styles.slider}
      />
      <View style={styles.times}>
        <AmbientText style={[styles.time, { color: colors.textMuted }]}>{formatTrackDuration(time)}</AmbientText>
        <AmbientText style={[styles.time, { color: colors.textMuted }]}>{formatTrackDuration(duration)}</AmbientText>
      </View>
      <View style={styles.buttons}>
        <TouchableOpacity activeOpacity={PressOpacity.default} accessibilityRole="button" accessibilityLabel="Previous song" onPress={() => skipAmbientSound('previous')} style={styles.button}>
          <SkipBackIcon size={IconSize['2xl']} color={colors.accent} />
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={PressOpacity.default} accessibilityRole="button" accessibilityLabel={status === 'playing' ? 'Pause music' : 'Resume music'} onPress={onToggle} style={styles.button}>
          {status === 'playing' ? <PauseIcon size={IconSize['3xl']} color={colors.accent} /> : <PlayIcon size={IconSize['3xl']} color={colors.accent} />}
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={PressOpacity.default} accessibilityRole="button" accessibilityLabel="Next song" onPress={() => skipAmbientSound('next')} style={styles.button}>
          <SkipForwardIcon size={IconSize['2xl']} color={colors.accent} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  player: { paddingBottom: Spacing[4], marginBottom: Spacing[4], borderBottomWidth: Stroke.hair },
  title: { fontFamily: FontFamily.display, fontSize: FontSize.lg, textAlign: 'center', marginBottom: Spacing[3] },
  slider: { width: '100%', height: Size.touch },
  times: { flexDirection: 'row', justifyContent: 'space-between' },
  time: { fontFamily: FontFamily.ui, fontSize: FontSize.footnote, fontVariant: ['tabular-nums'] },
  buttons: { flexDirection: 'row', justifyContent: 'center', gap: Spacing[7], marginTop: Spacing[2] },
  button: { minWidth: Size.large, minHeight: Size.large, alignItems: 'center', justifyContent: 'center' },
});
