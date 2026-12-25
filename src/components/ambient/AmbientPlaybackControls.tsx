/** @jsxImportSource react */
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { PressScale } from '@/components/ui/PressScale';
import { SkipBackIcon, SkipForwardIcon, PauseIcon, PlayIcon } from '@/components/icons';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useTheme } from '@/lib/theme';
import { useAmbientAudioState } from '@/lib/ambient-audio-state';
import { AMBIENT_TRACKS, formatTrackDuration } from '@/lib/ambient-audio-catalog';
import { seekAmbientSound, skipAmbientSound } from '@/lib/ambient-audio';
import { AmbientText } from './AmbientText';
import { MusicLine } from './MusicLine';
import { Move } from '@/constants/animations';
import { LightMove } from '@/constants/light';
import { IconSize, Spacing, Size } from '@/constants/spacing';
import { Type } from '@/constants/typography';

/** How far an arrow leans the way it goes. */
const LEAN = 7;

/** Previous or next: the arrow leans that way and settles back. */
function Skip({ way }: { way: 'previous' | 'next' }) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const lean = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: lean.value }] }));
  const Arrow = way === 'next' ? SkipForwardIcon : SkipBackIcon;
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={way === 'next' ? 'Next song' : 'Previous song'}
      onPress={() => {
        if (!reducedMotion) lean.value = withSequence(withTiming(way === 'next' ? LEAN : -LEAN, Move.answer), withTiming(0, LightMove.release));
        skipAmbientSound(way);
      }}
      style={styles.button}
    >
      <Animated.View style={style}><Arrow size={IconSize['2xl']} color={colors.accent} /></Animated.View>
    </PressScale>
  );
}

export function AmbientPlaybackControls({ onToggle }: { onToggle: () => void }) {
  const status = useAmbientAudioState((state) => state.status);
  // Between two songs the player stays where it is, at rest, so the page under it doesn't jump.
  const [shown, setShown] = useState(false);
  const shows = status === 'playing' || status === 'paused' || (status === 'loading' && shown);
  if (shows !== shown) setShown(shows);
  if (!shows) return null;
  return <Player playing={status === 'playing'} loading={status === 'loading'} onToggle={onToggle} />;
}

/** Whether this is still the song. A finger's word can come in just after it has changed. */
const isOn = (song: number) => AMBIENT_TRACKS[song]?.id === useAmbientAudioState.getState().selectedTrackId;

function Player({ playing, loading, onToggle }: { playing: boolean; loading: boolean; onToggle: () => void }) {
  const { colors } = useTheme();
  const trackId = useAmbientAudioState((state) => state.selectedTrackId);
  const position = useAmbientAudioState((state) => state.currentTime);
  const volume = useAmbientAudioState((state) => state.volume);
  /** The second under the finger, or the one the player is on its way to. */
  const [draft, setDraft] = useState<number | null>(null);
  const seekGeneration = useRef(0);
  const song = AMBIENT_TRACKS.findIndex((item) => item.id === trackId);
  const known = useAmbientAudioState((state) => state.duration);
  // A song that was stopped while still on its way has a length, but nothing to move through yet.
  const duration = known || AMBIENT_TRACKS[song]?.duration || 0;
  const time = draft ?? position;
  /** What the button in the middle would stop: a song on its way counts. */
  const on = playing || loading;
  // A place chosen in one song means nothing in the next.
  const [of, setOf] = useState(trackId);
  if (of !== trackId) {
    setOf(trackId);
    setDraft(null);
  }
  useEffect(() => () => { seekGeneration.current += 1; }, [trackId]);

  return (
    <View style={styles.player}>
      <AmbientText style={[styles.title, { color: colors.text }]}>{AMBIENT_TRACKS[song]?.title}</AmbientText>
      <MusicLine
        position={time}
        duration={duration}
        playing={playing}
        loading={loading || known <= 0}
        volume={volume}
        song={song}
        onHold={(second, held) => {
          if (!isOn(held)) return;
          seekGeneration.current += 1;
          setDraft(second);
        }}
        onSeek={(second, held) => {
          if (!isOn(held)) return;
          const generation = ++seekGeneration.current;
          setDraft(second);
          void seekAmbientSound(second).finally(() => {
            if (seekGeneration.current === generation) setDraft(null);
          });
        }}
      />
      <View style={styles.times}>
        <AmbientText style={[styles.time, { color: draft === null ? colors.textMuted : colors.text }]}>{formatTrackDuration(time)}</AmbientText>
        <AmbientText style={[styles.time, { color: colors.textMuted }]}>{formatTrackDuration(duration)}</AmbientText>
      </View>
      <View style={styles.buttons}>
        <Skip way="previous" />
        <PressScale accessibilityRole="button" accessibilityLabel={on ? 'Pause music' : 'Resume music'} onPress={onToggle} style={styles.button}>
          {on ? <PauseIcon size={IconSize['3xl']} color={colors.accent} /> : <PlayIcon size={IconSize['3xl']} color={colors.accent} />}
        </PressScale>
        <Skip way="next" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  player: { paddingBottom: Spacing[4] },
  title: { ...Type.line.title.lg, textAlign: 'center' },
  times: { flexDirection: 'row', justifyContent: 'space-between' },
  time: { ...Type.line.text.footnote, fontVariant: ['tabular-nums'] },
  buttons: { flexDirection: 'row', justifyContent: 'center', gap: Spacing[7], marginTop: Spacing[2] },
  button: { minWidth: Size.large, minHeight: Size.large, alignItems: 'center', justifyContent: 'center' },
});
