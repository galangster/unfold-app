import { createAudioPlayer } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio/build/AudioModule.types';
import { AccessibilityInfo, AppState } from 'react-native';
import { acquireAudioSession, type AudioSessionLease } from './audio-session-registry';
import type { LandName } from './day-lands';
import { FINISH_SOUNDS, PLAIN_SUNRISE } from './finish-sound-assets';
import { logger } from './logger';
import { getSoundEffectsEnabled } from './success-cues';

/** The reader's own music fades out first, and a file takes a moment to load. After this long the scene stays quiet. */
export const JOINS_WITHIN = 3000;
/** How often it looks whether it can start (ms). */
const LOOKS = 50;
/** Up to this late it starts from the top. Later it joins the scene where the light is, and comes in gently. */
const ON_TIME = 120;
const COMES_IN = 500;
const STEP = 40;

export interface FinishSound {
  /** Fades it out over this long (ms), then lets everything go. A second call changes nothing. */
  fade(duration: number): void;
}

/**
 * Plays the sound of a land from the moment its scene begins, in step with the light.
 *
 * It keeps out of the way: off with "Sound effects", on a silent phone and
 * under a screen reader, and gone the moment narration, music or a recording
 * takes the audio session. Music from another app plays on under it. A call ends
 * it on iOS; Android tells an app that mixes with others nothing about one.
 */
export function playFinishSound(land: LandName): FinishSound {
  const began = Date.now();
  let player: AudioPlayer | null = null;
  let lease: AudioSessionLease | null = null;
  let looking: ReturnType<typeof setTimeout> | null = null;
  let changing: ReturnType<typeof setInterval> | null = null;
  let ended: { remove(): void } | null = null;
  let heard = false;
  let fading = false;
  let over = false;

  const end = () => {
    if (over) return;
    over = true;
    if (looking) clearTimeout(looking);
    if (changing) clearInterval(changing);
    away.remove();
    reader.remove();
    ended?.remove();
    try {
      player?.pause();
      player?.remove();
    } catch (error) {
      logger.warn('[FinishSound] not removed', error);
    }
    player = null;
    lease?.release();
  };
  const quiet = (error?: unknown) => {
    if (error) logger.warn('[FinishSound] skipped', error);
    end();
  };
  // It would come back out of step with the scene, so it ends when the app is left.
  const away = AppState.addEventListener('change', (state) => { if (state === 'background') end(); });
  const reader = AccessibilityInfo.addEventListener('screenReaderChanged', (on) => { if (on) end(); });

  const change = (to: number, duration: number, then?: () => void) => {
    if (changing) clearInterval(changing);
    const from = player?.volume ?? 0;
    const start = Date.now();
    changing = setInterval(() => {
      const done = Math.min(1, (Date.now() - start) / duration);
      // Quick at first and then slower, which the ear hears as even.
      if (player) player.volume = to + (from - to) * (1 - done) ** 2;
      if (done < 1) return;
      if (changing) clearInterval(changing);
      changing = null;
      then?.();
    }, STEP);
  };

  const start = async () => {
    if (!player || over) return;
    const late = Date.now() - began;
    if (late > ON_TIME) {
      player.volume = 0;
      // Exactly there: without the zeros iOS may land on any point near it.
      await player.seekTo(late / 1000, 0, 0);
      if (!player || over) return;
    }
    ended = player.addListener('playbackStatusUpdate', (status) => { if (status.didJustFinish || status.error) end(); });
    heard = true;
    player.play();
    if (late > ON_TIME) change(1, COMES_IN);
  };

  const look = async () => {
    looking = null;
    if (over) return;
    if (Date.now() - began > JOINS_WITHIN) return end();
    // While the reader's own music is still fading, it has the session and this is null.
    lease ??= acquireAudioSession({
      owner: 'success-cue',
      mode: {
        playsInSilentMode: false,
        shouldPlayInBackground: false,
        allowsRecording: false,
        shouldRouteThroughEarpiece: false,
        interruptionMode: 'mixWithOthers',
      },
      onInvalidated: end,
    });
    if (lease && player?.isLoaded) {
      if (!(await lease.configure())) return end();
      return start();
    }
    looking = setTimeout(() => { look().catch(quiet); }, LOOKS);
  };

  const open = async () => {
    if (!getSoundEffectsEnabled() || AppState.currentState !== 'active') return end();
    if (await AccessibilityInfo.isScreenReaderEnabled()) return end();
    if (over) return;
    player = createAudioPlayer(FINISH_SOUNDS[land] ?? PLAIN_SUNRISE, {
      autoResumeOnInterruption: false,
      // Or its end would close the session under a recording that has begun since.
      keepAudioSessionActive: true,
    });
    return look();
  };
  open().catch(quiet);

  return {
    fade(duration) {
      if (over || fading) return;
      fading = true;
      if (heard) change(0, duration, end);
      else end();
    },
  };
}
